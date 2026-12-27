import * as THREE from 'three';
import { fbm, noise } from '../world/noise';
import { ease } from './carve';
import { type Cap, STATIONS, TRACK, bed, underside } from './grotto';

/** 빛나는 산호가 앉은 자리 [x, y, z, 번지는 거리]. 둘레의 바위가 은은하게 물든다 */
export type Glow = [number, number, number, number];
const shine = (glows: Glow[], x: number, y: number, z: number): number => {
  let sum = 0;
  for (const [a, b, c, r] of glows) { const d = ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (r * r); if (d < 6) sum += Math.exp(-d); }
  return Math.min(1.4, sum);
};

/** 정점을 모으는 그릇. 색은 (옅은 정도, 그늘, 이끼), aMix는 (산호 빛, 모래) */
class Skin {
  private position: number[] = [];
  private color: number[] = [];
  private mix: number[] = [];
  private index: number[] = [];
  get count(): number { return this.position.length / 3; }
  put(x: number, y: number, z: number, pale: number, shade: number, moss: number, glow = 0, sand = 0): void { this.position.push(x, y, z); this.color.push(pale, shade, moss); this.mix.push(glow, sand); }
  /** 가로 n칸짜리 줄을 이어 겉을 만든다 */
  weave(from: number, rows: number, n: number, round: boolean): void {
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < (round ? n : n - 1); i++) { const a = from + j * n + i, b = from + j * n + ((i + 1) % n); this.index.push(a, b, a + n, b, b + n, a + n); }
  }
  done(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geo.setAttribute('aMix', new THREE.Float32BufferAttribute(this.mix, 2));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    return geo;
  }
}

/** 선반의 둘레가 들쭉날쭉한 정도 (1이 평균) */
const outline = (c: Cap, a: number): number => {
  const u = Math.cos(a), v = Math.sin(a), s = c.x * 0.37 + c.z * 0.91;
  return 1 + 0.26 * (noise(u * 1.2 + s, v * 1.2 + 5) - 0.5) + 0.12 * (noise(u * 3.4 + s, v * 3.4) - 0.5) + 0.05 * (noise(u * 9 + s, v * 9) - 0.5);
};
/** 선반 윗면의 높이. k는 가운데 0에서 가장자리 1까지 */
const top = (c: Cap, x: number, z: number, k: number): number => c.y + c.r * 0.035 * (1 - k * k) + 0.5 * (fbm(x * 0.45, z * 0.45) - 0.5) * (1 - k ** 6);
/** 선반 위의 자리: 각도와 가운데에서 떨어진 정도(0~1) */
export const seat = (c: Cap, a: number, k: number): THREE.Vector3 => { const r = c.r * outline(c, a) * k, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; return new THREE.Vector3(x, top(c, x, z, k), z); };

/** 버섯처럼 넓은 선반 바위 하나 */
export function shelfRock(c: Cap, glows: Glow[]): THREE.BufferGeometry {
  const skin = new Skin(), n = Math.round(THREE.MathUtils.clamp(c.r * 10, 32, 72)), near = glows.filter((g) => Math.hypot(g[0] - c.x, g[2] - c.z) < c.r * 1.3 + 1.6 && g[1] > c.y - 1 && g[1] < c.y + 2);
  const angle = (i: number) => (i / n) * Math.PI * 2, floor = bed(c.x, c.z);
  let rows = 0;
  for (const k of [0.001, 0.2, 0.38, 0.54, 0.68, 0.8, 0.89, 0.955, 0.99]) { // 이끼 덮인 윗면
    for (let i = 0; i < n; i++) { const p = seat(c, angle(i), k); skin.put(p.x, p.y - (k > 0.98 ? 0.05 : 0), p.z, 0.35, 1, 1.1, shine(near, p.x, p.y, p.z), 0); }
    rows++;
  }
  const line = underside(c), ring = (r: number, y: number, shade: number, moss: number) => {
    const k = THREE.MathUtils.clamp((r - c.trunk) / (c.r - c.trunk), 0, 1);
    for (let i = 0; i < n; i++) {
      const a = angle(i), u = Math.cos(a), v = Math.sin(a), h = c.y + y, flute = 1 + 0.42 * (noise(u * 2.3 + c.x, v * 2.3 + h * 0.13) - 0.5) + 0.2 * (noise(u * 6 + c.z, v * 6 + h * 0.3) - 0.5), w = r * (flute + (outline(c, a) - flute) * Math.sqrt(k)), x = c.x + u * w, z = c.z + v * w;
      skin.put(x, h + (k > 0.05 ? 0.32 * (noise(x * 0.9, z * 0.9) - 0.5) * (1 - Math.abs(k * 2 - 1)) : 0), z, 0.1, shade, moss, 0.4 * shine(near, x, h, z));
    }
    rows++;
  };
  ring(c.r * 1.012, -c.lip * 0.22, 0.95, 1); // 둥글게 말린 가장자리
  ring(c.r * 1.008, -c.lip * 0.55, 0.7, 0.8);
  ring(c.r * 0.985, -c.lip * 0.88, 0.4, 0.4);
  for (let s = 1; s <= 11; s++) { // 오목하게 좁아지는 아랫면
    const u = s / 11, k = (1 - u) ** 1.35, at = c.trunk + (line[1][0] - c.trunk) * k;
    let y = line[line.length - 1][1];
    for (let j = 2; j < line.length; j++) if (at >= line[j][0]) { const [r0, y0] = line[j - 1], [r1, y1] = line[j]; y = y0 + ((y1 - y0) * (r0 - at)) / Math.max(r0 - r1, 1e-3); break; }
    ring(at, y, 0.3 + 0.18 * u, 0);
  }
  const low = Math.min(line[line.length - 1][1] - 0.5, c.foot - c.y), start = line[line.length - 1][1], count = Math.max(2, Math.ceil((start - low) / 1.1));
  for (let s = 1; s <= count; s++) { // 기둥. 바닥에 닿는 곳은 퍼진다
    const y = start + ((low - start) * s) / count, h = c.y + y - floor;
    ring(c.trunk * (1 + 0.24 * (noise(h * 0.34 + c.x, c.z) - 0.4) * ease(s, 0, 4) + 0.9 * Math.exp(-Math.max(h, 0) / 1.3)), y, 0.42 + 0.2 * ease(h, 1, 6), 0.7 * ease(h, 2.4, 0));
  }
  skin.weave(0, rows, n, true);
  return skin.done();
}

/** 길 위의 자리. side는 왼쪽 -1에서 오른쪽 1까지 */
export function onPath(i: number, side: number): THREE.Vector3 {
  const s = TRACK[i], w = side * (side > 0 ? s.right : s.left), x = s.p.x + s.x * w, z = s.p.z + s.z * w, k = Math.abs(side);
  return new THREE.Vector3(x, s.p.y + 0.12 * (fbm(x * 0.5, z * 0.5) - 0.5) + 0.2 * ease(k, 0.55, 0.85) - 0.16 * ease(k, 0.93, 1), z); // 이끼가 낀 가장자리가 조금 높다
}
/** 구불구불한 모랫길: 이끼로 덮인 가장자리가 처마처럼 나오고, 그 아래는 깊은 물속으로 좁아진다 */
export function sandPath(glows: Glow[]): THREE.BufferGeometry {
  const skin = new Skin(), ACROSS = 23, UNDER: [number, number][] = [[1.03, 0.2], [1.035, 0.42], [1, 0.68], [0.88, 0.95], [0.7, 1.5], [0.56, 2.5], [0.5, 4], [0.56, 6], [0.8, 8.5]], n = ACROSS + UNDER.length * 2;
  for (let i = 0; i <= STATIONS; i++) {
    const s = TRACK[i], near = glows.filter((g) => Math.abs(g[2] - s.p.z) + Math.abs(g[0] - s.p.x) < 9);
    const hang = (side: number, [k, d]: [number, number]) => {
      const w = side * k * (side > 0 ? s.right : s.left), wave = 1 + 0.3 * (noise(i * 0.13 + d, side * 9) - 0.5), x = s.p.x + s.x * w * (d > 0.5 ? wave : 1), z = s.p.z + s.z * w * (d > 0.5 ? wave : 1), y = s.p.y - d;
      skin.put(x, y, z, 0.15, d < 0.3 ? 0.95 : d < 0.7 ? 0.62 : 0.4, d < 0.5 ? 1 : 0.5 * ease(d, 1.2, 0.5), 0.6 * shine(near, x, y, z));
    };
    for (let j = UNDER.length - 1; j >= 0; j--) hang(-1, UNDER[j]);
    for (let j = 0; j < ACROSS; j++) { const u = (j / (ACROSS - 1)) * 2 - 1, side = Math.sign(u) * Math.abs(u) ** 0.8, p = onPath(i, side), k = Math.abs(side), w = (side > 0 ? s.right : s.left) * (1 - k); skin.put(p.x, p.y, p.z, 0.4, 1, 1, shine(near, p.x, p.y, p.z), ease(w + 0.9 * (noise(p.x * 0.8, p.z * 0.8) - 0.5), 0.45, 1.35)); }
    for (const u of UNDER) hang(1, u);
  }
  skin.weave(0, STATIONS + 1, n, false);
  return skin.done();
}

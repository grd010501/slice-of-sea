import * as THREE from 'three';
import { relief } from '../core/surface';
import { type Clay, type Hue, type P3, TAU, bell, fbm, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import { patch } from '../props/patch';
import { random } from '../world/noise';
import { round } from './names';
import type { Make } from './pantry';

/**
 * 가루 양념 여섯 가지: 유리통의 소금과 후추(사용자 결정), 유리병의 설탕, 그릇의 고춧가루·카레가루·강황.
 * 바탕 더미 위에 낱알을 하나씩 얹어, 가까이에서도 결정과 조각이 보이게 한다. 이름표가 없어 내용물만으로 알아볼 수 있어야 한다.
 */
export type Grit = 'crystal' | 'salt' | 'sugar' | 'flake' | 'chip' | 'pepper' | 'corn' | 'powder' | 'ceramic' | 'jar' | 'root';
export const make = (extra: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, ...extra });
/** 빛이 속까지 스미는 흰 알갱이: 그늘이 회색으로 죽지 않는다 */
export const lit = (m: THREE.MeshPhysicalMaterial, k: number) => patch(m, `lit${k}`, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * ${k.toFixed(2)};\n#include <opaque_fragment>`); });
export const GRIT: Record<Grit, THREE.Material> = {
  crystal: lit(make({ roughness: 0.16, clearcoat: 0.5, clearcoatRoughness: 0.08 }), 0.3),
  salt: lit(relief(make({ roughness: 0.5 }), 'crystals'), 0.27),
  sugar: lit(relief(make({ roughness: 0.34 }), 'sugar'), 0.27),
  flake: relief(make({ roughness: 0.62 }), 'flakes'),
  chip: make({ roughness: 0.42 }),
  pepper: relief(make({ roughness: 0.8 }), 'pepper'),
  corn: relief(make({ roughness: 0.7 }), 'wrinkle'),
  powder: relief(make({ roughness: 0.96 }), 'powder'),
  ceramic: relief(make({ roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.18 }), 'stoneware'),
  root: relief(make({ roughness: 0.72 }), 'root'),
  // 두꺼운 유리: 속은 맑고 가장자리는 어둡게 꺾이며, 왼쪽 위 창빛이 세로로 길게 맺힌다
  jar: patch(make({ roughness: 0.03, transparent: true, depthWrite: false, opacity: 0.05, envMapIntensity: 1.3 }), 'jar', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      { vec3 e = normalize(vViewPosition); float face = abs(dot(normal, e)), rim = pow(1.0 - face, 3.4), side = float(gl_FrontFacing);
        float strip = (smoothstep(0.1, 0.03, abs(normal.x + 0.62)) + 0.35 * smoothstep(0.05, 0.02, abs(normal.x - 0.74))) * smoothstep(0.5, 0.2, abs(normal.y - 0.22)) * side;
        vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        outgoingLight = mix(diffuseColor.rgb * vec3(0.36, 0.47, 0.45), vec3(1.0), clamp(strip + 0.5 * dot(shine, vec3(0.333)), 0.0, 1.0));
        diffuseColor.a = clamp(opacity + 0.62 * rim + 0.8 * strip + 0.45 * dot(shine, vec3(0.333)), 0.0, 0.92); }
      #include <opaque_fragment>`);
  }),
};

const G = (1 + Math.sqrt(5)) / 2;
const BALL = [[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
const BALL_FACES = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
/** 낱알을 한 덩이로 모은다. 면마다 법선이 따로라 모서리가 또렷하다 */
export class Heap {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private tint = new THREE.Color();
  /** up: 법선을 위로 기울이는 정도. 얇은 조각이 새까매지지 않게 한다 */
  tri(x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, color: Hue, up = 0): void {
    this.a.subVectors(y, x).cross(this.b.subVectors(z, x)).normalize();
    if (up) { if (this.a.y < 0) { this.a.negate(); [y, z] = [z, y]; } this.a.y += up; this.a.normalize(); }
    this.tint.set(color);
    for (const v of [x, y, z]) { this.p.push(v.x, v.y, v.z); this.n.push(this.a.x, this.a.y, this.a.z); this.c.push(this.tint.r, this.tint.g, this.tint.b); }
  }
  /** 뭉친 가루처럼 둥그스름한 알. 법선이 이어져 부드럽다 */
  lump(at: THREE.Vector3, size: number, rnd: () => number, color: Hue): void {
    const m = place([at.x, at.y, at.z], [rnd() * 6, rnd() * 6, 0]), v = BALL.map((d) => d.clone().multiplyScalar(size * (0.4 + rnd() * 0.2)).applyMatrix4(m));
    this.tint.set(color);
    for (const i of BALL_FACES) { const q = v[i]; this.a.subVectors(q, at).normalize(); this.p.push(q.x, q.y, q.z); this.n.push(this.a.x, this.a.y, this.a.z); this.c.push(this.tint.r, this.tint.g, this.tint.b); }
  }
  /** 법선이 이어진 세모들 */
  smooth(v: { p: THREE.Vector3; n: THREE.Vector3 }[], color: Hue): void { this.tint.set(color); for (const { p, n } of v) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(this.tint.r, this.tint.g, this.tint.b); } }
  /** 같은 틀로 찍은 낟알 하나. 색은 틀의 긴 쪽(x) 자리에 따라 정한다 */
  stamp(g: THREE.BufferGeometry, m: THREE.Matrix4, color: (x: number) => Hue): void {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { this.tint.set(color(p.getX(i))); this.a.fromBufferAttribute(p, i).applyMatrix4(m); this.b.fromBufferAttribute(n, i).transformDirection(m); this.p.push(this.a.x, this.a.y, this.a.z); this.n.push(this.b.x, this.b.y, this.b.z); this.c.push(this.tint.r, this.tint.g, this.tint.b); }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (k: number[]) => new THREE.Float32BufferAttribute(k, 3);
    g.setAttribute('position', f(this.p)); g.setAttribute('normal', f(this.n)); g.setAttribute('color', f(this.c));
    return g;
  }
}
const CORNERS = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]] as const;
const SIDES = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]] as const;
/** 모서리가 조금씩 깨진 네모 결정 */
const cube = (h: Heap, at: THREE.Vector3, size: number, rnd: () => number, color: Hue) => {
  const m = place([at.x, at.y, at.z], [rnd() * 6, rnd() * 6, rnd() * 6]), sx = size * (0.7 + rnd() * 0.6), sz = size * (0.7 + rnd() * 0.6);
  const v = CORNERS.map(([x, y, z]) => { const k = 0.9 + rnd() * 0.16; return new THREE.Vector3((x * sx * k) / 2, (y * size * k) / 2, (z * sz * k) / 2).applyMatrix4(m); });
  for (const [a, b, c, d] of SIDES) { h.tri(v[a], v[b], v[c], color); h.tri(v[a], v[c], v[d], color); }
};
/** 살짝 휜 얇은 조각 */
const flake = (h: Heap, at: THREE.Vector3, size: number, rnd: () => number, color: Hue, lay = 0.7) => {
  const m = place([at.x, at.y, at.z], [(rnd() - 0.5) * 2 * lay, rnd() * 6, (rnd() - 0.5) * 2 * lay]), sides = 4 + Math.floor(rnd() * 2), long = 0.7 + rnd() * 0.9, turn = rnd() * 6;
  const v = Array.from({ length: sides }, (_, i) => { const a = turn + (i / sides) * TAU, r = (size / 2) * (0.65 + rnd() * 0.6); return new THREE.Vector3(Math.cos(a) * r * long, size * 0.16 * (rnd() - 0.3), Math.sin(a) * r).applyMatrix4(m); });
  for (let i = 1; i < sides - 1; i++) h.tri(v[0], v[i], v[i + 1], color, 0.55);
};

// ── 그릇과 병
/** 모서리 점들을 부드럽게 이은 단면 */
export const smooth = (points: number[][], n: number) => new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal').getSpacedPoints(n).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
const GLASS = 0xeef8f6;
/** 두께가 있는 유리병: 바깥, 도톰한 입구, 안쪽이 이어진다. flute는 세로로 진 홈의 수 */
const jarGlass = (m: Make, outer: number[][], thick: number, flute = 0) => {
  const top = outer[outer.length - 1], inner = outer.slice(1).reverse().map(([x, y]) => [Math.max(0, x - thick), Math.max(thick * 2.2, y - thick * 0.2)]);
  const g = new THREE.LatheGeometry(smooth([[0, 0], ...outer, [top[0] - thick * 0.5, top[1] + thick * 0.75], ...inner, [0, thick * 2]], 62), flute ? flute * 6 : 64);
  if (flute) {
    const p = g.attributes.position, y0 = outer[2][1], y1 = outer[outer.length - 3][1];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(x, z), k = 1 - 0.045 * Math.abs(Math.sin((a * flute) / 2)) ** 0.8 * soft(y, y0, y0 + 0.05) * (1 - soft(y, y1 - 0.05, y1)); p.setX(i, x * k); p.setZ(i, z * k); }
    g.computeVertexNormals();
    const n = g.attributes.normal, row = 63, last = flute * 6 * row; // 처음과 끝 줄의 법선을 맞춰 이음매를 없앤다
    for (let k = 0; k < row; k++) { const v = new THREE.Vector3().fromBufferAttribute(n, k).add(new THREE.Vector3().fromBufferAttribute(n, last + k)).normalize(); n.setXYZ(k, v.x, v.y, v.z); n.setXYZ(last + k, v.x, v.y, v.z); }
  }
  m.kit('jar').add(g.rotateY(Math.PI), GLASS);
};
/** 유리통 속을 채운 것의 바깥 선 */
const FILL = [[0, 0.046], [0.15, 0.046], [0.178, 0.062], [0.184, 0.11], [0.181, 0.24], [0.176, 0.355]];
const inside = (y: number) => lerp(0.184, 0.176, soft(y, 0.1, 0.355));
const SHAKER = [[0.17, 0], [0.2, 0.014], [0.21, 0.06], [0.208, 0.2], [0.2, 0.36], [0.192, 0.44], [0.172, 0.47], [0.168, 0.5]];
/** 소금과 후추를 담는 유리통: 톱니를 두른 금속 뚜껑에 구멍이 나 있다 */
const shaker = (m: Make) => {
  jarGlass(m, SHAKER, 0.018);
  const cap = new THREE.LatheGeometry(smooth([[0.176, 0.452], [0.196, 0.452], [0.2, 0.462], [0.2, 0.52], [0.199, 0.575], [0.194, 0.592], [0.186, 0.6], [0.176, 0.622], [0.14, 0.655], [0.085, 0.678], [0, 0.686]], 46), 224), p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.016 * Math.max(0, Math.cos(Math.atan2(x, z) * 56)) * soft(y, 0.466, 0.478) * (1 - soft(y, 0.566, 0.578)); p.setX(i, x * k); p.setZ(i, z * k); }
  cap.computeVertexNormals();
  m.kit('metal').add(cap.rotateY(Math.PI), 0xd3d7da);
  for (const [n, d] of [[1, 0], [6, 0.05], [11, 0.098]]) for (let i = 0; i < n; i++) { // 구멍은 볼록한 뚜껑을 따라 기운다
    const a = (i / n) * TAU + d * 9, y = 0.6845 - 1.25 * d * d;
    m.kit('solid').add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.006, 14), 0x17191b, place([Math.sin(a) * d, y, Math.cos(a) * d], [0, a, 0]).multiply(place([0, 0, 0], [2.6 * d, 0, 0])));
  }
};
/** 쪼글쪼글한 통후추 한 알 */
const corn = (m: Make, at: THREE.Vector3, r: number, seed: number, rnd: () => number) => {
  const g = new THREE.SphereGeometry(r, 14, 10), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const x = p.getX(k) / r, y = p.getY(k) / r, z = p.getZ(k) / r, n = 1 + 0.16 * (Math.abs(noise(x * 3 + seed + 5, y * 3 + z * 2.2 + 7) - 0.5) - 0.2); p.setXYZ(k, x * r * n, y * r * n, z * r * n); }
  g.computeVertexNormals();
  m.kit('corn').add(g, mix(0x15100d, 0x38281e, rnd() ** 1.4), place([at.x, at.y, at.z], [rnd() * 6, rnd() * 6, 0]));
};
/** 유약을 바른 작은 사발. 입술은 유약이 얇아 갈색이 비치고 굽은 흙색이다 */
export const bowl = (m: Make, r: number, h: number, glaze: Hue, at: P3 = [0, 0, 0], named = true) => {
  const t = 0.02, shape = smooth([[0, 0.012], [r * 0.42, 0.012], [r * 0.46, 0], [r * 0.52, 0], [r * 0.53, 0.024], [r * 0.7, h * 0.24], [r * 0.9, h * 0.58], [r, h * 0.94], [r - t * 0.35, h], [r - t, h * 0.95], [r * 0.86 - t, h * 0.6], [r * 0.6, h * 0.27], [r * 0.3, h * 0.17], [0, h * 0.15]], 58);
  if (named) { const side = round([[r + 0.05, h * 0.2], [r + 0.006, h * 0.95]], h * (at[2] ? 0.71 : 0.6), 0, 0); m.name((x, y) => side(x, y).add(new THREE.Vector3(...at))); }
  m.kit('ceramic').add(new THREE.LatheGeometry(shape, 72), (p) => {
    const d = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x), lip = soft(p.y, h * (0.9 + 0.03 * Math.sin(a * 5)), h * 0.985), foot = 1 - soft(p.y, 0.016, 0.034 + 0.008 * Math.sin(a * 3 + 1));
    return mix(mix(mix(glaze, 0xffffff, 0.16 * noise(a * 4 + 9, p.y * 16)), 0x9c6a3c, 0.62 * lip), 0xa9805a, d < r * 0.6 ? foot : 0);
  }, place(at));
};
/** 더미의 겉면. 산처럼 솟고 숟가락이 지나간 듯 고르지 않다 */
export type Hill = (x: number, z: number) => number;
export const hill = (R: number, base: number, high: number, seed: number, rough = 0.03, lean = 0): Hill => (x, z) => {
  const d = Math.min(1, Math.hypot(x - lean, z) / R), n = fbm(x * 9 + seed, z * 9 + seed * 2) - 0.5;
  return base + high * (1 - d ** 1.35) + rough * n * (1 - d ** 4);
};
/** 더미의 겉을 덮는 판. 아래는 그릇에 가려 만들지 않는다 */
export const cover = (m: Make, kind: Parameters<Make['raw']>[0], R: number, at: Hill, color: (x: number, z: number) => Hue, edge: (a: number) => number = () => 1, fine = 1) => {
  const nr = Math.round(26 * fine), na = Math.round(72 * Math.sqrt(fine)), p: number[] = [], c: number[] = [], index: number[] = [], t = new THREE.Color();
  for (let i = 0; i <= nr; i++) for (let j = 0; j < na; j++) { const a = (j / na) * TAU, r = (i / nr) * R * edge(a), x = Math.cos(a) * r, z = Math.sin(a) * r; p.push(x, at(x, z), z); t.set(color(x, z)); c.push(t.r, t.g, t.b); }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + ((j + 1) % na); index.push(a, b, a + na, b, b + na, a + na); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(index); g.computeVertexNormals();
  m.raw(kind, g.toNonIndexed());
};
/** 더미 위에 고르게 흩은 자리 */
export const strew = (n: number, R: number, at: Hill, rnd: () => number, put: (p: THREE.Vector3, d: number) => void) => { for (let i = 0; i < n; i++) { const d = Math.sqrt(rnd()), a = rnd() * TAU, x = Math.cos(a) * d * R, z = Math.sin(a) * d * R; put(new THREE.Vector3(x, at(x, z), z), d); } };
/** 유리에 닿은 옆면. 병 속을 채운 알갱이가 비친다 */
const wall = (m: Make, kind: Grit, profile: number[][], color: Hue) => m.kit(kind).add(new THREE.LatheGeometry(smooth(profile, 26), 64), color);

// ── 강황 뿌리
const rhizome = (c: Clay) => {
  const skin = (seed: number, cut: number) => (t: number, a: number): Hue => {
    const ring = bell(Math.sin(t * 58 + seed + 0.7 * Math.sin(a + seed)), 0.3), n = noise(t * 13 + seed, a * 2);
    return t > cut ? mix(0xd45c02, 0xe88408, noise(a * 3, t * 30)) : mix(mix(mix(0xb07c3a, 0x8a5a28, n), 0xc07a22, 0.6 * noise(t * 5 + seed, a)), 0x4a2c12, 0.62 * ring);
  };
  const finger = (path: P3[], r: number[], seed: number, cut = 2) => c.limb(path, (t, a) => {
    const f = Math.min(0.9999, t) * (r.length - 1), i = Math.floor(f), w = lerp(r[i], r[i + 1], soft(f - i, 0, 1));
    return w * (1 - 0.07 * bell(Math.sin(t * 58 + seed + 0.7 * Math.sin(a + seed)), 0.3) + 0.2 * (noise(t * 6 + seed, 2 + Math.cos(a) * 1.2) - 0.5) + 0.1 * (noise(t * 15 + seed, 4 + Math.sin(a) * 2) - 0.5));
  }, skin(seed, cut), { rows: 70, sides: 24 });
  finger([[-0.23, 0.045, 0.03], [-0.11, 0.055, -0.005], [0.04, 0.056, 0.01], [0.17, 0.05, -0.02], [0.23, 0.055, -0.03]], [0.022, 0.05, 0.057, 0.04, 0.024], 0);
  finger([[-0.05, 0.056, 0], [-0.075, 0.066, 0.06], [-0.125, 0.036, 0.115]], [0.036, 0.034, 0.018], 2.2);
  finger([[0.08, 0.06, 0], [0.11, 0.1, 0.012], [0.165, 0.125, 0.02]], [0.036, 0.031, 0.024], 4.1, 0.985);
};
/** 자른 강황: 속이 진한 주황이다 */
const slice = (c: Clay, r: number) => c.sheet({ nu: 12, nv: 34, wrapV: true, flip: true, kind: 'fiber', mark: 0.5, gloss: 0.55, thin: 0.3,
  at: (u, v) => { const a = v * TAU, w = r * (1 + 0.06 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7)), k = [0, 0.3, 0.55, 0.74, 0.88, 0.97, 1, 1, 0.98, 0.7, 0.4, 0.2, 0][Math.round(u * 12)], y = u * 12 < 5.5 ? 0.034 : u * 12 < 7.5 ? lerp(0.029, 0.008, u * 12 - 6) : 0.002; return new THREE.Vector3(Math.cos(a) * w * k, y, Math.sin(a) * w * k); },
  color: (u, v) => (u * 12 > 5.6 ? mix(0x8a5420, 0x5c3614, noise(v * 20, 1)) : mix(mix(0xdc6202, 0xee8408, noise(Math.cos(v * TAU) * u * 9, Math.sin(v * TAU) * u * 9)), 0xae4402, 0.55 * bell(u - 0.27, 0.035))) });

export const STONE = 0xf1e7d4;
export const SPICES: Record<string, (m: Make) => void> = {
  // 속이 비치는 소금통. 굵은 결정이 유리에 닿아 있다
  소금: (m) => {
    m.name(round(SHAKER, 0.215));
    const rnd = random(11), h = new Heap(), R = 0.176, at = hill(R, 0.355, 0.045, 3, 0.04, 0.02), white = () => mix(0xffffff, 0xe6eef2, rnd() * 0.8);
    shaker(m);
    wall(m, 'salt', FILL, 0xfafbfc);
    cover(m, 'salt', R, at, () => 0xf8fafb);
    strew(380, R * 0.98, at, rnd, (p) => cube(h, p, 0.009 + 0.013 * rnd() ** 2, rnd, white()));
    for (let i = 0; i < 620; i++) { const a = rnd() * TAU, y = 0.07 + rnd() * 0.29, r = inside(y) + 0.001; cube(h, new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0.008 + rnd() * 0.01, rnd, white()); }
    m.raw('crystal', h.done());
  },
  // 짝을 이루는 후추통. 간 후추 사이로 통후추가 보인다
  후추: (m) => {
    m.name(round(SHAKER, 0.215));
    const rnd = random(23), h = new Heap(), R = 0.162, at = hill(R, 0.335, 0.04, 6, 0.05, -0.02), tones = [0x0c0907, 0x14100d, 0x1e1712, 0x33261b, 0x5a4430, 0x927654], tone = () => tones[Math.floor(rnd() * 6)];
    shaker(m);
    wall(m, 'pepper', FILL.map(([x, y]) => [x * 0.92, Math.min(y, 0.335)]), 0x2a211a);
    cover(m, 'pepper', R, at, () => 0x2a211a);
    strew(420, R, at, rnd, (p) => flake(h, p.setY(p.y + 0.003), 0.008 + 0.012 * rnd(), rnd, tone(), 1.2));
    const spots: THREE.Vector3[] = [], put = (p: THREE.Vector3, gap: number) => { if (spots.every((s) => s.distanceTo(p) > gap)) spots.push(p); };
    for (let i = 0; i < 1500 && spots.length < 60; i++) { const a = rnd() * TAU, y = 0.085 + 0.24 * rnd() ** 1.5, r = inside(y) - 0.024; put(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0.06); }
    for (let i = 0; i < 200 && spots.length < 72; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * (R - 0.035), x = Math.cos(a) * d, z = Math.sin(a) * d; put(new THREE.Vector3(x, at(x, z) + 0.014, z), 0.06); }
    m.raw('chip', h.done());
    for (const [i, s] of spots.entries()) corn(m, s, 0.028 + 0.004 * rnd(), i, rnd);
  },
  // 세로 홈이 진 유리병의 흰 설탕
  설탕: (m) => {
    m.name(round([[0.24, 0], [0.24, 0.6]], 0.26));
    const rnd = random(37), h = new Heap(), R = 0.214, at = hill(R, 0.44, 0.055, 8, 0.035, 0.03);
    jarGlass(m, [[0.2, 0], [0.232, 0.014], [0.24, 0.06], [0.24, 0.24], [0.24, 0.45], [0.236, 0.5], [0.226, 0.53], [0.232, 0.56], [0.24, 0.575]], 0.018, 16);
    wall(m, 'sugar', [[0, 0.044], [0.19, 0.044], [0.212, 0.06], [0.214, 0.12], [0.214, 0.3], [0.214, 0.44]], 0xfffcf5);
    cover(m, 'sugar', R, at, () => 0xfffcf5);
    strew(760, R * 0.98, at, rnd, (p) => cube(h, p, 0.006 + 0.006 * rnd(), rnd, mix(0xffffff, 0xf3ede2, rnd())));
    m.raw('crystal', h.done());
  },
  // 붉은 조각과 노란 씨가 섞인 굵은 고춧가루
  고춧가루: (m) => {
    const rnd = random(41), h = new Heap(), R = 0.264, at = hill(R, 0.175, 0.115, 5, 0.05, -0.02);
    bowl(m, 0.3, 0.22, STONE);
    cover(m, 'flake', R, at, (x, z) => mix(0x8e0c02, 0x560502, noise(x * 26, z * 26)));
    strew(4200, R, at, rnd, (p) => { const k = rnd(); flake(h, p.setY(p.y + 0.004 * rnd()), 0.007 + 0.015 * rnd() ** 2, rnd, k < 0.045 ? mix(0xd8892c, 0xe8b058, rnd()) : k < 0.2 ? mix(0xd03a08, 0xc02404, rnd()) : k < 0.7 ? mix(0xa81002, 0x8a0802, rnd()) : mix(0x640401, 0x3c0201, rnd()), 0.95); });
    m.raw('chip', h.done());
  },
  // 잘게 간 향신료 점이 박힌 황토색 카레가루
  카레가루: (m) => {
    const rnd = random(53), h = new Heap(), R = 0.264, dome = hill(R, 0.175, 0.12, 12, 0.045, 0.015), at: Hill = (x, z) => dome(x, z) - 0.035 * bell(x - 0.09, 0.075) * bell(z - 0.08, 0.1);
    bowl(m, 0.3, 0.22, STONE);
    cover(m, 'powder', R, at, (x, z) => mix(mix(0x94560a, 0xa86a10, noise(x * 11 + 2, z * 11)), 0x68380a, 0.4 * noise(x * 40, z * 40)));
    strew(420, R, at, rnd, (p) => h.lump(p, 0.006 + 0.016 * rnd() ** 4, rnd, mix(0x965a0c, 0xb07416, rnd()))); // 뭉친 가루
    strew(380, R, at, rnd, (p) => flake(h, p.setY(p.y + 0.002), 0.006 + 0.007 * rnd(), rnd, [0x4a2606, 0x6a3408, 0x8a3406, 0x3a3010, 0xc8923a][Math.floor(rnd() * 5)], 0.8));
    m.raw('powder', h.done());
  },
  // 진한 노란 강황가루와 생강황 뿌리
  강황: (m) => {
    const rnd = random(67), h = new Heap(), R = 0.236, at0 = hill(R, 0.155, 0.115, 21, 0.03), dz = -0.09;
    bowl(m, 0.27, 0.2, STONE, [0, 0, dz]);
    const back = place([0, 0, dz]);
    cover(m, 'powder', R, at0, (x, z) => mix(mix(0xe48400, 0xf09c00, noise(x * 10 + 4, z * 10)), 0xc25c00, 0.4 * noise(x * 36, z * 36)));
    strew(420, R, at0, rnd, (p) => h.lump(p, 0.006 + 0.018 * rnd() ** 4, rnd, mix(0xdc7c00, 0xf09a04, rnd())));
    m.raw('powder', h.done());
    m.shift('powder', back);
    m.aside([0.02, 0, 0.275], (c) => { c.within(place([-0.03, 0, 0], [0, 0.16, 0], 0.98), () => rhizome(c)); c.within(place([0.17, 0, 0.09], [0, 0.5, 0]), () => slice(c, 0.052)); });
  },
};

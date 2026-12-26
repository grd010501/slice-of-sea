import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, noise, random } from '../world/noise';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = THREE.MathUtils.smoothstep;
type Rnd = () => number;

/** 반지름 1, 높이 1인 모양의 이름표. 0~3 구멍 난 둥근 바위, 4~5 층층이 쌓인 너럭바위, 6~9 기둥 바위 */
export const BOULDERS = 4, LEDGES = 2, TOWERS = 4;
export const STONES = BOULDERS + LEDGES + TOWERS;
export const isTower = (kind: number) => kind >= BOULDERS + LEDGES;

const paint = (geo: THREE.BufferGeometry, at: (p: THREE.Vector3) => [number, number, number]) => {
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3), p = V();
  for (let i = 0; i < pos.count; i++) colors.set(at(p.fromBufferAttribute(pos, i)), i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
};

/** 파도에 닳아 벌집처럼 파인 둥근 바위 (참고 그림 1) */
function boulder(seed: number, detail: number): THREE.BufferGeometry {
  const rnd = random(700 + seed), pits: { d: THREE.Vector3; r: number; k: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const y = 1 - (2 * (i + 0.5)) / 64, a = i * 2.39996 + rnd() * 0.9, s = Math.sqrt(1 - y * y);
    pits.push({ d: V(Math.cos(a) * s, y + (rnd() - 0.5) * 0.14, Math.sin(a) * s).normalize(), r: 0.16 + 0.24 * rnd() ** 1.5, k: rnd() });
  }
  const shell = new THREE.IcosahedronGeometry(1, detail);
  shell.deleteAttribute('normal');
  shell.deleteAttribute('uv');
  const geo = mergeVertices(shell), pos = geo.attributes.position, p = V(), hollow = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).normalize();
    const lump = fbm(p.x * 1.3 + seed * 7 + p.y * 0.8, p.z * 1.3 - p.y * 0.9 + seed * 3), fine = fbm(p.x * 5 + p.y * 4, p.z * 5 - p.y * 4 + seed);
    let near = 9, next = 9, dip = 0;
    for (const q of pits) {
      const d = p.distanceTo(q.d) / q.r;
      if (d < near) { next = near; near = d; dip = q.k; } else if (d < next) next = d;
    }
    const bowl = (1 - smooth(near, 0.25, 1.05)) * (0.4 + 0.6 * dip), ridge = Math.exp(-(next - near) * 3.2);
    const r = 0.76 + 0.36 * lump + 0.05 * (fine - 0.5) - 0.13 * bowl + 0.035 * ridge;
    hollow[i] = bowl;
    pos.setXYZ(i, p.x * r, 0.4 + p.y * r * 0.62, p.z * r);
  }
  geo.computeVertexNormals();
  let i = 0;
  return paint(geo, (q) => { const b = hollow[i++]; return [1, (1 - 0.32 * b) * (0.62 + 0.38 * smooth(q.y, -0.1, 0.35)), 0.14]; });
}

/** 납작한 돌이 층층이 쌓인 기둥 하나. 윗면은 평평하고 조금 기울었다 (참고 그림 2) */
function column(rnd: Rnd, cx: number, cz: number, r: number, h: number, fine: number, tall: number): THREE.BufferGeometry {
  const sides = fine ? 32 : 12, seed = rnd() * 90, layers = Math.max(2, Math.round(h * (tall ? 4 + 5 * rnd() : 4) * (0.8 + 0.4 * rnd())));
  const cuts = Array.from({ length: layers + 1 }, (_, i) => (i ? (i + (i < layers ? (rnd() - 0.5) * 0.6 : 0)) / layers : 0));
  const push = Array.from({ length: layers }, () => [(rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.14, 0.85 + rnd() * 0.24, rnd() * 6.28]);
  const tilt = [(rnd() - 0.5) * 0.24, (rnd() - 0.5) * 0.24], squash = 0.78 + 0.3 * rnd(), turn = rnd() * 6.28;
  const rows: [number, number, number][] = []; // [높이, 반지름 배율, 층]
  for (let i = 0; i < layers; i++) {
    const a = cuts[i], b = cuts[i + 1], last = i === layers - 1;
    if (fine) for (const [t, k] of [[0.02, 0.9], [0.14, 0.985], [0.5, 1.02], [0.86, 1]] as const) rows.push([a + (b - a) * t, k, i]);
    else rows.push([a + (b - a) * 0.5, 1, i]);
    if (last) rows.push([b - 0.012, 0.975, i], [b, 0.93, i], [b + 0.004, 0.6, i], [b - 0.002, 0.3, i], [b, 0.001, i]);
  }
  const position: number[] = [], index: number[] = [], color: number[] = [];
  rows.forEach(([y, k, i], row) => {
    const [ox, oz, wide, spin] = push[i], cap = row >= rows.length - 4, foot = 1 + 0.2 * (1 - smooth(y, 0, 0.22)), lean = y * (tall ? 0.16 : 0.05);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
      const edge = 0.8 + 0.42 * fbm(c * 1.5 + seed, d * 1.5 + seed) + 0.1 * noise(c * 3.6 + spin * 4, d * 3.6 + i * 1.7) - 0.09 * smooth(noise(c * 5 + seed * 2, d * 5), 0.62, 0.8);
      const rr = r * k * wide * foot * edge, x = c * rr, z = d * rr * squash;
      const crack = cap ? -0.018 * smooth(noise(c * k * 4 + seed, d * k * 4 + seed), 0.6, 0.75) : 0;
      position.push(cx + x * Math.cos(turn) - z * Math.sin(turn) + ox * r + lean * r, y * h + crack + (y > 0.6 ? (x * tilt[0] + z * tilt[1]) * (y - 0.6) * 2.5 * (tall ? 0.22 : 0.4) : 0), cz + x * Math.sin(turn) + z * Math.cos(turn) + oz * r);
      const notch = fine && k < 0.95 && !cap ? 0.55 : 1;
      color.push(tall ? 0.06 : 0.45, notch * (0.6 + 0.4 * smooth(y * h, 0, 0.3)), 1);
    }
  });
  for (let j = 0; j < rows.length - 1; j++) for (let s = 0; s < sides; s++) {
    const a = j * sides + s, b = j * sides + ((s + 1) % sides);
    index.push(a, a + sides, b, b, a + sides, b + sides);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function tower(seed: number, fine: number): THREE.BufferGeometry {
  const rnd = random(820 + seed * 13), parts: THREE.BufferGeometry[] = [], a0 = rnd() * 6.28;
  parts.push(column(rnd, 0, 0, 0.52, 1, fine, 1));
  const around = 5 + (seed % 2);
  for (let i = 0; i < around; i++) { // 큰 기둥에 기대선 낮은 기둥들
    const a = a0 + (i / around) * 6.28 + (rnd() - 0.5) * 0.5, r = 0.2 + 0.16 * rnd(), d = 0.52 + 0.14 * rnd();
    parts.push(column(rnd, Math.cos(a) * d, Math.sin(a) * d, r, i === 1 ? 0.72 : 0.12 + 0.46 * rnd() ** 1.3, fine, 1));
  }
  return mergeGeometries(parts);
}
function ledge(seed: number, fine: number): THREE.BufferGeometry {
  const rnd = random(910 + seed * 17), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + rnd(), d = i ? 0.3 + 0.25 * rnd() : 0;
    parts.push(column(rnd, Math.cos(a) * d, Math.sin(a) * d, i ? 0.3 + 0.18 * rnd() : 0.62, i ? 0.35 + 0.65 * rnd() : 0.62, fine, 0));
  }
  return mergeGeometries(parts);
}

/** 산호가 앉을 자리. 위를 보는 곳과 옆을 보는 곳을 나눠 둔다 */
export interface Seats { top: Float32Array[]; wall: Float32Array[] }

export function stoneShape(kind: number): { fine: THREE.BufferGeometry; plain: THREE.BufferGeometry; seats: Seats } {
  const make = (d: number) => (kind < BOULDERS ? boulder(kind, d ? 22 : 7) : isTower(kind) ? tower(kind, d) : ledge(kind, d));
  const fine = make(1), pos = fine.attributes.position, nor = fine.attributes.normal, rnd = random(990 + kind);
  const seats: Seats = { top: [], wall: [] };
  for (let i = 0; i < 4000 && (seats.top.length < 70 || seats.wall.length < 50); i++) {
    const k = Math.floor(rnd() * pos.count), y = pos.getY(k), up = nor.getY(k);
    const seat = new Float32Array([pos.getX(k), y, pos.getZ(k), nor.getX(k), up, nor.getZ(k)]);
    if (up > 0.86 && y > 0.1 && seats.top.length < 70) seats.top.push(seat);
    else if (Math.abs(up) < 0.4 && y > 0.12 && y < 0.8 && seats.wall.length < 50 && Math.hypot(seat[0], seat[2]) > 0.45) seats.wall.push(seat);
  }
  return { fine, plain: make(0), seats };
}

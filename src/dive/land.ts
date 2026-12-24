import * as THREE from 'three';
import { fbm, noise, random } from '../world/noise';

/**
 * 끝없는 바다의 설계도. 씨앗과 좌표만으로 높이, 구역, 바위 자리가 정해지므로 저장해 둘 것이 없다.
 * 씨앗은 바다에 나갈 때마다 바뀐다. 같은 바다 안에서는 되돌아가도 같은 풍경이다.
 */
const smooth = THREE.MathUtils.smoothstep;
export const SURFACE = 24; // 수면 높이. 사람은 바로 아래까지 올라간다
export const TILE = 14; // 한 칸의 크기

export type Zone = 'reef' | 'kelp' | 'sand' | 'deep' | 'garden';
const RADIUS: Record<Zone, number> = { reef: 15, kelp: 14, sand: 17, deep: 18, garden: 14 };
const CELL = 32; // 구역 하나가 차지하는 칸

interface Region { x: number; z: number; zone: Zone }
let seed = 1, shiftX = 0, shiftZ = 0, first: Zone[] = [];
const regions = new Map<number, Region>(), trenches = new Map<number, Region[]>();
const mix = (i: number, j: number, salt: number) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(seed + salt, 83492791)) | 0;
const key = (i: number, j: number) => i * 100003 + j;

/** 새 바다를 정한다 */
export function reseed(next: number): void {
  seed = next;
  const rnd = random(seed);
  shiftX = Math.floor(rnd() * 900);
  shiftZ = Math.floor(rnd() * 900);
  first = ['kelp', 'kelp', 'sand', 'sand', 'deep', 'deep', 'garden', 'garden']; // 출발점 둘레에는 모든 구역이 있다
  for (let i = 7; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [first[i], first[k]] = [first[k], first[i]]; }
  regions.clear();
  trenches.clear();
}

function region(i: number, j: number): Region {
  const id = key(i, j);
  let r = regions.get(id);
  if (r) return r;
  const rnd = random(mix(i, j, 7)), near = Math.max(Math.abs(i), Math.abs(j));
  const order = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].findIndex(([a, b]) => a === i && b === j);
  const zone = near === 0 ? 'reef' : near === 1 ? first[order] : (['reef', 'kelp', 'sand', 'deep', 'garden'] as const)[Math.floor(rnd() * 5)];
  r = { x: near ? (i + 0.3 * (rnd() - 0.5)) * CELL : 0, z: near ? (j + 0.3 * (rnd() - 0.5)) * CELL : 0, zone };
  if (regions.size > 400) regions.clear(); // 언제든 다시 계산할 수 있다
  regions.set(id, r);
  return r;
}

/** 가장 가까운 구역 */
export function zoneAt(x: number, z: number): Zone {
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL);
  let best: Zone = 'reef', near = Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const r = region(ci + i, cj + j), d = Math.hypot(x - r.x, z - r.z);
    if (d < near) [best, near] = [r.zone, d];
  }
  return best;
}

/** 구역 가운데 0, 가장자리 1 */
export function within(x: number, z: number, zone: Zone): number {
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL);
  let near = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const r = region(ci + i, cj + j);
    if (r.zone === zone) near = Math.min(near, Math.hypot(x - r.x, z - r.z) / RADIUS[zone]);
  }
  return near;
}

/** 해저 높이. 완만한 모래밭에 깊은 골짜기가 드문드문 있다. 생물마다 매 프레임 부르므로 가볍게 유지한다 */
export function seabedHeight(x: number, z: number): number {
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL), id = key(ci, cj);
  let deep = trenches.get(id);
  if (!deep) {
    deep = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const r = region(ci + i, cj + j); if (r.zone === 'deep') deep.push(r); }
    if (trenches.size > 200) trenches.clear();
    trenches.set(id, deep);
  }
  let near = 9;
  for (const r of deep) near = Math.min(near, Math.hypot(x - r.x, z - r.z) / RADIUS.deep);
  const a = x + shiftX, b = z + shiftZ;
  return (fbm(a * 0.16 + 4, b * 0.16 + 7) - 0.5) * 1.9 + (fbm(a * 0.5, b * 0.5) - 0.5) * 0.35 - (near < 1.2 ? 7.5 * (1 - smooth(near, 0.1, 1.2)) : 0);
}

/** 바다풀이 모여 나는 자리 */
export const grassy = (x: number, z: number) => noise((x + shiftX) * 0.42 + 30, (z + shiftZ) * 0.42 + 8) > 0.56;

/** 바위 [x, z, 반지름, 높이] */
export type Rock = [number, number, number, number];
/** 처음 들어가는 자리의 바위는 늘 같다 (첫 화면 구도) */
const START: Rock[] = [
  [-4.6, -3.4, 2.1, 2.3], [-6.6, -1.6, 1.3, 1.2], [4.8, -4.6, 1.8, 3.1], [6.6, -3.2, 1.2, 1.5], [2.9, 3.6, 1.0, 0.8],
  [-3.4, 4.4, 1.2, 0.9], [8.2, 3.6, 1.7, 1.6], [-8.8, 4.6, 1.8, 1.9], [0.6, -7.8, 2.1, 1.9], [-9.4, -6.4, 2.6, 3.4], [9.8, -8.2, 2.8, 3.8], [1.2, 9.2, 1.6, 1.0],
];
/** 지금 불러와 있는 바위. 칸이 드나들 때 함께 바뀐다 */
export const ROCKS: Rock[] = [];
const MARGIN = 0.8; // 사람이 바위에서 떨어지는 거리. 이웃 바위와 겹치지 않게 자리를 잡는다

export const tileRandom = (i: number, j: number) => random(mix(i, j, 31));

/** 한 칸의 바위. 칸을 넷으로 나눠 하나씩 놓거나, 큰 바위 하나를 세운다 */
export function rocksOf(i: number, j: number, rnd: () => number): Rock[] {
  const out = START.filter(([x, z]) => Math.round(x / TILE) === i && Math.round(z / TILE) === j);
  const put = (cx: number, cz: number, half: number, r: number, h: number) => {
    const free = Math.max(0, half - r - MARGIN), x = cx + (rnd() * 2 - 1) * free, z = cz + (rnd() * 2 - 1) * free;
    if (Math.hypot(x, z) < 12 || START.some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < r + or + 2 * MARGIN)) return;
    out.push([x, z, r, h]);
  };
  const cx = i * TILE, cz = j * TILE, tall = within(cx, cz, 'deep') < 1.1 ? 1.4 : 1, bare = within(cx, cz, 'sand') < 0.95;
  if (!bare && rnd() < 0.15 && Math.hypot(cx, cz) > 24) {
    const r = 3 + 1.5 * rnd();
    put(cx, cz, TILE / 2, r, r * (1 + 0.8 * rnd()) * tall);
  } else for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const r = 0.8 + 1.7 * rnd() ** 1.6, h = r * (0.7 + 0.7 * rnd()) * tall;
    if (rnd() < (bare ? 0.12 : 0.68)) put(cx + a * TILE / 4, cz + b * TILE / 4, TILE / 4, r, h);
  }
  return out;
}

/** 헤엄치는 사람의 눈이 바닥과 바위 속으로 들어가지 않게 밀어낸다 */
export function keepClear(eye: THREE.Vector3): void {
  for (const [x, z, r, h] of ROCKS) {
    const w = r + MARGIN, t = h + 0.7, dx = (eye.x - x) / w, dz = (eye.z - z) / w;
    if (dx * dx + dz * dz >= 1) continue;
    const y = seabedHeight(x, z), dy = Math.max(0, eye.y - y) / t, d = Math.hypot(dx, dy, dz);
    if (d >= 1) continue;
    const k = 1 / Math.max(d, 0.05); // 둥근 겉면을 따라 미끄러진다
    eye.set(x + dx * k * w, y + dy * k * t, z + dz * k * w);
  }
  eye.y = Math.min(SURFACE - 1.6, Math.max(eye.y, seabedHeight(eye.x, eye.z) + 0.75));
}
reseed(1);

import * as THREE from 'three';
import { fbm, noise, random } from '../world/noise';
import { CAVE_ROCKS, MOUTH, caveFloor, confine } from './grotto';
import { DEN_WALLS, DOOR } from './den';
import { BOULDERS, LEDGES, TOWERS, isTower } from './stone';

/**
 * 끝없는 바다의 설계도. 씨앗과 좌표만으로 높이, 구역, 바위 자리가 정해지므로 저장해 둘 것이 없다.
 * 씨앗은 바다에 나갈 때마다 바뀐다. 같은 바다 안에서는 되돌아가도 같은 풍경이다.
 */
const smooth = THREE.MathUtils.smoothstep;
export const SURFACE = 24; // 수면 높이. 사람은 바로 아래까지 올라간다
export const TILE = 14; // 한 칸의 크기

/** cave는 바다 안의 구역이 아니라 따로 들어가는 해저동굴이다 */
export type Zone = 'reef' | 'kelp' | 'sand' | 'deep' | 'garden' | 'cave';
export type Open = Exclude<Zone, 'cave'>;
const RADIUS: Record<Open, number> = { reef: 15, kelp: 14, sand: 17, deep: 18, garden: 14 };
const CELL = 32; // 구역 하나가 차지하는 칸

/** whale: 고래 뼈가 놓인 방향, den: 해저동굴로 들어가는 바위 아치가 바라보는 방향 */
interface Region { x: number; z: number; zone: Open; whale?: number; den?: number }
let seed = 1, shiftX = 0, shiftZ = 0, first: Open[] = [];
const regions = new Map<number, Region>(), special = new Map<number, Region[]>();
const mix = (i: number, j: number, salt: number) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(seed + salt, 83492791)) | 0;
const key = (i: number, j: number) => i * 100003 + j;

/** 해저동굴은 아주 드물게 나타난다. 하루에 한 번 정하고, 나타난 날에는 그날의 바다마다 하나씩 있다(드나들며 다시 뽑지 못하게) */
export const luck = { chance: 0.1, day: -1, cave: false };
export function drawLuck(day: number): void { if (day !== luck.day) Object.assign(luck, { day, cave: Math.random() < luck.chance }); }
let gateway: [number, number] | null = null; // 동굴 입구가 있는 구역. 출발점에서 한두 구역 떨어진 곳

/** 새 바다를 정한다 */
export function reseed(next: number): void {
  seed = next;
  const rnd = random(seed);
  shiftX = Math.floor(rnd() * 900);
  shiftZ = Math.floor(rnd() * 900);
  first = ['kelp', 'kelp', 'sand', 'sand', 'deep', 'deep', 'garden', 'garden']; // 출발점 둘레에는 모든 구역이 있다
  for (let i = 7; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [first[i], first[k]] = [first[k], first[i]]; }
  gateway = null;
  while (luck.cave && !gateway) { const i = Math.floor(rnd() * 5) - 2, j = Math.floor(rnd() * 5) - 2; if ((i || j) && !(i === 0 && j === -1)) gateway = [i, j]; } // 고래 뼈의 자리는 비켜 간다
  regions.clear();
  special.clear();
}

/** 지금 해저동굴 안인지. 안에서는 바닥, 벽, 바위, 구역이 모두 동굴의 것이다 */
let inside = false;
const parked: Rock[] = [];
export function goInside(into: boolean): void {
  if (into === inside) return;
  inside = into;
  if (into) { parked.push(...ROCKS.splice(0)); ROCKS.push(...CAVE_ROCKS); } else { ROCKS.length = 0; ROCKS.push(...parked.splice(0)); }
}

function region(i: number, j: number): Region {
  const id = key(i, j);
  let r = regions.get(id);
  if (r) return r;
  const rnd = random(mix(i, j, 7)), near = Math.max(Math.abs(i), Math.abs(j)), den = gateway?.[0] === i && gateway[1] === j;
  const order = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].findIndex(([a, b]) => a === i && b === j);
  const zone = near === 0 ? 'reef' : den ? 'deep' : near === 1 ? first[order] : (['reef', 'kelp', 'sand', 'deep', 'garden'] as const)[Math.floor(rnd() * 5)];
  r = { x: near ? (i + 0.3 * (rnd() - 0.5)) * CELL : 0, z: near ? (j + 0.3 * (rnd() - 0.5)) * CELL : 0, zone };
  if (den) r.den = Math.atan2(-r.x, -r.z); // 입구는 출발점 쪽을 바라본다
  if (i === 0 && j === -1) r = { x: 0.5, z: -20, zone: 'sand', whale: 0.42 }; // 들어서면 곧장 고래 뼈가 보인다
  else if (zone === 'sand' && near > 1 && rnd() < 0.7) r.whale = rnd() * 6.28;
  if (regions.size > 400) regions.clear(); // 언제든 다시 계산할 수 있다
  regions.set(id, r);
  return r;
}

/** 가장 가까운 구역 */
export const zoneAt = (x: number, z: number): Zone => (inside ? 'cave' : openAt(x, z));
export function openAt(x: number, z: number): Open {
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL);
  let best: Open = 'reef', near = Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const r = region(ci + i, cj + j), d = Math.hypot(x - r.x, z - r.z);
    if (d < near) [best, near] = [r.zone, d];
  }
  return best;
}

/** 구역 가운데 0, 가장자리 1 */
export function within(x: number, z: number, zone: Open): number {
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL);
  let near = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const r = region(ci + i, cj + j);
    if (r.zone === zone) near = Math.min(near, Math.hypot(x - r.x, z - r.z) / RADIUS[zone]);
  }
  return near;
}

const swell = (x: number, z: number) => {
  const a = x + shiftX, b = z + shiftZ;
  return (fbm(a * 0.16 + 4, b * 0.16 + 7) - 0.5) * 1.9 + (fbm(a * 0.5, b * 0.5) - 0.5) * 0.35;
};
/** 해저 높이. 완만한 모래밭에 깊은 골짜기가 드문드문 있다. 생물마다 매 프레임 부르므로 가볍게 유지한다 */
export function seabedHeight(x: number, z: number): number {
  if (inside) return caveFloor(x, z);
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL), id = key(ci, cj);
  let sites = special.get(id);
  if (!sites) {
    sites = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const r = region(ci + i, cj + j); if (r.zone === 'deep' || r.whale !== undefined) sites.push(r); }
    if (special.size > 200) special.clear();
    special.set(id, sites);
  }
  let drop = 0, level = 0, flat = 0;
  for (const r of sites) {
    const d = Math.hypot(x - r.x, z - r.z);
    if (r.zone === 'deep') {
      if (r.den === undefined) drop = Math.max(drop, 7.5 * (1 - smooth(d / RADIUS.deep, 0.1, 1.2)));
      else if (d < 25) { flat = 1 - smooth(d, 14, 25); level = swell(r.x, r.z); drop = Math.max(drop, 2.5 * flat); } // 아치가 서는 자리는 고르고, 묻히지 않게 얕다
    }
    else if (d < 17) { flat = 1 - smooth(d, 9, 17); level = swell(r.x, r.z); } // 고래 뼈가 눕는 자리는 고르다
  }
  const h = swell(x, z);
  return h + (level - h) * flat * 0.9 - drop;
}

/** 바다풀이 모여 나는 자리 */
export const grassy = (x: number, z: number) => noise((x + shiftX) * 0.42 + 30, (z + shiftZ) * 0.42 + 8) > 0.56;

/** 바위 [x, z, 반지름, 높이, 모양]. 모양이 -1이면 보이지 않는 벽(고래 뼈의 머리와 진주, 동굴 입구의 아치), -2면 동굴의 돌기둥이다 */
export type Rock = [number, number, number, number, number];
const B = 0, L = BOULDERS, T = BOULDERS + LEDGES;
/** 처음 들어가는 자리의 바위는 늘 같다 (첫 화면 구도: 양쪽에 기둥 바위, 가운데 멀리 고래 뼈) */
const START: Rock[] = [
  [-8.2, -5.4, 2.7, 7.4, T], [-4.3, -6.2, 1.5, 1.7, L], [-10.6, -0.6, 1.9, 3.4, T + 2], [-3.7, -0.6, 1.15, 0.95, B],
  [8.8, -6.6, 3.0, 9.2, T + 1], [5.3, -2.9, 1.7, 1.9, L + 1], [10.2, -0.6, 2.0, 1.7, B + 1], [4.9, 1.4, 0.8, 0.62, B + 2],
  [-4.4, 5.0, 1.3, 1.0, B + 3], [3.6, 6.2, 1.2, 0.9, B], [-10.2, 5.6, 1.9, 2.1, L + 1], [9.4, 6.8, 2.2, 5.4, T + 3], [0.6, 10.4, 1.7, 1.3, B + 1],
];
/** 곧은 통으로 부딪히는 것 */
export const isColumn = (kind: number) => kind === -2 || isTower(kind);
/** 지금 불러와 있는 바위. 칸이 드나들 때 함께 바뀐다 */
export const ROCKS: Rock[] = [];
const MARGIN = 0.8; // 사람이 바위에서 떨어지는 거리. 이웃 바위와 겹치지 않게 자리를 잡는다

export const tileRandom = (i: number, j: number) => random(mix(i, j, 31));
const tileOf = (v: number) => Math.round(v / TILE);

/** 고래 뼈 [x, z, 방향] */
export type Whale = [number, number, number];
/** 뼈의 한 점이 놓이는 곳 */
export const onWhale = ([x, z, a]: Whale, px: number, pz: number): [number, number] => [x + px * Math.cos(a) + pz * Math.sin(a), z - px * Math.sin(a) + pz * Math.cos(a)];
const whalesNear = (x: number, z: number): Whale[] => {
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL), out: Whale[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const r = region(ci + i, cj + j); if (r.whale !== undefined) out.push([r.x, r.z, r.whale]); }
  return out;
};
/** 이 칸에 놓인 고래 뼈 */
export const whaleOf = (i: number, j: number): Whale | undefined => whalesNear(i * TILE, j * TILE).find(([x, z]) => tileOf(x) === i && tileOf(z) === j);
/** 해저동굴로 들어가는 바위 아치 [x, z, 바라보는 방향] */
export type Den = [number, number, number];
const densNear = (x: number, z: number): Den[] => {
  const ci = Math.round(x / CELL), cj = Math.round(z / CELL), out: Den[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const r = region(ci + i, cj + j); if (r.den !== undefined) out.push([r.x, r.z, r.den]); }
  return out;
};
export const denOf = (i: number, j: number): Den | undefined => densNear(i * TILE, j * TILE).find(([x, z]) => tileOf(x) === i && tileOf(z) === j);
/** 아치의 앞(+pz)과 오른쪽(+px)으로 옮긴 곳 */
export const onDen = ([x, z, a]: Den, px: number, pz: number): [number, number] => [x + px * Math.cos(a) + pz * Math.sin(a), z - px * Math.sin(a) + pz * Math.cos(a)];
/** 드나드는 구멍: 바다에서는 가까운 아치, 동굴에서는 바깥으로 난 구멍. out은 구멍이 바라보는 쪽 */
export function gateNear(eye: THREE.Vector3, at: THREE.Vector3, out: THREE.Vector3): boolean {
  if (inside) { at.copy(MOUTH); out.set(0, 0, -1); return true; }
  let den: Den | undefined, near = 90;
  for (const d of densNear(eye.x, eye.z)) { const far = Math.hypot(d[0] - eye.x, d[1] - eye.z); if (far < near) [den, near] = [d, far]; } // 가장 가까운 것
  if (!den) return false;
  const [x, z] = onDen(den, 0, 0.8);
  at.set(x, seabedHeight(den[0], den[1]) + DOOR.y, z);
  out.set(Math.sin(den[2]), 0, Math.cos(den[2]));
  return true;
}

/** 고래 뼈나 동굴 입구가 있어 비워 두는 자리인지 */
export const taken = (x: number, z: number, room = 0): boolean => densNear(x, z).some((d) => { const [a, b] = onDen(d, 0, 10); return Math.hypot(x - d[0], z - d[1]) < 13.5 + room || Math.hypot(x - a, z - b) < 9 + room; }) || whalesNear(x, z).some((w) => {
  for (const [px, r] of [[-9.4, 1.6], [-6, 2.6], [-2, 3.6], [1.5, 3.4], [5, 2.4], [9, 2.2]]) { const [a, b] = onWhale(w, px, 0); if (Math.hypot(x - a, z - b) < r + room) return true; }
  return false;
});

/** 한 칸에 우뚝 선 기둥 바위. 아주 멀리서도 실루엣으로 보이므로 칸을 불러오지 않고도 알 수 있어야 한다 */
export function towerOf(i: number, j: number): Rock | null {
  const rnd = random(mix(i, j, 57)), cx = i * TILE, cz = j * TILE, zone = openAt(cx, cz);
  if (rnd() > { reef: 0.5, garden: 0.42, kelp: 0.24, sand: 0.05, deep: 0.62 }[zone]) return null;
  const r = 1.9 + 1.9 * rnd() ** 1.4, room = TILE / 2 - r - MARGIN, x = cx + (rnd() * 2 - 1) * room, z = cz + (rnd() * 2 - 1) * room;
  if (Math.hypot(x, z) < 19 || taken(x, z, r + 2)) return null;
  return [x, z, r, r * (1.7 + 2.1 * rnd()) * (zone === 'deep' ? 1.35 : 1), T + Math.floor(rnd() * TOWERS)];
}

/** 한 칸의 바위. 기둥 바위 하나와, 칸을 넷으로 나눈 자리마다 낮은 바위 하나씩 */
export function rocksOf(i: number, j: number, rnd: () => number): Rock[] {
  const out = START.filter(([x, z]) => tileOf(x) === i && tileOf(z) === j), tall = towerOf(i, j), cx = i * TILE, cz = j * TILE;
  if (tall) out.push(tall);
  const sandy = within(cx, cz, 'sand') < 0.95;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const r = 0.7 + 1.7 * rnd() ** 1.6, high = 0.7 + 0.35 * rnd(), round = rnd() < (sandy ? 0.95 : 0.55), pick = rnd(), here = rnd() < (sandy ? 0.34 : 0.62);
    const free = Math.max(0, TILE / 4 - r - MARGIN), x = cx + (a * TILE) / 4 + (rnd() * 2 - 1) * free, z = cz + (b * TILE) / 4 + (rnd() * 2 - 1) * free;
    if (!here || Math.hypot(x, z) < 12 || taken(x, z, r + 1) || [...START, ...(tall ? [tall] : [])].some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < r + or + 2 * MARGIN)) continue;
    out.push([x, z, r, r * high * (round ? 0.85 : 1.25), round ? B + Math.floor(pick * BOULDERS) : L + Math.floor(pick * LEDGES)]);
  }
  const whale = whaleOf(i, j);
  if (whale) for (const [px, r, h] of [[0.1, 1.05, 2.0], [-5.2, 1.55, 3.3], [-8.4, 0.8, 1.7]]) out.push([...onWhale(whale, px, 0), r, h, -1]);
  const den = denOf(i, j);
  if (den) for (const [px, pz, r, h] of DEN_WALLS) out.push([...onDen(den, px, pz), r, h, -1]);
  return out;
}

/** 헤엄치는 사람의 눈이 바닥과 바위 속으로 들어가지 않게 밀어낸다 */
export function keepClear(eye: THREE.Vector3): void {
  for (const [x, z, r, h, kind] of ROCKS) {
    const w = r + MARGIN, t = h + 0.7, dx = (eye.x - x) / w, dz = (eye.z - z) / w, flat = Math.hypot(dx, dz);
    if (flat >= 1) continue;
    const y = seabedHeight(x, z), up = Math.max(0, eye.y - y) / t;
    if (isColumn(kind)) { // 기둥은 곧게 서 있다. 옆이 가까우면 옆으로, 꼭대기가 가까우면 위로
      if (up >= 1) continue;
      if ((1 - up) * t < (1 - flat) * w) eye.y = y + t;
      else { const k = 1 / Math.max(flat, 0.05); eye.x = x + dx * k * w; eye.z = z + dz * k * w; }
      continue;
    }
    const d = Math.hypot(flat, up);
    if (d >= 1) continue;
    const k = 1 / Math.max(d, 0.05); // 둥근 겉면을 따라 미끄러진다
    eye.set(x + dx * k * w, y + up * k * t, z + dz * k * w);
  }
  if (inside) confine(eye, 1.05);
  eye.y = Math.min(SURFACE - 1.6, Math.max(eye.y, seabedHeight(eye.x, eye.z) + 0.75));
}
reseed(1);

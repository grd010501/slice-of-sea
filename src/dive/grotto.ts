import * as THREE from 'three';
import { fbm, noise, random } from '../world/noise';
import { blend, egg, lumps } from './carve';
import type { Rock } from './land';

/** 해저동굴의 설계도. 방과 통로를 타원체로 이어 붙인 빈 곳이고, 모양은 늘 같다. 들어온 구멍은 +z 끝에 있다 */
interface Room { at: [number, number, number]; r: [number, number, number]; floor: number }
const ROOMS: Room[] = [
  { at: [0.88, 2.75, 35], r: [5.25, 4.5, 14.88], floor: 0.15 }, // 들어온 구멍
  { at: [0, 3.48, 15.75], r: [13.3, 8.12, 12.25], floor: 0 }, // 첫 방
  { at: [-3.5, 2.32, -1.75], r: [7.35, 5.65, 10.5], floor: -1.05 },
  { at: [-7, 3.19, -26.25], r: [26.25, 16.68, 22.75], floor: -2.85 }, // 큰 방: 천장 틈으로 빛이 든다
  { at: [22.75, 0.87, -24.5], r: [11.38, 5.22, 6.83], floor: -2.1 },
  { at: [42, 2.03, -19.25], r: [16.62, 9.28, 15.75], floor: -1.5 }, // 진주조개의 방
  { at: [-33.25, -0.87, -40.25], r: [12.25, 5.8, 8.4], floor: -4.5 },
  { at: [-49, -0.87, -52.5], r: [19.25, 12.18, 17.5], floor: -6.9 }, // 가장 깊은 방
  { at: [-35, 0.58, -12.25], r: [11.38, 6.96, 9.45], floor: -2.55 },
  { at: [-50.75, 0, -29.75], r: [8.05, 6.09, 12.25], floor: -4.8 },
  { at: [10.5, 0.87, -47.25], r: [8.05, 5.8, 9.45], floor: -3 },
  { at: [22.75, 2.32, -59.5], r: [17.5, 10.73, 13.3], floor: -3.6 }, // 이끼와 산호의 방
  { at: [38.5, 0.58, -42], r: [7.7, 5.51, 12.25], floor: -2.4 }, // 두 방을 잇는 길
];
/** 동굴이 차지하는 넓이 */
export const BOUNDS = new THREE.Box3(new THREE.Vector3(-73, -13, -77), new THREE.Vector3(63, 24, 51));
/** 밖으로 나가는 구멍의 가운데 */
export const MOUTH = new THREE.Vector3(0.9, 2.9, 44.8);
/** 들어왔을 때 서는 곳과 바라보는 곳 */
export const ENTRY = { eye: new THREE.Vector3(1, 2.8, 31), look: new THREE.Vector3(-2, 2.6, 4) };
/** 천장 틈 [바닥에 빛이 닿는 x, z, 틈의 반지름] */
export const CRACKS: [number, number, number][] = [[-14, -24.5, 2.9], [2.6, -32.4, 1.7], [-6, -13, 1.1], [-13, -37, 1], [40, -19, 1.9], [-2, 16.6, 0.9], [-51, -51.6, 1.3], [23, -60, 1.6], [-35, -12.5, 0.8]];

/** 방의 벽과 천장까지의 거리. 안쪽이 음수 */
export function hollow(x: number, y: number, z: number): number {
  let d = 99;
  for (const { at, r } of ROOMS) d = blend(d, egg(x - at[0], y - at[1], z - at[2], r[0], r[1], r[2]), 3.8);
  return d;
}
/** 동굴 바닥의 높이. 방마다 높이가 다르고 완만하게 이어진다 */
export function caveFloor(x: number, z: number): number {
  let sum = 0, all = 0;
  for (const { at, r, floor } of ROOMS) { const d = Math.hypot((x - at[0]) / r[0], (z - at[2]) / r[2]), w = 1 / (0.03 + d ** 5); sum += floor * w; all += w; }
  return sum / all + (fbm(x * 0.13 + 9, z * 0.13 + 3) - 0.5) * 1.7;
}
/** 바위의 겉: 층층이 진 결과 울퉁불퉁함을 더한다 */
export const wall = (x: number, y: number, z: number): number => {
  const big = lumps(x * 0.2, y * 0.26, z * 0.2), small = lumps(x * 0.7, y, z * 0.7);
  return 2.6 * (big - 0.5) + 0.8 * (small - 0.5) + 0.2 * Math.sin(y * 1.9 + 5 * noise(x * 0.08, z * 0.08));
};

/** 벽과 천장에서 room만큼 떨어지게 안쪽으로 민다 */
export function confine(p: THREE.Vector3, room: number): void {
  for (let i = 0; i < 3; i++) {
    const d = hollow(p.x, p.y, p.z) + room;
    if (d <= 0) return;
    const e = 0.1, gx = hollow(p.x + e, p.y, p.z) - hollow(p.x - e, p.y, p.z), gy = hollow(p.x, p.y + e, p.z) - hollow(p.x, p.y - e, p.z), gz = hollow(p.x, p.y, p.z + e) - hollow(p.x, p.y, p.z - e), k = Math.min(d, 1.5) / Math.max(Math.hypot(gx, gy, gz), 1e-4);
    p.x -= gx * k; p.y -= gy * k; p.z -= gz * k;
  }
}
/** 바닥에서 lift만큼 뜬, 벽에서 room, 눈에서 near 넘게 떨어진 far 안의 빈 자리를 찾는다. 없으면 false. 들어온 구멍의 통로에는 놓지 않는다 */
export function roomFor(out: THREE.Vector3, eye: THREE.Vector3, near: number, far: number, lift: number, room: number, rnd: () => number): boolean {
  for (let i = 0; i < 160; i++) {
    const x = THREE.MathUtils.lerp(BOUNDS.min.x, BOUNDS.max.x, rnd()), z = THREE.MathUtils.lerp(BOUNDS.min.z, 23, rnd()), d = Math.hypot(x - eye.x, z - eye.z), y = caveFloor(x, z);
    if (hollow(x, y + lift, z) > -room || d < near || d > far) continue;
    if (!CAVE_ROCKS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r * 1.2 + 0.3)) { out.set(x, y, z); return true; }
  }
  return false;
}

/** 천장의 높이 */
export function caveRoof(x: number, z: number): number {
  let y = caveFloor(x, z) + 0.6;
  while (y < 23 && hollow(x, y, z) + wall(x, y, z) * 0.9 < 0) y += 0.2;
  return y;
}
/** 바닥의 바위 [x, z, 반지름, 높이, 모양(stone.ts)]와, 천장에서 자라 바닥에 닿은 돌기둥(모양 -2) */
export const CAVE_ROCKS: Rock[] = [
  [9.1, 11.2, 2.25, 1.74, 0], [-9.45, 19.25, 1.8, 2.17, 4], [-11.55, 8.4, 1.35, 1.01, 2], [-25.38, -15.75, 3.15, 3.04, 5], [11.2, -36.75, 3.3, 2.46, 1], [-21.88, -40.95, 2.85, 2.32, 3],
  [6.3, -15.05, 1.8, 1.89, 4], [-6.3, -43.75, 2.25, 1.59, 2], [-35.7, -8.05, 2.1, 1.59, 0], [33.25, -29.05, 2.4, 2.46, 5], [52.5, -12.95, 2.7, 2.17, 1], [45.5, -29.75, 1.8, 1.3, 3],
  [37.45, -9.45, 1.65, 1.74, 4], [-60.2, -47.25, 3, 2.9, 5], [-43.75, -63, 2.7, 2.17, 3], [-39.55, -46.2, 1.5, 1.16, 2], [-18.55, -32.9, 1.42, 22.8, -2], [13.65, -21, 1.12, 20.9, -2],
  [-56, -58.45, 1.35, 19, -2], [50.05, -24.5, 0.9, 17.1, -2], [35.7, -65.8, 2.55, 2.17, 5], [13.3, -54.95, 1.95, 1.74, 0], [26.95, -51.8, 1.8, 1.45, 3], [18.2, -68.95, 2.25, 1.89, 1],
  [2.62, -23.45, 1.5, 1.16, 2], [-16.8, -12.25, 1.8, 1.59, 4], [-51.62, -38.5, 1.65, 1.3, 0], [-12.25, -35, 1.65, 1.16, 3], [29.4, -63, 1.05, 17.1, -2], [-29.75, -22.75, 1.2, 19, -2],
  [4.55, -41.3, 1.05, 19, -2],
];

/** 천장에서 내려온 돌고드름과 그 아래 돌순 [x, y, z, 굵기, 길이(음수면 아래로)] */
export function drips(): [number, number, number, number, number][] {
  const rnd = random(4021), out: [number, number, number, number, number][] = [];
  for (let i = 0; i < 2600 && out.length < 300; i++) {
    const x = THREE.MathUtils.lerp(BOUNDS.min.x, BOUNDS.max.x, rnd()), z = THREE.MathUtils.lerp(BOUNDS.min.z, 38, rnd());
    if ((Math.abs(x) < 4.5 && z > -8) || noise(x * 0.17 + 40, z * 0.17 + 11) < 0.5 || CRACKS.some(([a, b, r]) => Math.hypot(x - a - 6, z - b + 6.5) < r + 7)) continue; // 무리 지어 자란다. 빛이 드는 길은 비운다
    const low = caveFloor(x, z), top = caveRoof(x, z), open = top - low;
    if (hollow(x, low + 1, z) > -0.5 || open < 5) continue;
    const long = Math.min(open * 0.42, 1 + 4.4 * rnd() ** 1.6), wide = 0.14 + 0.13 * long * (0.7 + 0.6 * rnd());
    out.push([x, top + 0.35, z, wide, -long - 0.35]);
    if (rnd() < 0.3 && low + long * 0.7 < top - long - 1.2) out.push([x, low - 0.15, z, wide * 1.25, long * 0.62]);
  }
  return out;
}

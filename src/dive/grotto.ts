import * as THREE from 'three';
import { fbm, noise, random } from '../world/noise';
import { blend, ease, egg, lumps } from './carve';
import type { Rock } from './land';

/**
 * 해저동굴의 설계도. 방과 통로를 타원체로 이어 붙인 빈 곳이고, 모양은 늘 같다. 들어온 구멍은 +z 끝에 있다.
 * 첫째 큰 방은 선반 바위의 방(참고 사진 1), 그 뒤가 하트 모양 천장의 방(참고 사진 2)이고, 양옆에 작은 방 셋이 있다.
 */
interface Room { at: [number, number, number]; r: [number, number, number]; floor: number }
const ROOMS: Room[] = [
  { at: [0.9, 2.75, 38], r: [5.25, 4.5, 12.5], floor: -0.5 }, // 들어온 구멍
  { at: [2, 3, 4], r: [34, 19.5, 27], floor: -7 }, // 선반 바위의 방
  { at: [-4, 3, -24], r: [10.5, 9.5, 9.5], floor: -5 }, // 두 방을 잇는 문
  { at: [-7, 3, -48], r: [31, 18.5, 25], floor: -3 }, // 하트 천장의 방
  { at: [29, -0.5, -20], r: [12, 6.5, 8.5], floor: -5.4 },
  { at: [45, 1.5, -23], r: [15.5, 10.5, 15], floor: -4 }, // 진주조개의 방
  { at: [-36, -0.8, -15], r: [12, 7.5, 9.5], floor: -6.2 },
  { at: [-37, -0.5, -43], r: [10, 6.5, 8.5], floor: -5 },
  { at: [-53, -1.4, -30], r: [17.5, 12.5, 18.5], floor: -8 }, // 가장 깊은 방
  { at: [23, 0.2, -51], r: [10, 6, 8], floor: -3.8 },
  { at: [38, 2, -58], r: [16.5, 11, 13.5], floor: -4.4 }, // 산호의 방
  { at: [46, 0.4, -41], r: [8, 6.5, 11], floor: -4 }, // 두 방을 잇는 길
];
/** 동굴이 차지하는 넓이 */
export const BOUNDS = new THREE.Box3(new THREE.Vector3(-78, -14, -78), new THREE.Vector3(68, 24, 51));
/** 밖으로 나가는 구멍의 가운데 */
export const MOUTH = new THREE.Vector3(0.9, 2.9, 44.8);
/** 들어왔을 때 서는 곳과 바라보는 곳 */
export const ENTRY = { eye: new THREE.Vector3(1.2, 4.2, 28), look: new THREE.Vector3(0.4, 6.2, 2) };
/** 천장 구멍 [바닥에 빛이 닿는 x, z, 구멍의 반지름]. 첫째가 선반 바위의 방에 뚫린 큰 구멍이다 */
export const CRACKS: [number, number, number][] = [[1, 1, 9.5], [-17, -5, 3], [45, -20, 2.4], [-54, -29, 2.2], [37, -57, 2.6], [-36, -14, 1], [-24.5, -42, 3.4], [12.5, -43, 3.2]];
/** 하트 모양 천장 구멍: 가운데, 바깥으로 뚫린 쪽, 가로와 세로 방향 */
export const HEART = (() => {
  const at = new THREE.Vector3(-3.4, 13.6, -65), out = new THREE.Vector3(0.1, 0.72, -0.68).normalize(), side = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, 1, 0)).normalize();
  return { at, out, side, up: new THREE.Vector3().crossVectors(side, out) };
})();
/** 바깥 바다가 내다보이는 낮은 창 [x, y, 반너비, 반높이] */
export const WINDOW: [number, number, number, number] = [-5, 2.2, 9.5, 6.2];

/** 방의 벽과 천장까지의 거리. 안쪽이 음수 */
export function rooms(x: number, y: number, z: number): number {
  let d = 99;
  for (const { at, r } of ROOMS) d = blend(d, egg(x - at[0], y - at[1], z - at[2], r[0], r[1], r[2]), 3.8);
  return d;
}

// ── 선반 바위

/** 버섯처럼 넓은 선반 하나. 얇은 가장자리(lip) 아래로 오목하게 좁아져(drop) 기둥(trunk)이 되고 foot까지 내려간다 */
export interface Cap { x: number; y: number; z: number; r: number; trunk: number; lip: number; drop: number; foot: number }
const cap = (x: number, y: number, z: number, r: number, trunk = r * 0.3, lip = 0.42, drop = r * 0.5): Cap => ({ x, y, z, r, trunk, lip, drop, foot: bed(x, z) - 1 });
/** 두툼한 바위 턱 */
const ledge = (x: number, y: number, z: number, r: number): Cap => cap(x, y, z, r, r * 0.74, 0.7, r * 0.42);

/** 방마다 높이가 다르고 완만하게 이어지는 바닥. 모랫길은 넣지 않은 높이 */
export function bed(x: number, z: number): number {
  let sum = 0, all = 0;
  for (const { at, r, floor } of ROOMS) { const d = Math.hypot((x - at[0]) / r[0], (z - at[2]) / r[2]), w = 1 / (0.03 + d ** 5); sum += floor * w; all += w; }
  return sum / all + (fbm(x * 0.13 + 9, z * 0.13 + 3) - 0.5) * 1.9;
}
export const CAPS: Cap[] = [
  // 왼쪽 큰 탑
  cap(-12.5, 0.6, 8.5, 5.6, 2.2), cap(-16.5, 3.3, 3.5, 6.2, 2.4), cap(-12.4, 4.7, 4.2, 4.2, 1.6), cap(-10.6, 6.1, 1.6, 3.2, 1.2), cap(-15, 9.7, 2.4, 8.2, 2.5, 0.5, 4.6), cap(-13.2, 13.9, 1.2, 7, 2.3, 0.9, 2.2),
  // 오른쪽 큰 탑
  cap(16.5, 2.3, 4.5, 7.6, 2.3, 0.5, 4), cap(11.4, 0.2, 9.8, 2.7, 0.9), cap(14.4, 4.9, 1.2, 3.6, 1.3), cap(18.8, 7.2, 1.4, 6.6, 2, 0.45, 3.6), cap(15.4, 9.5, -0.6, 4.4, 1.5), cap(16.6, 12.4, -1.8, 5.6, 1.6), cap(17, 14.6, -2.4, 3, 1),
  // 뒤쪽 탑들
  cap(6.6, 1.4, -11.5, 4, 1.3), cap(9, 5, -13, 4.8, 1.5), cap(8, 8.6, -14, 3.6, 1.2), cap(9.4, 11.4, -14.4, 4.4, 1.3),
  cap(-14.5, 2.4, -12, 4.6, 1.6), cap(-17, 6.8, -13, 5, 1.7), cap(-15.4, 10.6, -14, 3.8, 1.3),
  cap(26, 5.6, -5, 5, 1.6), cap(24.4, 9.8, -7, 4, 1.4), cap(-26.5, 5.4, 6, 5.2, 1.8), cap(-25, 1.6, 12, 4, 1.4),
  // 길 옆의 낮은 섬
  cap(9.8, -2.8, 17, 4.6, 1.8), cap(16.6, -3.6, 15, 4.2, 1.6), cap(-7.8, -2.4, 17.6, 3.4, 1.3), cap(-16.4, -3.4, 16, 3.8, 1.5), cap(10.6, -3.4, -3, 3.6, 1.4), cap(23.4, -2.6, 9.4, 4.4, 1.6), cap(-7.4, -2.6, -4.6, 2.9, 1.1),
  // 하트 천장의 방: 양옆으로 층층이 올라가는 바위 턱
  ledge(-23.5, -0.4, -37, 5), ledge(-26.5, 2.8, -42, 5.4), ledge(-22.6, 1.2, -47.5, 3.8), ledge(-28, 6.2, -47, 4.6), ledge(-23.6, 4.4, -54.5, 4.4), ledge(-18.4, -0.8, -54, 3.6), ledge(-17.2, 1.4, -60.5, 3.8),
  ledge(9.6, -0.6, -37.6, 4.4), ledge(13.8, 2.2, -42, 5), ledge(17.4, 5.8, -45.5, 4.6), ledge(11, 0.6, -48.6, 3.8), ledge(14.6, 3.6, -53.6, 4.4), ledge(7.6, -0.9, -56, 3.2), ledge(8.8, 1.6, -61, 3.6),
  // 작은 방들
  cap(38, -0.4, -17, 4.2, 1.5), cap(52, 1.6, -28, 5, 1.7), cap(50.6, 5, -26.6, 3.4, 1.2), cap(39.6, 1.2, -31, 3.2, 1.1),
  ledge(-61, -3.4, -36, 4.6), ledge(-63.4, 0.2, -31, 4), cap(-47, -3.2, -38.6, 4.4, 1.6), cap(-46, 0.6, -21.4, 4.2, 1.5), cap(-58, 1.8, -20.6, 4.4, 1.5),
  cap(30.6, -1.2, -62, 4, 1.4), cap(45, 0.4, -63.4, 4.8, 1.7), cap(46.4, 4, -61.6, 3.4, 1.2), cap(34, 2, -66, 3.6, 1.3),
];

/** 아랫면의 윤곽 [가장자리 1에서 기둥 0까지, 윗면에서 내려온 깊이] */
const UNDER: [number, number][] = [[1, 0], [0.62, 0.12], [0.3, 0.38], [0.1, 0.7], [0, 1]];
export const underside = (c: Cap): [number, number][] => [[c.r, 0], ...UNDER.map(([k, d]): [number, number] => [c.trunk + (c.r - c.trunk) * k, -c.lip - c.drop * d])];
/** 선반까지의 거리. 바위 속이 음수. 겉의 울퉁불퉁함만큼 조금 크게 잡는다 */
const HULLS = CAPS.map((c) => { const line: [number, number][] = [[0, 0.1], ...underside(c).map(([r, y]): [number, number] => [r * 1.07, y])]; line[1][1] = 0.1; return { c, line: [...line, [c.trunk * 1.07, c.foot - c.y] as [number, number]] }; });
function shelf(px: number, py: number, pz: number): number {
  let best = 99;
  for (const { c, line } of HULLS) {
    const r = Math.hypot(px - c.x, pz - c.z), y = py - c.y, far = Math.max(r - c.r * 1.07, y);
    if (far > 3 || far > best) { best = Math.min(best, Math.max(far, 2.5)); continue; }
    let d = 1e9, wide = y > 0.1 ? 0 : line[line.length - 1][0];
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i], ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((r - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
      d = Math.min(d, Math.hypot(r - ax - ux * t, y - ay - uy * t));
      if (y <= ay && y > by) wide = ax + (ux * (y - ay)) / uy;
    }
    best = Math.min(best, y <= 0.1 && r < wide ? -d : d);
  }
  return best;
}

// ── 모랫길

/** 길의 가운데 [x, 높이, z] */
const WAY: [number, number, number][] = [[0.9, -0.1, 46], [0.9, 0, 37], [1.4, 0, 30], [-1.6, 0.1, 24], [-3.8, 0.1, 18.5], [-0.6, 0.3, 13], [4.2, 0.6, 8], [4.4, 0.7, 2.5], [0, 0.4, -2.5], [-3.6, 0, -8], [-2.6, -0.5, -14], [-3.6, -1, -20], [-5.6, -1.5, -27], [-5, -1.9, -33], [-7, -2.3, -39]];
export const PATH = new THREE.CatmullRomCurve3(WAY.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
export const STATIONS = 190;
/** 길의 자리마다 가운데 점과 오른쪽 방향, 양옆의 너비 */
export const TRACK = Array.from({ length: STATIONS + 1 }, (_, i) => {
  const t = i / STATIONS, p = PATH.getPointAt(t), d = PATH.getTangentAt(t), s = i * 0.42, k = Math.hypot(d.x, d.z), end = 1 - 0.75 * ease(t, 0.93, 1);
  const wide = (seed: number) => (1.9 + 2.3 * noise(s * 0.19 + seed, seed) + 0.9 * (noise(s * 0.62 + seed, 3) - 0.5) + 0.36 * (noise(s * 1.7, seed) - 0.5)) * end;
  return { p, x: -d.z / k, z: d.x / k, left: wide(11), right: wide(47) };
});
/** 길 가장자리까지의 거리(안쪽이 음수)와 길의 높이를 바둑판에 미리 적어 둔다 */
const GX = -14, GZ = -46, GW = 58, GH = 190, G = 0.5;
const edges = new Float32Array(GW * GH).fill(9), tops = new Float32Array(GW * GH);
for (let k = 0; k < GH; k++) for (let i = 0; i < GW; i++) {
  const x = GX + i * G, z = GZ + k * G;
  let near = 1e9;
  for (const s of TRACK) {
    const dx = x - s.p.x, dz = z - s.p.z, d = Math.hypot(dx, dz);
    if (d >= near) continue;
    near = d;
    edges[k * GW + i] = d - (dx * s.x + dz * s.z > 0 ? s.right : s.left);
    tops[k * GW + i] = s.p.y;
  }
}
const read = (map: Float32Array, x: number, z: number, out: number): number => {
  const u = (x - GX) / G, v = (z - GZ) / G, i = Math.floor(u), k = Math.floor(v);
  if (i < 0 || k < 0 || i >= GW - 1 || k >= GH - 1) return out;
  const a = u - i, b = v - k, n = k * GW + i;
  return (map[n] * (1 - a) + map[n + 1] * a) * (1 - b) + (map[n + GW] * (1 - a) + map[n + GW + 1] * a) * b;
};
export const pathEdge = (x: number, z: number): number => read(edges, x, z, 9);
/** 동굴에서 디딜 수 있는 높이: 바닥, 그 위로 솟은 모랫길 */
export function caveFloor(x: number, z: number): number {
  const low = bed(x, z);
  return pathEdge(x, z) < 0 ? Math.max(low, read(tops, x, z, low)) : low;
}
/** 길의 몸통까지의 거리. 비탈 아래로 파고들지 못하게 곧은 벽으로 본다 */
function bank(x: number, y: number, z: number): number {
  const e = pathEdge(x, z);
  if (e > 5) return e;
  const h = y - read(tops, x, z, -99);
  return e < 0 && h < 0 ? Math.max(e, h) : Math.hypot(Math.max(e, 0), Math.max(h, 0));
}

/** 하트 구멍 아래를 가로지르는 바위 다리까지의 거리 */
export function bridge(x: number, y: number, z: number): number {
  const u = (x + 5) / 24, high = 7.4 + 1.5 * (1 - u * u) + 0.5 * Math.sin(x * 0.55), deep = -61 - 1.6 * u * u, fat = 1.15 + 1.5 * u * u + 0.35 * Math.sin(x * 0.8 + 1);
  return (Math.hypot(y - high, (z - deep) * 0.5) - fat) * 0.8;
}

/** 헤엄칠 수 있는 빈 곳. 안쪽이 음수. 벽, 천장, 선반, 길, 다리를 모두 안다 */
export function hollow(x: number, y: number, z: number): number {
  const d = Math.max(rooms(x, y, z), -bank(x, y, z), -shelf(x, y, z));
  return z < -50 ? Math.max(d, -bridge(x, y, z)) : d;
}
/** 바위의 겉: 층층이 진 결, 깊게 팬 골, 울퉁불퉁함을 더한다. 골은 바깥으로만 판다 */
export const wall = (x: number, y: number, z: number): number => {
  const big = lumps(x * 0.2, y * 0.26, z * 0.2), small = lumps(x * 0.7, y, z * 0.7), step = y * 0.42 + 2.4 * noise(x * 0.07 + 3, z * 0.07), layer = step - Math.floor(step);
  const cleft = 1 - Math.abs(2 * lumps(x * 0.13 + 40, y * 0.07, z * 0.13 + 9) - 1) * 5.5;
  return 2.6 * (big - 0.5) + 0.8 * (small - 0.5) - 1.15 * layer * layer - 2.4 * Math.max(0, cleft) + 0.3;
};

/** 벽과 천장에서 room만큼 떨어지게 안쪽으로 민다 */
export function confine(p: THREE.Vector3, room: number): void {
  for (let i = 0; i < 4; i++) {
    const d = hollow(p.x, p.y, p.z) + room;
    if (d <= 0) return;
    const e = 0.1, gx = hollow(p.x + e, p.y, p.z) - hollow(p.x - e, p.y, p.z), gy = hollow(p.x, p.y + e, p.z) - hollow(p.x, p.y - e, p.z), gz = hollow(p.x, p.y, p.z + e) - hollow(p.x, p.y, p.z - e), k = Math.min(d, 1.5) / Math.max(Math.hypot(gx, gy, gz), 1e-4);
    p.x -= gx * k; p.y -= gy * k; p.z -= gz * k;
  }
}
/** 바닥에서 lift만큼 뜬, 벽에서 room, 눈에서 near 넘게 떨어진 far 안의 빈 자리를 찾는다. 없으면 false. 들어온 구멍의 통로에는 놓지 않고, 길 위를 조금 더 좋아한다 */
export function roomFor(out: THREE.Vector3, eye: THREE.Vector3, near: number, far: number, lift: number, room: number, rnd: () => number): boolean {
  for (let i = 0; i < 260; i++) {
    const way = i < 200 && rnd() < 0.1 ? TRACK[Math.floor(rnd() * STATIONS)] : null, side = rnd() * 2 - 1;
    const x = way ? way.p.x + way.x * side * 3 : THREE.MathUtils.lerp(BOUNDS.min.x, BOUNDS.max.x, rnd()), z = way ? way.p.z + way.z * side * 3 : THREE.MathUtils.lerp(BOUNDS.min.z, 23, rnd()), d = Math.hypot(x - eye.x, z - eye.z), y = caveFloor(x, z);
    if (z > 23 || d < near || d > far || (lift < 0.5 && Math.abs(pathEdge(x, z)) < 0.7) || rooms(x, y + lift, z) > -room || shelf(x, y + lift, z) < room) continue;
    if (!CAVE_ROCKS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r * 1.2 + 0.3)) { out.set(x, y, z); return true; }
  }
  return false;
}

/** 천장의 높이 */
export function caveRoof(x: number, z: number): number {
  let y = bed(x, z) + 0.6;
  while (y < 23 && rooms(x, y, z) + wall(x, y, z) * 0.9 < 0) y += 0.2;
  return y;
}
/** 바닥의 바위 [x, z, 반지름, 높이, 모양(stone.ts)]와, 천장에서 자라 바닥에 닿은 돌기둥(모양 -2) */
export const CAVE_ROCKS: Rock[] = [
  [7, 22.5, 2.2, 3, 4], [-20, 9.5, 2.4, 2.4, 0], [22.5, 14.5, 2.2, 2, 2], [-7.5, 10, 1.7, 2.2, 3], [2, -7.4, 2, 2.6, 5], [20, -10.4, 2.4, 2.4, 1], [-22, -6.5, 2.2, 2.6, 4], [28.5, 4, 2, 2, 3],
  [-14.5, -34.5, 2.2, 2.2, 5], [1.6, -36, 1.7, 1.6, 0], [-13.6, -46, 1.5, 1.2, 2], [3.4, -51, 1.6, 1.4, 3], [-11.4, -64.4, 2.4, 2.4, 1], [2, -65, 2.2, 2.6, 4], [19.4, -36.6, 2.4, 3, 5],
  [33, -24.4, 2, 1.8, 0], [46.5, -14, 2.2, 2, 4], [55, -18.6, 2, 2, 1], [44, -33.4, 1.7, 1.5, 2], [47.6, -20.6, 0.9, 19, -2],
  [-52, -19, 2.2, 2.2, 5], [-63.6, -24.4, 2.2, 2, 1], [-56.4, -41.4, 2.3, 2.3, 4], [-49.6, -31.4, 1.2, 19, -2], [-34.6, -18.4, 1.6, 1.5, 2], [-36.4, -41, 1.5, 1.4, 0],
  [40.4, -52.6, 1.8, 1.7, 3], [30.6, -54.6, 1.9, 1.8, 1], [40.8, -66.4, 1, 18, -2], [24, -51.6, 1.4, 1.2, 0],
];

/** 천장에서 내려온 돌고드름과 그 아래 돌순 [x, y, z, 굵기, 길이(음수면 아래로)] */
export function drips(): [number, number, number, number, number][] {
  const rnd = random(4021), out: [number, number, number, number, number][] = [];
  for (let i = 0; i < 3200 && out.length < 230; i++) {
    const x = THREE.MathUtils.lerp(BOUNDS.min.x, BOUNDS.max.x, rnd()), z = THREE.MathUtils.lerp(BOUNDS.min.z, 38, rnd());
    if ((Math.abs(x) < 4.5 && z > 22) || noise(x * 0.17 + 40, z * 0.17 + 11) < 0.5 || CRACKS.some(([a, b, r]) => Math.hypot(x - a - 8, z - b + 9) < r + 6) || CAPS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.6) || pathEdge(x, z) < 1 || Math.hypot(x + 4, z + 60) < 15) continue; // 무리 지어 자란다. 빛이 드는 길은 비운다
    const low = bed(x, z), top = caveRoof(x, z), tall = top - low;
    if (rooms(x, low + 1, z) > -0.5 || tall < 5) continue;
    const long = Math.min(tall * 0.42, 1 + 4.4 * rnd() ** 1.6), wide = 0.14 + 0.13 * long * (0.7 + 0.6 * rnd());
    out.push([x, top + 0.35, z, wide, -long - 0.35]);
    if (rnd() < 0.3 && low + long * 0.7 < top - long - 1.2) out.push([x, low - 0.15, z, wide * 1.25, long * 0.62]);
  }
  return out;
}

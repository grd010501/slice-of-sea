import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { place } from '../props/kit';
import { random } from '../world/noise';
import { Builder, type P3, cushion, grid, paint, pillow, turned } from './builder';
import { coconut, fronds, tree } from './plants';

/**
 * 리조트 로비. 1 = 1m, 바닥 y=0, 들어오는 사람은 +z에서 -z를 본다.
 * 가운데 프론트 데스크, 뒤에 골진 나무 벽과 곡선 차양, 오른쪽 벽돌 벽과 붙박이 의자, 왼쪽 통유리와 휴식 자리.
 */
export const ROOM = { left: -6.2, right: 4.7, back: -7, front: 8, high: 3.5 };
/** 데스크는 이 점을 중심으로 한 활 모양이다 */
export const DESK = { x: 0.2, z: -3.2, out: 3.2, in: 2.5, half: 0.665, high: 1.04 };
/** 매니저가 설 자리(발의 가운데). 데스크 바로 뒤이고 앞(+z)을 본다. 비워 둔다 */
export const STAFF = new THREE.Vector3(DESK.x, 0, -1.4);

const PLASTER = 0xc6bbab, WARM: P3 = [1, 0.7, 0.43], LAMP: P3 = [1, 0.8, 0.59], BRONZE = 0x2a231d;
const times = (c: P3, k: number): P3 => [c[0] * k, c[1] * k, c[2] * k];
const arc = (r: number, a: number, y: number, cx = DESK.x, cz = DESK.z): P3 => [cx + r * Math.sin(a), y, cz + r * Math.cos(a)];
const lerp = THREE.MathUtils.lerp;

export function buildPlan(): Builder {
  const b = new Builder();
  shell(b);
  desk(b);
  bench(b);
  lounge(b);
  corner(b);
  outdoors(b);
  b.pack();
  return b;
}

/** 길을 따라 숨긴 띠 조명 */
function strip(b: Builder, pts: P3[], dir: P3 | ((i: number) => P3), power: number, color: P3 = WARM): void {
  for (let i = 0; i < pts.length - 1; i++) b.lights.push({ kind: 'strip', a: pts[i], b: pts[i + 1], dir: typeof dir === 'function' ? dir(i) : dir, color: times(color, power) });
}
function line(b: Builder, pts: P3[], r: number, power: number): void {
  b.glow(0xffc27a, power, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pts.length * 3, r, 5));
}

function shell(b: Builder): void {
  const { left: L, right: R, back: B, front: F, high: H } = ROOM, W = R - L, D = F - B;
  b.flat('stone', 0x8c847a, [L, 0, B], [W, 0, 0], [0, 0, D], [0, 1, 0], { px: 44 });
  b.flat('slat', 0xa27a55, [L, H, B], [W, 0, 0], [0, 0, D], [0, -1, 0], { px: 20 });
  // 보이지 않는 뒤편을 막아 바깥빛이 새지 않게 한다
  for (const f of [-1, 1]) b.flat('plaster', PLASTER, [-2.3, 0, B + 0.01 * f], [R + 2.3, 0, 0], [0, H, 0], [0, 0, f], { px: 2 });
  // 들어온 쪽 벽. 화면에는 거의 보이지 않지만 빛을 되돌려 준다
  b.flat('plaster', PLASTER, [L, 0, F], [W, 0, 0], [0, H, 0], [0, 0, -1], { px: 8 });

  // 오른쪽 벽돌 벽. 천장 틈에 숨긴 조명이 벽을 훑어 내린다
  const wall = b.flat('plaster', 0x8d7b69, [R, 0, B], [0, 0, D], [0, H, 0], [-1, 0, 0], { px: 26, bake: 0x985c3f });
  b.onto(wall, 'brick', bricks(R, -2.9, F, H), null, (p) => [(p.z - B) / D, p.y / H]);
  strip(b, [[R - 0.13, H - 0.05, -2.8], [R - 0.13, H - 0.05, 1], [R - 0.13, H - 0.05, 5], [R - 0.13, H - 0.05, F]], [0.25, -1, 0], 2.3);
  b.box('plaster', PLASTER, [R - 0.24, H - 0.14, -2.9], [R - 0.2, H, F], 'zZY', 14, true);
  line(b, [[R - 0.13, H - 0.025, -2.85], [R - 0.13, H - 0.025, F]], 0.012, 3);

  // 데스크 뒤 벽: 골진 나무. 위에서 조명이 흘러내린다
  const x0 = -2.3, z = -2.9, w0 = -1.85, w1 = 2.55, top = 3.0;
  b.flat('plaster', PLASTER, [x0, 0, z], [w0 - x0, 0, 0], [0, H, 0], [0, 0, 1], { px: 26 });
  b.flat('plaster', PLASTER, [w1, 0, z], [R - w1, 0, 0], [0, H, 0], [0, 0, 1], { px: 26 });
  b.flat('plaster', PLASTER, [w0, top, z], [w1 - w0, 0, 0], [0, H - top, 0], [0, 0, 1], { px: 14 });
  const back = b.flat('oak', 0x5a3a22, [w0, 0, z - 0.05], [w1 - w0, 0, 0], [0, top, 0], [0, 0, 1], { px: 30, bake: 0xa06a3e });
  for (const [x, f] of [[w0, 1], [w1, -1]]) b.flat('plaster', PLASTER, [x, 0, z - 0.05], [0, 0, 0.05], [0, top, 0], [f, 0, 0], { px: 14 });
  const rnd = random(3), n = 88, step = (w1 - w0) / n, flutes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const x = w0 + step * (i + 0.5), g = grid(6, 1, (u, v) => { const a = (u - 0.5) * Math.PI; return [x + Math.sin(a) * step * 0.47, v * top, z - 0.045 + Math.cos(a) * 0.03]; }, { face: [0, 0, 1] }), uv = g.attributes.uv, off = rnd() * 9;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, g.attributes.position.getY(k) + off, (k % 7) * 0.012 + off * 3.7);
    flutes.push(paint(g, new THREE.Color(0xa17350).multiplyScalar(0.84 + rnd() * 0.3)));
  }
  b.onto(back, 'oak', mergeGeometries(flutes), null, (p) => [(p.x - w0) / (w1 - w0), p.y / top]);
  strip(b, [[w0 + 0.05, top - 0.03, z + 0.13], [0.35, top - 0.03, z + 0.13], [w1 - 0.05, top - 0.03, z + 0.13]], [0, -1, -0.45], 2.1);
  b.box('plaster', PLASTER, [w0, top - 0.12, z + 0.19], [w1, top + 0.01, z + 0.22], 'yYxX', 14, true);
  line(b, [[w0 + 0.05, top - 0.012, z + 0.13], [w1 - 0.05, top - 0.012, z + 0.13]], 0.012, 3);

  // 데스크 뒤 벽이 끝나는 옆면과, 안쪽 자리로 이어지는 벽
  b.flat('plaster', PLASTER, [x0, 0, B], [0, 0, z - B], [0, H, 0], [-1, 0, 0], { px: 24 });

  // 데스크 위 차양: 반 타원. 가장자리에 숨긴 띠 조명이 나무 천장을 비춘다
  const cx = 0.2, a = 2.95, c = 3.45, low = 3.0, rim = 3.3, at = (t: number, k: number, y: number): P3 => { const q = (t - 0.5) * Math.PI; return [cx + a * k * Math.sin(q), y, z + c * k * Math.cos(q)]; };
  b.patch('plaster', PLASTER, (u, v) => at(u, 1, lerp(low, rim, v)), { w: 9.6, h: rim - low, nu: 56, face: [0, 0, 1], px: 26 });
  b.patch('plaster', PLASTER, (u, v) => at(u, 0.02 + 0.98 * v, low), { w: 6, h: 3.4, nu: 56, nv: 8, face: [0, -1, 0], px: 26 });
  b.patch('plaster', PLASTER, (u, v) => at(u, 0.02 + 0.98 * v, rim), { w: 6, h: 3.4, nu: 40, nv: 1, face: [0, 1, 0], px: 12 });
  const cove = Array.from({ length: 23 }, (_, i) => at(0.01 + (0.98 * i) / 22, 0.95, rim + 0.02));
  strip(b, cove, (i) => { const q = ((i + 0.5) / 22 - 0.5) * Math.PI; return [Math.sin(q) * 0.55, 0.9, Math.cos(q) * 0.55]; }, 1.5);
  line(b, cove, 0.01, 3.4);

  // 매입등
  const down = (x: number, zz: number, y: number, power: number, outer = 0.6) => {
    b.lights.push({ kind: 'spot', at: [x, y - 0.03, zz], dir: [0, -1, 0], inner: 0.2, outer, size: 0.035, color: times(LAMP, power) });
    b.solid('metal', BRONZE, turned([[0.036, 0.012], [0.036, 0], [0.052, -0.004], [0.054, 0.002]], 24), place([x, y, zz]));
    b.glow(0xffdcae, 5, new THREE.CircleGeometry(0.036, 20), place([x, y - 0.002, zz], [Math.PI / 2, 0, 0]));
  };
  for (const [x, zz] of [[-3.7, -0.2], [-1.6, 2.2], [0.6, 2.4], [2.9, 2.6], [-4.7, 2.6], [-1.5, 4.8], [1.2, 5], [-4.2, -4.9], [-5.3, -2.2], [-1.2, 7], [3.1, 4.6], [3.35, 1.05]]) down(x, zz, H, 8.5);
  for (const [x, zz] of [[-1.35, -0.75], [-0.35, -0.28], [0.75, -0.28], [1.75, -0.75]]) down(x, zz, low, 3.4, 0.5);
  down(0.2, -0.55, low, 6.5, 0.62); // 매니저가 설 자리를 앞에서 비춘다

  // 왼쪽과 안쪽의 통유리 창틀
  const bar = (p: P3, q: P3) => b.solid('metal', BRONZE, new THREE.BoxGeometry(q[0] - p[0], q[1] - p[1], q[2] - p[2]), place([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]));
  for (const zz of [-7, -5.3, -3.6, -1.9, -0.2, 1.5, 3.2]) bar([L - 0.09, 0, zz - 0.025], [L, H, zz + 0.025]);
  for (const x of [-6.17, -4.9, -3.6, -2.33]) bar([x - 0.025, 0, B - 0.09], [x + 0.025, H, B]);
  bar([L - 0.09, 0, B], [L, 0.05, 3.2]); bar([L - 0.09, H - 0.07, B], [L, H, 3.2]); bar([L, 0, B - 0.09], [-2.3, 0.05, B]); bar([L, H - 0.07, B - 0.09], [-2.3, H, B]);

  // 왼쪽 앞의 짙은 나무 벽과 벽등
  b.box('walnut', 0x5f4531, [L - 0.1, 0, 3.2], [L + 0.12, H, F], 'ZyY', 24);
  b.box('metal', BRONZE, [L + 0.12, 1.72, 4.36], [L + 0.15, 2, 4.44], 'x', 40);
  b.glow(0xffc88c, 1.8, new RoundedBoxGeometry(0.09, 0.3, 0.1, 2, 0.02), place([L + 0.21, 1.86, 4.4]));
  b.lights.push({ kind: 'ball', at: [L + 0.26, 1.86, 4.4], size: 0.08, color: times(WARM, 0.55) });
}

/** 어긋나게 쌓은 벽돌. 하나하나 색과 튀어나온 정도가 다르다 */
function bricks(x: number, z0: number, z1: number, high: number): THREE.BufferGeometry {
  const rnd = random(12), w = 0.232, h = 0.068, gap = 0.012, out: THREE.BufferGeometry[] = [], tones = [0xa0603f, 0xad6c49, 0x8d5236, 0xb87c57, 0x96583c, 0x84503a];
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], index: number[] = [], c = new THREE.Color();
  for (let r = 0; r < Math.floor(high / (h + gap)); r++) for (let i = -1; i < (z1 - z0) / (w + gap); i++) {
    const a = Math.max(z0, z0 + (i + (r % 2) * 0.5) * (w + gap)), e = Math.min(z1, z0 + (i + (r % 2) * 0.5) * (w + gap) + w), y = r * (h + gap) + gap / 2 + (rnd() - 0.5) * 0.003;
    if (e - a < 0.03) continue;
    const d = 0.012 + rnd() * 0.009, tilt = (rnd() - 0.5) * 0.006, s = 0.006, off = rnd() * 30;
    c.set(tones[Math.floor(rnd() * tones.length)]).multiplyScalar(0.88 + rnd() * 0.26);
    const rim = (inset: number, depth: number, n: number[]) => { [[a + inset, y + inset], [e - inset, y + inset], [e - inset, y + h - inset], [a + inset, y + h - inset]].forEach(([zz, yy], k) => { pos.push(x - depth - (k === 1 || k === 2 ? tilt : 0), yy, zz); const m = new THREE.Vector3(-1, n[k * 2 + 1], n[k * 2]).normalize(); nor.push(m.x, m.y, m.z); c.toArray(col, col.length); uv.push(zz + off, yy + off); }); };
    const k = pos.length / 3; // 앞면은 평평하고 모서리만 둥글다
    rim(s, d, [0, 0, 0, 0, 0, 0, 0, 0]); rim(s, d, [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]); rim(0, -0.002, [-2, -2, 2, -2, 2, 2, -2, 2]);
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    for (let q = 0; q < 4; q++) { const p = k + 4 + q, t = k + 4 + ((q + 1) % 4); index.push(p, p + 4, t + 4, p, t + 4, t); }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  g.setIndex(index);
  out.push(g);
  return mergeGeometries(out);
}

function desk(b: Builder): void {
  const { out, half, high } = DESK, T = 0xa8967e, TOP = 0xb8a78f, A = (u: number) => (u * 2 - 1) * half, len = out * half * 2, side = (s: number): P3 => [Math.cos(half) * s, 0, -Math.sin(half)];
  // 앞판. 아래를 들여 띠 조명을 숨겨 데스크가 떠 보인다
  b.patch('travertine', T, (u, v) => arc(out, A(u), lerp(0.11, high - 0.05, v)), { w: len, h: high - 0.16, nu: 48, face: [0, 0, 1], px: 56 });
  b.patch('travertine', T, (u, v) => arc(lerp(out - 0.16, out, v), A(u), 0.11), { w: len, h: 0.16, nu: 48, face: [0, -1, 0], px: 30 });
  b.patch('metal', BRONZE, (u, v) => arc(out - 0.16, A(u), v * 0.11), { w: len, h: 0.11, nu: 48, face: [0, 0, 1], px: 30 });
  const foot = Array.from({ length: 13 }, (_, i) => arc(out - 0.05, A(i / 12), 0.1));
  strip(b, foot, (i) => { const a = A((i + 0.5) / 12); return [Math.sin(a) * 0.7, -0.8, Math.cos(a) * 0.7]; }, 1.5);
  line(b, foot, 0.009, 3);
  // 상판
  const over = 0.035, a2 = half + 0.012, A2 = (u: number) => (u * 2 - 1) * a2;
  b.patch('travertine', TOP, (u, v) => arc(lerp(2.62, out + over, v), A2(u), high), { w: len, h: 0.62, nu: 48, nv: 1, face: [0, 1, 0], px: 56 });
  b.patch('travertine', TOP, (u, v) => arc(out + over, A2(u), lerp(high - 0.05, high, v)), { w: len, h: 0.05, nu: 48, face: [0, 0, 1], px: 56 });
  b.patch('travertine', TOP, (u, v) => arc(lerp(out, out + over, v), A2(u), high - 0.05), { w: len, h: 0.035, nu: 48, face: [0, -1, 0], px: 40 });
  b.patch('travertine', TOP, (u, v) => arc(2.62, A2(u), lerp(high - 0.3, high, v)), { w: len, h: 0.3, nu: 40, face: [0, 0, -1], px: 30 });
  // 안쪽의 낮은 작업대
  b.patch('walnut', 0x6f4a2f, (u, v) => arc(lerp(2.12, 2.62, v), A(u), 0.76), { w: 3, h: 0.5, nu: 40, face: [0, 1, 0], px: 30 });
  b.patch('walnut', 0x6f4a2f, (u, v) => arc(2.12, A(u), lerp(0, 0.76, v)), { w: 2.8, h: 0.76, nu: 40, face: [0, 0, -1], px: 14 });
  for (const s of [-1, 1]) {
    const e = s * half, p = (r: number, y: number) => arc(r, e, y);
    b.patch('travertine', T, (u, v) => p(lerp(2.62, out, u), lerp(0.11, high - 0.05, v)), { w: 0.58, h: 0.88, face: side(s), px: 40 });
    b.patch('walnut', 0x6f4a2f, (u, v) => p(lerp(2.12, 2.62, u), lerp(0, 0.76, v)), { w: 0.5, h: 0.76, face: side(s), px: 24 });
    b.patch('metal', BRONZE, (u, v) => p(lerp(2.62, out - 0.16, u), v * 0.11), { w: 0.42, h: 0.11, face: side(s), px: 24 });
    b.patch('travertine', TOP, (u, v) => arc(lerp(2.62, out + over, u), s * a2, lerp(high - 0.05, high, v)), { w: 0.62, h: 0.05, face: side(s), px: 40 });
  }
  // 상판 위: 버섯 등 둘, 가지를 꽂은 항아리, 호출 종, 안내 책자. 매니저 앞은 비워 둔다
  for (const a of [-0.52, 0.36]) {
    const p = arc(2.95, a, high);
    b.solid('glaze', 0xe9dfce, turned([[0, 0], [0.055, 0], [0.058, 0.012], [0.024, 0.03], [0.021, 0.15], [0, 0.15]], 32, 0.008), place(p));
    b.glow(0, 1, shaded(turned([[0, 0.135], [0.09, 0.13], [0.112, 0.15], [0.104, 0.2], [0.066, 0.243], [0, 0.256]], 40, 0.03), 0.13, 0.256, [1.3, 0.86, 0.47], [0.5, 0.33, 0.19]), place(p));
    b.lights.push({ kind: 'ball', at: [p[0], high + 0.17, p[2]], size: 0.09, color: times(LAMP, 0.34) });
  }
  const pot = arc(2.93, 0.54, high);
  b.solid('clay', 0x8d7f6d, turned([[0, 0], [0.06, 0], [0.105, 0.07], [0.1, 0.15], [0.05, 0.2], [0.055, 0.215], [0.04, 0.215], [0.035, 0.19], [0, 0.17]], 40, 0.02), place(pot));
  tree(b, [pot[0], high + 0.17, pot[2]], { height: 0.52, spread: 0.24, stems: 4, leaf: [0.075, 0.03], dense: 42, dark: 0x3d5424, light: 0x86973f, bare: 0.35 }, 41);
  const bell = arc(3, -0.3, high);
  b.solid('metal', 0xb08a4c, turned([[0, 0], [0.046, 0], [0.046, 0.006], [0.04, 0.01], [0.037, 0.028], [0.02, 0.042], [0.005, 0.046], [0.006, 0.056], [0, 0.058]], 32, 0.005), place(bell));
  const stand = arc(2.98, -0.41, high);
  b.solid('walnut', 0x5f3f29, new RoundedBoxGeometry(0.17, 0.02, 0.1, 2, 0.006), place([stand[0], high + 0.01, stand[2]], [0, -0.41, 0]));
  b.solid('plaster', 0xe8dfcf, new RoundedBoxGeometry(0.15, 0.2, 0.012, 2, 0.003), place([stand[0], high + 0.115, stand[2]], [-0.28, -0.41, 0]));
  // 안쪽 작업대 위의 얇은 화면(뒷면이 보인다)
  const seat = arc(2.42, 0.36, 0.76);
  b.solid('metal', 0x3a332d, new RoundedBoxGeometry(0.42, 0.26, 0.014, 2, 0.005), place([seat[0], 0.94, seat[2]], [0.12, 0.36, 0]));
  b.solid('metal', 0x3a332d, turned([[0, 0], [0.08, 0], [0.08, 0.01], [0.012, 0.014], [0.012, 0.12], [0, 0.12]], 24), place(seat));

  // 오른쪽 벽의 둥근 돌 조각
  b.solid('travertine', 0xb7a184, turned([[0, 0.05], [0.09, 0.05], [0.13, 0.075], [0.2, 0.05], [0.26, 0.07], [0.33, 0.045], [0.4, 0.066], [0.46, 0.05], [0.47, 0], [0, 0]].reverse() as [number, number][], 72, 0.02), place([3.35, 1.95, -2.9], [Math.PI / 2, 0, 0]));

  // 차양에서 내려온 호박빛 유리등
  const hang = arc(2.9, -0.62, 0);
  b.solid('metal', BRONZE, new THREE.CylinderGeometry(0.006, 0.006, 0.98, 8), place([hang[0], 2.51, hang[2]]));
  b.solid('metal', 0x8a6a3c, turned([[0, 0], [0.045, 0], [0.045, 0.07], [0.012, 0.1], [0, 0.1]], 28, 0.008), place([hang[0], 1.98, hang[2]]));
  b.glow(0, 1, shaded(turned([[0, -0.24], [0.034, -0.238], [0.04, -0.22], [0.04, 0]], 28, 0.01), -0.24, 0, [2.6, 1.35, 0.5], [0.9, 0.4, 0.13]), place([hang[0], 1.985, hang[2]]));
  b.lights.push({ kind: 'ball', at: [hang[0], 1.85, hang[2]], size: 0.06, color: times(WARM, 0.42) });
}

/** 벽돌 벽을 따라 휘는 붙박이 의자와 화단 */
function bench(b: Builder): void {
  const R = ROOM.right - 0.02, curve = new THREE.CatmullRomCurve3([[2.72, 1.12], [2.98, 2.1], [3.02, 3.2], [2.8, 4.4], [2.35, 5.6], [1.9, 6.6]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const cream = 0xcfc4b3;
  const path = (t: number): [number, number, number, number] => { const p = curve.getPointAt(Math.min(1, Math.max(0, t))), d = curve.getTangentAt(Math.min(1, Math.max(0, t))); return [p.x, p.z, d.z, -d.x]; };
  const along = (t: number, side: number, y: number): P3 => { const [x, z, nx, nz] = path(t); return [x + nx * side, y, z + nz * side]; }, len = curve.getLength();
  b.patch('plaster', PLASTER, (u, v) => along(u, 0.02, lerp(0.09, 0.37, v)), { w: len, h: 0.28, nu: 30, face: [-1, 0, 0], px: 34 });
  b.patch('plaster', PLASTER, (u, v) => along(u, lerp(0.02, 0.16, v), 0.09), { w: len, h: 0.14, nu: 30, face: [0, -1, 0], px: 24 });
  b.patch('metal', BRONZE, (u, v) => along(u, 0.16, v * 0.09), { w: len, h: 0.09, nu: 30, face: [-1, 0, 0], px: 24 });
  b.patch('plaster', PLASTER, (u, v) => along(u, lerp(0.02, 0.9, v), 0.37), { w: len, h: 0.88, nu: 30, face: [0, 1, 0], px: 14 });
  const foot = Array.from({ length: 13 }, (_, i) => along(i / 12, 0.08, 0.08));
  strip(b, foot, [-0.7, -0.8, 0], 1.2);
  line(b, foot, 0.008, 2.6);
  // 방석 셋, 등받이 셋
  const cut = [0.004, 0.27, 0.55, 0.84];
  for (let i = 0; i < 3; i++) {
    const part = (t: number) => path(lerp(cut[i] + 0.0015, cut[i + 1] - 0.0015, t)), l = len * (cut[i + 1] - cut[i]);
    b.solid('fabric', cream, cushion(part, { a: 0.02, b: 0.72, lo: 0.37, hi: 0.53, r: 0.055, length: l, puff: 0.018 }));
    b.solid('fabric', cream, cushion(part, { a: 0.62, b: 0.84, lo: 0.5, hi: 0.93, r: 0.075, length: l, puff: 0.004, lean: 0.12 }));
  }
  for (const [t, s, turn, size] of [[0.1, 0.52, 0.35, 0.46], [0.36, 0.5, 0.1, 0.44], [0.47, 0.52, -0.25, 0.42]] as const) {
    const [x, z, nx, nz] = path(t), face = Math.atan2(-nx, -nz);
    b.solid('fabric', 0xb39d80, pillow(size, size * 0.9, 0.17), place([x + nx * s, 0.71, z + nz * s], [-0.3, face + turn, 0.06]));
  }
  // 등받이 뒤 턱과 화단
  b.patch('plaster', PLASTER, (u, v) => { const p = along(u, 0.98, 0.86); return [lerp(p[0], R, v), 0.86, p[2]]; }, { w: len, h: 1, nu: 30, face: [0, 1, 0], px: 20 });
  b.patch('plaster', PLASTER, (u, v) => along(u, 0.98, lerp(0.37, 0.86, v)), { w: len, h: 0.5, nu: 30, face: [-1, 0, 0], px: 14 });
  const cx = R, cz = 1.12, r = R - 2.72, at = (u: number, k: number, y: number): P3 => { const a = Math.PI + (u * Math.PI) / 2; return [cx + Math.cos(a) * r * k, y, cz + Math.sin(a) * r * k]; };
  b.patch('plaster', PLASTER, (u, v) => at(u, 1, v * 0.8), { w: 3.1, h: 0.8, nu: 30, face: [-1, 0, -0.5], px: 40 });
  b.patch('plaster', PLASTER, (u, v) => at(u, 1 - 0.045 * v, 0.8), { w: 3.1, h: 0.09, nu: 30, face: [0, 1, 0], px: 40 });
  b.patch('plaster', PLASTER, (u, v) => at(u, 0.955, lerp(0.7, 0.8, v)), { w: 3, h: 0.1, nu: 30, face: [1, 0, 0.5], px: 24 });
  b.flat('plaster', PLASTER, [2.72, 0, cz], [R - 2.72, 0, 0], [0, 0.8, 0], [0, 0, 1], { px: 24 });
  b.patch('soil', 0x3a2c20, (u, v) => at(u, 0.02 + 0.935 * v, 0.72), { w: 2.6, h: 1.8, nu: 20, nv: 4, face: [0, 1, 0], px: 20 });
  tree(b, [3.85, 0.7, 0.35], { height: 2.15, spread: 0.72, stems: 6, leaf: [0.14, 0.044], dense: 26, dark: 0x2f4a1c, light: 0x8a9a35, bare: 0.12 }, 7);
  tree(b, [3.25, 0.7, 0.72], { height: 0.85, spread: 0.42, stems: 7, leaf: [0.12, 0.05], dense: 26, dark: 0x263f1a, light: 0x5f7a2c, bare: 0.02 }, 8);
  fronds(b, [3.2, 0.72, 0.2], { height: 0.12, fronds: 15, length: 0.62, pairs: 15, leaf: [0.15, 0.028], dark: 0x34521f, light: 0x7f9a3c }, 9);
  fronds(b, [3.9, 0.72, -0.35], { height: 0.12, fronds: 14, length: 0.62, pairs: 15, leaf: [0.15, 0.028], dark: 0x34521f, light: 0x6f8a35 }, 10);
  for (const [i, t] of [0.12, 0.3, 0.46].entries()) { const [x, z, nx, nz] = path(t); fronds(b, [Math.min(R - 0.35, x + nx * 1.25), 0.86, z + nz * 1.25], { height: 0.08, fronds: 13, length: 0.46, pairs: 13, leaf: [0.12, 0.024], dark: 0x2f4d1d, light: 0x75903a }, 60 + i); }
}

/** 왼쪽 창가의 휴식 자리 */
function lounge(b: Builder): void {
  const cx = -3.75, cz = -0.15, C = 0xcfc4b4, around = (from: number, to: number, r: number) => (t: number): [number, number, number, number] => { const a = lerp(from, to, t); return [cx + Math.sin(a) * r, cz + Math.cos(a) * r, Math.sin(a), Math.cos(a)]; }, deg = Math.PI / 180;
  b.patch('rug', 0x857a6d, (u, v) => [cx + Math.sin(u * Math.PI * 2) * 1.95 * (0.002 + v * 0.998), 0.014, cz + Math.cos(u * Math.PI * 2) * 1.95 * (0.002 + v * 0.998)], { w: 9, h: 1.95, nu: 64, nv: 6, face: [0, 1, 0], px: 34 });
  b.patch('rug', 0x74695d, (u, v) => [cx + Math.sin(u * Math.PI * 2) * 1.95, 0.014 * v, cz + Math.cos(u * Math.PI * 2) * 1.95], { w: 12, h: 0.014, nu: 64, face: [0, 0, 1], px: 8 });
  // 활처럼 휜 긴 의자
  for (const [a, e] of [[166, 212], [212, 258], [258, 292]]) {
    const p = around((a + 0.25) * deg, (e - 0.25) * deg, 1.72), l = 1.72 * (e - a) * deg;
    b.solid('fabric', C, cushion(p, { a: -0.42, b: 0.34, lo: 0.1, hi: 0.44, r: 0.12, length: l, puff: 0.022 }));
    b.solid('fabric', C, cushion(p, { a: 0.2, b: 0.44, lo: 0.3, hi: 0.8, r: 0.1, length: l, puff: 0.005, lean: 0.1 }));
  }
  b.solid('walnut', 0x3b2a1f, cushion(around(170 * deg, 288 * deg, 1.72), { a: -0.32, b: 0.3, lo: 0, hi: 0.12, r: 0.02, length: 3.5, puff: 0 }));
  for (const [a, turn, tone] of [[178, 0.2, 0xa38b6c], [236, -0.15, 0x8b765c], [284, -0.2, 0xb9a485]] as const) {
    const s = Math.sin(a * deg), c = Math.cos(a * deg);
    b.solid('fabric', tone, pillow(0.46, 0.42, 0.17), place([cx + s * 1.8, 0.63, cz + c * 1.8], [-0.3, Math.atan2(-s, -c) + turn, 0.05]));
  }
  // 둥근 발받침과 낮은 탁자
  b.solid('fabric', C, turned([[0, 0.05], [0.42, 0.05], [0.47, 0.12], [0.47, 0.36], [0.4, 0.42], [0, 0.435]], 64, 0.07), place([-3.55, 0, 1.35]));
  b.solid('walnut', 0x3b2a1f, turned([[0, 0], [0.36, 0], [0.36, 0.06], [0, 0.06]], 40), place([-3.55, 0, 1.35]));
  b.solid('walnut', 0x5c3c26, turned([[0, 0.29], [0.6, 0.29], [0.63, 0.31], [0.63, 0.35], [0.6, 0.365], [0, 0.365]], 72, 0.02), place([cx + 0.25, 0, cz + 0.05]));
  b.solid('walnut', 0x4b3120, turned([[0, 0.014], [0.34, 0.014], [0.3, 0.29], [0, 0.29]], 56, 0.02), place([cx + 0.25, 0, cz + 0.05]));
  b.solid('clay', 0x4d4238, turned([[0, 0], [0.06, 0], [0.12, 0.05], [0.125, 0.11], [0.06, 0.18], [0.035, 0.21], [0.045, 0.235], [0.03, 0.235], [0.022, 0.2], [0, 0.19]], 40, 0.02), place([cx + 0.36, 0.365, cz - 0.08]));
  b.solid('clay', 0xcfc2ae, turned([[0, 0], [0.05, 0], [0.09, 0.04], [0.09, 0.08], [0.04, 0.12], [0.045, 0.13], [0.03, 0.13], [0, 0.11]], 40, 0.02), place([cx + 0.12, 0.365, cz + 0.05]));
  b.solid('plaster', 0xd7c7ad, new RoundedBoxGeometry(0.26, 0.025, 0.19, 2, 0.006), place([cx + 0.18, 0.378, cz + 0.33], [0, 0.3, 0]));
  b.solid('clay', 0x5b6b5d, new RoundedBoxGeometry(0.23, 0.022, 0.17, 2, 0.006), place([cx + 0.19, 0.401, cz + 0.33], [0, 0.12, 0]));
  // 스탠드
  const lx = -4.95, lz = -2.3;
  b.solid('metal', 0x7d6238, turned([[0, 0], [0.15, 0], [0.15, 0.016], [0.014, 0.026], [0.012, 1.5], [0, 1.5]], 32, 0.004), place([lx, 0, lz]));
  b.glow(0, 1, shaded(turned([[0.21, 1.32], [0.2, 1.42], [0.19, 1.52], [0.18, 1.62], [0.17, 1.72]], 48), 1.32, 1.72, [1.2, 0.82, 0.48], [0.68, 0.46, 0.27]), place([lx, 0, lz]));
  b.lights.push({ kind: 'ball', at: [lx, 1.5, lz], size: 0.17, color: times(LAMP, 1.25) });
  // 화분: 창가의 큰 나무와 앞쪽 야자
  urn(b, [-4.75, 0, 2.95], 0.3, 0.72, 0xb7a48b);
  tree(b, [-4.75, 0.66, 2.95], { height: 2.3, spread: 0.85, stems: 4, leaf: [0.085, 0.03], dense: 30, dark: 0x354d20, light: 0x7d8f3d, bare: 0.35 }, 21);
  // 들어오는 길 왼쪽 앞. 활처럼 휜 잎이 화면 가장자리로 들어온다
  urn(b, [-2.72, 0, 2.62], 0.3, 0.6, 0x7d6852);
  fronds(b, [-2.72, 0.54, 2.62], { height: 0.55, fronds: 19, length: 0.92, pairs: 24, leaf: [0.27, 0.024], dark: 0x29431b, light: 0x5f7a34, rise: 1.45, droop: 1.3 }, 24);
  urn(b, [-2.3, 0, -2.5], 0.24, 0.5, 0x6f5a45);
  fronds(b, [-2.3, 0.45, -2.5], { height: 0.55, fronds: 17, length: 0.85, pairs: 17, leaf: [0.3, 0.036], dark: 0x2c4a1c, light: 0x74903a, rise: 1.42, droop: 1.25 }, 22);
}

/** 스스로 빛나는 갓. 아래에서 위로 갈수록 색이 바뀐다 */
function shaded(g: THREE.BufferGeometry, lo: number, hi: number, from: P3, to: P3): THREE.BufferGeometry {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) - lo) / (hi - lo))) ** 0.8; c.set([0, 1, 2].map((k) => lerp(from[k], to[k], t)), i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function urn(b: Builder, at: P3, r: number, h: number, color: number): void {
  b.solid('clay', color, turned([[0, 0], [r * 0.62, 0], [r, h * 0.55], [r * 0.86, h], [r * 0.76, h], [r * 0.78, h * 0.9], [0, h * 0.9]], 56, 0.035), place(at));
  b.solid('soil', 0x33271c, new THREE.CircleGeometry(r * 0.8, 32), place([at[0], h * 0.91, at[2]], [-Math.PI / 2, 0, 0]));
}

/** 안쪽 창가: 의자 둘과 화분 */
function corner(b: Builder): void {
  const deg = Math.PI / 180;
  for (const [x, z, face] of [[-5.05, -5.35, 40], [-3.35, -5.75, -14]] as const) {
    const p = (from: number, to: number, r: number) => (t: number): [number, number, number, number] => { const a = (face + 180 + lerp(from, to, t)) * deg; return [x + Math.sin(a) * r, z + Math.cos(a) * r, Math.sin(a), Math.cos(a)]; };
    b.solid('fabric', 0xcabda7, turned([[0, 0.12], [0.33, 0.12], [0.37, 0.2], [0.37, 0.38], [0.32, 0.43], [0, 0.45]], 48, 0.06), place([x, 0, z]));
    b.solid('fabric', 0xcabda7, cushion(p(-112, 112, 0.36), { a: -0.06, b: 0.09, lo: 0.12, hi: 0.74, r: 0.07, length: 1.4, puff: 0.004, lean: 0.06, nu: 34 }));
    b.solid('walnut', 0x3b2a1f, turned([[0, 0], [0.24, 0], [0.24, 0.12], [0, 0.12]], 32), place([x, 0, z]));
  }
  b.solid('walnut', 0x5c3c26, turned([[0, 0.44], [0.26, 0.44], [0.27, 0.46], [0.26, 0.475], [0, 0.475]], 48, 0.01), place([-4.2, 0, -5.2]));
  b.solid('metal', BRONZE, turned([[0, 0], [0.16, 0], [0.16, 0.012], [0.02, 0.02], [0.02, 0.44], [0, 0.44]], 32, 0.004), place([-4.2, 0, -5.2]));
  // 안쪽 벽을 따라 놓은 긴 화분
  b.box('plaster', PLASTER, [-2.85, 0, -6.7], [-2.32, 0.42, -3.5], 'yXz', 24);
  b.flat('soil', 0x33271c, [-2.82, 0.421, -6.68], [0.48, 0, 0], [0, 0, 3.15], [0, 1, 0], { px: 12 });
  tree(b, [-2.58, 0.4, -4.1], { height: 1.8, spread: 0.5, stems: 5, leaf: [0.13, 0.05], dense: 22, dark: 0x2c4a1c, light: 0x7b9038, bare: 0.1 }, 31);
  fronds(b, [-2.6, 0.42, -5], { height: 0.4, fronds: 14, length: 0.7, pairs: 14, leaf: [0.24, 0.036], dark: 0x2f4d1d, light: 0x75903a, rise: 1.4 }, 32);
  tree(b, [-2.58, 0.4, -6], { height: 1.6, spread: 0.5, stems: 5, leaf: [0.12, 0.045], dense: 22, dark: 0x2c4a1c, light: 0x6f8433, bare: 0.1 }, 33);
}

/** 유리 너머: 돌바닥 테라스와 정원. 그 뒤의 바다와 하늘은 배경 그림이다 */
function outdoors(b: Builder): void {
  b.outside = true;
  b.flat('stone', 0xb8aa94, [-13, -0.04, -14], [6.75, 0, 0], [0, 0, 20], [0, 1, 0], { px: 10 });
  b.flat('stone', 0xb8aa94, [-6.25, -0.04, -14], [7, 0, 0], [0, 0, 6.95], [0, 1, 0], { px: 10 });
  const rnd = random(90);
  const shrub = (x: number, z: number, s: number, i: number) => {
    if (i % 3 === 0) fronds(b, [x, 0, z], { height: 0.35 * s, fronds: 13, length: 1.1 * s, pairs: 14, leaf: [0.34 * s, 0.045], dark: 0x31511f, light: 0x86a043, rise: 1.4 }, 200 + i);
    else tree(b, [x, 0, z], { height: 1.25 * s, spread: 0.65 * s, stems: 5, leaf: [0.17, 0.066], dense: 15, dark: 0x2c4a1c, light: i % 3 === 1 ? 0x7f9a3c : 0x5d7f33, bare: 0.04, steps: 2 }, 200 + i);
  };
  for (let i = 0; i < 9; i++) shrub(-7.6 - rnd() * 0.8, -6.4 + i * 1.12, 0.62 + rnd() * 0.5, i);
  for (let i = 0; i < 5; i++) shrub(-6.4 + i * 1.05, -8.5 - rnd() * 0.7, 0.62 + rnd() * 0.5, 20 + i);
  coconut(b, [-10.4, 0, -4.4], 4.6, [0.9, 0.5], 70);
  coconut(b, [-10.8, 0, 0.6], 4, [-0.5, -0.9], 71);
  coconut(b, [-5.4, 0, -12.5], 4.4, [-0.5, 0.4], 72);
  b.outside = false;
}

import * as THREE from 'three';
import { place } from '../props/kit';
import { Clay, type P3, TAU, V, bell, lerp, mix, noise, soft } from './clay';

/** 빨판이 두 줄로 난 문어 다리. 길 위의 한 점과 굵기를 받는다 */
function arm(c: Clay, raw: P3[], hot: P3[], r: number, tone: { raw: [number, number]; hot: [number, number] }, suckers = 11): void {
  const thick = (t: number) => r * (1 - t) ** 0.8 + 0.006;
  const paint = (set: [number, number]) => (t: number, a: number) => mix(set[0], set[1], soft(-Math.sin(a), -0.1, 0.75) * 0.9 + 0.1 * noise(t * 12, a));
  c.limb(raw, thick, paint(tone.raw), { kind: 'skin', gloss: 0.96, thin: 0.35, mark: 1, donePath: hot, cooked: paint(tone.hot), sides: 12, rows: 34 });
  const A = new THREE.CatmullRomCurve3(raw.map((p) => V(...p))), B = new THREE.CatmullRomCurve3(hot.map((p) => V(...p)));
  for (let i = 0; i < suckers; i++) {
    const t = 0.08 + (i / suckers) * 0.8, w = thick(t), size = w * 0.42;
    for (const s of [-1, 1]) {
      const spot = (curve: THREE.CatmullRomCurve3): THREE.Matrix4 => { const p = curve.getPointAt(t), d = curve.getTangentAt(t), out = V(d.z, 0, -d.x).normalize(), n = out.clone().multiplyScalar(0.72 * s).add(V(0, 0.5, 0)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n); return new THREE.Matrix4().compose(p.addScaledVector(n, w * 0.93), q, V(1, 1, 1)); };
      c.within(spot(A), () => { c.sheet({ nu: 4, nv: 9, wrapV: true, flip: true, at: (u, v) => { const k = Math.round(u * 4), rr = [0, 0.5, 0.78, 1, 1.05][k] * size, y = [-0.18, -0.12, 0.34, 0.22, -0.2][k] * size; return V(Math.cos(v * TAU) * rr, y, Math.sin(v * TAU) * rr); }, color: (u) => (u < 0.4 ? mix(tone.raw[1], 0x5a3a40, 0.5) : tone.raw[1]), cooked: (u) => (u < 0.4 ? 0xb06a70 : mix(tone.hot[1], 0xffffff, 0.35)), gloss: 0.95, thin: 0.4 }); }, spot(B));
    }
  }
}
const OCTO = { raw: [0x9a8a80, 0xdcd0c4] as [number, number], hot: [0x9c2f44, 0xf2c8c0] as [number, number] };

/** 문어: 날것은 잿빛으로 늘어지고, 삶으면 자줏빛으로 붉어지며 다리 끝이 말린다 */
export function octopus(): THREE.BufferGeometry {
  const c = new Clay();
  c.ball([-0.05, 0.17, -0.16], [0.17, 0.155, 0.2], (p) => mix(0x8f8078, 0xc8b8ac, soft(p.y, 0.2, 1) * 0.4 + 0.3 * noise(p.x * 5, p.z * 5)), { kind: 'skin', gloss: 0.96, thin: 0.35, mark: 1.2, seg: 34, cooked: (p) => mix(0xa03048, 0xc85a62, noise(p.x * 4, p.z * 4)), lump: (p) => 0.12 * soft(-p.z, 0, 1) + 0.05 * noise(p.x * 4 + 2, p.z * 4) - 0.14 * bell(p.z - 0.5, 0.25), grown: 0.94 });
  c.ball([0, 0.1, 0.05], [0.15, 0.09, 0.13], 0xa49488, { kind: 'skin', gloss: 0.96, thin: 0.3, seg: 24, cooked: 0xb03c50 });
  for (const x of [-1, 1]) { c.ball([x * 0.095 - 0.02, 0.2, 0.0], [0.035, 0.04, 0.035], 0xb0a094, { kind: 'skin', gloss: 0.96, seg: 14, cooked: 0xb84a58 }); c.ball([x * 0.118 - 0.02, 0.215, 0.018], [0.018, 0.016, 0.022], 0x14100e, { gloss: 1, seg: 10 }); }
  for (let i = 0; i < 8; i++) {
    const a = -0.42 + (i / 7) * (Math.PI + 0.84), s = i % 2 ? 1 : -1, l = 0.5 + 0.1 * noise(i * 3.1, 2), d = V(Math.cos(a), 0, Math.sin(a) * 0.82), n = V(-d.z, 0, d.x);
    const line = (curl: number): P3[] => Array.from({ length: 9 }, (_, k) => { const t = k / 8, w = (1 - curl) * 0.09 * Math.sin(t * 5 + i * 1.7); let p = d.clone().multiplyScalar(0.07 + t * l).addScaledVector(n, w); if (curl) { const turn = Math.max(0, t - 0.36) / 0.64, b = turn * 5.4, r = 0.13 * (1 - 0.45 * turn), hub = d.clone().multiplyScalar(0.07 + 0.36 * l + 0.05).addScaledVector(n, s * 0.13); if (turn > 0) { const e = Math.atan2(-n.z * s, -n.x * s) - s * b * -1; p = hub.add(V(Math.cos(e) * r, 0, Math.sin(e) * r)); } } return [p.x, 0.045 + 0.05 * (1 - t) + (curl ? 0.05 * t : 0.008 * Math.sin(k + i)), p.z + 0.05]; });
    arm(c, line(0), line(1), 0.062, OCTO);
  }
  return c.done();
}
/** 문어나 낙지 다리 한 토막: 겉은 자줏빛, 자른 면은 하얗다 */
export function octoCoin(seed = 0): THREE.BufferGeometry {
  const c = new Clay(), r = 0.105 + 0.02 * noise(seed, 3);
  const cut = (k: number, v: number) => { const a = v * TAU, sucker = 0.13 * Math.max(0, Math.cos(a * 1 - 0.0)) ** 3 * Math.abs(Math.sin(a * 5)); return r * k * (1 + 0.05 * Math.sin(a * 3 + seed) + sucker); };
  const at = (u: number, v: number) => { const k = u * 4, a = v * TAU, y = k < 1 ? 0.045 : k < 1.3 ? 0.045 - (k - 1) * 0.03 : k < 2.7 ? lerp(0.036, -0.036, (k - 1.3) / 1.4) : k < 3 ? -0.036 - (k - 2.7) * 0.03 : -0.045, q = k < 1 ? k * 0.95 : k < 1.3 ? 0.95 + (k - 1) * 0.16 : k < 2.7 ? 1 : k < 3 ? 1 - (k - 2.7) * 0.16 : (4 - k) * 0.95, w = cut(q, v); return V(Math.cos(a) * w, y + 0.05 + (k < 1 ? 0.012 * (1 - k * k) : 0), Math.sin(a) * w); };
  const hue = (skin: number, light: number) => (u: number, v: number) => { const k = u * 4; return k < 0.93 || k > 3.07 ? mix(0xfffaf4, 0xf2d0cc, soft(k < 2 ? k : 4 - k, 0.55, 0.95) * 0.7) : Math.cos(v * TAU) > 0.55 ? light : skin; };
  c.sheet({ nu: 24, nv: 30, wrapV: true, flip: true, at, kind: 'smooth', gloss: 0.96, thin: 0.5, color: hue(OCTO.hot[0], OCTO.hot[1]), cooked: hue(0x9a2c3e, 0xf0b8a8) });
  return c.done();
}

/** 오징어: 투명하게 비치는 몸통에 자줏빛 점. 익으면 하얗게 오그라든다 */
export function squid(): THREE.BufferGeometry {
  const c = new Clay();
  const bag = (hot: number) => (u: number, v: number) => { const a = v * TAU, x = lerp(-0.5, 0.12, u), w = 0.135 * Math.sin(Math.min(1, u * 1.02 + 0.02) * Math.PI * 0.5) ** 0.62 * (1 + 0.22 * hot * Math.sin(u * 2.6)) * (u > 0.97 ? 0.92 : 1); return V(lerp(x, x * 0.82, hot), 0.1 + Math.cos(a) * w * lerp(0.62, 0.86, hot), Math.sin(a) * w); };
  const spots = (p: THREE.Vector3) => mix(0xf0e4e0, 0xa8606a, soft(noise(p.x * 38, p.z * 38), 0.52, 0.72) * (0.35 + 0.4 * soft(p.y, 0.1, 0.19)));
  c.sheet({ nu: 44, nv: 30, wrapV: true, at: bag(0), done: bag(1), kind: 'skin', mark: 0.8, gloss: 1, thin: 0.85, color: (_u, _v, p) => spots(p), cooked: (_u, _v, p) => mix(0xfffaf4, 0xd88a90, soft(noise(p.x * 30, p.z * 30), 0.6, 0.75) * 0.6) });
  for (const s of [-1, 1]) { // 지느러미
    const fin = (hot: number) => (u: number, w: number) => V(lerp(-0.49, -0.2, u) * lerp(1, 0.82, hot), 0.1 + 0.02 * Math.sin(u * 9) * w + 0.05 * hot * w * w, s * (0.03 + 0.05 * soft(u, 0, 0.6) + w * 0.19 * Math.sin(Math.PI * (0.1 + 0.8 * u ** 0.8)) * lerp(1, 0.75, hot)));
    c.blade({ nu: 18, nw: 7, at: fin(0), done: fin(1), thick: (_, w) => 0.016 * (1 - 0.65 * w), kind: 'skin', mark: 0.7, gloss: 1, thin: 0.85, color: (_u, _v, p) => spots(p), cooked: () => 0xfdf0ea });
    c.ball([0.2, 0.125, s * 0.075], [0.034, 0.034, 0.026], 0xe8e4e0, { gloss: 1, seg: 14, cooked: 0xf8f0e6 });
    c.ball([0.205, 0.132, s * 0.094], [0.02, 0.022, 0.012], 0x14141c, { gloss: 1, seg: 10 });
  }
  c.ball([0.18, 0.095, 0], [0.1, 0.065, 0.08], 0xe8d4d0, { kind: 'skin', gloss: 1, thin: 0.7, seg: 22, cooked: 0xf8e4dc });
  for (let i = 0; i < 10; i++) {
    const long = i > 7, k = long ? (i === 8 ? -1 : 1) * 0.4 : (i - 3.5) / 3.5, l = long ? 0.52 : 0.3;
    const line = (hot: number): P3[] => Array.from({ length: 7 }, (_, j) => { const t = j / 6, b = hot * t * 3.4 * (i % 2 ? 1 : -1); return [0.24 + Math.cos(b * 0.5) * t * l * (1 - 0.4 * hot), 0.08 + (i % 3) * 0.012 * (1 - t) + 0.05 * hot * Math.sin(t * 3), k * (0.05 + 0.15 * t) + (1 - hot) * 0.025 * Math.sin(t * 7 + i) + Math.sin(b) * 0.05 * t]; });
    c.limb(line(0), (t) => (long && t > 0.75 ? 0.02 : 0.021 * (1 - 0.75 * t) + 0.003), (t) => mix(0xe8d2ce, 0xb06a74, 0.4 * t), { kind: 'skin', gloss: 1, thin: 0.7, donePath: line(1), cooked: (t) => mix(0xf6d8d0, 0xb8606c, 0.35 + 0.4 * t), sides: 8, rows: 18 });
  }
  return c.done();
}
/** 오징어 링 또는 솔방울 칼집을 낸 몸살. 익으면 도르르 말린다 */
export function squidRing(seed = 0): THREE.BufferGeometry {
  const c = new Clay(), R = 0.15 + 0.02 * noise(seed, 1);
  const at = (hot: number) => (u: number, v: number) => { const a = u * TAU, b = v * TAU, wob = 1 + 0.12 * Math.sin(a * 2 + seed) + 0.05 * Math.sin(a * 5), r = 0.026 + 0.006 * hot; return V(Math.cos(a) * (R * wob + Math.cos(b) * r), 0.045 + Math.sin(b) * lerp(0.045, 0.055, hot) + 0.02 * hot * Math.sin(a * 2 + 1), Math.sin(a) * (R * wob * 0.86 + Math.cos(b) * r)); };
  c.sheet({ nu: 48, nv: 12, wrapU: true, wrapV: true, flip: true, at: at(0), done: at(1), kind: 'skin', mark: 0.35, gloss: 1, thin: 0.8, color: (_, v) => mix(0xf0e8e4, 0xc08a90, Math.cos(v * TAU) > 0.4 ? 0.55 : 0), cooked: (_, v) => mix(0xfffaf4, 0xe0a0a0, Math.cos(v * TAU) > 0.4 ? 0.6 : 0) });
  return c.done();
}

/** 성게. 보랏빛 가시. open이면 갈라서 주황 알이 보인다 */
export function urchin(open = true): THREE.BufferGeometry {
  const c = new Clay(), R = 0.23;
  c.sheet({ nu: 18, nv: 40, wrapV: true, at: (u, v) => { const b = lerp(-1.45, open ? 0.42 : 1.5, u), a = v * TAU, r = R * (1 + 0.02 * Math.cos(a * 10)); return V(Math.cos(a) * Math.cos(b) * r, 0.2 + Math.sin(b) * r * 0.82, Math.sin(a) * Math.cos(b) * r); }, color: () => 0x2c1c34, cooked: () => 0x4a2c30, kind: 'rough', gloss: 0.4, mark: 0.5 });
  for (let i = 0; i < 190; i++) {
    const y = 1 - (2 * (i + 0.5)) / 190, a = i * 2.39996, r = Math.sqrt(1 - y * y);
    if (y > (open ? 0.36 : 2) || y < -0.86) continue;
    const d = V(Math.cos(a) * r, y * 0.86, Math.sin(a) * r).normalize(), l = 0.17 + 0.1 * noise(i * 1.7, 3), p = V(0, 0.2, 0).addScaledVector(d, R * 0.94), e = p.clone().addScaledVector(d, l).add(V(0.02 * Math.sin(i), 0.015 * Math.cos(i * 2), 0.02 * Math.cos(i)));
    e.y = Math.max(0.005, e.y);
    c.limb([p.toArray() as P3, p.clone().lerp(e, 0.5).toArray() as P3, e.toArray() as P3], [0.0125, 0.008, 0.0015], (t) => mix(0x2a1838, 0x7a4a8a, t * 0.8), { gloss: 0.75, sides: 5, rows: 3, cooked: (t) => mix(0x3a2028, 0x8a5a50, t * 0.8) });
  }
  if (open) {
    c.sheet({ nu: 6, nv: 40, wrapV: true, at: (u, v) => { const a = v * TAU; return V(Math.cos(a) * R * 0.88 * u, 0.2 + 0.05 * u * u, Math.sin(a) * R * 0.88 * u); }, flip: true, color: () => 0x6a4a3a, gloss: 0.9 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; c.within(place([Math.cos(a) * 0.115, 0.26, Math.sin(a) * 0.115], [0, -a, 0.12]), () => roe(c, i)); }
  }
  return c.done();
}
/** 성게알 한 쪽: 오돌토돌한 혀 모양 */
function roe(c: Clay, seed: number): void {
  c.ball([0, 0, 0], [0.095, 0.034, 0.05], (p) => mix(0xf6a628, 0xe07a14, 0.7 * noise(p.x * 6 + seed, p.z * 9)), { kind: 'rough', mark: 0.42, gloss: 0.97, thin: 0.7, seg: 24, lump: (p) => 0.13 * noise(p.x * 9 + seed, p.z * 13) + 0.12 * p.x - 0.16 * bell(p.z, 0.2) * soft(p.y, 0, 1), cooked: (p) => mix(0xf4b040, 0xd8781e, 0.8 * noise(p.x * 6, p.z * 9)) });
}
export function uni(seed = 0): THREE.BufferGeometry { const c = new Clay(); c.within(place([0, 0.034, 0]), () => roe(c, seed)); return c.done(); }

/** 해삼: 물컹하고 돌기가 돋은 몸 */
export function cucumber(): THREE.BufferGeometry {
  const c = new Clay();
  const r = (hot: number) => (t: number, a: number) => 0.135 * Math.sin(Math.PI * lerp(0.13, 0.87, t)) ** 0.6 * (1 - 0.2 * hot) * (1 + 0.045 * Math.sin(t * 26) * (hot + 0.3)) * (Math.cos(a) < -0.6 ? 0.8 : 1);
  const line: P3[] = [[-0.44, 0.11, 0.05], [-0.18, 0.13, -0.04], [0.15, 0.13, 0.04], [0.44, 0.11, -0.03]];
  c.limb(line, r(0), (t, a) => mix(0x6a4a30, 0xa8804e, 0.5 * noise(t * 14, a * 2) + 0.4 * soft(-Math.sin(a), 0, 1)), { kind: 'skin', gloss: 1, thin: 0.35, mark: 1.2, sides: 24, rows: 54, doneR: r(1), cooked: (t, a) => mix(0x3a261a, 0x6a4a30, noise(t * 14, a * 2)) });
  const curve = new THREE.CatmullRomCurve3(line.map((p) => V(...p)));
  for (let i = 0; i < 74; i++) { const t = 0.04 + 0.92 * ((i * 0.618) % 1), a = ((i % 6) / 6) * TAU + 0.3 * noise(i, 5), p = curve.getPointAt(t), w = r(0)(t, 9), h = 0.024 + 0.022 * noise(i * 2.3, 1); if (Math.sin(a) < -0.45) continue; const q = V(p.x, p.y + Math.sin(a) * w * 0.94, p.z + Math.cos(a) * w * 0.94), n = V(0, Math.sin(a), Math.cos(a)); c.limb([q.toArray() as P3, q.clone().addScaledVector(n, h * 0.5).toArray() as P3, q.clone().addScaledVector(n, h).toArray() as P3], [0.024, 0.015, 0.004], (k) => mix(0x7a5636, 0xd8b078, k), { gloss: 1, thin: 0.4, sides: 7, rows: 3, cooked: (k) => mix(0x3a261a, 0x8a6440, k) }); }
  return c.done();
}
/** 불가사리 */
export function starfish(): THREE.BufferGeometry {
  const c = new Clay();
  const arm5 = (a: number) => { const k = Math.abs(((a / TAU) * 5 + 100) % 1 - 0.5) * 2; return lerp(0.16, 0.46, k ** 2.1); };
  const at = (hot: number) => (u: number, v: number) => { const a = v * TAU, top = u < 0.5, k = top ? u * 2 : 2 - u * 2, R = arm5(a) * (1 - 0.05 * hot), spine = Math.abs(((a / TAU) * 5 + 100) % 1 - 0.5) * 2; return V(Math.sin(a) * R * k, top ? 0.02 + 0.095 * (1 - k ** 2.4) ** 0.6 * (0.55 + 0.45 * spine ** 0.7 * (1 - 0.4 * k)) + 0.05 * hot * k * k * spine : 0.004 + 0.05 * hot * k * k * spine, Math.cos(a) * R * k); };
  const dots = (p: THREE.Vector3) => { const g = noise(p.x * 40, p.z * 40); return soft(g, 0.62, 0.74); };
  c.sheet({ nu: 44, nv: 120, wrapV: true, flip: true, at: at(0), done: at(1), kind: 'rough', gloss: 0.55, mark: 0.5, color: (u, _, p) => (u > 0.52 ? 0xf0c890 : mix(0xe0602c, 0xffd49a, dots(p))), cooked: (u, _, p) => (u > 0.52 ? 0xd8a060 : mix(0xa8441c, 0xf0b070, dots(p))) });
  return c.done();
}
/** 해마 */
export function seahorse(): THREE.BufferGeometry {
  const c = new Clay();
  const path: P3[] = [[0.02, 0.07, -0.3], [-0.06, 0.08, -0.17], [-0.05, 0.085, 0.0], [0.03, 0.08, 0.14], [0.05, 0.07, 0.26], [-0.01, 0.06, 0.35], [-0.09, 0.055, 0.34], [-0.1, 0.05, 0.27], [-0.05, 0.05, 0.26]];
  const paint = (a: number, b: number) => (t: number, v: number) => mix(a, b, 0.45 + 0.45 * Math.sin(t * 90) + 0.1 * Math.sin(v * 3));
  c.limb(path, (t, a) => lerp(0.05, 0.014, soft(t, 0.35, 1)) * (1 + 0.55 * bell(t - 0.28, 0.13)) * (1 + 0.09 * Math.sin(t * 90)) * (1 + 0.07 * Math.cos(a * 6)), paint(0xc87a2c, 0xf4c070), { kind: 'crust', gloss: 0.7, thin: 0.25, cooked: paint(0x7a4420, 0xc88a4a), rows: 96, sides: 14 });
  c.ball([0.05, 0.08, -0.33], [0.07, 0.05, 0.055], 0xe09a48, { kind: 'crust', gloss: 0.7, seg: 18, cooked: 0x9a5a28 });
  c.limb([[0.09, 0.08, -0.32], [0.16, 0.075, -0.29], [0.22, 0.07, -0.27]], [0.03, 0.02, 0.026], 0xe8a858, { kind: 'crust', gloss: 0.7, cooked: 0x9a5a28, rows: 10 });
  c.ball([0.07, 0.125, -0.335], 0.018, 0x120e0c, { gloss: 1, seg: 10 });
  for (let i = 0; i < 5; i++) c.limb([[0.04 - i * 0.022, 0.08, -0.375], [0.045 - i * 0.032, 0.085, -0.425 + Math.abs(i - 1.5) * 0.012]], [0.014, 0.003], 0xf0b868, { gloss: 0.6, cooked: 0xa8682c, rows: 4, sides: 7 });
  c.blade({ nu: 12, nw: 5, at: (u, w) => V(-0.1 - w * 0.09 * Math.sin(Math.PI * (0.15 + 0.7 * u)), 0.08 + 0.01 * Math.sin(u * 20), -0.07 + u * 0.15), thick: () => 0.006, color: (u) => mix(0xf8d898, 0xe0a050, 0.5 + 0.5 * Math.sin(u * 36)), cooked: () => 0xc89048, gloss: 0.8, thin: 0.7 });
  return c.done();
}

/** 물결치는 해초 한 잎. 날것은 갈색, 데치면 선명한 초록으로 */
export function weed(kind: 'wakame' | 'kelp', seed = 0, tuft = false): THREE.BufferGeometry {
  const c = new Clay(), wide = kind === 'kelp' ? 0.17 : 0.1, n = tuft ? 2 : kind === 'kelp' ? 2 : 5;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * (kind === 'kelp' ? 0.2 : 0.11), s = i * 2.3 + seed;
    const leaf = (hot: number) => (u: number, w: number) => { const x = lerp(-0.5, 0.5, u) * lerp(1, 0.86, hot), z = off + 0.05 * Math.sin(u * 5 + s), W = wide * Math.sin(Math.PI * lerp(0.1, 0.92, u)) ** 0.5 * (kind === 'wakame' ? 0.6 + 0.5 * Math.abs(Math.sin(u * 19 + s)) : 1), q = w * 2 - 1; return V(x, 0.05 + i * 0.014 + 0.05 * Math.abs(q) ** 1.5 * Math.sin(u * (kind === 'kelp' ? 26 : 34) + q * 2 + s) * (1 + 0.5 * hot) + 0.022 * Math.sin(u * 7 + s), z + q * W); };
    c.blade({ nu: tuft ? 26 : 74, nw: tuft ? 8 : 12, at: leaf(0), done: leaf(1), thick: (_, w) => (kind === 'kelp' ? 0.008 : 0.006) + 0.012 * bell(w - 0.5, 0.09), kind: 'leaf', gloss: 1, thin: 0.6, mark: 0.7, color: (u, w) => mix(0x4a4a22, 0x7a6a30, 0.5 * noise(u * 9 + s, w * 4) + 0.4 * bell(w - 0.5, 0.1)), cooked: (u, w) => mix(kind === 'kelp' ? 0x2f4a22 : 0x1f6a34, 0x6fa848, 0.4 * noise(u * 9 + s, w * 4) + 0.45 * bell(w - 0.5, 0.1)), coord: (u, v) => { const w = v < 0.5 ? v * 2 : 2 - v * 2; return [(w - 0.5) * 1.4, u * 3, i]; } });
  }
  return c.done();
}
/** 채 썬 해파리나 미역 줄기: 투명하고 꼬들한 가닥 뭉치 */
export function jelly(kind: 'jelly' | 'violet', whole = true): THREE.BufferGeometry {
  const c = new Clay(), tone = kind === 'violet' ? [0xa884c8, 0xe0c8f0] : [0xc8d4d4, 0xf6f4ea];
  if (whole) {
    // 갓 속에 비치는 네 잎 무늬
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; c.limb(Array.from({ length: 7 }, (_, k): P3 => { const b = a + Math.PI + (k / 6 - 0.5) * 4.4; return [Math.cos(a) * 0.13 + Math.cos(b) * 0.075, 0.2, Math.sin(a) * 0.13 + Math.sin(b) * 0.075]; }), () => 0.022, kind === 'violet' ? 0x7a3aa0 : 0xd88aa0, { gloss: 0.8, thin: 0.6, rows: 16, sides: 8, cooked: 0xe8c8c0 }); }
    const cap = (hot: number) => (u: number, v: number) => { const a = v * TAU, k = u, r = 0.4 * k * (1 + 0.035 * Math.sin(a * 16) * k ** 4) * lerp(1, 0.86, hot); return V(Math.cos(a) * r, 0.12 + 0.19 * (1 - k ** 2.2) ** 0.7 - 0.06 * k ** 6 + 0.012 * Math.sin(a * 16) * k ** 4, Math.sin(a) * r); };
    c.sheet({ nu: 24, nv: 72, wrapV: true, flip: true, at: cap(0), done: cap(1), gloss: 1, thin: 1, color: (u, v) => mix(tone[1], tone[0], 0.35 + 0.35 * Math.max(0, Math.cos(v * TAU * 8)) * soft(u, 0.3, 0.9)), cooked: (u) => mix(0xfffaf0, tone[0], 0.3 * u) });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, line: P3[] = Array.from({ length: 6 }, (_, k) => [Math.cos(a) * (0.12 + k * 0.075) + 0.03 * Math.sin(k * 2 + i), 0.09 - k * 0.012, Math.sin(a) * (0.12 + k * 0.075) + 0.03 * Math.cos(k * 2 + i)]); c.limb(line, (t, b) => 0.035 * (1 - 0.6 * t) * (1 + 0.25 * Math.sin(b * 3 + t * 30)), tone[1], { gloss: 1, thin: 1, rows: 24, sides: 9, cooked: 0xfaf4e8 }); }
    return c.done();
  }
  for (let i = 0; i < 9; i++) { const s = i * 1.9, line: P3[] = Array.from({ length: 6 }, (_, k) => { const t = k / 5 - 0.5; return [t * 0.42 + 0.03 * Math.sin(s * 3), 0.035 + (i % 3) * 0.026 + 0.018 * Math.sin(k * 1.9 + s), (i - 4) * 0.022 + 0.045 * Math.sin(t * 5 + s)]; }); c.limb(line, (_, a) => 0.017 * (1 + 0.35 * Math.cos(a * 2)), mix(tone[1], tone[0], noise(i, 2)), { gloss: 1, thin: 1, rows: 16, sides: 7, cooked: mix(0xfff8ec, tone[0], 0.4) }); }
  return c.done();
}

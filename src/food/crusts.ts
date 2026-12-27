import * as THREE from 'three';
import { place } from '../props/kit';
import { Clay, type Finish, type Hue, type P3, TAU, V, bell, lerp, mix, noise, soft } from './clay';
import { spiral } from './shells';

const CRUST: Finish = { kind: 'crust', gloss: 0.86, thin: 0.12 };

/** 새우. 날것은 속이 비치는 잿빛, 익으면 주황 줄이 서고 동그랗게 말린다 */
export function shrimp(peeled = false): THREE.BufferGeometry {
  const c = new Clay(), N = 6;
  // 등이 바깥으로 휜 몸의 중심선. 옆으로 누워 있다
  const spine = (curl: number) => { const pts: THREE.Vector3[] = [], n = 40; let x = -0.34, z = 0.05, a = -0.5; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V(x, 0, z)); a += (curl * (0.3 + 1.1 * t)) / n; x += Math.cos(a) * (0.92 / n); z += Math.sin(a) * (0.92 / n); } const m = pts.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / pts.length); return pts.map((p) => p.sub(m)); };
  const raw = spine(1.5), hot = spine(4.0), at = (pts: THREE.Vector3[], t: number) => { const f = t * 40, i = Math.min(39, Math.floor(f)); return pts[i].clone().lerp(pts[i + 1], f - i); };
  const side = (pts: THREE.Vector3[], t: number) => { const d = at(pts, Math.min(1, t + 0.02)).sub(at(pts, Math.max(0, t - 0.02))).normalize(); return V(-d.z, 0, d.x); };
  const girth = (t: number) => 0.128 * soft(t, -0.04, 0.12) ** 0.6 * (1 - 0.62 * soft(t, 0.42, 1.05));
  const HEAD = peeled ? -1 : 0.33;
  const plate = (t: number) => { const u = ((t - 0.33) / 0.62) * N; return u < 0 ? 0 : u % 1; }; // 겹쳐진 마디
  const body = (pts: THREE.Vector3[]) => (u: number, v: number) => {
    const t = u * 0.95, b = v * TAU, seg = t > HEAD ? plate(t) : 0, w = girth(t) * (peeled ? 0.86 : 1) * (t < HEAD ? 1.1 + 0.05 * Math.sin(t * 9) : 1.0 + 0.13 * seg ** 2 - 0.03), belly = 0.5 - 0.5 * Math.sin(b);
    const end = u === 0 || u === 1 ? 0.02 : 1;
    return at(pts, t).addScaledVector(side(pts, t), -Math.sin(b) * w * (0.96 + 0.18 * (1 - belly)) * end).add(V(0, 0.115 + Math.cos(b) * w * 0.82 * end, 0));
  };
  const hue = (u: number, v: number, hot2: boolean) => {
    const t = u * 0.95, b = v * TAU, back = 0.5 + 0.5 * Math.sin(b), seg = plate(t);
    if (hot2) return mix(mix(0xffe6d4, 0xff7a3c, (0.32 + 0.55 * back) * (peeled ? bell(seg - 0.55, 0.28) : 0.45 + 0.55 * bell(seg - 0.75, 0.3))), 0xe8481c, t < HEAD ? 0.55 : 0.18 * back);
    return mix(mix(0xd6d2c4, 0x8f9a96, (0.35 + 0.4 * back) * (0.5 + 0.5 * bell(seg - 0.8, 0.25))), 0x7a8078, t < HEAD ? 0.45 : 0);
  };
  c.sheet({ nu: 84, nv: 22, wrapV: true, at: body(raw), done: body(hot), color: (u, v) => hue(u, v, false), cooked: (u, v) => hue(u, v, true), kind: peeled ? 'fiber' : 'crust', gloss: 0.95, thin: 0.75, mark: 0.45 });
  // 부채꼴 꼬리
  for (let k = -2; k <= 2; k++) {
    const fan = (pts: THREE.Vector3[]) => (u: number, w: number) => { const o = at(pts, 0.95), d = at(pts, 1).sub(at(pts, 0.94)).normalize(), s = side(pts, 0.96), a = k * 0.33, dir = d.clone().multiplyScalar(Math.cos(a)).addScaledVector(s, Math.sin(a)), across = V(-dir.z, 0, dir.x); return o.addScaledVector(dir, w * (0.2 - Math.abs(k) * 0.012)).addScaledVector(across, (u - 0.5) * 0.095 * Math.sin(Math.PI * (0.14 + 0.72 * w)) ** 0.7).add(V(0, 0.1 - Math.abs(k) * 0.012 - 0.04 * w, 0)); };
    c.blade({ nu: 8, nw: 8, at: fan(raw), done: fan(hot), thick: (u) => 0.007 + 0.006 * Math.sin(u * Math.PI), color: (_, w) => mix(0x9aa49c, 0x3f5a62, soft(w, 0.5, 1)), cooked: (_, w) => mix(0xff8a48, 0xd43a14, w), gloss: 0.9, thin: 0.4, kind: 'crust', mark: 0.4 });
  }
  // 배 쪽 헤엄다리, 가슴다리, 뿔, 더듬이, 눈
  const leg = (t: number, l: number, back: number, r: number) => { const mk = (pts: THREE.Vector3[]): P3[] => { const o = at(pts, t), s = side(pts, t), d = V(s.z, 0, -s.x), w = girth(t); return [0.75, 0.75 + l * 0.6, 0.75 + l].map((q, i) => { const p = o.clone().addScaledVector(s, w * q).addScaledVector(d, back * i * 0.03); return [p.x, 0.12 - i * 0.035, p.z]; }); }; c.limb(mk(raw), [r, r * 0.8, r * 0.25], 0xb8bcb0, { ...CRUST, thin: 0.5, donePath: mk(hot), cooked: 0xff8c50, rows: 6, sides: 6 }); };
  if (!peeled) {
    for (let i = 0; i < 5; i++) leg(0.4 + i * 0.105, 1.0, 1.4, 0.014);
    for (let i = 0; i < 5; i++) leg(0.13 + i * 0.045, 1.9 - i * 0.12, -1.2 + i * 0.5, 0.011);
    const nose = (pts: THREE.Vector3[], reach: number, lift: number, bend: number): P3[] => { const o = at(pts, 0.03), d = at(pts, 0.0).sub(at(pts, 0.08)).normalize(), s = side(pts, 0.03); return [0, 0.35, 0.7, 1].map((q) => { const p = o.clone().addScaledVector(d, reach * q * (1 - 0.35 * q * Math.abs(bend))).addScaledVector(s, -0.05 + bend * q * q * 0.6); return [p.x, 0.12 + lift * Math.sin(q * 2.4) * 0.12, p.z]; }); };
    c.limb(nose(raw, 0.2, 0, 0), [0.026, 0.018, 0.01, 0.002], 0x9aa098, { ...CRUST, donePath: nose(hot, 0.2, 0, 0), cooked: 0xf0602c, rows: 10, sides: 8 });
    for (const [l, b] of [[1, -1.1], [0.9, -0.55]]) c.limb(nose(raw, 0.55, l, b), [0.009, 0.006, 0.004, 0.0015], 0xb09a8a, { ...CRUST, donePath: nose(hot, 0.55, l, b), cooked: 0xf07038, rows: 20, sides: 5 });
    const eye = (pts: THREE.Vector3[]): P3 => { const p = at(pts, 0.06).addScaledVector(side(pts, 0.06), -0.03); return [p.x, 0.205, p.z]; };
    c.ball(eye(raw), 0.03, 0x14100e, { gloss: 1, seg: 12, doneAt: eye(hot) });
  }
  return c.done();
}

/** 집게 하나. 손목이 원점, 손끝은 +z */
function claw(c: Clay, k: number, raw: [Hue, Hue], hot: [Hue, Hue], long = 1): void {
  const paint = (set: [Hue, Hue]) => (p: THREE.Vector3) => mix(set[0], set[1], 0.75 * soft(-p.y, 0.05, 0.9) + 0.25 * noise(p.x * 4 + 3, p.z * 4));
  c.ball([0, 0, 0.17 * k * long], [0.115 * k, 0.078 * k, 0.19 * k * long], paint(raw), { ...CRUST, seg: 22, cooked: paint(hot), lump: (p) => 0.08 * p.x * (p.z > 0 ? 1 : 0.2) + 0.05 * noise(p.x * 5, p.z * 5) });
  const finger = (s: number, w: number): P3[] => [[s * 0.055, 0, 0.27], [s * w, 0.012, 0.39], [s * w * 0.72, 0.01, 0.5], [s * 0.008 + 0.012, 0, 0.58]].map(([x, y, z]) => [x * k, y * k, z * k * long] as P3);
  for (const [s, w] of [[-1, 0.075], [1, 0.1]]) c.limb(finger(s, w), (t, a) => k * lerp(0.056, 0.006, t ** 1.2) * (1 + (Math.cos(a + (s > 0 ? Math.PI : 0)) > 0.75 ? 0.22 * Math.abs(Math.sin(t * 26)) : 0)), (t) => mix(raw[0], 0x2a2220, soft(t, 0.62, 1) * 0.8), { ...CRUST, cooked: (t) => mix(hot[0], 0x3a1a12, soft(t, 0.66, 1) * 0.75), sides: 12, rows: 18 });
}

interface CrabLook { raw: Hue; rawLeg: Hue; hot: Hue; hotLeg: Hue; belly: Hue; reach: number; claw: number; wide: number; spine?: boolean }
/** 게: 넓적한 등딱지와 가장자리 톱니, 마디진 다리, 집게 */
function crab(o: CrabLook): THREE.BufferGeometry {
  const c = new Clay();
  const rim = (a: number): [number, number] => { const x = Math.sin(a), z = Math.cos(a), front = Math.max(0, z), horn = o.spine ? 0.24 * bell(Math.abs(x) - 1, 0.05) * bell(z - 0.05, 0.25) : 0; return [x * o.wide * (1 + horn) * (1 - 0.16 * Math.max(0, -z)), z * 0.24 + (front > 0 && Math.abs(x) < 0.96 ? 0.012 * Math.abs(Math.sin(a * 13)) : 0)]; };
  const deck = (r: number, a: number) => 0.135 * (1 - r ** 3.2) ** 0.62 * (1 + 0.14 * Math.sin(r * 5) * Math.cos(a * 3)) - 0.02 * bell(r * Math.sin(a) * 0.9 - 0.35, 0.05) - 0.02 * bell(r * Math.sin(a) * 0.9 + 0.35, 0.05);
  const spot = (p: THREE.Vector3, set: Hue, light: Hue) => mix(set, light, soft(noise(p.x * 34 + 4, p.z * 34), 0.6, 0.78) * 0.5 + 0.18 * noise(p.x * 5, p.z * 5));
  c.sheet({ nu: 22, nv: 72, wrapV: true, flip: true, ...CRUST, mark: 1.3, at: (u, v) => { const [x, z] = rim(v * TAU); return V(x * u, 0.13 + deck(u, v * TAU), z * u); }, color: (u, _, p) => mix(spot(p, o.raw, 0xe8e6d0), o.belly, soft(u, 0.95, 1)), cooked: (u, _, p) => mix(spot(p, o.hot, 0xffb47c), 0xffd8b0, soft(u, 0.95, 1)) });
  c.sheet({ nu: 10, nv: 48, wrapV: true, ...CRUST, mark: 0.3, at: (u, v) => { const [x, z] = rim(v * TAU); return V(x * u * 0.99, 0.13 - 0.11 * (1 - u ** 3) ** 0.7, z * u * 0.98); }, color: () => o.belly, cooked: () => mix(o.belly, 0xffd0a0, 0.6) });
  for (const x of [-1, 1]) {
    c.limb([[x * 0.09, 0.2, 0.2], [x * 0.1, 0.235, 0.245], [x * 0.105, 0.26, 0.27]], [0.018, 0.016, 0.022], o.raw, { ...CRUST, cooked: o.hot, rows: 6, sides: 8 });
    c.ball([x * 0.106, 0.272, 0.28], 0.024, 0x14100e, { gloss: 1, seg: 12 });
    for (let i = 0; i < 4; i++) {
      const a = 0.28 - i * 0.44, l = o.reach * (i === 3 ? 0.8 : 1), dx = Math.cos(a) * x, dz = Math.sin(a), p = (d: number, y: number): P3 => [dx * (o.wide * 0.72 + d * l), y, dz * (0.17 + d * l) - i * 0.012];
      const flat = o.spine && i === 3; // 꽃게의 노처럼 납작한 뒷다리
      const mk = (from: P3, to: P3, r0: number, r1: number, swell = 0) => c.limb([from, [lerp(from[0], to[0], 0.5), lerp(from[1], to[1], 0.5) + 0.012, lerp(from[2], to[2], 0.5)], to], (t) => lerp(r0, r1, t) * (1 + swell * Math.sin(Math.PI * t)), (t) => mix(o.rawLeg, o.belly, 0.6 * soft(t, 0.8, 1)), { ...CRUST, cooked: (t) => mix(o.hotLeg, 0xffd0a0, 0.6 * soft(t, 0.82, 1)), sides: 10, rows: 9 });
      mk(p(-0.02, 0.13), p(0.3, 0.25), 0.036, 0.04, 0.25);
      mk(p(0.29, 0.25), p(0.44, 0.17), 0.036, 0.032);
      if (flat) c.within(place(p(0.56, 0.1), [0, Math.atan2(dx, dz), 0.2]), () => { c.ball([0, 0, 0.03], [0.075, 0.018, 0.13], o.rawLeg, { ...CRUST, seg: 16, cooked: o.hotLeg }); });
      else { mk(p(0.43, 0.17), p(0.6, 0.06), 0.032, 0.024, 0.15); mk(p(0.6, 0.06), p(0.76, 0.012), 0.022, 0.004); }
    }
    c.limb([[x * o.wide * 0.6, 0.13, 0.15], [x * (o.wide * 0.85 + 0.08), 0.15, 0.2], [x * (o.wide * 0.8 + 0.1), 0.13, 0.31]], (t) => 0.045 * o.claw * (1 + 0.3 * Math.sin(t * 6)), o.raw, { ...CRUST, cooked: o.hot, sides: 12, rows: 14 });
    c.within(place([x * (o.wide * 0.8 + 0.09), 0.12, 0.31], [0, -x * 0.75, 0]), () => claw(c, 0.82 * o.claw, [o.raw, o.belly], [o.hot, 0xffe0c0], o.spine ? 1.12 : 1));
  }
  return c.done();
}
export const blueCrab = () => crab({ raw: 0x4e6a58, rawLeg: 0x4a7a9a, hot: 0xe2502a, hotLeg: 0xf0743c, belly: 0xe8e4d6, reach: 0.8, claw: 1, wide: 0.44, spine: true });
export const snowCrab = () => crab({ raw: 0xb4704a, rawLeg: 0xc88858, hot: 0xe8562a, hotLeg: 0xf47a3c, belly: 0xf4e4d0, reach: 1.25, claw: 0.72, wide: 0.32 });

/** 바닷가재. 날것은 검푸르고, 익으면 새빨갛다. half면 반으로 갈라 살이 보인다. spiny면 닭새우: 집게 없이 굵고 긴 더듬이와 등가시가 있다 */
export function lobster(half = false, spiny = false): THREE.BufferGeometry {
  const c = new Clay(), raw: [Hue, Hue] = spiny ? [0x7e2c22, 0xd89058] : [0x28404a, 0x8a6a4a], hot: [Hue, Hue] = spiny ? [0xd8401e, 0xf6a868] : [0xc8281a, 0xf08a58];
  const shade = (set: [Hue, Hue], p: THREE.Vector3) => mix(set[0], set[1], 0.35 * noise(p.x * 14 + 4, p.z * 14) + 0.5 * soft(0.1 - p.y, 0, 0.1));
  // x축을 따라 머리(+x)에서 꼬리로. 마디가 기와처럼 포개진다
  const N = 6, body = (u: number, v: number) => {
    const x = lerp(0.46, -0.42, u), b = v * Math.PI, head = u < 0.46, k = head ? 0 : (((u - 0.46) / 0.54) * N) % 1;
    const w = head ? 0.135 * soft(u, -0.05, 0.16) ** 0.7 * (1 + 0.1 * Math.sin(u * 6.5)) : lerp(0.128, 0.078, (u - 0.46) / 0.54) * (0.94 + 0.13 * k ** 1.6), groove = head ? 0.018 * bell(u - 0.24 - 0.03 * Math.sin(b), 0.012) : 0;
    return V(x, 0.02 + Math.sin(b) * (w * 1.02 - groove), -Math.cos(b) * (w - groove));
  };
  if (!half) c.sheet({ nu: 96, nv: 20, at: body, ...CRUST, mark: 1, color: (_u, _v, p) => shade(raw, p), cooked: (_u, _v, p) => shade(hot, p) });
  else { // 가른 면: 껍데기 테 안에 하얀 꼬리살과 내장
    c.sheet({ nu: 80, nv: 20, flip: true, at: (u, v) => { const p = body(u, v); p.y = 0.12 - p.y; return p; }, ...CRUST, mark: 1, color: (_u, _v, p) => shade(raw, p), cooked: (_u, _v, p) => shade(hot, p) });
    const meat = (puff: number) => (u: number, v: number) => { const uu = lerp(0.03, 0.98, u), e = body(uu, 1).z * 0.86, z = lerp(-e, e, v), k = 1 - (v * 2 - 1) ** 2, seg = uu > 0.46 ? Math.abs(Math.sin(((uu - 0.46) / 0.54) * N * Math.PI)) : 0.5; return V(lerp(0.46, -0.42, uu), 0.075 + k ** 0.5 * (0.03 + 0.035 * puff * seg) + 0.01 * noise(uu * 30, v * 6), z); };
    c.sheet({ nu: 70, nv: 14, at: meat(0), done: meat(1), kind: 'fiber', mark: 1, gloss: 0.96, thin: 0.5, color: (u, v) => (u < 0.42 ? mix(0x8a8a5a, 0x3a4a44, noise(u * 20, v * 6)) : 0xdcdcd0), cooked: (u, v) => (u < 0.42 ? mix(0xb8a04a, 0xe0703a, soft(noise(u * 20, v * 6), 0.35, 0.7)) : mix(0xfff6e8, 0xf4895c, 0.75 * soft(Math.abs(v - 0.5), 0.28, 0.5))) });
  }
  for (let k = -2; k <= 2; k++) c.blade({ nu: 8, nw: 9, at: (u, w) => { const a = k * 0.42, l = 0.19 - Math.abs(k) * 0.012, s = (u - 0.5) * 0.12 * Math.sin(Math.PI * (0.12 + 0.72 * w)) ** 0.6; return V(-0.41 - Math.cos(a) * w * l + Math.sin(a) * s, 0.045 - 0.022 * w - Math.abs(k) * 0.008, Math.sin(a) * w * l + Math.cos(a) * s); }, thick: (u) => 0.007 + 0.006 * Math.sin(u * Math.PI), color: (_, w) => mix(raw[0], raw[1], w * 0.6), cooked: (_, w) => mix(hot[0], hot[1], w * 0.6), ...CRUST });
  if (spiny && !half) for (let i = 0; i < 26; i++) { // 등딱지의 가시
    const x = 0.4 - (i % 7) * 0.052, a = -0.95 + 0.62 * Math.floor(i / 7) + 0.12 * (i % 2), w = 0.128, d = V(0.5, Math.cos(a), Math.sin(a)).normalize(), p = V(x, 0.02 + Math.cos(a) * w, Math.sin(a) * w), q = p.clone().addScaledVector(d, 0.034);
    c.limb([p.toArray() as P3, q.toArray() as P3], [0.011, 0.001], raw[1], { ...CRUST, cooked: hot[1], rows: 3, sides: 6 });
  }
  for (const z of [-1, 1]) {
    if (spiny) { // 굵은 더듬이는 뒤로 길게 휘고, 다리는 다섯 쌍이다
      c.limb([[0.4, 0.09, z * 0.06], [0.5, 0.12, z * 0.1], [0.56, 0.15, z * 0.13]], (t) => 0.036 * (1 - 0.3 * t) * (1 + 0.14 * Math.sin(t * 22)), raw[0], { ...CRUST, cooked: hot[0], sides: 12, rows: 14 });
      c.limb([[0.55, 0.15, z * 0.13], [0.6, 0.2, z * 0.22], [0.44, 0.24, z * 0.36], [0.02, 0.17, z * 0.43], [-0.36, 0.08, z * 0.37]], (t) => lerp(0.022, 0.004, t ** 0.7) * (1 + 0.1 * Math.sin(t * 90)), (t) => mix(raw[0], raw[1], 0.5 + 0.5 * Math.sin(t * 26)), { ...CRUST, cooked: (t) => mix(hot[0], hot[1], 0.35 + 0.35 * Math.sin(t * 26)), sides: 9, rows: 60 });
      for (let i = 0; i < 5; i++) c.limb([[0.32 - i * 0.07, 0.055, z * 0.09], [0.36 - i * 0.1, 0.12, z * 0.23], [0.34 - i * 0.13, 0.008, z * 0.35]], [0.017, 0.013, 0.004], (t) => mix(raw[0], raw[1], 0.5 + 0.5 * Math.sin(t * 15)), { ...CRUST, cooked: (t) => mix(hot[0], hot[1], 0.5 + 0.4 * Math.sin(t * 15)), sides: 7, rows: 12 });
      if (!half) c.ball([0.45, 0.13, z * 0.05], 0.022, 0x120e0c, { gloss: 1, seg: 12 });
      continue;
    }
    const arm: P3[] = [[0.36, 0.06, z * 0.09], [0.44, 0.09, z * 0.21], [0.55, 0.075, z * 0.22]];
    c.limb(arm, (t) => 0.036 * (1 + 0.35 * Math.sin(t * 7) ** 2), raw[0], { ...CRUST, cooked: hot[0], sides: 12, rows: 14 });
    c.within(place([0.54, 0.075, z * 0.22], [0, Math.PI / 2 + z * 0.12, 0]), () => claw(c, z > 0 ? 1.0 : 0.84, raw, hot, z > 0 ? 1 : 1.15));
    for (let i = 0; i < 4; i++) c.limb([[0.27 - i * 0.075, 0.055, z * 0.09], [0.29 - i * 0.1, 0.12, z * 0.24], [0.27 - i * 0.13, 0.008, z * 0.35]], [0.018, 0.014, 0.004], raw[0], { ...CRUST, cooked: hot[1], sides: 7, rows: 9 });
    c.limb([[0.46, 0.1, z * 0.03], [0.56, 0.24, z * 0.09], [0.42, 0.32, z * 0.24], [0.02, 0.24, z * 0.36]], [0.013, 0.009, 0.006, 0.0015], raw[1], { ...CRUST, cooked: hot[0], sides: 6, rows: 30 });
    if (!half) c.ball([0.455, 0.12, z * 0.045], 0.02, 0x120e0c, { gloss: 1, seg: 12 });
  }
  c.limb([[0.42, 0.1, 0], [0.49, 0.115, 0], [0.55, 0.13, 0]], [0.028, 0.017, 0.003], raw[0], { ...CRUST, cooked: hot[0], rows: 8, sides: 8 });
  return c.done();
}

/** 소라게: 나선 껍데기에서 붉은 집게와 다리가 나온다 */
export function hermit(): THREE.BufferGeometry {
  const c = new Clay(), raw: [Hue, Hue] = [0xa8583a, 0xe0b080], hot: [Hue, Hue] = [0xe24a20, 0xffb070];
  c.within(place([-0.08, 0.26, -0.06], [0.2, -0.5, 0.75], 0.86), () => spiral(c, { turns: 3.8, high: 0.6, wide: 0.46, round: 1.05, base: 0xecd4a8, band: 0xc07a48, lip: 0xfff0dc }));
  c.ball([0.14, 0.16, 0.16], [0.13, 0.085, 0.1], raw[0], { ...CRUST, cooked: hot[0], seg: 20 });
  for (const s of [-1, 1]) {
    c.limb([[0.2, 0.19, 0.2 + s * 0.035], [0.25, 0.27, 0.23 + s * 0.045]], [0.011, 0.01], raw[1], { ...CRUST, cooked: hot[1], rows: 5, sides: 7 });
    c.ball([0.255, 0.285, 0.232 + s * 0.046], 0.021, 0x14100e, { gloss: 1, seg: 12 });
    for (let i = 0; i < 2; i++) { const a = 0.2 + s * (0.85 + i * 0.5); c.limb([[0.16, 0.15, 0.17], [0.16 + Math.cos(a) * 0.17, 0.22, 0.17 + Math.sin(a) * 0.17], [0.16 + Math.cos(a) * 0.27, 0.1, 0.17 + Math.sin(a) * 0.27], [0.16 + Math.cos(a) * 0.32, 0.006, 0.17 + Math.sin(a) * 0.32]], [0.03, 0.028, 0.02, 0.004], (t) => mix(raw[0], raw[1], 0.5 + 0.5 * Math.sin(t * 16)), { ...CRUST, cooked: (t) => mix(hot[0], hot[1], 0.5 + 0.5 * Math.sin(t * 16)), sides: 9, rows: 18 }); }
    c.within(place([0.24, 0.1, 0.19 + s * 0.08], [0, 1.25 - s * 0.25, 0]), () => claw(c, s > 0 ? 0.62 : 0.46, raw, hot, 0.85));
  }
  return c.done();
}

import * as THREE from 'three';
import { place } from '../props/kit';
import { Clay, type Hue, type P3, TAU, V, bell, lerp, mix, noise, soft } from './clay';

/** 둥글게 썬 조각: 테두리 색과 속 무늬를 정한다. 살짝 휘고 두께가 있다 */
function wheel(c: Clay, r: number, thick: number, face: (k: number, a: number) => Hue, o: { rim?: Hue; oval?: number; wob?: number; arc?: number; hot?: (k: number, a: number) => Hue; dish?: number; hole?: number; gloss?: number; thin?: number; nv?: number } = {}): void {
  const { arc = TAU, oval = 1, wob = 0.03, dish = 0, hole = 0 } = o, N = 18;
  const at = (hot: number) => (u: number, v: number) => { const i = u * N, a = v * arc, w = r * (1 + wob * Math.sin(a * 3 + 1) + wob * 0.6 * Math.sin(a * 7)), k = i < 7 ? i / 7 : i > 11 ? (18 - i) / 7 : 1, e = i <= 7 ? 1 : i >= 11 ? -1 : (9 - i) / 2, q = lerp(hole, 1, k) * (Math.abs(e) < 1 ? 1.03 : 1); return V(Math.cos(a) * w * q, thick * (0.5 + 0.5 * e) + (dish + 0.02 * hot) * k * k * Math.cos(a * 2), Math.sin(a) * w * q * oval); };
  const hue = (f: (k: number, a: number) => Hue) => (u: number, v: number) => { const i = u * N, k = i < 7 ? i / 7 : i > 11 ? (18 - i) / 7 : 1; return i > 7.5 && i < 10.5 ? o.rim ?? f(1, v * arc) : f(k, v * arc); };
  c.sheet({ nu: N, nv: o.nv ?? 40, wrapV: arc === TAU, flip: true, at: at(0), done: at(1), color: hue(face), cooked: hue(o.hot ?? face), gloss: o.gloss ?? 0.92, thin: o.thin ?? 0.55 });
  if (arc !== TAU) for (const v of [0, 1]) c.sheet({ nu: 3, nv: 3, flip: v === 1, at: (p, q) => { const a = v * arc, k = lerp(hole, 1, p); return V(Math.cos(a) * r * k, thick * q, Math.sin(a) * r * k * oval); }, color: (p) => face(p, v * arc), gloss: 0.92, thin: 0.5 });
}
/** 도톰하고 모서리가 둥근 토막 */
const chunk = (c: Clay, [x, y, z]: P3, color: Hue, hot: Hue, o: { round?: number; gloss?: number; thin?: number; kind?: 'smooth' | 'fiber' | 'bread'; mark?: number; seed?: number } = {}) => { const k = o.round ?? 0.4; c.ball([0, y / 2, 0], [x / 2, y / 2, z / 2], (q) => mix(color, new THREE.Color(color).multiplyScalar(0.86), noise(q.x * 3 + (o.seed ?? 0), q.z * 3)), { seg: 22, ...o, cooked: (q) => mix(hot, new THREE.Color(hot).multiplyScalar(0.8), noise(q.x * 3 + 1, q.z * 3)), lump: (d) => (Math.abs(d.x) ** (2 / k) + Math.abs(d.y) ** (2 / k) + Math.abs(d.z) ** (2 / k)) ** (-k / 2) * (1 + 0.05 * (noise(d.x * 2 + (o.seed ?? 0), d.y * 2 + d.z) - 0.5)) - 1 }); };
/** 잎 하나. 가운데가 도톰하고 가장자리가 물결친다 */
function leaf(c: Clay, long: number, wide: number, tone: [Hue, Hue], o: { frill?: number; curl?: number; tooth?: number; seed?: number; hot?: [Hue, Hue] } = {}): void {
  const { frill = 0.1, curl = 0.2, tooth = 0, seed = 0 } = o;
  const at = (hot: number) => (u: number, w: number) => { const q = w * 2 - 1, W = wide * 0.5 * Math.sin(Math.PI * Math.min(1, 0.06 + 0.92 * u ** 0.8)) ** 0.75 * (1 + tooth * Math.abs(Math.sin(u * 22))) * (1 - 0.18 * hot); return V((u - 0.5) * long * (1 - 0.1 * hot), 0.02 + curl * long * (0.25 - (u - 0.5) ** 2) * 0.5 + 0.12 * Math.abs(q) ** 1.4 * W + frill * wide * Math.abs(q) ** 2 * Math.sin(u * 19 + q * 2 + seed) * (1 - 0.4 * hot), q * W + 0.04 * long * Math.sin(u * 3 + seed)); };
  const hue = (t: [Hue, Hue]) => (u: number, w: number) => mix(mix(t[0], t[1], 0.75 * bell(w - 0.5, 0.12) + 0.3 * noise(u * 8 + seed, w * 6)), t[0], 0.3 * Math.abs(w - 0.5) * 2);
  c.blade({ nu: 34, nw: 10, at: at(0), done: at(1), thick: (_, w) => 0.004 + 0.012 * bell(w - 0.5, 0.08) * (wide / 0.2), kind: 'leaf', mark: 0.8, gloss: 0.78, thin: 0.6, color: hue(tone), cooked: hue(o.hot ?? [mix(tone[0], 0x3a4a14, 0.35), tone[1]]), coord: (u, v) => { const w = v < 0.5 ? v * 2 : 2 - v * 2; return [(w - 0.5) * 1.5, u * 1.2, seed]; } });
}
/** 귤류를 썬 단면: 껍질, 흰 속껍질, 방사형 알갱이 */
const citrus = (k: number, a: number): Hue => { const s = Math.abs(((a / TAU) * 9 + 100) % 1 - 0.5) * 2; return k > 0.95 ? 0xf2c21c : k > 0.84 ? 0xfffbe4 : k < 0.1 ? 0xfff8dc : s > 0.88 ? 0xfffbe6 : mix(0xffe65a, 0xf8cf2c, noise(a * 9, k * 7)); };

/** 부재료 하나를 냄비에 들어가는 모습으로. 크기는 실제 화면 단위 */
const MAKE: Record<string, (c: Clay, i: number) => void> = {
  마늘: (c, i) => wheel(c, 0.062, 0.02, (k, a) => mix(0xfff6dc, 0xe8d8a4, bell(k - 0.25, 0.12) * (0.6 + 0.4 * Math.cos(a))), { oval: 0.68 + 0.1 * (i % 2), wob: 0.05, hot: (k) => mix(0xf4d890, 0xb8742a, soft(k, 0.45, 1)), nv: 26 }), // 편 썬 마늘
  양파: (c) => { for (let k = 0; k < 3; k++) { const r = 0.12 - k * 0.028; c.blade({ nu: 18, nw: 3, at: (u, w) => { const a = lerp(0.3, 2.85, u); return V(Math.cos(a) * r, 0.012 + w * 0.052 * Math.sin(u * Math.PI) ** 0.5, Math.sin(a) * r * 0.75 - 0.05); }, up: V(0, 0, 1), thick: () => 0.0075, color: (u) => mix(0xfdfaf0, 0xe4ecd0, Math.abs(u - 0.5) * 1.4), cooked: (_, w) => mix(0xf6dfa6, 0xc88a3c, w * 0.7), gloss: 0.96, thin: 0.85 }); } },
  생강: (c, i) => { for (let k = 0; k < 4; k++) c.within(place([0, 0.005 + k * 0.006, 0], [0, k * 0.8 + i, 0.06 * (k % 2)]), () => c.blade({ nu: 10, nw: 2, at: (u, w) => V((u - 0.5) * 0.16, 0.012 * Math.sin(u * 4), (w - 0.5) * 0.018), thick: () => 0.007, color: () => mix(0xf6e6a8, 0xe8cc80, k / 4), cooked: () => 0xd8a850, gloss: 0.85, thin: 0.5 })); },
  대파: (c, i) => { const g = i % 3; wheel(c, 0.05, 0.034, (k) => mix(g ? 0xd8ecb0 : 0xfafcf0, g ? 0x5f9a34 : 0xdcecc0, soft(k, 0.4, 1)), { hole: 0.52, rim: [0xeaf2d0, 0x6fae3c, 0x4f8a2c][g], wob: 0.05, nv: 24, thin: 0.6 }); if (g) c.within(place([0.004, 0.004, 0.002]), () => wheel(c, 0.024, 0.026, () => 0xcfe89c, { hole: 0.5, rim: 0x9acb58, nv: 16 })); },
  고추: (c, i) => { wheel(c, 0.042, 0.026, (k) => mix(0xf6a08a, 0xd8281a, soft(k, 0.5, 0.95)), { hole: 0.5, rim: i % 3 ? 0xd4240f : 0x4f9a2c, nv: 22, oval: 0.86 }); for (let k = 0; k < 3; k++) c.ball([Math.cos(k * 2.1) * 0.017, 0.018, Math.sin(k * 2.1) * 0.014], [0.008, 0.003, 0.006], 0xffeeb8, { seg: 8, gloss: 0.7 }); },
  무: (c) => wheel(c, 0.17, 0.052, (k) => mix(0xfcfcf4, 0xe8eedc, bell(k - 0.88, 0.05)), { arc: Math.PI, rim: 0xf4f6ea, hot: (k) => mix(0xf4e6c0, 0xe0c890, k), thin: 0.8, gloss: 0.94, nv: 24 }),
  감자: (c, i) => chunk(c, [0.17, 0.11, 0.13], 0xf6dc8c, 0xf4cc68, { round: 0.34, kind: 'fiber', mark: 0.4, thin: 0.35, gloss: 0.72, seed: i }),
  토마토: (c) => { const R = 0.115; c.sheet({ nu: 12, nv: 22, at: (u, v) => { const a = lerp(-0.62, 0.62, v), b = lerp(-1.5, 1.5, u); return V(Math.sin(b) * R, 0.02 + Math.cos(b) * Math.cos(a) * R * 1.05, Math.cos(b) * Math.sin(a) * R * 1.25); }, flip: true, color: () => 0xdc2c18, cooked: () => 0xc42e14, gloss: 1, thin: 0.5 }); for (const s of [-1, 1]) c.sheet({ nu: 12, nv: 10, flip: s < 0, at: (u, v) => { const b = lerp(-1.5, 1.5, u), a = s * 0.62 * 1; return V(Math.sin(b) * R, 0.02 + v * Math.cos(b) * Math.cos(a) * R * 1.05, v * Math.cos(b) * Math.sin(a) * R * 1.25); }, color: (u, v) => { const seed = bell(v - 0.6, 0.2) * bell(Math.abs(u - 0.5) - 0.2, 0.1); return v > 0.88 ? 0xe23a20 : seed > 0.5 ? mix(0xf6a844, 0xffe08a, noise(u * 60, v * 30)) : 0xf2745a; }, gloss: 1, thin: 0.6 }); }, // 웨지로 썬 토마토
  레몬: (c) => wheel(c, 0.135, 0.032, citrus, { rim: 0xf4c81e, wob: 0.012, thin: 0.8, nv: 72 }),
  버섯: (c) => { // 갓과 기둥이 보이게 세로로 썬 조각
    c.blade({ nu: 40, nw: 8, wrap: true, at: (u, w) => { const a = u * TAU, x = Math.cos(a), z = Math.sin(a), cap = z < 0.1, k = cap ? 1 : 0.42 + 0.5 * bell(z - 0.1, 0.18); return V(x * 0.13 * k * w, 0.016, (cap ? z * 0.1 - 0.02 : z * 0.13 - 0.02) * w); }, thick: (_, w) => 0.014 * (1 - 0.3 * w ** 6), color: (u, w) => mix(0xf8ecd4, 0x9a6a40, soft(w, 0.82, 1) * (Math.sin(u * TAU) < 0.1 ? 1 : 0.2)), cooked: (u, w) => mix(0xd8a868, 0x6a3e1c, soft(w, 0.7, 1) * (Math.sin(u * TAU) < 0.1 ? 1 : 0.35)), gloss: 0.88, thin: 0.35 });
  },
  허브: (c, i) => { c.limb([[-0.11, 0.015, 0], [0, 0.03, 0.01], [0.1, 0.025, 0]], [0.006, 0.005, 0.003], 0x5a8a34, { rows: 8, sides: 6 }); for (let k = 0; k < 6; k++) { const t = k / 5, s = k % 2 ? 1 : -1; c.within(place([lerp(-0.06, 0.11, t) + 0.02, 0.02, s * 0.032 * (1.3 - t)], [0, s * -(0.9 - 0.7 * t), 0.15]), () => leaf(c, 0.095 - 0.02 * t, 0.055, [0x3f7a24, 0x8fc458], { tooth: 0.12, seed: k + i, frill: 0.06 })); } },
  채소: (c, i) => { const tone = ([[0x6fae38, 0xd4eca0], [0x4f8f2c, 0xbfe088], [0x8a3f5c, 0xd8e8b0]] as [Hue, Hue][])[i % 3]; leaf(c, 0.36, 0.24, tone, { frill: 0.22, tooth: 0.2, seed: i, curl: 0.35 }); },
  김치: (c, i) => { for (let k = 0; k < 2; k++) c.within(place([0, k * 0.022, k * 0.03], [0, k * 0.5, 0]), () => leaf(c, 0.24, 0.15, [k ? 0xe8582a : 0xd23c1c, 0xf6e2b0], { frill: 0.2, seed: i + k * 3, tooth: 0.1, hot: [0xc4401c, 0xf0c080] })); },
  김: (c, i) => { for (let k = 0; k < 3; k++) c.within(place([0, 0.01 + k * 0.008, (k - 1) * 0.03], [0, k * 0.5 + i, 0]), () => c.blade({ nu: 14, nw: 2, at: (u, w) => V((u - 0.5) * 0.17, 0.018 * Math.sin(u * 6 + k), (w - 0.5) * 0.024), thick: () => 0.002, color: (u) => mix(0x14241c, 0x2c4a34, noise(u * 20, k)), gloss: 0.7 })); },
  버터: (c) => { // 네모난 버터 조각이 녹아 퍼진다
    const at = (hot: number) => (u: number, v: number) => { const a = v * TAU, k = u * 2, top = k < 1, q = (n: number) => Math.sign(n) * Math.abs(n) ** lerp(0.28, 0.9, hot), r = top ? k : 1, w = lerp(0.1, 0.17, hot) * (1 + 0.14 * hot * Math.sin(a * 3)); return V(q(Math.cos(a)) * w * r, top ? lerp(0.085, 0.022, hot) * (1 - 0.06 * k ** 8 - hot * 0.7 * k * k) : lerp(0.08, 0.005, hot) * (2 - k), q(Math.sin(a)) * w * 0.78 * r); };
    c.sheet({ nu: 22, nv: 40, wrapV: true, flip: true, at: at(0), done: at(1), color: () => 0xffe07a, cooked: (u) => mix(0xffd85a, 0xf2b43c, u), gloss: 0.94, thin: 0.75 });
  },
  치즈: (c) => { const at = (hot: number) => (u: number, w: number) => { const x = u - 0.5, z = w - 0.5, e = Math.max(Math.abs(x), Math.abs(z)) * 2; return V(x * 0.42, 0.02 - 0.05 * hot * e ** 3 + 0.012 * hot * Math.sin(u * 9) * Math.cos(w * 8) + 0.02 * (1 - hot) * x * x * 4, z * 0.42 * (1 + 0.05 * hot)); }; c.blade({ nu: 18, nw: 14, at: at(0), done: at(1), thick: () => 0.012, color: () => 0xffcc3c, cooked: (u, w) => mix(0xffc83a, 0xf6a024, noise(u * 6, w * 6)), gloss: 0.88, thin: 0.6 }); },
  두부: (c, i) => chunk(c, [0.19, 0.13, 0.17], 0xfffaea, 0xfdf0d2, { round: 0.26, kind: 'fiber', mark: 0.3, thin: 0.4, gloss: 0.8, seed: i }),
  달걀: (c) => { // 깨뜨린 달걀
    const w = (hot: number) => (u: number, v: number) => { const a = v * TAU, r = 0.2 * u * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5)); return V(Math.cos(a) * r, lerp(0.028, 0.034, hot) * (1 - u ** 4) + 0.004, Math.sin(a) * r * 0.86); };
    c.sheet({ nu: 12, nv: 40, wrapV: true, flip: true, at: w(0), done: w(1), color: (u) => mix(0xf6f0d0, 0xf0ecd8, u), cooked: (u) => mix(0xfffdf6, 0xf0d8a4, soft(u, 0.85, 1)), gloss: 1, thin: 0.9 });
    c.ball([0.02, 0.045, 0.01], [0.075, 0.048, 0.075], 0xffb21c, { gloss: 1, thin: 0.6, seg: 24, cooked: 0xffa814 });
  },
};
/** 되직한 장이나 고추냉이 한 숟갈: 위로 말려 솟은 모양 */
const dollop = (tone: Hue, gritty = 0.4) => (c: Clay) => { const at = (hot: number) => (u: number, v: number) => { const a = v * TAU, k = 1 - u, r = lerp(0.105, 0.13, hot) * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.5) * (1 + 0.07 * Math.sin(a * 3 + u * 9)) * (u < 0.12 ? 0.4 + u * 5 : 1), y = lerp(0.12, 0.05, hot) * k ** 0.75 * (1 + 0.1 * Math.sin(u * 14 + a)); return V(Math.cos(a) * r + 0.03 * k * k, y + 0.004, Math.sin(a) * r); }; c.sheet({ nu: 22, nv: 34, wrapV: true, flip: true, at: at(0), done: at(1), color: (u) => mix(tone, new THREE.Color(tone).multiplyScalar(0.76), 0.5 + 0.5 * Math.sin(u * 14)), kind: 'fiber', mark: gritty, gloss: 0.94, thin: 0.2 }); };
Object.assign(MAKE, { 고추장: dollop(0xb8200f), 된장: dollop(0xa8702c, 1), 고추냉이: dollop(0x9ec45c, 0.8), 마요네즈: dollop(0xfff3cc, 0.1) });

const cache = new Map<string, THREE.BufferGeometry>();
export const hasBit = (name: string) => name in MAKE;
/** 부재료 조각. 같은 이름도 i에 따라 조금씩 다르다 */
export function bit(name: string, i = 0): THREE.BufferGeometry {
  const key = `${name}${i}`;
  let g = cache.get(key);
  if (!g) { const c = new Clay(); MAKE[name](c, i); g = c.done(); cache.set(key, g); }
  return g;
}
/** 튀긴 감자 스틱 */
export function fry(i = 0): THREE.BufferGeometry { const c = new Clay(), b = 0.03 * Math.sin(i * 2.7); c.limb([[-0.2, 0.03, 0], [0, 0.03 + Math.abs(b), b], [0.2, 0.03, 0]], (_, a) => 0.036 * (1 + 0.16 * Math.abs(Math.cos(a * 2)) ** 3), (t) => mix(0xffc83c, 0xe88a18, 0.5 * noise(t * 9, i) + 0.6 * soft(Math.abs(t - 0.5), 0.4, 0.5)), { kind: 'fiber', mark: 0.7, gloss: 0.6, sides: 12, rows: 12 }); return c.done(); }

/** 빵. 겉은 노릇한 껍질, 자른 면은 폭신한 속 */
export function bread(part: 'top' | 'bottom' | 'roll' | 'toast' | 'bagelTop' | 'bagelBottom' | 'taco', seed = 0): THREE.BufferGeometry {
  const c = new Clay(), crust = (k: number) => mix(0xe0a052, 0x9c5420, k), crumb = 0xfbeacb;
  if (part === 'top' || part === 'bottom') {
    const R = 0.62, H = part === 'top' ? 0.4 : 0.17;
    c.sheet({ nu: 30, nv: 64, wrapV: true, flip: true, at: (u, v) => { const a = v * TAU, k = u * 1.32; if (k <= 1) { const b = k * Math.PI * 0.5; return part === 'top' ? V(Math.cos(a) * Math.sin(b) ** 0.86 * R, 0.05 + H * Math.cos(b) ** 0.82, Math.sin(a) * Math.sin(b) ** 0.86 * R) : V(Math.cos(a) * R * 0.97 * k, H + 0.006 * noise(k * 20, a * 3), Math.sin(a) * R * 0.97 * k); } const q = (k - 1) / 0.32; return part === 'top' ? V(Math.cos(a) * R * (1 - q), 0.05 - 0.05 * Math.sin(Math.min(1, q * 4) * 1.57), Math.sin(a) * R * (1 - q)) : V(Math.cos(a) * R * (1 - 0.2 * q ** 3) * (0.97 + 0.05 * Math.sin(q * 3)), H * (1 - q), Math.sin(a) * R * (1 - 0.2 * q ** 3) * (0.97 + 0.05 * Math.sin(q * 3))); }, color: (u, v) => { const k = u * 1.32; return part === 'top' ? (k > 1.02 ? crumb : mix(crust(0.75 - 0.75 * k ** 3), 0xf0c080, 0.35 * noise(v * 20, k * 6))) : k < 0.97 ? crumb : crust(0.25); }, kind: 'bread', mark: 0.35, gloss: part === 'top' ? 0.62 : 0.2, thin: 0.15 });
    if (part === 'top') for (let i = 0; i < 46; i++) { const a = i * 2.4 + 0.3 * noise(i, 1), b = 1.12 * Math.sqrt((i + 0.4) / 46), n = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)), p = V(Math.sin(b) ** 0.86 * Math.cos(a) * R, 0.052 + H * Math.cos(b) ** 0.82, Math.sin(b) ** 0.86 * Math.sin(a) * R), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i * 1.9)); c.within(new THREE.Matrix4().compose(p, q, V(1, 1, 1)), () => c.ball([0, 0, 0], [0.03, 0.01, 0.017], 0xfff2d0, { seg: 9, gloss: 0.6, lump: (d) => -0.25 * soft(d.x, 0.2, 1) * Math.abs(d.z) })); }
  } else if (part === 'roll') { // 핫도그 모양 빵: 가운데가 갈라져 있다
    c.limb([[-0.78, 0.2, 0], [-0.3, 0.215, 0], [0.3, 0.215, 0], [0.78, 0.2, 0]], (t, a) => 0.3 * Math.sin(Math.PI * lerp(0.17, 0.83, t)) ** 0.4 * (1 - 0.42 * bell(Math.sin(a) - 1, 0.18) - 0.42 * bell(Math.sin(a) + 1, 0.0001)), (t, a) => (Math.sin(a) > 0.8 ? crumb : mix(crust(0.55), 0xf4c888, 0.5 * noise(t * 8, a * 2))), { kind: 'bread', mark: 0.4, gloss: 0.5, sides: 40, rows: 40, flat: 0.8 });
  } else if (part === 'toast') {
    c.sheet({ nu: 20, nv: 60, wrapV: true, flip: true, at: (u, v) => { const a = v * TAU, p = (n: number) => Math.sign(n) * Math.abs(n) ** 0.55, x = p(Math.cos(a)) * 0.6, z = p(Math.sin(a)) * 0.34 * (1 + 0.06 * Math.sin(a * 5 + seed)), k = u * 3; return k < 1 ? V(x * k, 0.13 + 0.008 * noise(x * k * 12 + 9, z * k * 12), z * k) : k < 2 ? V(x * 1.02, 0.13 * (2 - k), z * 1.02) : V(x * (3 - k), 0, z * (3 - k)); }, color: (u, _v, p) => (u < 0.31 ? mix(crumb, 0xd89a50, 0.75 * soft(noise(p.x * 7, p.z * 7), 0.35, 0.75)) : crust(0.7)), kind: 'bread', mark: 1.1, gloss: 0.25 });
  } else if (part === 'taco') { // 접힌 또띠아
    c.blade({ nu: 40, nw: 26, at: (u, w) => { const a = u * TAU * 0.5 - Math.PI / 2, s = (w * 2 - 1), x = Math.sin(a) * 0.5, reach = Math.cos(a) * 0.52, y = Math.abs(s) * reach; return V(x, 0.03 + (y < 0.1 ? (y * y) / 0.2 : y - 0.05), Math.sign(s) * (0.03 + 0.1 * Math.min(1, y / 0.12) ** 0.6 + 0.06 * y) + 0.012 * Math.sin(u * 14 + s * 3)); }, up: V(0, 0, 1), thick: () => 0.011, color: (u, w) => mix(0xf4dc9c, 0xb8742c, soft(noise(u * 16 + seed, w * 16), 0.55, 0.8) * 0.75), kind: 'bread', mark: 0.5, gloss: 0.3, thin: 0.25 });
  } else {
    const top = part === 'bagelTop', R = 0.4, r = 0.24; // 베이글 반쪽
    c.sheet({ nu: 60, nv: 24, wrapU: true, wrapV: true, flip: true, at: (u, v) => { const a = u * TAU, b = v * TAU, y = Math.sin(b) * r * 0.72; return V(Math.cos(a) * (R + Math.cos(b) * r), top ? Math.max(0, y) : 0.14 + Math.min(0, y) * 0.8, Math.sin(a) * (R + Math.cos(b) * r)); }, color: (u, v) => ((top ? Math.sin(v * TAU) > 0.02 : Math.sin(v * TAU) < -0.02) ? mix(crust(0.6), 0xe8ac60, 0.6 * noise(u * 24, v * 7)) : crumb), kind: 'bread', mark: 0.4, gloss: 0.55 });
    if (top) for (let i = 0; i < 40; i++) { const a = i * 2.4, b = 0.7 + 1.7 * noise(i * 3.1, 2); c.within(place([Math.cos(a) * (R + Math.cos(b) * r), Math.sin(b) * r * 0.73, Math.sin(a) * (R + Math.cos(b) * r)], [0.4, i, 0.2]), () => c.ball([0, 0, 0], [0.022, 0.008, 0.013], i % 3 ? 0xfff0cc : 0x2a2420, { seg: 8, gloss: 0.5 })); }
  }
  return c.done();
}
/** 완자. 겉은 튀겨지고 윗면에 소스를 끼얹는다 */
export function ball(sauce = true, seed = 0): THREE.BufferGeometry {
  const c = new Clay();
  c.ball([0, 0.2, 0], [0.215, 0.2, 0.215], 0xf4deaa, { kind: 'bread', mark: 0.7, gloss: 0.6, seg: 34, lump: (d) => 0.05 * noise(d.x * 3 + seed, d.z * 3) - 0.02, cooked: (d) => mix(0xd8923c, 0x8f4a18, 0.7 * noise(d.x * 4 + seed, d.y * 5 + d.z * 3)) });
  if (sauce) c.sheet({ nu: 14, nv: 44, wrapV: true, flip: true, at: (u, v) => { const a = v * TAU, b = u * (1.02 + 0.26 * Math.sin(a * 5 + seed) ** 3), r = 0.222; return V(Math.sin(b) * Math.cos(a) * r, 0.2 + Math.cos(b) * 0.21 - (u > 0.98 ? 0.01 : 0), Math.sin(b) * Math.sin(a) * r); }, color: () => 0x4a1a0a, gloss: 1, thin: 0.1 });
  return c.done();
}

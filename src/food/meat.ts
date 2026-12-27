import * as THREE from 'three';
import { Clay, type Hue, TAU, V, bell, clamp, lerp, mix, noise, soft } from './clay';

/** 살덩이의 색: 날것, 익은 것, 지방의 세기, 껍질 */
export interface Meat { raw: Hue; hot: Hue; fat: number; skin?: Hue; rind?: Hue; thin?: number }
export const MEAT: Record<string, Meat> = {
  salmon: { raw: 0xf56a34, hot: 0xf59a6c, fat: 0.8, skin: 0x5a6e78 }, trout: { raw: 0xf07c4c, hot: 0xf4aa80, fat: 0.7, skin: 0x7a8a78 }, tuna: { raw: 0xe0626a, hot: 0xb88474, fat: 1.05 },
  marlin: { raw: 0xe08a72, hot: 0xe6c4a4, fat: 0.45, skin: 0x2c4468 }, swordfish: { raw: 0xecb49a, hot: 0xf0d2ac, fat: 0.4, skin: 0x4a5058 }, yellowtail: { raw: 0xf0a89c, hot: 0xf2d8c0, fat: 0.7, skin: 0x6a8494, rind: 0xa83a40 },
  whale: { raw: 0x8a1f2c, hot: 0x6a4238, fat: 0.35, rind: 0xf6e4d6 }, dolphin: { raw: 0x8e2430, hot: 0x70483c, fat: 0.35, rind: 0xf4e2d4 }, orca: { raw: 0x7e1c28, hot: 0x664034, fat: 0.4, rind: 0xf6e8dc },
  turtle: { raw: 0xb0564a, hot: 0x9a6a4c, fat: 0.5 }, manta: { raw: 0xe6b4a8, hot: 0xf2dcc4, fat: 0.35, skin: 0x2a3a50 }, stingray: { raw: 0xeec4ba, hot: 0xf6e6d4, fat: 0.35, skin: 0x8a6e4c },
  blacktip: { raw: 0xeec0b4, hot: 0xf4e2cc, fat: 0.4, skin: 0x8a8480 }, hammerhead: { raw: 0xeabcb0, hot: 0xf2dfc8, fat: 0.4, skin: 0x70808a }, whaleShark: { raw: 0xecc4b8, hot: 0xf4e4d0, fat: 0.4, skin: 0x2a4866 },
  mackerel: { raw: 0xd0787a, hot: 0xe0c4ae, fat: 0.45, skin: 0x4f7a80, rind: 0x8a2c34 }, jack: { raw: 0xe8a09a, hot: 0xf0d6c0, fat: 0.45, skin: 0x8a9a9a, rind: 0xb0444c }, sardine: { raw: 0xcc7c7e, hot: 0xe0c4ae, fat: 0.4, skin: 0x5a7f94 },
  eel: { raw: 0xf2d6c0, hot: 0xb86c30, fat: 0.3, skin: 0x4a4c34 }, conger: { raw: 0xf8e6da, hot: 0xc88848, fat: 0.3, skin: 0x8a7a68 }, moray: { raw: 0xf6e6da, hot: 0xe8c898, fat: 0.35, skin: 0x8a6a30 },
  oarfish: { raw: 0xf4dcd6, hot: 0xfaf0e0, fat: 0.35, skin: 0xb4c0c8, rind: 0xe0888c }, coelacanth: { raw: 0xf2d2c6, hot: 0xf6e4cc, fat: 0.45, skin: 0x34506e }, alfonsino: { raw: 0xf8d0c4, hot: 0xfdf0e0, fat: 0.45, skin: 0xe0402c, rind: 0xe8503c },
};
export const meatOf = (id: string): Meat => MEAT[id] ?? { raw: 0xf0b8a4, hot: 0xf8e8cc, fat: 0.62, skin: 0xb0a498, rind: 0xd8645c, thin: 0.7 };

/** 도톰한 살덩이 한 토막. x0~x1 구간만 만들어 잘라도 이어진다. 폭 z, 높이 y */
interface Loaf { long: number; wide: number; high: number; x0?: number; x1?: number; seed?: number; ends?: boolean; round?: number; slope?: number }
export function loaf(meat: Meat, o: Loaf): THREE.BufferGeometry {
  const c = new Clay(), { long, wide, high, x0 = 0, x1 = 1, seed = 0, round = 0.5, slope = 0.42 } = o, sides = 44;
  // 단면: 위는 볼록하고 아래는 평평한 살의 옆모습
  const ring = (t: number, a: number, hot: number, k = 1) => {
    const cx = Math.cos(a), sy = Math.sin(a), p = (n: number) => Math.sign(n) * Math.abs(n) ** round, end = Math.max(0, Math.abs(t - 0.5) * 2 - 0.5), taper = 1 - (t > 0.5 ? 0.62 : 0.3) * end ** 1.5;
    const z = (p(cx) * (wide / 2) * taper + 0.05 * wide * Math.sin(t * 4 + seed)) * (1 + 0.05 * noise(t * 5 + seed, 1)) * (1 - 0.05 * hot), y = p(sy) * (high / 2) * (sy > 0 ? 1 - slope * soft(p(cx), -0.2, 1) + 0.06 * noise(t * 6 + seed, cx * 2 + 4) : 1) * taper * (1 + 0.1 * hot * (1 - Math.abs(cx)));
    return V((t - 0.5) * long * (1 - 0.03 * hot), high / 2 + y * k, z * k);
  };
  const skinned = (a: number) => meat.skin !== undefined && Math.sin(a) < -0.5; // 껍질은 바닥 쪽
  const hue = (hot: boolean) => (_u: number, v: number, p: THREE.Vector3) => { const a = v * TAU; if (skinned(a)) return hot ? mix(meat.skin!, 0x6a4020, 0.4) : meat.skin!; const base = hot ? meat.hot : meat.raw, rind = meat.rind !== undefined ? soft(-Math.sin(a), 0.1, 0.5) : 0; return mix(mix(base, new THREE.Color(base).multiplyScalar(0.8), 0.5 * noise(p.x * 5 + seed, p.z * 6)), meat.rind ?? 0, 0.7 * rind); };
  const coord = (p: THREE.Vector3): [number, number, number] => [p.x + seed * 0.37, p.y * 1.3, p.z + 0.12];
  const fin = { kind: 'muscle' as const, gloss: 0.94, thin: meat.thin ?? 0.5, mark: meat.fat };
  // 끝을 둥글린 옆면과 단면을 한 장으로
  const rows = Math.max(6, Math.round((x1 - x0) * 26)), cap = 7, N = rows + cap * 2;
  const at = (hot: number) => (u: number, v: number) => {
    const i = Math.round(u * N), a = v * TAU, edge = 0.02;
    if (i >= cap && i <= cap + rows) return ring(lerp(x0 + edge * 0.4, x1 - edge * 0.4, (i - cap) / rows), a, hot);
    const lead = i < cap, k = (lead ? i : N - i) / cap, q = ring(lead ? x0 : x1, a, hot, k < 0.86 ? k * 1.1 : 0.985), bulge = 0.012 * (1 - k * k) * (1 + 1.4 * hot);
    q.x += (lead ? -1 : 1) * (k < 0.86 ? bulge : 0) ;
    return q;
  };
  c.sheet({ nu: N, nv: sides, wrapV: true, at: at(0), done: at(1), ...fin, color: (u, v, p) => { const i = Math.round(u * N), k = Math.min(i, N - i) / cap; return k < 0.95 ? hue(false)(u, 0.25, p) : hue(false)(u, v, p); }, cooked: (u, v, p) => { const i = Math.round(u * N), k = Math.min(i, N - i) / cap; return k < 0.95 ? hue(true)(u, 0.25, p) : hue(true)(u, v, p); }, coord: (_u, _v, p) => coord(p) });
  return c.done();
}

/** 회 한 점: 비스듬히 저민 얇은 살. bend만큼 아래로 휜다 */
export function slice(meat: Meat, o: { long?: number; wide?: number; thick?: number; bend?: number; seed?: number; curl?: number } = {}): THREE.BufferGeometry {
  const c = new Clay(), { long = 0.62, wide = 0.27, thick = 0.05, bend = 0, seed = 0, curl = 0 } = o;
  const plan = (u: number, w: number) => { const q = u * 2 - 1, tip = 1 - 0.32 * Math.abs(q) ** 3 - (q > 0 ? 0.12 * q ** 4 : 0); return [q * (long / 2) + 0.06 * (w - 0.5) * wide, (w - 0.5) * wide * tip * (1 + 0.05 * Math.sin(q * 5 + seed))]; };
  const at = (hot: number) => (u: number, v: number) => {
    const b = v * TAU, w = 0.5 - 0.5 * Math.sign(Math.cos(b)) * Math.abs(Math.cos(b)) ** 0.5, e = Math.sign(Math.sin(b)) * Math.abs(Math.sin(b)) ** 0.6, [x, z] = plan(u, w), k = Math.max(0, Math.sin(Math.PI * u)) ** 0.24, q = x / (long / 2);
    return V(x * (1 - 0.05 * hot), thick / 2 + e * (thick / 2) * k * (1 + 0.2 * hot) - bend * q * q * (1 + 0.25 * q) - 0.5 * bend * (2 * (w - 0.5)) ** 2 * 0.5 + curl * Math.sin(q * 2.2 + seed) * 0.03 + 0.05 * hot * q * q, z * (1 - 0.05 * hot));
  };
  const edge = (v: number) => (meat.rind !== undefined || meat.skin !== undefined ? bell(Math.cos(v * TAU) - 1, 0.35) : 0);
  const hue = (hot: boolean) => (_u: number, v: number, p: THREE.Vector3) => { const base = hot ? meat.hot : meat.raw; return mix(mix(base, new THREE.Color(base).multiplyScalar(0.84), 0.5 * noise(p.x * 6 + seed, p.z * 9)), meat.rind ?? mix(base, 0xb8444c, 0.4), 0.8 * edge(v)); };
  c.sheet({ nu: 30, nv: 28, wrapV: true, at: at(0), done: at(1), flip: true, kind: 'muscle', gloss: 1, thin: meat.thin ?? 0.55, mark: meat.fat, color: hue(false), cooked: hue(true), coord: (_u, _v, p) => [p.x + seed * 0.41, p.y, p.z + 0.13] });
  return c.done();
}

/** 길쭉한 것을 가로로 토막 낸 한 조각. ring은 몸의 단면, 자른 면에는 속살이 보인다 */
export interface Log { ring: (t: number, a: number, hot: number) => THREE.Vector3; axis: (t: number, hot: number) => THREE.Vector3; side: (t: number, a: number) => Hue; sideHot: (t: number, a: number) => Hue; core: (k: number, a: number) => Hue; coreHot: (k: number, a: number) => Hue; kind?: 'skin' | 'fiber' | 'smooth'; mark?: number; thin?: number; rows?: number; hollow?: number }
export function log(o: Log, x0: number, x1: number): THREE.BufferGeometry {
  const c = new Clay(), rows = Math.max(5, Math.round((x1 - x0) * (o.rows ?? 60))), cap = 5, N = rows + cap * 2;
  const at = (hot: number) => (u: number, v: number) => { const i = Math.round(u * N), a = v * TAU; if (i >= cap && i <= N - cap) return o.ring(lerp(x0, x1, (i - cap) / rows), a, hot); const lead = i < cap, k = (lead ? i : N - i) / cap, t = lead ? x0 : x1, mid = o.axis(t, hot), next = o.axis(clamp(t + (lead ? 0.01 : -0.01), 0, 1), hot), out = mid.clone().sub(next).normalize(), hole = o.hollow && k < o.hollow ? -0.05 : 0; return mid.clone().lerp(o.ring(t, a, hot), Math.min(1, k * 1.04)).addScaledVector(out, 0.012 * (1 - k ** 3) * (1 + hot) + hole); };
  const hue = (side: Log['side'], core: Log['core']) => (u: number, v: number) => { const i = Math.round(u * N), k = Math.min(i, N - i) / cap; return k < 0.99 ? core(k, v * TAU) : side(lerp(x0, x1, clamp((i - cap) / rows, 0, 1)), v * TAU); };
  c.sheet({ nu: N, nv: 26, wrapV: true, at: at(0), done: at(1), color: hue(o.side, o.core), cooked: hue(o.sideHot, o.coreHot), kind: o.kind ?? 'skin', gloss: 0.96, thin: o.thin ?? 0.4, mark: o.mark ?? 0.8 });
  return c.done();
}
/** 삶은 문어 다리: 빨판이 줄지은 자줏빛 다리 */
export function tentacle(seed = 0): Log {
  const axis = (t: number) => V(lerp(-0.72, 0.72, t), 0.12 * (1 - 0.6 * t) + 0.03, 0.07 * Math.sin(t * 4.2 + seed) - 0.02), size = (t: number) => 0.125 * (1 - 0.74 * t);
  const side = (_t: number, a: number) => mix(mix(0x9a3a4c, 0xc8707a, noise(_t * 40, a * 3)), 0xf6d6cc, soft(Math.cos(a), 0.0, 0.62));
  return { axis, ring: (t, a) => { const w = size(t), k = Math.cos(a), pad = k > 0.5 ? 0.2 * (k - 0.5) * 2 * Math.abs(Math.sin(t * 58)) * (0.4 + 0.6 * Math.abs(Math.sin(a * 5))) : 0; return axis(t).add(V(0, Math.sin(a) * w * (1 + pad), k * w * (1 + pad))); }, side, sideHot: side, core: (k) => mix(0xfffaf2, 0xf4d0ca, soft(k, 0.6, 1)), coreHot: (k) => mix(0xfffaf2, 0xf4d0ca, soft(k, 0.6, 1)), rows: 130 };
}
/** 오징어 몸통 */
export function squidTube(): Log {
  const axis = (t: number) => V(lerp(-0.66, 0.6, t), 0.11, 0), side = (t: number, a: number) => mix(0xf0e2de, 0xa8606c, soft(noise(t * 26, a * 3), 0.5, 0.72) * (0.35 + 0.35 * Math.max(0, Math.sin(a))));
  return { axis, hollow: 0.7, ring: (t, a, hot) => { const w = 0.2 * Math.sin(Math.min(1, t * 1.5 + 0.1) * Math.PI * 0.5) ** 0.7 * (1 + 0.08 * hot); return axis(t).add(V(0, Math.sin(a) * w * (0.55 + 0.3 * hot), Math.cos(a) * w)); }, side, sideHot: (t, a) => mix(side(t, a), 0xfff6f0, 0.55), core: (k) => (k < 0.7 ? 0x8a6a68 : 0xfff6f2), coreHot: (k) => (k < 0.7 ? 0xb08a80 : 0xfffcf6), kind: 'skin', thin: 0.8 };
}
/** 해삼 몸통 */
export function cucumberLog(seed = 0): Log {
  const axis = (t: number) => V(lerp(-0.66, 0.66, t), 0.14, 0.06 * Math.sin(t * 5 + seed)), side = (t: number, a: number) => mix(0x5a3e28, 0xa07848, 0.6 * noise(t * 16, a * 3) + 0.3 * soft(-Math.sin(a), 0, 1));
  return { axis, hollow: 0.45, ring: (t, a, hot) => { const w = 0.16 * Math.sin(Math.PI * lerp(0.12, 0.88, t)) ** 0.5 * (1 + 0.16 * Math.max(0, Math.sin(t * 60) * Math.cos(a * 6)) ** 2) * (1 - 0.14 * hot); return axis(t).add(V(0, Math.sin(a) * w * 0.9, Math.cos(a) * w)); }, side, sideHot: (t, a) => mix(side(t, a), 0x2a1c12, 0.5), core: (k) => mix(0x8a6a4a, 0xd8c0a0, soft(k, 0.4, 0.8)), coreHot: (k) => mix(0x5a4028, 0x9a7a54, soft(k, 0.4, 0.8)), rows: 90, mark: 1.1 };
}
/** 가오리 날개: 부챗살처럼 결이 선 살 */
export function rayWing(back: Hue = 0xb09a78): THREE.BufferGeometry {
  const c = new Clay();
  const at = (hot: number) => (u: number, w: number) => { const a = lerp(-0.95, 0.75, u), l = 0.86 * (0.62 + 0.38 * Math.sin(Math.PI * (0.12 + 0.76 * u))), q = 0.1 + w * l; return V(-0.42 + Math.cos(a) * q, 0.06 + 0.075 * (1 - w) ** 0.8 + 0.05 * hot * Math.sin(u * 7) * w * w, Math.sin(a) * q); };
  c.blade({ nu: 90, nw: 18, at: at(0), done: at(1), thick: (u, w) => 0.062 * (1 - w) ** 0.6 * (1 + 0.16 * Math.sin(u * 118)) + 0.006, color: (u, w) => mix(back, 0xe8dcc4, 0.4 * w + 0.35 * noise(u * 14, w * 7)), cooked: (u, w) => mix(0xfaf0de, 0xd8b88c, 0.25 + 0.35 * Math.sin(u * 118) + 0.3 * w), kind: 'fiber', mark: 0.6, gloss: 0.94, thin: 0.45 });
  return c.done();
}

/** 게 다리살: 위쪽만 붉은 결 고운 살 */
export function crabMeat(seed = 0): Log {
  const axis = (t: number) => V(lerp(-0.34, 0.34, t), 0.075 + 0.05 * Math.sin(t * Math.PI), 0.05 * Math.sin(t * 2.6 + seed)), side = (t: number, a: number) => mix(0xfff4ea, 0xe2482a, soft(Math.sin(a), 0.1, 0.85) * (0.6 + 0.4 * noise(t * 20, a * 6)));
  return { axis, ring: (t, a) => { const w = 0.072 * Math.sin(Math.PI * lerp(0.14, 0.9, t)) ** 0.5; return axis(t).add(V(0, Math.sin(a) * w, Math.cos(a) * w * 0.85)); }, side, sideHot: side, core: () => 0xfff6ee, coreHot: () => 0xfff6ee, kind: 'fiber', mark: 1, rows: 40, thin: 0.5 };
}

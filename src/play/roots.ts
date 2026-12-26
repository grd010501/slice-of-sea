import { type Clay, type Hue, type P3, TAU, V, bell, clamp, fbm, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import type { Make } from './pantry';

/** 향채와 뿌리채소 여섯 가지: 쪽이 드러난 통마늘, 양파, 생강, 대파, 고추, 조선무 */
/** 여러 값을 부드럽게 잇는다. t는 0~1 */
export const curve = (t: number, k: number[]) => { const f = clamp(t, 0, 0.9999) * (k.length - 1), i = Math.floor(f), at = (n: number) => k[clamp(n, 0, k.length - 1)], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], x = f - i; return b + 0.5 * x * (c - a + x * (2 * a - 5 * b + 4 * c - d + x * (3 * (b - c) + d - a))); };
/** 한 바퀴 돌아 이어지는 잡음 */
export const ring = (a: number, k: number, y: number) => noise(Math.cos(a) * k + 7, Math.sin(a) * k + y + 5);
/** 가는 뿌리 수염 */
const beard = (c: Clay, at: P3, n: number, r: number, long: number, dir: (k: number) => P3, color: Hue = 0xd9c7a0) => {
  for (let k = 0; k < n; k++) { const [x, y, z] = dir(k), a = k * 2.4, d = r * Math.sqrt((k + 0.5) / n), s = long * (0.6 + 0.5 * noise(k * 3.1, 2)), p: P3 = [at[0], at[1] + (x ? Math.cos(a) * d : 0), at[2] + Math.sin(a) * d]; if (!x) p[0] += Math.cos(a) * d; c.limb([p, [p[0] + x * s * 0.5, p[1] + y * s * 0.4, p[2] + z * s * 0.5 + 0.01 * Math.sin(k * 5)], [p[0] + x * s, p[1] + y * s, p[2] + z * s]], [0.0065, 0.005, 0.0025], mix(color, 0xf4ead2, noise(k * 1.7, 4)), { rows: 5, sides: 5, gloss: 0.25 }); }
};

/** 통마늘. 껍질 아래로 쪽이 울룩불룩하다 */
const bulb = (c: Clay) => {
  const N = 9, H = 0.62, lean = (y: number) => 0.05 * soft(y, 0.55, 1.1) ** 1.4;
  const clove = (a: number) => { const s = (a / TAU) * N + 0.32 * Math.sin(a * 2 + 1) + 0.18 * Math.sin(a * 3); return Math.abs(s - Math.floor(s) - 0.5) * 2; }; // 0 쪽 가운데, 1 골
  const size = (a: number) => 0.93 + 0.14 * ring(a, 1.6, 3);
  c.sheet({ nu: 58, nv: 150, wrapV: true, flip: true, kind: 'fiber', mark: 0.5, gloss: 0.42, thin: 0.3, coord: (u, v) => [u * 1.4, Math.sin(v * TAU) * 0.7, Math.cos(v * TAU) * 0.7],
    at: (u, v) => {
      const a = v * TAU, y = 1 - u, R = curve(y, [0.07, 0.3, 0.405, 0.43, 0.4, 0.315, 0.2, 0.115, 0.07, 0.054]), g = clove(a), deep = soft(R, 0.08, 0.34);
      const r = R * lerp(1, size(a), deep) * (1 - 0.17 * deep * g ** 3.4 + 0.03 * deep) + 0.0035 * (ring(a, 16, y * 2) - 0.5);
      return V(Math.cos(a) * r + lean(y), 0.012 + y * H + (y < 0.12 ? 0.03 * (1 - y / 0.12) : 0), Math.sin(a) * r);
    },
    color: (u, v) => {
      const a = v * TAU, y = 1 - u, vein = soft(ring(a, 24, y * 0.6), 0.56, 0.76), blush = soft(y, 0.1, 0.45) * (1 - soft(y, 0.62, 0.95)) * soft(ring(a, 1.5, 1), 0.35, 0.7);
      return mix(mix(mix(mix(0xfffaf0, 0xf0e2ca, 0.45 * ring(a, 5, y * 3)), 0xcfb79a, 0.35 * vein + 0.35 * clove(a) ** 7 * soft(y, 0.05, 0.2) * (1 - soft(y, 0.6, 0.8))), 0xa87890, 0.42 * blush * (0.35 + vein)), 0xd8c29a, 0.75 * soft(y, 0.74, 1) + 0.6 * (1 - soft(y, 0, 0.07)));
    } });
  // 마른 대. 자른 끝에 겹이 보인다
  c.limb([[0.045, 0.58, 0], [0.056, 0.7, 0.004], [0.09, 0.84, -0.004]], (t, a) => lerp(0.055, 0.047, t) * (1 + 0.07 * Math.sin(a * 7)), (t, a) => mix(mix(0xe6d5ae, 0xbfa273, noise(a * 5, t * 2)), 0x9c8050, 0.6 * soft(t, 0.9, 1)), { kind: 'fiber', gloss: 0.3, rows: 12, sides: 22, coord: (u, v) => [u * 0.5, Math.sin(v * TAU) * 0.3, Math.cos(v * TAU) * 0.3] });
  beard(c, [0, 0.03, 0], 26, 0.075, 0.07, (k) => [0, -0.35, 0.9 * Math.sin(k * 2.4)], 0xbda37a);
};
/** 마늘 한 쪽. 바깥은 둥글고 안쪽은 각이 진다 */
const cloveOf = (c: Clay, peeled: boolean, seed: number) => c.sheet({ nu: 36, nv: 40, wrapV: true, flip: false, kind: peeled ? 'smooth' : 'fiber', mark: 0.4, gloss: peeled ? 0.82 : 0.5, thin: peeled ? 0.55 : 0.3, coord: (u, v) => [u, Math.sin(v * TAU) * 0.3, Math.cos(v * TAU) * 0.3],
  at: (u, v) => {
    const a = v * TAU, w = curve(u, [0.035, 0.078, 0.108, 0.114, 0.103, 0.08, 0.048, 0.02, 0.006]) * (peeled ? 0.94 : 1), inner = Math.max(0, -Math.cos(a)), edge = 1 - 0.13 * inner * (1 - 1.7 * Math.abs(Math.sin(a * 2 + 0.2)) * 0.4);
    return V(-0.21 + 0.42 * u, 0.1 + 0.05 * Math.sin(u * Math.PI) - 0.035 + Math.cos(a) * w * edge * 0.92, Math.sin(a) * w * 0.95);
  },
  color: (u, v) => peeled ? mix(mix(0xfff0cc, 0xf6e0a8, noise(u * 4 + seed, v * 3)), 0xcfae6c, 0.75 * (1 - soft(u, 0, 0.07)) + 0.3 * soft(u, 0.9, 1))
    : mix(mix(mix(0xfff6ea, 0xecd8c2, 0.6 * ring(v * TAU, 7, u)), 0xb07f92, 0.5 * soft(ring(v * TAU, 2, u * 0.8 + seed), 0.45, 0.75) * soft(u, 0.1, 0.5)), 0xb99a6a, 0.8 * (1 - soft(u, 0, 0.08)) + 0.5 * soft(u, 0.86, 1)) });

/** 껍질이 바스락거리는 양파 */
const onion = (c: Clay) => {
  const H = 0.8, peel = (a: number, y: number) => soft(Math.cos(a - 2.0 - 0.25 * y) - 0.9 - 0.1 * Math.sin(y * 9) + 0.05 * ring(a, 3, y * 2) - 0.9 * (1 - soft(y, 0.28, 0.6)), -0.012, 0.016); // 겉껍질이 벗겨진 자리
  c.sheet({ nu: 76, nv: 180, wrapV: true, flip: true, kind: 'fiber', mark: 0.45, gloss: 0.74, thin: 0.22, coord: (u, v) => [u * 1.6, Math.sin(v * TAU) * 0.8, Math.cos(v * TAU) * 0.8],
    at: (u, v) => {
      const a = v * TAU, y = 1 - u, R = curve(y, [0.03, 0.25, 0.4, 0.475, 0.5, 0.49, 0.445, 0.35, 0.2, 0.085, 0.052, 0.05]), body = soft(R, 0.1, 0.3);
      const r = R * (1 + body * (0.012 * Math.cos(a * 3 + 1) + 0.006 * (ring(a, 9, 0) - 0.5)) + (1 - body) * 0.1 * Math.sin(a * 6 + y * 14)) - 0.007 * peel(a, y);
      return V(Math.cos(a) * r + 0.03 * soft(y, 0.8, 1), 0.01 + y * (H + 0.12) + (y < 0.09 ? 0.035 * (1 - y / 0.09) : 0), Math.sin(a) * r);
    },
    color: (u, v) => {
      const a = v * TAU, y = 1 - u, vein = soft(ring(a, 13, y * 0.5), 0.5, 0.74), fine = ring(a, 34, y * 0.8), k = peel(a, y);
      const outer = mix(mix(mix(0xc87a20, 0xa8560e, ring(a, 2.4, y * 2)), 0x6a2e08, 0.62 * vein + 0.28 * fine), 0xe0a44c, 0.4 * soft(y, 0.5, 0.85) * ring(a, 4, y));
      const inner = mix(mix(0xe8b45c, 0xd8983c, fine), 0xb87428, 0.4 * vein);
      return mix(mix(mix(outer, inner, k), 0x6c3208, 0.5 * bell(k - 0.5, 0.28)), 0xcaa066, 0.8 * soft(y, 0.84, 0.95) + 0.5 * (1 - soft(y, 0, 0.06)));
    } });
  // 목에 남은 마른 껍질
  for (let k = 0; k < 7; k++) { const a = k * 0.92, s = 0.1 + 0.07 * noise(k * 2.3, 1), out = 0.03 + 0.05 * noise(k * 1.9, 7); c.blade({ nu: 8, nw: 4, thick: () => 0.002, up: V(Math.cos(a), 0, Math.sin(a)), kind: 'fiber', gloss: 0.4, mark: 0.5, color: (u, w) => mix(mix(0xc99a5a, 0x9c6a2c, noise(w * 6 + k, u * 2)), 0xe0c08a, 0.4 * u), at: (u, w) => { const b = a + (w - 0.5) * lerp(1.1, 0.25, u), r = 0.046 + out * u * u; return V(0.03 + Math.cos(b) * r, 0.885 + s * u, Math.sin(b) * r); } }); }
  beard(c, [0, 0.03, 0], 30, 0.07, 0.1, (k) => [0, -0.24, 0.95 * Math.sin(k * 2.4)], 0xb89868);
};

/** 손가락처럼 갈라진 생강 */
const ginger = (c: Clay) => {
  const lobe = (path: P3[], r: number[], seed: number, n: number) => c.limb(path, (t, a) => {
    const s = t * n + 0.25 * Math.sin(a + seed), k = Math.abs(s - Math.round(s)); // 마디에서 볼록하다
    return curve(t, r) * (1 + 0.05 * Math.cos(a * 2 + seed) + 0.1 * (noise(t * 5 + seed * 3, Math.sin(a) * 1.6 + 2) - 0.5)) + 0.008 * bell(k, 0.09) - 0.007 * bell(k - 0.16, 0.08);
  }, (t, a) => {
    const s = t * n + 0.25 * Math.sin(a + seed), k = Math.abs(s - Math.round(s));
    return mix(mix(mix(0xcf9f5a, 0xb07f3e, fbm(t * 6 + seed, Math.sin(a) * 2 + 4)), 0x7a5226, 0.6 * bell(k - 0.1, 0.05) + 0.3 * soft(noise(t * 26 + seed, a * 5), 0.68, 0.85)), 0xe0b878, 0.45 * bell(k, 0.07) + 0.4 * soft(t, 0.86, 1));
  }, { rows: Math.round(n * 13), sides: 30, kind: 'skin', mark: 0.5, gloss: 0.42, thin: 0.12 });
  lobe([[-0.6, 0.15, 0.03], [-0.3, 0.17, -0.02], [0.02, 0.165, 0.02], [0.34, 0.16, -0.02], [0.6, 0.17, -0.1]], [0.07, 0.15, 0.165, 0.15, 0.17, 0.15, 0.14, 0.13, 0.1], 1, 6);
  lobe([[-0.24, 0.2, -0.02], [-0.3, 0.33, -0.05], [-0.41, 0.46, -0.05], [-0.48, 0.54, -0.04]], [0.12, 0.125, 0.12, 0.095, 0.03], 4, 3);
  lobe([[0.06, 0.15, 0.04], [0.1, 0.13, 0.2], [0.2, 0.125, 0.35], [0.31, 0.12, 0.44]], [0.13, 0.12, 0.125, 0.1, 0.035], 7, 3);
  lobe([[0.3, 0.2, -0.03], [0.36, 0.34, -0.07], [0.42, 0.45, -0.07]], [0.12, 0.115, 0.095, 0.035], 10, 2);
  lobe([[-0.42, 0.14, 0.04], [-0.47, 0.11, 0.17], [-0.56, 0.1, 0.26]], [0.11, 0.1, 0.08, 0.03], 13, 2);
  lobe([[-0.02, 0.24, 0], [0.02, 0.33, 0.02], [0.05, 0.38, 0.02]], [0.09, 0.07, 0.02], 16, 1);
};
/** 생강을 자른 자리. 노란 속살에 심이 비친다 */
const cut = (c: Clay) => c.within(place([0.648, 0.171, -0.113], [0, 0.3, 0]), () => c.sheet({ nu: 10, nv: 30, wrapV: true, kind: 'muscle', mark: 0.25, gloss: 0.6, thin: 0.4,
  at: (u, v) => { const a = v * TAU, r = 0.082 * u * (1 + 0.05 * Math.cos(a * 2 + 1)); return V(0.022 + 0.004 * noise(u * 9, v * 9) - (u > 0.95 ? 0.02 : 0), Math.cos(a) * r, Math.sin(a) * r); },
  color: (u, v) => mix(mix(0xf4d672, 0xe6bc4c, noise(u * 9 + 2, v * 14)), 0xb08434, 0.7 * soft(u, 0.9, 1) + 0.4 * bell(u - 0.74, 0.05)) }));

/** 대파 한 줄기. 흰 줄기가 초록으로 이어지고 잎이 어긋나게 갈라진다 */
const scallion = (c: Clay, seed: number, leaves: number) => {
  const R = 0.092, line = (v: number): P3 => [0, Math.sin(v * TAU) * 0.35, Math.cos(v * TAU) * 0.35];
  const tone = (x: number): Hue => mix(mix(0xfffdf4, 0xe6eebc, soft(x, -0.62, -0.2)), mix(0x9cc05a, 0x4c8630, soft(x, -0.02, 0.34)), soft(x, -0.32, 0.06));
  c.limb([[-1, R + 0.008, 0], [-0.6, R, 0], [-0.1, R + 0.006, 0.004], [0.3, R + 0.02, 0]], (t) => R * curve(t, [0.92, 1.1, 1, 0.96, 0.95, 0.97, 1, 0.98]) * (t < 0.025 ? 0.78 + t * 9 : 1), (t, a) => mix(mix(tone(lerp(-1, 0.3, t)), 0xffffff, 0.25 * ring(a, 9, 0)), 0xcdb98c, 0.7 * (1 - soft(t, 0, 0.03))), { rows: 34, sides: 24, gloss: 0.78, thin: 0.45, kind: 'fiber', mark: 0.3, coord: (u, v) => [u * 1.6, line(v)[1], line(v)[2]] });
  // 겹겹이 감싼 잎집의 가장자리
  for (let k = 0; k < leaves; k++) {
    const side = k % 2 ? 1 : -1, from = 0.02 + k * 0.075, far = 0.86 + 0.5 * noise(seed * 3.3 + k * 1.9, 1) - (k === 0 ? 0.12 : 0), up = 0.03 + 0.26 * noise(seed * 1.7 + k * 2.3, 5) + 0.035 * k, wide = side * (0.06 + 0.32 * noise(k * 1.7 + seed * 2.1, 8)), droop = k === 0 ? 0.1 : 0.3 * noise(seed * 2.7 + k * 1.3, 3) ** 1.5;
    c.limb([[from - 0.12, R, side * 0.012], [from + 0.14, R + 0.012, side * 0.034], [from + 0.42, R + 0.03 + up * 0.55, wide * 0.5], [far * 0.82, R + 0.02 + up, wide * 0.95], [far + 0.06, Math.max(0.03, R + up - droop), wide * 1.25]],
      (t) => curve(t, [0.072, 0.092, 0.084, 0.078, 0.07, 0.056, 0.034, 0.006]), (t, a) => mix(mix(tone(lerp(from - 0.12, 0.42, t * 1.9)), mix(0x3c7430, 0x2c5e28, noise(t * 5 + seed, k)), soft(t, 0.24, 0.6)), mix(0x9cc4a0, 0xd8c070, soft(t, 0.95, 1)), 0.3 * ring(a, 6, t * 2) * soft(t, 0.2, 0.4) + 0.5 * soft(t, 0.95, 1)),
      { rows: 28, sides: 16, flat: 0.62, gloss: 0.62, thin: 0.4, kind: 'fiber', mark: 0.45, coord: (u, v) => [u * 1.6, line(v)[1], line(v)[2]] });
  }
  beard(c, [-1, R, 0], 30, 0.06, 0.2, (k) => [-0.75, -0.42 + 0.35 * Math.cos(k * 2.4), 0.5 * Math.sin(k * 2.4)], 0xe4d6b4);
};

/** 매끈하게 휜 고추 */
const chili = (c: Clay, green: boolean, seed: number, bend: number) => {
  const y = 0.092, path: P3[] = [[-0.5, y, 0], [-0.2, y, bend * 0.25], [0.16, y * 0.95, bend * 0.75], [0.46, y * 0.75, bend * 1.7], [0.66, y * 0.6, bend * 2.7]];
  c.limb(path, (t, a) => curve(t, [0.07, 0.098, 0.1, 0.096, 0.088, 0.076, 0.058, 0.034, 0.008]) * (1 + 0.03 * Math.sin(a * 3 + t * 7 + seed) + 0.05 * (noise(t * 7 + seed, Math.sin(a) + 3) - 0.5)),
    (t, a) => green ? mix(mix(0x4f8e1c, 0x2f6a12, noise(t * 5 + seed, Math.sin(a) + 2)), 0x7fae34, 0.35 * soft(t, 0.75, 1)) : mix(mix(0xb40e06, 0x8a0604, noise(t * 5 + seed, Math.sin(a) + 2)), 0x5a0402, 0.35 * soft(t, 0.8, 1)), { rows: 56, sides: 32, gloss: 1, thin: 0.12 });
  // 꼭지: 다섯 갈래로 덮은 꽃받침과 휜 자루
  c.sheet({ nu: 12, nv: 40, wrapV: true, kind: 'fiber', mark: 0.2, gloss: 0.5, thin: 0.2,
    at: (u, v) => { const a = v * TAU, e = 1 + 0.32 * Math.abs(Math.cos(a * 2.5)) ** 2, d = u * e, r = lerp(0.022, 0.093, Math.min(1, d * 1.05) ** 0.7); return V(-0.565 + 0.09 * d ** 1.8, y + Math.cos(a) * r, Math.sin(a) * r); }, color: (u, v) => mix(mix(0x6a9a2c, 0x48761c, noise(v * 12, u * 3)), 0x8ab040, 0.4 * soft(u, 0.8, 1)) });
  c.limb([[-0.555, y, 0], [-0.64, y + 0.012, -0.012], [-0.74, y + 0.06, -0.04], [-0.8, y + 0.12, -0.06]], (t, a) => curve(t, [0.026, 0.02, 0.018, 0.02, 0.028]) * (1 + 0.08 * Math.cos(a * 5)), (t) => mix(0x5c8a28, 0x9aa858, 0.7 * soft(t, 0.85, 1)), { rows: 16, sides: 14, gloss: 0.45 });
};

/** 머리가 푸른 조선무 */
const radish = (c: Clay) => {
  const y = 0.36, thick = [0.012, 0.05, 0.2, 0.31, 0.345, 0.355, 0.36, 0.358, 0.35, 0.345, 0.335, 0.31, 0.24, 0.13];
  const pore = (u: number, a: number) => soft(noise(((a + Math.PI) % TAU) * 2.6 + 3, u * 74), 0.79, 0.9) * soft(u, 0.14, 0.28) * (1 - soft(u, 0.86, 0.94)); // 가로로 짧게 난 숨구멍
  c.sheet({ nu: 110, nv: 90, wrapV: true, kind: 'fiber', mark: 0.18, gloss: 0.6, thin: 0.3, coord: (u, v) => [Math.sin(v * TAU) * 0.5, u * 2, Math.cos(v * TAU) * 0.5],
    at: (u, v) => { const a = v * TAU, r = curve(u, thick) * (1 + 0.022 * Math.cos(a * 2 + u * 3) + 0.01 * Math.sin(a * 5 + u * 9)) - 0.0035 * pore(u, a); return V(-0.8 + 1.5 * u, y + Math.cos(a) * r + 0.05 * (1 - soft(u, 0, 0.25)) - 0.22 * (1 - soft(u, 0, 0.16)), Math.sin(a) * r + 0.06 * (1 - soft(u, 0, 0.2))); },
    color: (u, v) => {
      const a = v * TAU, edge = 0.62 + 0.1 * (ring(a, 1.6, 0) - 0.5) + 0.05 * (ring(a, 9, 2) - 0.5), spot = pore(u, a);
      return mix(mix(mix(0xfffdf2, 0xf0ead6, 0.6 * ring(a, 4, u * 6)), mix(0xb8d078, 0x86ac44, ring(a, 7, u * 3)), 0.92 * soft(u, edge, edge + 0.26)), 0xb09c74, 0.42 * spot + 0.4 * (1 - soft(u, 0, 0.1)) + 0.25 * soft(u, 0.97, 1));
    } });
  // 가는 꼬리와 잔뿌리
  c.limb([[-0.68, 0.275, 0.042], [-0.79, 0.19, 0.06], [-0.92, 0.095, 0.075], [-1.03, 0.032, 0.05], [-1.13, 0.014, 0.08]], [0.045, 0.03, 0.017, 0.009, 0.004], 0xf4ead2, { rows: 18, sides: 12, gloss: 0.4 });
  for (let k = 0; k < 9; k++) { const u = -0.58 + k * 0.05, a = 1.2 + 1.4 * noise(k * 2.7, 3), r = curve((u + 0.8) / 1.5, thick) * 0.98, p: P3 = [u, y + Math.cos(a) * r, Math.sin(a) * r]; c.limb([p, [p[0] - 0.02, p[1] - 0.02, p[2] + 0.03], [p[0] - 0.05, p[1] - 0.05, p[2] + 0.045]], [0.005, 0.0035, 0.002], 0xe0d2b0, { rows: 4, sides: 5, gloss: 0.2 }); }
  // 잘라 낸 무청의 밑동
  for (let k = 0; k < 15; k++) {
    const a = k * 2.4, d = 0.135 * Math.sqrt((k + 0.3) / 15), long = 0.13 + 0.09 * noise(k * 1.7, 6), y0 = y + Math.cos(a) * d, z0 = Math.sin(a) * d, s = 1 + 1.1 * (d / 0.135);
    c.limb([[0.64, y0, z0], [0.7 + long * 0.4, y + Math.cos(a) * d * (1 + 0.25 * s), z0 * (1 + 0.25 * s)], [0.7 + long, y + Math.cos(a) * d * s, z0 * s]], (t, b) => lerp(0.043, 0.033, t) * (1 + 0.12 * Math.cos(b * 3 + k)), (t) => mix(mix(0xc4d88c, 0x74a03c, soft(t, 0.05, 0.6)), 0xe4ecbc, 0.85 * soft(t, 0.93, 0.98)), { rows: 9, sides: 14, flat: 0.72, gloss: 0.55, thin: 0.35, kind: 'fiber', mark: 0.4 });
  }
};

export const ROOTS: Record<string, (m: Make) => void> = {
  마늘: (m) => m.food((c) => {
    c.within(place([-0.16, 0, -0.1], [0, 0.4, 0]), () => bulb(c));
    c.within(place([0.38, 0, 0.06], [0, -0.75, 0]), () => cloveOf(c, false, 3));
    c.within(place([0.2, 0, 0.36], [0, 0.35, 0]), () => cloveOf(c, true, 8));
    c.within(place([-0.24, 0, 0.44], [0, 2.7, 0], 0.94), () => cloveOf(c, false, 6));
  }),
  양파: (m) => m.food((c) => c.within(place([0, 0, 0], [0, 0.3, -0.05]), () => onion(c))),
  생강: (m) => m.food((c) => c.within(place([0, 0, 0], [0, 0.12, 0]), () => { ginger(c); cut(c); })),
  대파: (m) => m.food((c) => {
    c.within(place([0, 0, -0.13], [0, 0.03, 0]), () => scallion(c, 2, 4));
    c.within(place([0.06, 0.145, 0.0], [0, -0.03, -0.012], 0.97), () => scallion(c, 5, 5));
    c.within(place([-0.03, 0, 0.13], [0, -0.06, 0], 0.94), () => scallion(c, 9, 4));
  }),
  고추: (m) => m.food((c) => {
    c.within(place([0.02, 0, -0.17], [0, 0.12, 0]), () => chili(c, false, 2, 0.05));
    c.within(place([-0.04, 0.135, 0.02], [0, 0.05, -0.05], 0.96), () => chili(c, true, 6, -0.04));
    c.within(place([0.04, 0, 0.2], [0, -0.1, 0], 1.03), () => chili(c, false, 11, 0.06));
  }),
  무: (m) => m.food((c) => c.within(place([0.05, 0, 0], [0, 0.28, 0]), () => radish(c))),
};

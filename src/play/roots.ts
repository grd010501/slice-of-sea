import * as THREE from 'three';
import { type Clay, type Hue, type P3, TAU, V, bell, clamp, fbm, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import type { Make } from './pantry';

/** 향채와 뿌리채소 여섯 가지: 마늘 두 통과 낱쪽, 양파 네 개, 생강, 대파 한 단, 포갠 고추, 조선무 두 개. 받은 사진의 생김새를 따랐다 */
/** 여러 값을 부드럽게 잇는다. t는 0~1 */
export const curve = (t: number, k: number[]) => { const f = clamp(t, 0, 0.9999) * (k.length - 1), i = Math.floor(f), at = (n: number) => k[clamp(n, 0, k.length - 1)], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], x = f - i; return b + 0.5 * x * (c - a + x * (2 * a - 5 * b + 4 * c - d + x * (3 * (b - c) + d - a))); };
/** 한 바퀴 돌아 이어지는 잡음 */
export const ring = (a: number, k: number, y: number) => noise(Math.cos(a) * k + 7, Math.sin(a) * k + y + 5);
/** x축과 y축을 정해 놓는 자리 */
export const frame = (at: P3, x: THREE.Vector3, y: THREE.Vector3): THREE.Matrix4 => { const a = x.clone().normalize(), b = y.clone().addScaledVector(a, -y.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b)).setPosition(...at); };
/** 가는 뿌리 수염 */
const beard = (c: Clay, at: P3, n: number, r: number, long: number, dir: (k: number) => P3, tone: [Hue, Hue], thick = 0.007) => {
  for (let k = 0; k < n; k++) { const [x, y, z] = dir(k), a = k * 2.4, d = r * Math.sqrt((k + 0.5) / n), s = long * (0.55 + 0.6 * noise(k * 3.1, 2)), p: P3 = [at[0], at[1] + (x ? Math.cos(a) * d : 0), at[2] + Math.sin(a) * d]; if (!x) p[0] += Math.cos(a) * d; c.limb([p, [p[0] + x * s * 0.5, p[1] + y * s * 0.35, p[2] + z * s * 0.5 + 0.02 * Math.sin(k * 5)], [p[0] + x * s, p[1] + y * s, p[2] + z * s]], [thick, thick * 0.8, thick * 0.35], mix(tone[0], tone[1], noise(k * 1.7, 4)), { rows: 4, sides: 4, gloss: 0.2 }); }
};
/** 겉껍질의 세로줄. 줄이 지나는 자리에 점을 맞춰 가늘고 또렷하게 긋는다 */
const LINE = 6;
const thread = (v: number, n: number) => (Math.round(v * n * LINE) % LINE === 0 ? 1 : 0);
const warp = (v: number, seed: number) => v * TAU + 0.07 * Math.sin(v * TAU * 3 + seed) + 0.04 * Math.sin(v * TAU * 7 + seed * 2);

// ── 마늘
/** 통마늘. split이면 껍질이 벌어져 쪽이 드러난다 */
const bulb = (c: Clay, seed: number, split: boolean) => {
  const n = 24, N = split ? 7 : 8, H = split ? 0.74 : 0.88, deepest = split ? 0.42 : 0.05;
  const shape = split ? [0.09, 0.27, 0.355, 0.375, 0.36, 0.31, 0.225, 0.135, 0.088, 0.072, 0.07] : [0.08, 0.28, 0.375, 0.4, 0.385, 0.325, 0.23, 0.14, 0.09, 0.068, 0.06, 0.058];
  const gap = (a: number) => { const s = (a / TAU) * N + 0.3 * Math.sin(a * 2 + seed); return Math.abs(s - Math.floor(s) - 0.5) * 2; };
  c.sheet({ nu: 40, nv: n * LINE, wrapV: true, flip: true, kind: 'fiber', mark: 0.4, gloss: 0.42, thin: 0.25, coord: (u, v) => [u * 1.2, Math.sin(v * TAU) * 0.6, Math.cos(v * TAU) * 0.6],
    at: (u, v) => {
      const a = warp(v, seed), y = 1 - u, R = curve(y, shape), g = gap(a), full = soft(R, 0.07, 0.28), up = split ? 1 - soft(y, 0.72, 0.86) : 1;
      const r = R * (1 - deepest * full * up * g ** (split ? 5 : 3) + 0.04 * full * (ring(a, 1.5, seed) - 0.5)) * (1 + (1 - full) * 0.08 * Math.sin(a * 5 + seed)) - 0.0025 * thread(v, n);
      return V(Math.cos(a) * r + 0.04 * soft(y, 0.6, 1.1) * Math.sin(seed), 0.008 + y * H + 0.03 * (1 - soft(y, 0, 0.12)), Math.sin(a) * r);
    },
    color: (u, v) => {
      const a = warp(v, seed), y = 1 - u, dry = soft(y, 0.62, 0.95), g = gap(a);
      return mix(mix(mix(mix(0xf4e6c4, 0xdcc692, 0.8 * ring(a, 3, y * 2 + seed)), 0xc8ac74, 0.35 * dry + 0.3 * (1 - soft(y, 0, 0.12))), 0x94703c, thread(v, n) * (0.62 + 0.2 * dry)), 0x8a6434, (split ? 0.95 : 0.2) * g ** 6 * soft(y, 0.05, 0.2) * (1 - dry));
    } });
  // 대의 끝: 자른 심과 찢어진 껍질
  const x = 0.04 * Math.sin(seed) * 0.86, r = split ? 0.05 : 0.042;
  c.limb([[x, H - 0.09, 0], [x, H - 0.06, 0], [x, H - 0.035, 0]], [r, r, r * 0.98], (t, a) => mix(0xb8925a, 0x8c6a38, noise(a * 5, t * 4)), { rows: 4, sides: 16, kind: 'rough', mark: 0.3, gloss: 0.15 });
  if (split) for (let k = 0; k < 11; k++) { const a = k * 0.571, s = 0.05 + 0.05 * noise(k * 2.3, 3); c.blade({ nu: 4, nw: 2, thick: () => 0.003, up: V(Math.cos(a), 0, Math.sin(a)), gloss: 0.3, color: (u) => mix(0xd8bc84, 0xf0e0b8, u), at: (u, w) => { const b = a + (w - 0.5) * lerp(0.5, 0.2, u), q = 0.068 + 0.02 * u * noise(k, 8); return V(x + Math.cos(b) * q, H - 0.03 + s * u, Math.sin(b) * q); } }); }
  beard(c, [0, 0.03, 0], 14, 0.07, 0.05, (k) => [0, -0.4, 0.9 * Math.sin(k * 2.4)], [0xa88250, 0xc8a878]);
};
/** 껍질째 떼어 낸 쪽. 등은 둥글고 배는 각이 지며 끝이 실처럼 휜다 */
const clove = (c: Clay, seed: number) => {
  const n = 9, body = [0.052, 0.082, 0.112, 0.124, 0.12, 0.1, 0.07, 0.036, 0.012, 0.006, 0.003];
  const mid = (u: number) => V(-0.24 + 0.55 * u, 0.088 + 0.085 * Math.sin(clamp(u * 1.18, 0, 1) * Math.PI) - 0.03 * soft(u, 0.7, 0.9) + 0.05 * soft(u, 0.84, 1), 0.02 * Math.sin(u * 5 + seed));
  c.sheet({ nu: 34, nv: n * LINE, wrapV: true, kind: 'fiber', mark: 0.35, gloss: 0.62, thin: 0.3, coord: (u, v) => [u, Math.sin(v * TAU) * 0.3, Math.cos(v * TAU) * 0.3],
    at: (u, v) => { const a = v * TAU, w = curve(u, body), belly = Math.max(0, -Math.cos(a)), p = mid(u); return V(p.x, Math.max(0.004, p.y + Math.cos(a) * w * (1 - 0.3 * belly)), p.z + Math.sin(a) * w * (0.86 + 0.22 * belly * (1 - belly))); },
    color: (u, v) => mix(mix(mix(mix(0xf2d8a0, 0xd8a858, 0.8 * noise(u * 3 + seed, Math.sin(v * TAU) * 2 + 3)), 0xf8ecd0, 0.55 * bell(u - 0.42, 0.2) * soft(Math.cos(v * TAU), -0.2, 0.8)), 0xb0803c, 0.3 * thread(v, n)), 0x9c6a2c, 0.7 * (1 - soft(u, 0, 0.09)) + 0.55 * soft(u, 0.74, 0.95)) });
  c.within(frame([-0.243, 0.088, 0.02 * Math.sin(seed)], V(-1, 0.02, 0), V(0, 1, 0)), () => c.ball([0, 0, 0], [0.012, 0.047, 0.044], (d) => mix(0xa87c44, 0x5c3c18, noise(d.y * 6 + seed, d.z * 6)), { seg: 16, kind: 'rough', mark: 0.4, gloss: 0.1 }));
};

// ── 양파
/** 얇은 껍질에 세로줄이 선 양파. bare는 껍질이 벗겨져 뽀얀 쪽 */
const onion = (c: Clay, seed: number, bare: number) => {
  const n = 25, H = 0.64, shape = [0.05, 0.2, 0.305, 0.352, 0.37, 0.365, 0.335, 0.275, 0.18, 0.09, 0.058, 0.05];
  c.sheet({ nu: 30, nv: n * LINE, wrapV: true, flip: true, kind: 'fiber', mark: 0.35, gloss: 0.7, thin: 0.25, coord: (u, v) => [u * 1.4, Math.sin(v * TAU) * 0.7, Math.cos(v * TAU) * 0.7],
    at: (u, v) => { const a = warp(v, seed), y = 1 - u, R = curve(y, shape), full = soft(R, 0.08, 0.25), r = R * (1 + full * (0.014 * Math.cos(a * 2 + seed) + 0.012 * (ring(a, 4, seed) - 0.5)) + (1 - full) * 0.12 * Math.sin(a * 6 + y * 12)) - 0.0018 * thread(v, n); return V(Math.cos(a) * r, 0.006 + y * H + 0.022 * (1 - soft(y, 0, 0.1)), Math.sin(a) * r); },
    color: (u, v) => {
      const a = warp(v, seed), y = 1 - u, side = soft(Math.cos(a - 1.1) + 0.25 * Math.sin(y * 6 + seed), 0.25, 0.75) * bare, pale = clamp((1 - soft(y, 0.05, 0.46)) * 0.8 + side, 0, 1);
      const skin = mix(mix(0xc47c34, 0xa45e1c, ring(a, 2.6, y * 1.6 + seed)), 0xdca45c, 0.6 * ring(a, 6, y + seed)), core = mix(0xeadfa4, 0xd4cc84, ring(a, 3, y));
      return mix(mix(mix(skin, core, pale * (1 - soft(y, 0.72, 0.9))), 0x8a4a14, thread(v, n) * lerp(0.62, 0.28, pale)), 0x9c6428, 0.6 * soft(y, 0.82, 0.96));
    } });
  // 비틀려 마른 목
  c.limb([[0, 0.6, 0], [0.012, 0.67, 0.006], [0.026, 0.71, -0.004], [0.05, 0.745, 0.012]], (t, a) => curve(t, [0.054, 0.047, 0.046, 0.056, 0.058]) * (1 + 0.17 * Math.sin(a * 5 + t * 6 + seed) + 0.14 * Math.sin(a * 9 - t * 9)), (t, a) => mix(mix(0xb07c3c, 0x7c4c1c, noise(a * 4 + seed, t * 5)), 0xd8b06c, 0.6 * soft(Math.sin(a * 5 + t * 6 + seed), 0.2, 1)), { rows: 14, sides: 30, kind: 'fiber', mark: 0.6, gloss: 0.2 });
  for (let k = 0; k < 8; k++) { const a = k * 0.8 + seed, s = 0.03 + 0.05 * noise(k * 1.9, seed); c.limb([[0.05 + Math.cos(a) * 0.03, 0.745, 0.012 + Math.sin(a) * 0.03], [0.05 + Math.cos(a) * 0.05, 0.76 + s * 0.5, 0.012 + Math.sin(a) * 0.05], [0.05 + Math.cos(a + 0.7) * 0.055, 0.76 + s * 0.8, 0.012 + Math.sin(a + 0.7) * 0.055]], [0.012, 0.009, 0.003], mix(0x8a5822, 0xcfa05c, noise(k * 2.7, 1)), { rows: 4, sides: 6, flat: 0.4, gloss: 0.15 }); }
  beard(c, [0, 0.03, 0], 24, 0.06, 0.17, (k) => [0, -0.17, Math.sin(k * 2.4)], [0x9c7440, 0x6c4a20], 0.0055);
};

// ── 생강
/** 통통하고 끝이 둥근 마디 하나 */
const knuckle = (c: Clay, path: P3[], r: number[], seed: number, scars: number[], open: [number, number] = [0.2, 0.2]) => {
  const dome = (t: number, e: number) => Math.sqrt(Math.max(0.012, 1 - (1 - Math.min(1, t / e)) ** 2));
  const scar = (t: number, a: number) => scars.reduce((s, x) => s + bell(t - x - 0.018 * Math.sin(a * 2 + seed) - 0.02 * (noise(a * 2, x * 9 + seed) - 0.5), 0.011), 0);
  c.limb(path, (t, a) => curve(t, r) * dome(t, open[0]) * dome(1 - t, open[1]) * (1 + 0.3 * (noise(t * 3.2 + seed * 3, Math.sin(a) * 1.1 + Math.cos(a) + 4) - 0.5) + 0.035 * (noise(t * 22 + seed, a * 1.5) - 0.5)) + 0.002 * scar(t - 0.014, a) - 0.006 * scar(t, a) * soft(noise(a * 1.1 + seed, t * 6 + 2), 0.3, 0.6),
    (t, a) => mix(mix(mix(mix(0xd89a4c, 0xb8762c, fbm(t * 4 + seed, Math.sin(a) * 1.8 + 4)), 0xeec488, 0.4 * soft(noise(t * 7 + seed, Math.cos(a) * 3 + 9), 0.5, 0.8)), 0x9c6428, 0.6 * scar(t, a) * soft(noise(a * 1.1 + seed, t * 6 + 2), 0.3, 0.6) + 0.18 * soft(noise(t * 30, a * 4 + seed), 0.66, 0.84)), 0x6c4218, 0.75 * soft(t, 0.955, 1) + 0.28 * soft(t, 0.84, 0.97)),
    { rows: 52, sides: 36, kind: 'skin', mark: 0.3, gloss: 0.4, thin: 0.1 });
};
const ginger = (c: Clay) => {
  knuckle(c, [[0.62, 0.21, -0.2], [0.36, 0.28, -0.14], [0.06, 0.27, -0.04], [-0.24, 0.24, 0.02], [-0.5, 0.2, 0.06]], [0.15, 0.235, 0.2, 0.225, 0.26, 0.24, 0.2], 1, [0.24, 0.43, 0.66]);
  knuckle(c, [[-0.16, 0.27, -0.14], [-0.36, 0.29, -0.24], [-0.6, 0.24, -0.28]], [0.2, 0.2, 0.215, 0.18], 4, [0.6]);
  knuckle(c, [[-0.2, 0.22, 0.1], [-0.44, 0.19, 0.24], [-0.68, 0.165, 0.32]], [0.22, 0.2, 0.19, 0.165], 7, [0.5, 0.78]);
  knuckle(c, [[0.0, 0.23, 0.08], [-0.16, 0.18, 0.3], [-0.32, 0.145, 0.52]], [0.22, 0.185, 0.155, 0.145], 10, [0.55, 0.76]);
  knuckle(c, [[0.3, 0.24, -0.02], [0.32, 0.17, 0.2], [0.27, 0.13, 0.4]], [0.2, 0.165, 0.14, 0.13], 13, [0.62]);
  knuckle(c, [[0.5, 0.25, -0.18], [0.7, 0.2, -0.12], [0.84, 0.155, -0.02]], [0.2, 0.165, 0.14, 0.14], 16, [0.55]);
};

// ── 대파
/** 뿌리째 뽑은 대파 한 줄기. 흰 밑동은 짧고 잎은 끝을 잘랐다 */
const scallion = (c: Clay, seed: number, at: P3, to: P3, fork: number) => {
  const p = (t: number, dy = 0, dz = 0): P3 => [lerp(at[0], to[0], t), lerp(at[1], to[1], t) + 0.03 * Math.sin(t * Math.PI) * Math.sin(seed) + dy, lerp(at[2], to[2], t) + 0.035 * Math.sin(t * 4 + seed) + dz], R = 0.078 + 0.012 * noise(seed * 2.1, 3);
  const line = (u: number, v: number): P3 => [u * 1.6, Math.sin(v * TAU) * 0.35, Math.cos(v * TAU) * 0.35];
  const pale = (t: number): Hue => mix(mix(0xfffcf0, 0xdcea9c, soft(t, 0.1, 0.24)), mix(0x9cc848, 0x70a82c, noise(seed, 2)), soft(t, 0.17, 0.44));
  c.limb([p(0), p(0.2), p(0.42), p(fork + 0.05)], (t, a) => R * curve(t, [1.02, 1.14, 1, 0.9, 0.88, 0.9, 0.92]) * (t < 0.03 ? 0.8 + t * 6.6 : 1) * (1 + 0.02 * Math.cos(a * 2 + seed)), (t, a) => mix(mix(pale(t * fork), 0xffffff, 0.22 * ring(a, 8, 0)), 0xc8a870, 0.6 * (1 - soft(t, 0, 0.035))), { rows: 26, sides: 18, gloss: 0.78, thin: 0.4, kind: 'fiber', mark: 0.3, coord: line });
  for (let k = 0; k < 3; k++) {
    const dark = (k + Math.round(seed)) % 2 === 0, side = (k - 1) * (0.05 + 0.03 * noise(seed, k)), up = 0.05 * (noise(seed * 1.7, k * 2.2) - 0.35), end = 1.04 - 0.1 * k + 0.2 * (noise(seed * 2.3 + k, 6) - 0.5), leaf: Hue = dark ? mix(0x3c7c34, 0x28602c, noise(seed + k, 4)) : mix(0x8cc040, 0x68a42c, noise(seed + k, 9)), from = fork - 0.1 + 0.07 * k;
    c.limb([p(from, 0, side * 0.15), p(lerp(from, end, 0.35), up * 0.6 + 0.012, side), p(lerp(from, end, 0.7), up, side * 1.7), p(end, up * 1.1, side * 2.3)], (t, a) => curve(t, [0.055, 0.074, 0.07, 0.066, 0.064, 0.062]) * (1 + 0.05 * Math.cos(a * 3 + k)), (t, a) => mix(mix(mix(pale(from + 0.1), leaf, soft(t, 0.04, 0.36)), 0xb4d4a4, 0.22 * ring(a, 6, t * 2)), 0xd4e494, 0.8 * soft(t, 0.965, 0.985)), { rows: 18, sides: 14, flat: 0.72, gloss: 0.66, thin: 0.35, kind: 'fiber', mark: 0.4, coord: line });
  }
  beard(c, at, 26, R * 0.8, 0.2, (k) => [-0.75, -0.3 + 0.55 * Math.cos(k * 2.4), 0.75 * Math.sin(k * 2.4)], [0xc49c5c, 0xeed8a8], 0.0085);
};

// ── 고추
/** 윤기 나는 고추. 어깨가 넓고 끝으로 갈수록 휘며 가늘어진다 */
const chili = (c: Clay, path: P3[], stem: P3[], tone: [Hue, Hue, Hue], seed: number) => {
  c.limb(path, (t, a) => curve(t, [0.095, 0.127, 0.13, 0.124, 0.114, 0.1, 0.082, 0.058, 0.03, 0.007]) * (1 + 0.035 * Math.sin(a * 3 + seed) + 0.07 * (noise(t * 13 + seed, Math.sin(a) * 1.4 + Math.cos(a) + 3) - 0.5) + 0.03 * (noise(t * 34 + seed, a * 1.3) - 0.5)),
    (t, a) => mix(mix(tone[0], tone[1], noise(t * 4 + seed, Math.sin(a) + 2)), tone[2], 0.5 * soft(t, 0.86, 1)), { rows: 76, sides: 36, gloss: 1, thin: 0.12 });
  const p0 = V(...path[0]), d = p0.clone().sub(V(...path[1])).normalize();
  c.within(frame(p0.toArray() as P3, d, V(0, 1, 0)), () => c.sheet({ nu: 14, nv: 48, wrapV: true, kind: 'fiber', mark: 0.25, gloss: 0.42, thin: 0.15,
    at: (u, v) => { const a = v * TAU, e = 1 + 0.2 * Math.abs(Math.cos(a * 3)) ** 3, q = u * e, r = curve(Math.min(1, q * 0.95), [0.026, 0.05, 0.088, 0.108, 0.116]); return V(0.085 - 0.105 * q ** 1.7, Math.cos(a) * r, Math.sin(a) * r); }, color: (u, v) => mix(mix(0x5c9428, 0x3c6c18, noise(v * 14 + seed, u * 3)), 0x88a848, 0.45 * soft(u, 0.8, 1)) }));
  const tip = V(...stem[stem.length - 1]), back = V(...stem[stem.length - 2]).sub(tip).normalize();
  c.limb([p0.clone().addScaledVector(d, 0.05).toArray() as P3, ...stem], (t, a) => curve(t, [0.036, 0.027, 0.024, 0.023, 0.026, 0.033]) * (1 + 0.09 * Math.cos(a * 5)), (t, a) => mix(mix(0x5c942c, 0x487c20, noise(t * 7, a * 2)), 0x86a848, 0.5 * soft(t, 0.8, 1)), { rows: 26, sides: 16, kind: 'fiber', mark: 0.3, gloss: 0.45 });
  c.within(frame(tip.addScaledVector(back, -0.013).toArray() as P3, back, V(0.1, 1, 0.2)), () => c.ball([0, 0, 0], [0.01, 0.028, 0.028], (q) => mix(0xb08c50, 0x6c4c24, noise(q.y * 5, q.z * 5)), { seg: 12, gloss: 0.15 }));
};

// ── 무
/** 조선무. 축은 x, 꼬리가 0이고 푸른 머리가 1이다. 무청은 바짝 잘랐다 */
const LONG = 1.16;
const radish = (c: Clay, seed: number, line: number) => {
  const thick = [0.02, 0.12, 0.205, 0.255, 0.28, 0.29, 0.293, 0.292, 0.29, 0.288, 0.284, 0.274, 0.25, 0.2, 0.1, 0.045];
  const pore = (u: number, a: number) => soft(noise(((a + Math.PI) % TAU) * 2.2 + seed * 3, u * 52), 0.8, 0.92) * soft(u, 0.1, 0.2) * (1 - soft(u, 0.86, 0.94)); // 가로로 짧게 난 숨구멍
  c.sheet({ nu: 84, nv: 72, wrapV: true, kind: 'fiber', mark: 0.14, gloss: 0.55, thin: 0.25, coord: (u, v) => [Math.sin(v * TAU) * 0.5, u * 2, Math.cos(v * TAU) * 0.5],
    at: (u, v) => { const a = v * TAU, x = 0.5 - 0.5 * Math.cos(u * Math.PI), s = lerp(u, x, 0.55), r = curve(s, thick) * (1 + 0.02 * Math.cos(a * 2 + seed) + 0.014 * (ring(a, 1.3, s * 3 + seed) - 0.5)) - 0.004 * pore(s, a); return V((s - 0.5) * LONG, Math.cos(a) * r, Math.sin(a) * r); },
    color: (u, v) => {
      const a = v * TAU, x = 0.5 - 0.5 * Math.cos(u * Math.PI), s = lerp(u, x, 0.55), edge = line + 0.12 * (ring(a, 1.2, seed) - 0.5) + 0.05 * (ring(a, 6, seed + 2) - 0.5), k = soft(s, edge - 0.03, edge + 0.1);
      return mix(mix(mix(0xfff8ea, 0xf2e6d0, 0.7 * ring(a, 3, s * 5 + seed)), mix(mix(0xb8d85c, 0x98c038, ring(a, 2, s * 4)), 0x84ac30, 0.6 * soft(s, 0.8, 1)), k), 0x9c7c48, 0.4 * pore(s, a) + 0.5 * (1 - soft(s, 0, 0.035)) + 0.85 * soft(s, 0.965, 0.985));
    } });
  for (let k = 0; k < 6; k++) { const a = k * 1.05; c.limb([[-0.57, 0, 0], [-0.592, 0.008 * Math.cos(a), 0.008 * Math.sin(a)], [-0.61 - 0.014 * (k % 2), 0.026 * Math.cos(a), 0.026 * Math.sin(a)]], [0.014, 0.006, 0.002], 0xe0c898, { rows: 4, sides: 6, gloss: 0.2 }); }
  for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.05 * Math.sqrt((k + 0.4) / 9); c.ball([0.578, Math.cos(a) * d, Math.sin(a) * d], [0.014, 0.017, 0.017], mix(0x9c8448, 0x6c5424, noise(k * 2.1, 3)), { seg: 8, gloss: 0.15 }); }
};

export const ROOTS: Record<string, (m: Make) => void> = {
  마늘: (m) => m.food((c) => c.within(place([0, 0, 0], [0, 0, 0], 0.92), () => {
    c.within(place([-0.3, 0, -0.08], [0.05, 0.3, 0.02], 0.94), () => bulb(c, 2, false));
    c.within(place([0.32, 0, -0.16], [0.06, 0.5, -0.1], 0.9), () => bulb(c, 5, true));
    c.within(place([0.14, 0, 0.26], [0, 2.75, 0], 0.86), () => clove(c, 1));
    c.within(place([0.42, 0, 0.42], [0, 3.6, 0], 0.8), () => clove(c, 4));
    c.within(place([-0.12, 0, 0.52], [0, 3.05, 0], 0.84), () => clove(c, 8));
  })),
  양파: (m) => m.food((c) => {
    c.within(place([0.0, 0.01, -0.42], [-0.12, 0.6, 0.16], 0.96), () => onion(c, 1, 0.1));
    c.within(place([-0.52, 0.015, -0.02], [0.08, 1.9, 0.2]), () => onion(c, 4, 0.25));
    c.within(place([0.54, 0.015, -0.02], [0.1, 0, -0.22], 1.02), () => onion(c, 7, 0.1));
    c.within(place([0.02, 0.012, 0.42], [-0.06, -0.3, -0.1], 0.88), () => onion(c, 10, 1));
  }),
  생강: (m) => m.food((c) => c.within(place([0, 0, 0], [0, 0, 0], 0.9), () => ginger(c))),
  대파: (m) => m.food((c) => {
    for (const [s, x, y, z, X, Y, Z, f] of [[1, -0.95, 0.085, -0.3, 0.98, 0.09, -0.16, 0.5], [2, -1.0, 0.085, -0.1, 1.08, 0.085, -0.02, 0.45], [3, -0.97, 0.085, 0.1, 1.06, 0.085, 0.12, 0.54], [4, -0.92, 0.085, 0.3, 1.0, 0.09, 0.26, 0.42], [5, -0.98, 0.235, -0.18, 1.08, 0.27, -0.12, 0.48], [6, -0.93, 0.24, 0.02, 0.96, 0.31, 0.06, 0.55], [7, -0.96, 0.235, 0.2, 1.04, 0.26, 0.18, 0.44]]) scallion(c, s * 1.7, [x, y, z], [X, Y, Z], f);
  }),
  고추: (m) => m.food((c) => c.within(place([0, 0, 0], [0, 0, 0], 0.93), () => {
    chili(c, [[0.5, 0.135, -0.36], [0.24, 0.12, -0.15], [-0.06, 0.106, 0.08], [-0.38, 0.075, 0.27], [-0.7, 0.03, 0.34]], [[0.64, 0.17, -0.47], [0.74, 0.25, -0.53], [0.84, 0.28, -0.54], [0.9, 0.24, -0.52]], [0x3c8416, 0x24640c, 0x5c9420], 6);
    chili(c, [[-0.5, 0.21, -0.36], [-0.24, 0.31, -0.15], [0.06, 0.325, 0.07], [0.4, 0.19, 0.28], [0.74, 0.03, 0.36]], [[-0.64, 0.23, -0.47], [-0.74, 0.3, -0.53], [-0.84, 0.33, -0.54], [-0.9, 0.28, -0.52]], [0xb80c06, 0x920604, 0x700402], 2);
  })),
  무: (m) => m.food((c) => {
    c.within(frame([-0.36, 0.285, 0.0], V(0.84, 0.02, -0.52), V(0, 1, 0)), () => radish(c, 2, 0.72));
    c.within(frame([0.3, 0.55, 0.12], V(0.66, -0.72, 0.16), V(0.3, 1, 0.4)), () => radish(c, 5, 0.42));
  }),
};

import * as THREE from 'three';
import { type Clay, type Hue, type P3, TAU, V, bell, clamp, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import { curve, ring } from './roots';
import type { Make } from './pantry';

/** 밭에서 거둔 것 여섯 가지: 햇감자, 덩굴째 토마토, 자른 레몬, 버섯 모둠, 바질 다발, 잎채소 모둠. 받은 사진의 생김새를 따랐다 */
type V3 = THREE.Vector3;
const frame = (at: P3, x: V3, y: V3): THREE.Matrix4 => { const a = x.clone().normalize(), b = y.clone().addScaledVector(a, -y.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b)).setPosition(...at); };

// ── 감자
const potato = (c: Clay, seed: number, r: P3) => {
  const eyes = Array.from({ length: 5 }, (_, k) => V(Math.cos(k * 2.4 + seed), 0.9 - k * 0.42, Math.sin(k * 2.4 + seed)).normalize());
  const at = (d: V3, up = 0) => { const s = 1 + 0.13 * (noise(d.x * 1.5 + seed * 4, d.z * 1.5 + d.y * 1.2 + 3) - 0.5) + 0.05 * (noise(d.x * 3.4 + seed, d.y * 3.4 + d.z * 2 + 9) - 0.5) - eyes.reduce((v, e) => v + 0.028 * bell(1 - d.dot(e), 0.008), 0) + up; return V(d.x * r[0] * s, d.y * r[1] * s, d.z * r[2] * s); };
  const dir = (u: number, v: number) => V(Math.sin(v * Math.PI) * Math.cos(u * TAU), Math.cos(v * Math.PI), Math.sin(v * Math.PI) * Math.sin(u * TAU));
  c.sheet({ nu: 60, nv: 36, wrapU: true, flip: true, kind: 'skin', mark: 0.16, gloss: 0.5, thin: 0.12, at: (u, v) => at(dir(u, v)),
    color: (u, v) => { const d = dir(u, v), n = noise(d.x * 2.6 + seed * 3, d.y * 2.6 + d.z * 2.2 + 5), eye = eyes.reduce((s, e) => s + bell(1 - d.dot(e), 0.009), 0); return mix(mix(mix(0xf6cc74, 0xe4ae50, n), 0xb87a34, 0.42 * soft(noise(d.x * 5 + seed, d.z * 5 + d.y * 7), 0.62, 0.85)), 0x9a6228, 0.5 * eye); } });
  for (let k = 0; k < 46; k++) { // 갈색 점
    const y = 1 - (2 * (k + 0.5)) / 46, a = k * 2.4 + seed + 0.7 * noise(k * 1.3, seed), q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q), s = 0.004 + 0.0045 * noise(k * 2.9, seed + 3);
    c.within(frame(at(d, -0.003).toArray() as P3, d.clone().cross(V(0.3, 1, 0.2)), d), () => c.ball([0, 0, 0], [s * 1.3, s * 0.35, s], 0x7c4a1c, { seg: 7, gloss: 0.2 }));
  }
};

// ── 토마토: 어깨가 골진 큰 토마토
const TOP = 0.505;
const tomato = (c: Clay, seed: number) => {
  c.sheet({ nu: 46, nv: 90, wrapV: true, flip: true, kind: 'skin', mark: -0.3, gloss: 0.97, thin: 0.2,
    at: (u, v) => {
      const a = v * TAU, b = u * Math.PI, s = a * 3.5 + 0.7 * Math.sin(a + seed) + 0.4 * Math.sin(a * 2 + seed * 2), rib = Math.abs(Math.sin(s)) ** 0.7, high = 1 - soft(u, 0.25, 0.78);
      const r = Math.sin(b) ** 0.8 * 0.41 * (1 + 0.03 * Math.cos(a * 2 + seed) - 0.085 * (1 - rib) * high * soft(u, 0.02, 0.16));
      return V(Math.cos(a) * r, 0.285 + Math.cos(b) * 0.285 - 0.085 * Math.exp(-((u / 0.15) ** 2)) - 0.02 * (1 - rib) * high * soft(u, 0.05, 0.2) + 0.02 * Math.exp(-(((u - 1) / 0.1) ** 2)), Math.sin(a) * r);
    },
    color: (u, v) => mix(mix(mix(0xb81404, 0x980a02, ring(v * TAU, 1.4, u * 2 + seed)), 0xc83808, 0.4 * soft(ring(v * TAU, 2, u * 3 + seed), 0.5, 0.8)), 0xc86a1c, 0.55 * Math.exp(-((u / 0.09) ** 2))) });
  for (let k = 0; k < 6; k++) { // 끝이 말린 꽃받침
    const a = k * 1.047 + seed + 0.2 * Math.sin(k * 3), long = 0.17 + 0.06 * noise(k * 2.1, seed), up = 0.02 + 0.06 * noise(k * 1.3, seed + 5), x = Math.cos(a), z = Math.sin(a);
    c.limb([[x * 0.01, TOP - 0.02, z * 0.01], [x * long * 0.4, TOP + 0.012, z * long * 0.4], [x * long * 0.8, TOP + 0.012 + up * 0.4, z * long * 0.8], [x * long * 1.05, TOP + 0.02 + up * 1.5, z * long * 1.05]], [0.03, 0.034, 0.02, 0.003], (t) => mix(0x3f7a1c, 0x6a9a34, 0.6 * t), { rows: 9, sides: 8, flat: 0.32, gloss: 0.35 });
  }
};
const vine = (c: Clay, path: P3[], r: number[]) => c.limb(path, (t, a) => curve(t, r) * (1 + 0.06 * Math.cos(a * 5)), (t, a) => mix(mix(0x5c8c28, 0x3f6c1a, noise(t * 9, a * 2)), 0x90b050, 0.4 * noise(t * 40, a * 6)), { rows: path.length * 6, sides: 12, kind: 'fiber', mark: 0.5, gloss: 0.3 });

// ── 레몬
const RIND = [0.006, 0.052, 0.128, 0.194, 0.238, 0.264, 0.272, 0.266, 0.246, 0.206, 0.14, 0.064, 0.012], LONG = 0.7;
const zest = (t: number, a: number): Hue => mix(mix(mix(0xf6c204, 0xe8a800, ring(a, 2, t * 4)), 0xffdc30, 0.4 * noise(t * 30, a * 9)), 0xa8a01c, 0.5 * bell(t, 0.05) + 0.35 * bell(t - 1, 0.04));
const peel = (c: Clay, t0: number, t1: number, a0 = 0, a1 = TAU, nu = 40, nv = 48) => c.sheet({ nu, nv, wrapV: a1 - a0 >= TAU, kind: 'skin', mark: 0.22, gloss: 0.72, thin: 0.15, coord: (_u, _v, p) => [p.x * 1.6, p.y * 1.6, p.z * 1.6],
  at: (u, v) => { const t = lerp(t0, t1, u), a = lerp(a0, a1, v), r = curve(t, RIND) * (1 + 0.012 * (noise(t * 60, Math.cos(a) * 9 + Math.sin(a) * 7 + 20) - 0.5) + 0.02 * Math.cos(a * 3) * soft(Math.abs(t - 0.5), 0.2, 0.5)); return V((t - 0.5) * LONG, Math.cos(a) * r, Math.sin(a) * r); }, color: (u, v) => zest(lerp(t0, t1, u), lerp(a0, a1, v)) });
/** 과육 알갱이: 가운데에서 바깥으로 길쭉한 결 */
const juice = (a: number, d: number, s: number): Hue => mix(mix(0xeeb00c, 0xdc9604, noise(a * 26 + s, d * 7)), 0xffdc70, 0.6 * soft(noise(a * 34 + s * 3, d * 9 + 4), 0.56, 0.82));
/** 가로로 자른 반쪽. 단면은 -x를 본다 */
const half = (c: Clay) => {
  const N = 10, R = 0.272;
  peel(c, 0.5, 1, 0, TAU, 24, 60);
  const wall = (a: number) => { const s = (a / TAU) * N + 0.12 * Math.sin(a * 3 + 1); return Math.min(s - Math.floor(s), 1 - (s - Math.floor(s))) * (TAU / N); };
  c.sheet({ nu: 34, nv: 200, wrapV: true, gloss: 0.95, thin: 0.45,
    at: (u, v) => { const a = v * TAU, w = wall(a) * u * R, pulp = soft(w, 0.002, 0.014) * soft(u, 0.08, 0.16) * (1 - soft(u, 0.8, 0.87)); return V(-0.007 * pulp - 0.0025 * pulp * noise(a * 34, u * 9 + 4) + 0.008 * soft(u, 0.95, 1), Math.cos(a) * u * R, Math.sin(a) * u * R); },
    color: (u, v) => { const a = v * TAU, w = wall(a) * u * R, pulp = soft(w, 0.0015, 0.0075) * soft(u, 0.07, 0.13) * (1 - soft(u, 0.835 + 0.015 * Math.sin(a * N), 0.875)); return mix(mix(mix(0xfff6da, 0xfbe6a4, 0.5 * noise(a * 8, u * 6)), juice(a, u, 2), pulp), 0xf2b800, soft(u, 0.95, 0.985)); } });
};
/** 세로로 자른 조각. 축은 x, 껍질이 아래 */
const wedge = (c: Clay) => {
  const open = 1.35, a0 = Math.PI - open / 2, a1 = Math.PI + open / 2;
  peel(c, 0.13, 0.87, a0, a1, 40, 16);
  for (const a of [a0, a1]) c.sheet({ nu: 60, nv: 26, flip: a === a0, gloss: 0.94, thin: 0.45,
    at: (u, v) => { const t = lerp(0.13, 0.87, u), r = curve(t, RIND) * v, n = a === a0 ? 1 : -1, d = 0.006 * soft(v, 0.12, 0.24) * (1 - soft(v, 0.76, 0.86)); return V((t - 0.5) * LONG, Math.cos(a) * r + Math.sin(a) * n * -d, Math.sin(a) * r + Math.cos(a) * n * d); },
    color: (u, v) => { const R = curve(lerp(0.13, 0.87, u), RIND), ends = Math.min(u, 1 - u) * LONG * 0.74, deep = Math.min(R * (1 - v), ends + 0.004), pulp = soft(deep, 0.026, 0.038) * soft(R * v, 0.01, 0.024); return mix(mix(0xfff4d4, juice(u * 2.6 + 0.3, v * 1.1, 5), pulp), 0xf2b800, 1 - soft(deep, 0.003, 0.011)); } });
};

// ── 버섯
interface Cap { r: number; h: number; tone: (a: number, d: number) => Hue; under: [Hue, Hue]; roll?: number; bump?: (a: number, d: number) => number; seg?: number }
/** 갓. 가운데 꼭대기에서 가장자리를 돌아 주름살까지 한 장으로 잇는다 */
const cap = (c: Clay, { r, h, tone, under, roll = 0.24, bump = () => 0, seg = 1 }: Cap) => c.sheet({ nu: Math.round(34 * seg), nv: Math.round(72 * seg), wrapV: true, flip: true, kind: 'skin', mark: 0.2, gloss: 0.38, thin: 0.15,
  at: (u, v) => { const a = v * TAU, k = Math.min(1, u / 0.72), b = k * (Math.PI / 2 + 0.35), e = Math.max(0, (u - 0.72) / 0.28), w = 1 + 0.03 * Math.sin(a * 2 + 1) + 0.02 * Math.sin(a * 5), d = u < 0.72 ? Math.sin(b) : Math.sin(Math.PI / 2 + 0.35) * (1 - e) + 0.1 * e, y = u < 0.72 ? Math.cos(b) * h : Math.cos(Math.PI / 2 + 0.35) * h + roll * h * Math.sin(e * 1.4), s = 1 + (u < 0.72 ? bump(a, k) : 0); return V(Math.cos(a) * d * r * w * s, y * s, Math.sin(a) * d * r * w * s); },
  color: (u, v) => { const a = v * TAU; return u < 0.72 ? tone(a, u / 0.72) : mix(under[0], under[1], (0.5 + 0.5 * Math.sin(a * 36)) * soft(u, 0.74, 0.8)); } });
const stalk = (c: Clay, path: P3[], r: number[], pale: Hue = 0xf8ecd6, dark: Hue = 0xdcc6a0) => c.limb(path, (t, a) => curve(t, r) * (1 + 0.04 * Math.sin(a * 3 + t * 5)), (t, a) => mix(mix(pale, dark, 0.6 * noise(a * 4, t * 3)), 0xb89868, 0.35 * (1 - soft(t, 0, 0.1))), { rows: path.length * 6, sides: 22, kind: 'fiber', mark: 0.5, gloss: 0.32, thin: 0.15 });
/** 표고 갓의 갈라진 무늬. 0은 틈, 1은 조각 가운데 */
const crackle = (a: number, d: number): number => { const x = Math.cos(a) * d * 4.6, z = Math.sin(a) * d * 4.6; let p = 9, q = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const X = Math.floor(x) + i, Z = Math.floor(z) + j, s = Math.hypot(X + noise(X * 7.7 + 1, Z * 5.3) * 1.1 - x, Z + noise(X * 3.1, Z * 9.7 + 4) * 1.1 - z); if (s < p) { q = p; p = s; } else if (s < q) q = s; } return soft(q - p, 0.02, 0.2); };
const mushrooms = (c: Clay) => {
  // 팽이버섯 한 줌
  c.within(place([-0.1, 0.1, -0.36], [0, Math.PI - 0.14, 0.05]), () => {
    for (let k = 0; k < 44; k++) {
      const a = k * 2.4, d = Math.sqrt((k + 0.5) / 44), y = Math.cos(a) * d, z = Math.sin(a) * d, long = 0.74 + 0.22 * noise(k * 1.7, 3), end: P3 = [-0.42 + long, y * 0.15 + 0.04 + 0.05 * noise(k, 2), z * 0.21 + 0.05 * Math.sin(k * 3)];
      c.limb([[-0.42, y * 0.075, z * 0.09], [-0.1, y * 0.09 + 0.012 * Math.sin(k * 2), z * 0.12], [0.16, y * 0.12 + 0.02, z * 0.16 + 0.015 * Math.cos(k)], end], [0.013, 0.0115, 0.011, 0.012], (t) => mix(0xe0c088, 0xfff6e2, soft(t, 0, 0.3)), { rows: 9, sides: 7, gloss: 0.6, thin: 0.4 });
      c.ball(end, [0.022 + 0.008 * noise(k * 2.2, 6), 0.024, 0.026], 0xfff2d8, { seg: 9, gloss: 0.7, thin: 0.35 });
    }
    c.limb([[-0.5, 0, 0], [-0.44, 0, 0], [-0.36, 0.004, 0]], (t, a) => 0.092 * (1 + 0.12 * noise(a * 3, t * 4)) * lerp(0.9, 1, t), (t, a) => mix(0x9a7444, 0xe2c696, 0.6 * t + 0.4 * noise(a * 9, t * 9)), { rows: 8, sides: 26, kind: 'rough', mark: 0.4, gloss: 0.2, flat: 1.15 });
  });
  // 표고
  c.within(place([0.42, 0, -0.14], [0.26, 0, -0.1]), () => {
    stalk(c, [[-0.02, 0.03, 0], [0, 0.14, 0], [0, 0.27, 0]], [0.066, 0.06, 0.056, 0.066], 0xecd8b4, 0xc8a878);
    c.within(place([0, 0.27, 0]), () => cap(c, { r: 0.29, h: 0.19, seg: 1.5, under: [0xf2dfba, 0xc8a87c], bump: (a, d) => 0.04 * crackle(a, d) * (1 - 0.5 * d), tone: (a, d) => mix(mix(0xcfa270, 0xa8784a, d * 0.6), mix(0x5c3418, 0x7a4a24, noise(Math.cos(a) * d * 4 + 5, Math.sin(a) * d * 4)), Math.max(crackle(a, d), 0.75 * soft(noise(Math.cos(a) * d * 3 + 8, Math.sin(a) * d * 3 + 2), 0.42, 0.62)) * (1 - 0.35 * soft(d, 0.8, 1))) }));
  });
  // 흰 양송이와 갈색 양송이
  c.within(place([0.17, 0.0, 0.27], [0.18, 0, 0.1]), () => { stalk(c, [[0, 0.02, 0], [0, 0.1, 0], [0, 0.17, 0]], [0.08, 0.078, 0.08]); c.within(place([0, 0.175, 0]), () => cap(c, { r: 0.205, h: 0.185, roll: 0.1, under: [0xf6e8cc, 0xe2cca4], tone: (a, d) => mix(mix(0xfff6e6, 0xf0dcbc, noise(Math.cos(a) * d * 5 + 3, Math.sin(a) * d * 5)), 0xcda878, 0.3 * soft(noise(Math.cos(a) * d * 9 + 9, Math.sin(a) * d * 9), 0.62, 0.85)) })); });
  c.within(place([0.56, 0.115, 0.26], [0.55, 0.3, -0.5]), () => { stalk(c, [[0, -0.1, 0], [0, 0, 0], [0, 0.07, 0]], [0.066, 0.064, 0.068], 0xf4e4c4, 0xd0b48c); c.within(place([0, 0.07, 0]), () => cap(c, { r: 0.195, h: 0.17, roll: 0.12, under: [0xeed8b4, 0xb89068], tone: (a, d) => mix(mix(0xa8642c, 0x7c4218, noise(Math.cos(a) * d * 6 + 3, Math.sin(a) * d * 6)), 0xd49c60, 0.45 * soft(d, 0.75, 1) + 0.25 * soft(noise(Math.cos(a) * d * 11 + 9, Math.sin(a) * d * 11), 0.6, 0.8)) })); });
  // 새송이. 옆으로 누였다
  c.within(place([-0.38, 0.118, 0.2], [0, Math.PI + 0.2, 0]), () => {
    c.limb([[-0.36, 0, 0], [-0.12, 0.004, 0], [0.12, -0.002, 0.01], [0.33, 0.004, 0]], (t, a) => curve(t, [0.055, 0.1, 0.118, 0.12, 0.11, 0.092, 0.08, 0.082]) * (1 + 0.025 * Math.sin(a * 4 + t * 3)), (t, a) => mix(mix(0xfff8ea, 0xeedec0, 0.7 * noise(a * 7, t * 2.2)), 0xc4a474, 0.55 * (1 - soft(t, 0, 0.14)) * noise(a * 5, t * 9)), { rows: 30, sides: 32, kind: 'fiber', mark: 0.55, gloss: 0.42, thin: 0.2 });
    c.within(place([0.335, 0.004, 0], [0, 0, -Math.PI / 2 + 0.1]), () => cap(c, { r: 0.148, h: 0.085, roll: 0.5, under: [0xf0e0c0, 0xccb088], tone: (a, d) => mix(mix(0x7c5a3a, 0x5c4028, noise(Math.cos(a) * d * 5 + 2, Math.sin(a) * d * 5)), 0xb08c60, 0.4 * soft(d, 0.7, 1)) }));
  });
};

// ── 잎
interface Leaf { spine: P3[]; up: V3; wide: number; shape: number[]; tone: (u: number, q: number) => Hue; cup?: number; frill?: number; waves?: number; puff?: number; seed?: number; nu?: number; nw?: number; gloss?: number; thin?: number; mark?: number; lobes?: (u: number) => number; floor?: number }
/** 잎 한 장. 잎맥을 따라 자라고, cup만큼 오므라들고, 가장자리는 frill만큼 물결친다 */
const tip = (u: number) => 1 - (1 - u) ** 1.45; // 끝으로 갈수록 촘촘하게
const leaf = (c: Clay, o: Leaf) => {
  const { cup = 0.4, frill = 0, waves = 9, puff = 0, seed = 0, nu = 26, nw = 14, gloss = 0.55, thin = 0.4, mark = 0.6, lobes, floor = 0.004 } = o, line = new THREE.CatmullRomCurve3(o.spine.map((p) => V(...p)));
  c.sheet({ nu, nv: nw, kind: 'leaf', gloss, thin, mark, coord: (u, v) => [v * 2 - 1, tip(u), seed], color: (u, v) => o.tone(tip(u), v * 2 - 1),
    at: (u0, v) => {
      const u = tip(u0), q = v * 2 - 1, p = line.getPoint(u), t = line.getTangent(u), side = t.clone().cross(o.up).normalize(), n = side.clone().cross(t).normalize(), W = o.wide * 0.5 * Math.max(0.004, curve(u, o.shape)) * (lobes?.(u) ?? 1), k = q * cup || 1e-4;
      const psi = Math.atan2(q, (0.5 - u) * 1.7), edge = Math.max(Math.abs(q) ** 2.4, clamp((u - 0.45) / 0.55, 0, 1) ** 3) * soft(u, 0.12, 0.4), wave = Math.sin(psi * waves + seed * 2.3) + 0.3 * Math.sin(psi * (waves * 2 - 3) + seed), vein = Math.abs(((u * 7 - Math.abs(q) * 2.6 + 20) % 1) - 0.5) * 2;
      p.addScaledVector(side, (Math.sin(k) / cup || q) * W * (1 + 0.3 * frill * edge * Math.sin(psi * waves + seed * 2.3 + 1.3))).addScaledVector(n, ((1 - Math.cos(k)) / (cup || 1)) * W + frill * o.wide * 0.26 * edge * wave + puff * soft(vein, 0, 1) * soft(Math.abs(q), 0, 0.2) * (1 - 0.6 * Math.abs(q)));
      p.y = Math.max(p.y, floor);
      return p;
    } });
};
const EGG = [0.05, 0.5, 0.82, 0.98, 1, 0.94, 0.8, 0.58, 0.28, 0.0], FAN = [0.24, 0.27, 0.36, 0.55, 0.78, 0.95, 1, 0.98, 0.8, 0.0];

/** 바질 한 줄기. 마주난 잎이 마디마다 엇갈린다 */
const sprig = (c: Clay, path: P3[], seed: number, size: number) => {
  const line = new THREE.CatmullRomCurve3(path.map((p) => V(...p)));
  c.limb(path, [0.02, 0.018, 0.015, 0.01], (t) => mix(0x6c9c34, 0x86b444, t), { rows: 16, sides: 9, gloss: 0.5, thin: 0.3 });
  const nodes: [number, number, number][] = [[0.5, 0.86, 0.05], [0.74, 1, 0.12], [0.97, 0.84, 0.35], [1, 0.4, 0.8]]; // 자리, 크기, 위로 선 정도
  nodes.forEach(([t, k, rise], i) => {
    const at = line.getPoint(t), d = line.getTangent(t), e1 = d.clone().cross(V(0.2, 0.1, 1)).normalize(), e2 = d.clone().cross(e1);
    for (let s = 0; s < 2; s++) {
      const a = seed * 1.3 + i * 1.571 + s * Math.PI + 0.25 * Math.sin(seed * 3 + i), out = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)), long = 0.36 * k * size * (0.88 + 0.24 * noise(seed + i * 2.1, s * 3)), P = (r: number, y: number) => at.clone().addScaledVector(out, r * long).addScaledVector(d, y * long).toArray() as P3;
      leaf(c, { spine: [P(0, 0), P(0.3, 0.12 + 0.3 * rise), P(0.66, 0.16 + 0.55 * rise), P(1, 0.02 + 0.6 * rise)], up: d, wide: long * 0.72, shape: EGG, cup: -0.75, puff: 0.013 * k, seed: seed + i + s, nu: i > 2 ? 12 : 28, nw: i > 2 ? 8 : 14, gloss: 0.8, thin: 0.42, mark: 0.26, waves: 5, frill: 0.05,
        tone: (u, q) => mix(mix(mix(0x3c8a12, 0x28700c, noise(u * 4 + seed, q * 2 + 3)), 0x5ca01c, 0.55 * rise + 0.25 * (1 - soft(u, 0, 0.3))), 0x82b83c, 0.45 * bell(q, 0.07)) });
    }
  });
};
const basil = (c: Clay) => {
  const N = 7;
  for (let k = 0; k < N; k++) { const a = k * TAU / 6 + 0.4, d = k === N - 1 ? 0 : 1, x = Math.cos(a) * d, z = Math.sin(a) * d, high = 0.52 + 0.07 * Math.sin(k * 2.3) + (d ? 0 : 0.12);
    sprig(c, [[-x * 0.07 + 0.012 * Math.sin(k), 0.012, -z * 0.06], [x * 0.012, 0.15, z * 0.012], [x * 0.1, high * 0.62, z * 0.1 + 0.01], [x * 0.2, high, z * 0.2 + 0.05]], k * 1.7 + 1, 1.12); }
};

interface Head { at: P3; n: number; high: number; wide: number; lean: [number, number]; tone: (k: number) => (u: number, q: number) => Hue; frill: number; waves: number; cup: number; shape?: number[]; curl?: number; tilt?: P3; gloss?: number; nu?: number; nw?: number }
/** 포기. 속잎은 서고 겉잎은 눕는다 */
const head = (c: Clay, o: Head) => c.within(place(o.at, o.tilt ?? [0, 0, 0]), () => {
  for (let k = 0; k < o.n; k++) {
    const f = k / (o.n - 1), a = k * 2.4 + 0.5, th = lerp(o.lean[0], o.lean[1], f ** 0.9), long = o.high * lerp(0.78, 1, f) * (0.93 + 0.14 * noise(k * 1.9, 4)), x = Math.cos(a), z = Math.sin(a), r0 = 0.03 + 0.04 * f, bend = (o.curl ?? 0.5) * (0.4 + f);
    const P = (s: number): P3 => { const g = th + bend * (s - 0.4); return [x * (r0 + Math.sin(g) * long * s), 0.02 + Math.max(0, Math.cos(g)) * long * s, z * (r0 + Math.sin(g) * long * s)]; };
    leaf(c, { spine: [P(0), P(0.33), P(0.67), P(1)], up: V(-x * 0.9, 0.5 + f, -z * 0.9), wide: o.wide * lerp(0.75, 1, f), shape: o.shape ?? FAN, cup: o.cup * lerp(1.25, 0.8, f), frill: o.frill, waves: o.waves, seed: k * 1.7, nu: o.nu ?? 28, nw: o.nw ?? 20, tone: o.tone(f), gloss: o.gloss ?? 0.6, thin: 0.45, mark: 0.45, puff: 0.006 });
  }
  c.limb([[0, 0, 0], [0, 0.05, 0], [0, 0.1, 0]], [0.055, 0.075, 0.07], 0xe4e8bc, { rows: 5, sides: 16, gloss: 0.5, thin: 0.3 });
});
const greens = (c: Clay) => {
  const rib = (q: number, u: number, w = 0.08) => bell(q, w * (1.4 - u)) * (1 - 0.6 * u);
  // 로메인
  head(c, { at: [0.0, 0, -0.24], n: 11, high: 0.9, wide: 0.5, lean: [0.03, 0.34], frill: 0.12, waves: 6, cup: 0.85, curl: 0.25, shape: [0.32, 0.36, 0.5, 0.7, 0.88, 0.98, 1, 0.97, 0.78, 0.0], tilt: [-0.04, 0, 0], nu: 26, nw: 14,
    tone: (f) => (u, q) => mix(mix(mix(0x7cac2c, 0x3f7c14, f), 0xd4e494, 1 - soft(u, 0.04, 0.42)), 0xe0ecae, 0.85 * rib(q, u, 0.11)) });
  // 적상추
  head(c, { at: [-0.4, 0, -0.06], n: 13, high: 0.52, wide: 0.46, lean: [0.08, 1.02], frill: 0.36, waves: 6, cup: 0.7, tilt: [0.12, 0, 0.12],
    tone: (f) => (u, q) => mix(mix(mix(0x5c0c1a, 0x3a0812, noise(u * 5 + f * 9, q * 3 + 2)), 0x6c8c2c, (1 - soft(u + 0.35 * Math.abs(q), 0.3, 0.72)) * 0.95), 0xc8d490, 0.7 * rib(q, u) * (1 - soft(u, 0.3, 0.8))) });
  // 청상추
  head(c, { at: [0.07, 0, 0.22], n: 14, high: 0.5, wide: 0.48, lean: [0.06, 1.08], frill: 0.42, waves: 8, cup: 0.65, tilt: [0.14, 0, -0.04], nu: 34, nw: 30,
    tone: (f) => (u, q) => mix(mix(mix(0x9ccc2c, 0x5c9c14, f), 0xb4dc48, 0.5 * soft(Math.max(u, Math.abs(q)), 0.75, 1)), 0xe6f0b8, 0.9 * (1 - soft(u, 0.02, 0.4)) + 0.5 * rib(q, u)) });
  // 케일
  for (const [x, z, s, r, long] of [[0.42, -0.2, 0.16, 1, 0.92], [0.5, -0.08, 0.44, 4, 0.72], [0.34, -0.3, -0.06, 8, 0.86]]) {
    const P = (t: number, w = 0): P3 => [x + Math.sin(s) * long * t, 0.01 + Math.cos(s) * long * t, z - 0.1 * t + 0.08 * t * t + w];
    c.limb([P(0), P(0.3), P(0.62), P(0.95)], [0.02, 0.019, 0.013, 0.004], (t) => mix(0xb4cc84, 0x86ac5c, t), { rows: 14, sides: 9, gloss: 0.45 });
    leaf(c, { spine: [P(0.24, 0.006), P(0.5, 0.006), P(0.76, 0.006), P(1.02, 0.02)], up: V(0.1, 0.15, 1), wide: 0.44 * long, shape: [0.12, 0.55, 0.85, 1, 1, 0.94, 0.84, 0.6, 0.0], cup: 0.45, frill: 0.36, waves: 12, puff: 0.012, seed: r, nu: 48, nw: 26, gloss: 0.35, mark: 0.7, tone: (u, q) => mix(mix(mix(0x3c7c3c, 0x285c2c, noise(u * 6 + r, q * 4)), 0x6aa050, 0.55 * soft(Math.abs(q), 0.7, 1)), 0xb0cc88, 0.8 * rib(q, u, 0.06)) });
  }
  // 시금치와 루콜라. 앞에 누였다
  const lay = (x: number, z: number, turn: number, long: number, lift: number, fold: number) => (t: number): P3 => [x + Math.cos(turn) * long * t, 0.018 + lift * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) - fold * t * t, z - Math.sin(turn) * long * t];
  for (let k = 0; k < 6; k++) {
    const P = lay(0.3 - 0.012 * k, 0.6 - 0.012 * k, -0.12 + k * 0.2, 0.46 + 0.06 * Math.sin(k * 2.1), 0.1 + 0.05 * (k % 3), 0.02);
    c.limb([P(0), P(0.2), P(0.42), P(0.6)], [0.013, 0.011, 0.01, 0.006], 0x74a83c, { rows: 10, sides: 7, gloss: 0.55, thin: 0.3 });
    leaf(c, { spine: [P(0.38), P(0.6), P(0.82), P(1.04)], up: V(0, 1, 0.45), wide: 0.225, shape: [0.35, 0.86, 1, 0.99, 0.93, 0.82, 0.62, 0.34, 0.02], cup: -0.55, puff: 0.009, frill: 0.05, waves: 4, seed: k + 3, nu: 28, nw: 14, gloss: 0.72, mark: 0.5, tone: (u, q) => mix(mix(0x2c7818, 0x1c580e, noise(u * 4 + k, q * 3)), 0x84b450, 0.6 * rib(q, u, 0.07)) });
  }
  for (let k = 0; k < 7; k++) {
    const P = lay(-0.16 + 0.012 * k, 0.62 - 0.01 * k, Math.PI + 0.24 - k * 0.17, 0.5 + 0.07 * Math.sin(k * 1.7), 0.07 + 0.05 * (k % 3), 0.01);
    c.limb([P(0), P(0.25), P(0.6), P(0.95)], [0.0095, 0.009, 0.007, 0.002], 0x86b44c, { rows: 11, sides: 6, gloss: 0.5, thin: 0.3 });
    leaf(c, { spine: [P(0.26), P(0.52), P(0.78), P(1.05)], up: V(0, 1, 0.4), wide: 0.19, shape: [0.3, 0.6, 0.75, 0.85, 0.95, 1, 1, 0.7, 0.1], lobes: (u) => (u > 0.68 ? 1 : 0.22 + 0.78 * Math.abs(Math.sin(u * 4.6 * Math.PI + 0.3)) ** 1.3), cup: 0.35, frill: 0.06, waves: 5, seed: k, nu: 40, nw: 8, gloss: 0.5, mark: 0.4, tone: (u, q) => mix(mix(0x3c8418, 0x28640e, noise(u * 4 + k, q * 2)), 0x9cc860, 0.6 * rib(q, u, 0.1)) });
  }
};

export const HARVEST: Record<string, (m: Make) => void> = {
  감자: (m) => m.food((c) => {
    for (const [i, x, y, z, ry, rz, r] of [[1, -0.4, 0.245, -0.1, 0.5, 0.1, [0.37, 0.25, 0.29]], [4, 0.42, 0.25, -0.02, -0.55, -0.08, [0.38, 0.255, 0.3]], [7, -0.06, 0.265, 0.36, 0.25, 0.05, [0.35, 0.27, 0.3]], [11, 0.03, 0.62, -0.02, -0.12, -0.04, [0.4, 0.245, 0.28]]] as [number, number, number, number, number, number, P3][]) c.within(place([x, y, z], [0, ry, rz]), () => potato(c, i, r));
  }),
  토마토: (m) => m.food((c) => {
    const spots: [number, THREE.Matrix4][] = [[1, place([-0.42, 0.03, -0.1], [0.1, 0.4, -0.2], 1.02)], [3, place([0.44, 0.02, -0.12], [0.12, 0, 0.22])], [6, place([0.04, 0, 0.42], [-0.12, 0.8, 0.03], 0.95)]], hub = V(0.02, 0.8, 0.02);
    for (const [seed, w] of spots) {
      c.within(w, () => tomato(c, seed));
      const p = V(0, TOP - 0.03, 0).applyMatrix4(w), q = V(0, TOP + 0.13, 0).applyMatrix4(w), g = q.clone().lerp(hub, 0.55); g.y += 0.03;
      vine(c, [p.toArray() as P3, q.toArray() as P3, g.toArray() as P3, hub.toArray() as P3], [0.03, 0.024, 0.024, 0.03]);
    }
    vine(c, [[0.04, 0.785, 0.06], [0, 0.83, -0.06], [-0.05, 0.9, -0.24], [-0.02, 0.97, -0.44]], [0.03, 0.036, 0.034, 0.038]);
  }),
  레몬: (m) => m.food((c) => {
    c.within(place([-0.14, 0.272, -0.24], [0, 0.3, 0.04]), () => peel(c, 0, 1));
    c.within(frame([0.3, 0.278, 0.2], V(0.16, -0.38, -0.9), V(0, 1, 0)), () => half(c));
    c.within(place([-0.33, 0.268, 0.36], [0.5, 0.22, 0], 1), () => wedge(c));
  }),
  버섯: (m) => m.food((c) => mushrooms(c)),
  허브: (m) => m.food((c) => basil(c)),
  채소: (m) => m.food((c) => greens(c)),
};

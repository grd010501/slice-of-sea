import * as THREE from 'three';
import { loft, place } from '../props/kit';
import { fbm, noise, random } from '../world/noise';
import { type Hue, type Move, type P3, Shape, V, curve, mix, step } from './shape';

const TAU = Math.PI * 2;
/** 앞은 +z, 위는 +y, 몸집은 1 안팎 */

// ── 갑각류
interface CrabLook { shell: Hue; leg: Hue; belly: Hue; reach: number; claw: number; spots?: boolean }
export function crab(o: CrabLook): THREE.BufferGeometry {
  const g = new Shape((p) => [0, Math.abs(p.x) > 0.3 && p.z < 0.2 ? 0.03 : 0, 0, p.z * 14 + (p.x > 0 ? 2 : 0)]);
  g.ball([0, 0.17, 0], [0.31, 0.12, 0.22], (p) => (p.y < -0.25 ? o.belly : mix(o.shell, 0xffffff, 0.12 * fbm(p.x * 6, p.z * 6) + (o.spots && noise(p.x * 9 + 3, p.z * 9) > 0.68 ? 0.55 : 0)).multiplyScalar(0.8 + 0.3 * fbm(p.x * 9 + 2, p.z * 9))), 32);
  for (let i = -4; i <= 4; i++) g.ball([i * 0.062, 0.18, 0.2 - Math.abs(i) * 0.018], [0.016, 0.016, 0.03], o.shell, 6); // 앞 가장자리 톱니
  for (const x of [-1, 1]) {
    g.limb([[x * 0.07, 0.24, 0.17], [x * 0.09, 0.31, 0.2]], [0.014, 0.012], o.shell, 6).ball([x * 0.09, 0.325, 0.205], [0.022, 0.024, 0.022], 0x14100f, 10);
    for (let i = 0; i < 4; i++) {
      const a = 0.35 - i * 0.42, l = o.reach * (i === 3 ? 0.82 : 1), dx = Math.cos(a) * x, dz = Math.sin(a);
      g.limb([[dx * 0.24, 0.16, dz * 0.18], [dx * 0.36 * l + dx * 0.1, 0.3, dz * 0.3 * l], [dx * 0.6 * l + dx * 0.06, 0.16, dz * 0.48 * l], [dx * 0.72 * l + dx * 0.04, 0, dz * 0.58 * l]], [0.036, 0.034, 0.022, 0.004], (p) => mix(o.leg, o.belly, 0.3 * Math.sin(p.x * 60)), 7);
    }
    const c = o.claw, hand: P3 = [x * 0.4, 0.2, 0.42];
    g.limb([[x * 0.24, 0.17, 0.14], [x * 0.44, 0.22, 0.2], [x * 0.43, 0.2, 0.36]], [0.035, 0.045 * c, 0.03], o.leg, 8);
    g.ball(hand, [0.075 * c, 0.065 * c, 0.12 * c], o.shell, 16);
    for (const s of [-1, 1]) g.limb([[hand[0] + s * 0.03 * c, 0.2, 0.48], [hand[0] + s * 0.06 * c, 0.2, 0.42 + 0.17 * c], [hand[0] + s * 0.012, 0.2, 0.42 + 0.27 * c]], [0.035 * c, 0.028 * c, 0.004], (p) => mix(o.shell, o.belly, (p.z - 0.5) * 5), 8);
  }
  return g.done();
}

export function lobster(): THREE.BufferGeometry {
  const red = 0xb8321e, dark = 0x7a1f16, g = new Shape((p) => [0, p.z < -0.15 ? (p.z + 0.15) ** 2 * 0.25 : 0, 0, 0]);
  g.limb([[0, 0.12, 0.32], [0, 0.15, 0.2], [0, 0.15, 0], [0, 0.13, -0.12]], [0.03, 0.085, 0.1, 0.085], (p) => mix(red, dark, noise(p.x * 30, p.z * 30)), 16);
  for (let i = 0; i < 6; i++) g.ball([0, 0.12 - i * 0.008, -0.16 - i * 0.062], [0.085 - i * 0.007, 0.07 - i * 0.006, 0.045], (p) => mix(red, dark, step(p.z, 0.2, 0.9)), 16);
  for (const a of [-0.75, -0.38, 0, 0.38, 0.75]) g.add(new THREE.SphereGeometry(1, 12, 8), red, place([Math.sin(a) * 0.09, 0.07, -0.55 - Math.cos(a) * 0.05], [0, a, 0], [0.04, 0.01, 0.075]));
  for (const x of [-1, 1]) {
    g.eye([x * 0.045, 0.2, 0.3], 0.018, 0x2a1512);
    g.limb([[x * 0.03, 0.16, 0.32], [x * 0.16, 0.34, 0.5], [x * 0.34, 0.36, 0.2], [x * 0.46, 0.26, -0.3]], [0.01, 0.007, 0.005, 0.001], 0xd85a36, 5, 20);
    for (let i = 0; i < 4; i++) g.limb([[x * 0.08, 0.12, 0.17 - i * 0.075], [x * 0.21, 0.2, 0.2 - i * 0.1], [x * 0.3, 0, 0.22 - i * 0.12]], [0.018, 0.014, 0.004], 0xc84a2c, 6);
    const k = x > 0 ? 1.15 : 0.95;
    g.limb([[x * 0.07, 0.14, 0.24], [x * 0.2, 0.15, 0.32], [x * 0.19, 0.14, 0.46]], [0.026, 0.035, 0.026], red, 8);
    g.ball([x * 0.19, 0.14, 0.54], [0.07 * k, 0.045 * k, 0.11 * k], red, 16);
    for (const s of [-1, 1]) g.limb([[x * 0.19 + s * 0.03, 0.14, 0.6], [x * 0.19 + s * 0.05, 0.14, 0.7], [x * 0.19 + s * 0.008, 0.14, 0.8]], [0.036 * k, 0.028 * k, 0.003], dark, 8);
  }
  return g.done();
}

/** 닭새우: 집게 대신 굵고 긴 더듬이, 등에 잔가시 */
export function spinyLobster(): THREE.BufferGeometry {
  const red = 0xb0402c, dark = 0x6a2620, cream = 0xffdcae, g = new Shape((p) => [0, p.z < -0.15 ? (p.z + 0.15) ** 2 * 0.25 : 0, 0, 0]);
  const shell = (p: THREE.Vector3) => mix(red, dark, noise(p.x * 26 + 3, p.z * 26));
  g.limb([[0, 0.12, 0.3], [0, 0.155, 0.2], [0, 0.16, 0], [0, 0.135, -0.12]], [0.045, 0.092, 0.11, 0.09], shell, 18);
  for (let i = 0; i < 6; i++) {
    const w = 0.09 - i * 0.007, y = 0.125 - i * 0.008, z = -0.16 - i * 0.062;
    g.ball([0, y, z], [w, 0.074 - i * 0.006, 0.045], (p) => mix(red, dark, step(p.z, 0.1, 0.9)), 16);
    for (const x of [-1, 1]) g.ball([x * w * 0.72, y + 0.05 - i * 0.004, z - 0.008], [0.013, 0.01, 0.013], cream, 8); // 마디마다 크림색 점
  }
  for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) g.add(new THREE.SphereGeometry(1, 12, 8), (p) => mix(red, cream, step(-p.z, 0.3, 1) * 0.6), place([Math.sin(a) * 0.1, 0.075, -0.55 - Math.cos(a) * 0.055], [0, a, 0], [0.045, 0.01, 0.085]));
  for (let i = 0; i < 22; i++) { // 뭉툭한 잔가시
    const z = -0.06 + 0.3 * ((i * 0.618) % 1), a = (((i * 0.37) % 1) - 0.5) * 2.2, r = 0.1 - 0.12 * Math.max(0, z - 0.1);
    g.limb([[Math.sin(a) * r, 0.155 + Math.cos(a) * r, z], [Math.sin(a) * (r + 0.024), 0.155 + Math.cos(a) * (r + 0.024), z + 0.012]], [0.011, 0.003], cream, 5, 1);
  }
  for (const x of [-1, 1]) {
    g.limb([[x * 0.04, 0.2, 0.27], [x * 0.055, 0.255, 0.33]], [0.016, 0.004], cream, 6); // 눈 위의 뿔
    g.eye([x * 0.062, 0.195, 0.31], 0.024, 0x3a2018);
    g.limb([[x * 0.05, 0.13, 0.3], [x * 0.11, 0.17, 0.4], [x * 0.15, 0.2, 0.47]], [0.032, 0.032, 0.024], red, 9, 8);
    g.limb([[x * 0.15, 0.2, 0.47], [x * 0.3, 0.38, 0.52], [x * 0.46, 0.46, 0.2], [x * 0.55, 0.38, -0.35]], [0.022, 0.017, 0.011, 0.003], (p) => mix(red, cream, 0.5 + 0.5 * Math.sin(p.z * 60 + p.x * 40)), 7, 34);
    g.limb([[x * 0.025, 0.14, 0.33], [x * 0.05, 0.2, 0.48], [x * 0.09, 0.22, 0.6]], [0.009, 0.006, 0.002], cream, 5);
    for (let i = 0; i < 5; i++) g.limb([[x * 0.09, 0.12, 0.2 - i * 0.07], [x * 0.24, 0.2, 0.27 - i * 0.12], [x * 0.33, 0, 0.3 - i * 0.145]], [0.02, 0.015, 0.004], (p) => mix(red, cream, 0.4 + 0.4 * Math.sin(p.x * 75)), 7);
  }
  return g.done();
}

interface ShrimpLook { body: Hue; band: Hue; limb: Hue; eye: Hue }
export function shrimp(o: ShrimpLook = { body: 0xff8a5a, band: 0xfff0e2, limb: 0xffa47c, eye: 0x15100f }): THREE.BufferGeometry {
  const g = new Shape((p) => [0, p.z < 0 ? 0.04 * p.z * p.z * 4 : 0, 0, 0]);
  const spine: P3[] = [[0, 0.24, 0.42], [0, 0.3, 0.22], [0, 0.32, 0], [0, 0.26, -0.2], [0, 0.12, -0.34], [0, 0.03, -0.32]];
  g.limb(spine, [0.02, 0.085, 0.1, 0.08, 0.055, 0.025], (p) => mix(o.body, o.band, 0.5 + 0.5 * Math.sin(Math.atan2(p.z, p.y - 0.05) * 13)), 14, 44);
  g.limb([[0, 0.3, 0.34], [0, 0.33, 0.52]], [0.016, 0.002], mix(o.body, 0xff5a28, 0.4), 6);
  for (const x of [-1, 1]) {
    g.ball([x * 0.06, 0.3, 0.37], [0.022, 0.024, 0.024], o.eye, 10);
    g.limb([[x * 0.03, 0.27, 0.42], [x * 0.14, 0.42, 0.62], [x * 0.3, 0.36, 0.4], [x * 0.36, 0.28, -0.05]], [0.007, 0.005, 0.004, 0.001], o.limb, 5, 18);
    for (let i = 0; i < 5; i++) g.limb([[x * 0.05, 0.24, 0.26 - i * 0.07], [x * 0.11, 0.14, 0.3 - i * 0.08], [x * 0.12, 0.01, 0.25 - i * 0.09]], [0.011, 0.009, 0.003], o.limb, 5);
    g.add(new THREE.SphereGeometry(1, 10, 6), mix(o.body, 0xff5a28, 0.4), place([x * 0.05, 0.02, -0.26], [0.2, x * 0.5, 0], [0.04, 0.009, 0.08]));
  }
  return g.done();
}

// ── 조개
/** 한쪽 껍데기: 경첩은 뒤(-z), 벌어지는 쪽이 앞 */
interface Valve { width: number; length: number; dome: number; ribs?: number; rough?: number; paint: (r: number, a: number) => Hue }
function valve(g: Shape, o: Valve, side: number, open = 0): void {
  const rows = 14, cols = 56, at = (r: number, a: number) => {
    const rib = o.ribs ? Math.cos(a * o.ribs) : 0, bump = o.rough ? (noise(a * 3 + 9, r * 9) - 0.5) * o.rough : 0;
    const e = r * (1 + 0.03 * rib * r + bump * 0.4);
    return V(Math.sin(a) * o.width * e, side * (o.dome * (1 - r * r) ** 0.6 + (0.012 * rib + bump * 0.16) * Math.sin(Math.PI * Math.min(1, r * 1.05))) + open * (0.5 + 0.5 * Math.cos(a)) * r, (Math.cos(a) * e + (1 - r) * -0.55) * o.length);
  };
  g.add(loft(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i / rows, (j / cols) * TAU))), false), (_, i) => o.paint(Math.floor(i / (cols + 1)) / rows, ((i % (cols + 1)) / cols) * TAU), new THREE.Matrix4().setPosition(0, 0.12, 0));
}
export function bivalve(kind: 'scallop' | 'oyster' | 'mussel' | 'clam'): THREE.BufferGeometry {
  const g = new Shape();
  const look: Record<typeof kind, Valve> = {
    scallop: { width: 0.4, length: 0.38, dome: 0.12, ribs: 22, paint: (r, a) => mix(0xf0745c, 0xffe8d8, 0.5 + 0.35 * Math.sin(r * 22) + 0.15 * Math.cos(a * 22)) },
    oyster: { width: 0.27, length: 0.42, dome: 0.12, rough: 0.55, paint: (r, a) => mix(0x5f625e, 0xc8c2b0, noise(a * 4, r * 12)) },
    mussel: { width: 0.19, length: 0.42, dome: 0.13, paint: (r) => mix(0x161c34, 0x3f5a8c, 0.5 + 0.5 * Math.sin(r * 26)) },
    clam: { width: 0.36, length: 0.28, dome: 0.15, paint: (r, a) => mix(0xd8c09a, 0x7a5a3e, 0.5 + 0.5 * Math.sin(r * 40 + 2 * noise(a * 3, 2))) },
  };
  valve(g, look[kind], 1, 0.07);
  valve(g, { ...look[kind], dome: look[kind].dome * 0.75, paint: (r, a) => mix(look[kind].paint(r, a), 0xffffff, 0.25) }, -1);
  g.ball([0, 0.13, 0.02], [look[kind].width * 0.8, 0.035, look[kind].length * 0.8], kind === 'mussel' ? 0xf29a4a : 0xfff0e0, 18);
  if (kind === 'oyster') g.ball([0.08, 0.17, 0.3], [0.035, 0.035, 0.035], 0xffffff, 14); // 진주
  if (kind === 'scallop') g.add(new THREE.BoxGeometry(0.3, 0.03, 0.1), 0xf6b8a0, new THREE.Matrix4().setPosition(0, 0.12, -0.37));
  return g.done();
}
/** 진주조개: 활짝 벌어진 자개 껍데기 안에 빛나는 진주 하나 */
export function pearlOyster(): THREE.BufferGeometry {
  const g = new Shape(), rows = 14, cols = 60;
  const nacre = (r: number, a: number) => { const t = r * 7 + noise(a * 2 + 3, r * 5) * 3; return mix(mix(0xfff4f0, 0xf6c8e4, 0.5 + 0.5 * Math.sin(t)), 0xb4f0ec, 0.4 + 0.4 * Math.sin(t * 1.4 + 2)); };
  const half = (lid: number, m: THREE.Matrix4) => { for (const face of [0, 1]) g.as(face ? 3 : 2, () => g.add(loft(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => {
    const r = i / rows, a = (j / cols) * TAU, e = r * (1 + 0.035 * Math.sin(a * 9) * r + 0.03 * (noise(a * 3 + 9, r * 6) - 0.5)), y = lid * (0.13 * (1 - r * r) ** 0.6 - face * 0.022 * (1 - r ** 6));
    return V(Math.sin(a) * 0.4 * e, y + (face ? 0 : lid * 0.014 * Math.abs(Math.sin(r * 26)) * r), (Math.cos(a) * e + 1) * 0.39);
  })), false), (_, i) => { const r = Math.floor(i / (cols + 1)) / rows, a = ((i % (cols + 1)) / cols) * TAU; return face ? (r > 0.9 ? mix(nacre(r, a), 0x4c5868, (r - 0.9) * 8) : nacre(r, a)) : mix(0x66708a, 0xc4b2ae, 0.35 + 0.5 * Math.sin(r * 24) * noise(a * 4, r * 9)); }, m)); };
  half(-1, place([0, 0.13, -0.38]));
  half(1, place([0, 0.13, -0.38], [-0.86, 0, 0]));
  g.as(3, () => g.ball([0, 0.075, 0.03], [0.3, 0.045, 0.27], (p) => mix(0xf6d4d8, 0xffffff, step(noise(p.x * 9, p.z * 9), 0.3, 0.8)), 20)); // 폭신한 속살
  g.as(5, () => g.ball([0, 0.185, 0.06], [0.085, 0.085, 0.085], (p) => mix(0xffe6ee, 0xd4f6ff, step(p.y, -0.5, 0.8)), 24));
  return g.done();
}
/** 앵무조개: 크림색에 붉은 줄이 진 둥근 소용돌이 껍데기와 짧은 촉수 */
export function nautilus(): THREE.BufferGeometry {
  const wiggle: Move = (p) => { const w = step(p.z, 0.2, 0.5); return [0.02 * w, 0.03 * w, 0, p.x * 22 + p.z * 9]; };
  const g = new Shape(() => [0, 0.012, 0, 0]), n = 120, sides = 26, end = TAU * 2.05, k = 0.155;
  const at = (a: number) => { const r = 0.265 * Math.exp(k * (a - end)), t = a - end - 1.15; return { c: V(0, 0.4 + Math.sin(t) * r, 0.02 + Math.cos(t) * r), out: V(0, Math.sin(t), Math.cos(t)), w: r * 0.72 }; };
  g.add(loft(Array.from({ length: n + 1 }, (_, i) => {
    const { c, out, w } = at((i / n) * end);
    return Array.from({ length: sides }, (_, j) => { const b = (j / sides) * TAU; return c.clone().addScaledVector(out, Math.cos(b) * w).add(V(Math.sin(b) * w * 0.98, 0, 0)); });
  })), (p, i) => {
    const ring = Math.floor(i / sides), b = ((i % sides) / sides) * TAU, u = ring / n, stripe = Math.sin(ring * 0.8 + 1.2 * Math.cos(b * 2) + 0.7 * noise(b * 2, u * 9));
    return mix(0xfff6e6, 0xc8643c, step(stripe, 0.15, 0.55) * step(Math.cos(b), -0.75, 0.1) * (1 - step(u, 0.86, 0.95)) * 0.9);
  });
  const { c, out, w } = at(end), ahead = V(0, Math.cos(-1.15), -Math.sin(-1.15)).normalize(); // 입구가 바라보는 쪽
  const q = (f: number, o: number, x: number): P3 => c.clone().addScaledVector(ahead, f).addScaledVector(out, o).add(V(x, 0, 0)).toArray() as P3;
  g.as(3, () => {
    g.ball(q(0, 0, 0), [w * 0.9, w * 0.86, w * 0.86], (p) => mix(0xf4c4a4, 0xfff0e0, step(p.y, -0.6, 0.6)), 20);
    g.ball(q(0.05, -0.09, 0), [w * 0.86, 0.075, 0.12], (p) => mix(0xd07a50, 0xffd8b8, step(noise(p.x * 9 + 2, p.z * 9), 0.35, 0.7)), 18); // 이마를 덮는 두건
  });
  for (const x of [-1, 1]) g.eye(q(0.05, 0.015, x * w * 0.86), 0.046, 0xf0dcb0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU, ring = i % 2 ? 0.095 : 0.05, x = Math.cos(a) * ring, o = 0.055 + Math.sin(a) * ring * 0.8, long = 0.15 + 0.07 * ((i * 0.37) % 1);
    g.limb([q(0.1, o, x), q(0.1 + long * 0.55, o * 1.15 + 0.01, x * 1.35), q(0.1 + long, o * 1.2 + 0.03, x * 1.7)], [0.017, 0.014, 0.006], (p) => mix(0xf0b08c, 0xffe8d6, step(p.z, 0.3, 0.55)), 7, 8, wiggle);
  }
  return g.done();
}
export function abalone(): THREE.BufferGeometry {
  const g = new Shape();
  g.ball([0, 0.03, 0], [0.36, 0.05, 0.44], 0x4a4438, 26);
  valve(g, { width: 0.38, length: 0.46, dome: 0.17, rough: 0.35, paint: (r, a) => { const h = noise(a * 5, r * 10); return r > 0.92 ? mix(0x5fd8c0, 0xc88ae8, h) : mix(0x7a4a3a, 0x4f7a6a, h); } }, 1);
  for (let i = 0; i < 6; i++) g.ball([0.24 - i * 0.012, 0.2 + i * 0.006, 0.28 - i * 0.09], [0.017, 0.022, 0.02], 0x1c1614, 8);
  return g.done();
}
function spiralShell(g: Shape, scale: number, base: Hue, stripe: Hue, at: P3, tilt: P3): void {
  const n = 170, sides = 20, turns = 5;
  const m = place(at, tilt, scale);
  g.add(loft(Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, a = t * TAU * turns, s = Math.exp(-3 * t), flare = 1 + 0.55 * (1 - step(t, 0, 0.09));
    const c = V(Math.cos(a) * 0.27 * s, 1.0 * (1 - s), Math.sin(a) * 0.27 * s), out = V(Math.cos(a), 0, Math.sin(a));
    const r = 0.29 * s * flare * (1 + 0.09 * Math.max(0, Math.cos(a * 7)) ** 3);
    return Array.from({ length: sides }, (_, k) => { const b = (k / sides) * TAU; return c.clone().addScaledVector(out, Math.cos(b) * r).add(V(0, Math.sin(b) * r * 1.35 * (Math.sin(b) < 0 ? 1.15 : 1), 0)); });
  })), (p, i) => (i < sides * 5 ? 0xffb8a0 : mix(base, stripe, step(Math.sin(p.y * 40 + Math.atan2(p.z, p.x) * 3), 0.1, 0.7) * 0.75)), m);
}
export function conch(): THREE.BufferGeometry {
  const g = new Shape();
  spiralShell(g, 0.8, 0xfff0d8, 0xd8683e, [0, 0.24, 0.3], [-1.35, 0, 0.15]);
  return g.done();
}
export function hermit(): THREE.BufferGeometry {
  const g = new Shape((p) => [0, p.y < 0.2 && p.z > 0.05 ? 0.02 : 0, 0, p.x * 20 + p.z * 9]);
  spiralShell(g, 0.62, 0xf6d0a0, 0xe89a5a, [0, 0.3, 0.05], [-1.15, 0.3, 0]);
  g.ball([0, 0.2, 0.2], [0.1, 0.08, 0.13], 0xd8582a, 14);
  for (const x of [-1, 1]) {
    g.limb([[x * 0.04, 0.24, 0.28], [x * 0.06, 0.36, 0.34]], [0.012, 0.01], 0xe87a3e, 6).ball([x * 0.06, 0.375, 0.345], [0.02, 0.022, 0.02], 0x14100f, 10);
    for (let i = 0; i < 3; i++) g.limb([[x * 0.08, 0.18, 0.24 - i * 0.05], [x * 0.24, 0.24, 0.32 - i * 0.12], [x * 0.33, 0, 0.36 - i * 0.16]], [0.024, 0.02, 0.004], (p) => mix(0xd8582a, 0xffa870, 0.5 + 0.5 * Math.sin(p.x * 70)), 7);
    g.limb([[x * 0.07, 0.17, 0.28], [x * 0.17, 0.13, 0.42]], [0.026, 0.03], 0xd8582a, 8).ball([x * 0.16, 0.12, 0.48], [0.045, 0.04, 0.075], 0xc84a22, 12);
  }
  return g.done();
}

// ── 바닥에 사는 생물
export function urchin(): THREE.BufferGeometry {
  const g = new Shape((p) => [p.y * 0.03, 0, p.x * 0.03, p.x * 9 + p.z * 7]), rnd = random(302);
  g.ball([0, 0.2, 0], [0.24, 0.19, 0.24], 0x3a1f4a, 20);
  for (let i = 0; i < 130; i++) {
    const y = 1 - (i / 129) * 1.5, r = Math.sqrt(Math.max(1 - y * y, 0)), a = i * 2.39996, l = 0.44 + 0.12 * rnd(), d = [Math.cos(a) * r, y, Math.sin(a) * r];
    g.limb([[d[0] * 0.2, 0.2 + d[1] * 0.16, d[2] * 0.2], [d[0] * l, 0.2 + d[1] * l, d[2] * l]], [0.016, 0.002], i % 3 ? 0x7a3f96 : 0xa862b8, 4, 1);
  }
  return g.done();
}
export function cucumber(): THREE.BufferGeometry {
  const g = new Shape((p) => [0.015 * Math.sin(p.z * 5), 0, 0, p.z * 6]), rnd = random(303);
  g.limb([[0, 0.11, -0.44], [0.05, 0.12, -0.2], [0, 0.12, 0.1], [-0.05, 0.11, 0.42]], [0.05, 0.12, 0.13, 0.06], (p) => mix(0x4a2f22, 0x9a6a3e, noise(p.x * 14, p.z * 14)), 18, 30);
  for (let i = 0; i < 46; i++) { const z = (rnd() - 0.5) * 0.76, a = (rnd() - 0.5) * 2.6; g.limb([[Math.sin(a) * 0.1, 0.12 + Math.cos(a) * 0.1, z], [Math.sin(a) * 0.17, 0.12 + Math.cos(a) * 0.17, z]], [0.022, 0.003], 0xb8844a, 6, 1); }
  return g.done();
}
export function starfish(a0: Hue, a1: Hue): THREE.BufferGeometry {
  const g = new Shape(), rows = 14, cols = 100;
  const at = (r: number, a: number) => { const arm = (0.5 + 0.5 * Math.cos(a * 5)) ** 1.7, R = 0.17 + 0.33 * arm; return V(Math.sin(a) * R * r, 0.015 + 0.1 * (1 - r) ** 0.75 * (0.65 + 0.35 * arm) + 0.03 * arm * (1 - r * r), Math.cos(a) * R * r); };
  g.add(loft(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i / rows, (j / cols) * TAU))), false), (p) => mix(a0, a1, noise(p.x * 26, p.z * 26)));
  for (let k = 0; k < 5; k++) for (let i = 0; i < 9; i++) { const q = at(0.1 + i * 0.095, (k / 5) * TAU); g.ball([q.x, q.y + 0.004, q.z], [0.014, 0.012, 0.014], mix(a1, 0xffffff, 0.45), 7); }
  return g.done();
}
export function octopus(skin: Hue, light: Hue): THREE.BufferGeometry {
  const g = new Shape((p) => { const w = step(Math.hypot(p.x, p.z), 0.16, 0.6); return [0.05 * w, 0.045 * w, 0.05 * w, Math.atan2(p.z, p.x) * 3 - Math.hypot(p.x, p.z) * 8]; });
  const tone = (p: THREE.Vector3) => mix(skin, light, step(noise(p.x * 9 + 4, p.y * 9 + p.z * 9), 0.55, 0.75) * 0.7);
  g.ball([0, 0.46, -0.12], [0.19, 0.25, 0.23], (p) => tone(p), 28).ball([0, 0.26, 0.03], [0.14, 0.13, 0.14], tone, 20);
  for (const x of [-1, 1]) g.eye([x * 0.12, 0.33, 0.08], 0.04, 0xf4d060);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * (TAU / 8), dir = [Math.sin(a), Math.cos(a)], bend = (i % 2 ? 1 : -1) * 0.13, sway = [dir[1] * bend, -dir[0] * bend];
    const path: P3[] = [[dir[0] * 0.08, 0.2, dir[1] * 0.08], [dir[0] * 0.25, 0.12, dir[1] * 0.25], [dir[0] * 0.43 + sway[0], 0.045, dir[1] * 0.43 + sway[1]], [dir[0] * 0.6 + sway[0] * 0.4, 0.06, dir[1] * 0.6 + sway[1] * 0.4], [dir[0] * 0.64 - sway[0], 0.13, dir[1] * 0.64 - sway[1]], [dir[0] * 0.55 - sway[0], 0.15, dir[1] * 0.55 - sway[1]]];
    g.limb(path, [0.07, 0.055, 0.04, 0.026, 0.014, 0.004], tone, 10, 26);
    const line = new THREE.CatmullRomCurve3(path.map((q) => V(...q)));
    for (let k = 3; k < 13; k++) { const q = line.getPoint(k / 15), r = 0.018 * (1 - k / 18); g.ball([q.x + dir[1] * 0.03 * (1 - k / 15), q.y - 0.012, q.z - dir[0] * 0.03 * (1 - k / 15)], [r, r, r], light, 6); }
  }
  return g.done();
}
export function seahorse(skin: Hue, light: Hue): THREE.BufferGeometry {
  const g = new Shape((p) => [0.02 * (1 - p.y), 0, 0, p.y * 5]);
  const tone = (p: THREE.Vector3) => mix(skin, light, step(Math.sin(p.y * 85), 0.1, 0.8) * 0.6);
  g.limb([[0, 0.8, 0.02], [0, 0.72, -0.05], [0, 0.55, 0.05], [0, 0.38, 0.03], [0, 0.22, -0.06], [0, 0.08, -0.03], [0, 0.03, 0.07], [0, 0.1, 0.12], [0, 0.13, 0.06], [0, 0.09, 0.05]], [0.05, 0.05, 0.095, 0.075, 0.042, 0.032, 0.026, 0.02, 0.014, 0.006], tone, 12, 60);
  g.ball([0, 0.86, 0.05], [0.055, 0.065, 0.085], tone, 16).limb([[0, 0.84, 0.1], [0, 0.81, 0.24]], [0.028, 0.022], light, 8);
  for (const y of [0.92, 0.95, 0.91]) g.limb([[0, 0.9, 0.02], [0, y + 0.03, 0.05 - (y - 0.9)]], [0.018, 0.003], skin, 5);
  for (const x of [-1, 1]) g.eye([x * 0.048, 0.875, 0.08], 0.02, 0xf6e6b0);
  for (let i = 0; i < 7; i++) g.limb([[0, 0.7 - i * 0.07, -0.05 + 0.03 * Math.sin(i)], [0, 0.715 - i * 0.07, -0.11 + 0.03 * Math.sin(i)]], [0.018, 0.002], skin, 5);
  g.fin((u) => V(0, 0.42 + u * 0.16, -0.03), (u) => V(0, 0.4 + u * 0.2, -0.16), light, skin, 10, () => [0.02, 0, 0, 0]);
  return g.done();
}

// ── 헤엄치는 생물
interface SquidLook { skin: Hue; dot: Hue; edge: Hue; iris: Hue; mantle: number; /** 지느러미가 붙은 길이와 폭 */ fin: [number, number]; arm: number; feeler: number; fine: boolean; lamps?: Hue }
const SQUID: SquidLook = { skin: 0xf0c0b8, dot: 0xb0485a, edge: 0xe08a90, iris: 0x8ad8d0, mantle: 0.105, fin: [0.22, 0.17], arm: 0.36, feeler: 0.62, fine: true };
export function squid(look: Partial<SquidLook> = {}): THREE.BufferGeometry {
  const o = { ...SQUID, ...look }, { skin, mantle: w } = o, g = new Shape((p) => [0, p.z < -0.05 ? 0.09 * (p.z + 0.05) ** 2 * 3 : Math.abs(p.x) * 0.12, 0, p.z * 7 + p.x * 5]);
  const tone = (p: THREE.Vector3) => (noise(p.x * 60 + p.y * 40, p.z * 60) > 0.7 ? o.dot : mix(skin, 0xffffff, 0.3 - p.y));
  g.limb([[0, 0, 0.5], [0, 0, 0.36], [0, 0, 0.12], [0, 0, 0]], [0.004, w * 0.67, w, w * 0.81], tone, o.fine ? 18 : 12, o.fine ? 24 : 14);
  for (const x of [-1, 1]) g.fin((u) => V(x * (0.02 + 0.06 * u), 0, 0.47 - u * o.fin[0]), (u) => V(x * (0.05 + o.fin[1] * Math.sin(Math.PI * (0.1 + 0.85 * u))), 0, 0.46 - u * (o.fin[0] + 0.02)), skin, o.edge, 10).eye([x * w * 0.72, 0.01, -0.05], 0.032, o.iris);
  g.ball([0, 0, -0.04], [w * 0.72, 0.065, 0.075], tone, o.fine ? 16 : 10);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU, long = i % 5 === 0 ? o.feeler : o.arm, c = Math.cos(a), s = Math.sin(a);
    g.limb([[c * 0.04, s * 0.035, -0.08], [c * 0.09, s * 0.07, -0.2], [c * 0.06, s * 0.06, -0.08 - long * 0.7], [c * 0.09, s * 0.05, -0.08 - long]], [0.018, 0.014, 0.009, long > 0.5 ? 0.02 : 0.002], tone, o.fine ? 6 : 5, o.fine ? 12 : 7);
    if (o.lamps && i % 2) g.ball([c * 0.09, s * 0.05, -0.08 - long], [0.016, 0.016, 0.026], o.lamps, 7);
  }
  if (o.lamps) for (let i = 0; i < 34; i++) { // 배 쪽에 흩어진 발광점
    const z = 0.02 + 0.4 * ((i * 0.618) % 1), a = -Math.PI / 2 + (((i * 0.37) % 1) - 0.5) * 3.6, r = w * (z < 0.12 ? 0.84 + 1.4 * z : 1.01 - ((z - 0.12) / 0.38) ** 2.4);
    g.ball([Math.cos(a) * r, Math.sin(a) * r, z], [0.011, 0.011, 0.013], o.lamps, 6);
  }
  return g.done();
}
export function jellyfish(cap: Hue, rim: Hue, arms: Hue, ruffled: boolean): THREE.BufferGeometry {
  const pulse: Move = (p) => { const w = step(0.95 - p.y, 0, 0.35); return [p.x * 0.17 * w, 0.02, p.z * 0.17 * w, 0]; };
  const drift: Move = (p) => { const d = Math.max(0.68 - p.y, 0); return [0.09 * d, 0, 0.07 * d, p.y * 7 + p.x * 4]; };
  const g = new Shape(pulse);
  g.skin = 3;
  const line = [[0.01, 0.95], [0.13, 0.93], [0.24, 0.86], [0.3, 0.76], [0.31, 0.68], [0.27, 0.655], [0.24, 0.72], [0.14, 0.8], [0.01, 0.83]].map(([r, y]) => new THREE.Vector2(r, y));
  const smooth = new THREE.SplineCurve(line).getPoints(34);
  g.add(new THREE.LatheGeometry(smooth, 48), (p) => { const a = Math.atan2(p.z, p.x); return noise(p.x * 34, p.z * 34) > 0.76 ? mix(cap, 0xffffff, 0.6) : mix(cap, rim, step(0.9 - p.y, 0, 0.22)).multiplyScalar(0.9 + 0.14 * Math.cos(a * 16)); });
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, c = Math.cos(a) * 0.28, s = Math.sin(a) * 0.28; g.limb([[c, 0.67, s], [c * 1.08, 0.42, s * 0.95], [c * 0.85, 0.16, s * 1.05], [c, -0.12 - 0.1 * (i % 3), s]], [0.007, 0.006, 0.004, 0.001], mix(rim, 0xffffff, 0.3), 4, 14, drift); }
  for (let i = 0; i < (ruffled ? 5 : 4); i++) {
    const a = i * 1.3, c = Math.cos(a) * 0.08, s = Math.sin(a) * 0.08;
    g.add(loft(Array.from({ length: 40 }, (_, k) => { const u = k / 39, w = (ruffled ? 0.09 : 0.05) * (1 - u * 0.75), y = 0.76 - u * 0.85, f = Math.sin(u * 40 + i) * 0.035 * (1 - u * 0.5); return [-1, 0, 1].map((x) => V(c + Math.cos(a) * w * x - Math.sin(a) * f * x, y, s + Math.sin(a) * w * x + Math.cos(a) * f * x)); }), false), (p) => mix(arms, 0xffffff, 0.35 * step(p.y, 0.2, 0.75)), undefined, drift);
  }
  return g.done();
}
interface RayLook { span: number; nose: number; back: Hue; spot: Hue; belly: Hue; horns?: boolean; tail: number }
export function ray(o: RayLook): THREE.BufferGeometry {
  const g = new Shape((p) => [0, 0.32 * p.x * p.x, 0, -Math.abs(p.x) * 2.6 - p.z]);
  const front = curve([[0, o.nose], [0.25, o.nose * 0.86], [0.6, o.nose * 0.35], [1, -0.08]]), back = curve([[0, -0.3], [0.3, -0.24], [0.65, -0.16], [1, -0.11]]);
  const n = 44, k = 22;
  g.add(loft(Array.from({ length: n + 1 }, (_, i) => {
    const w = (i / n) * 2 - 1, x = Math.sign(w) * Math.abs(w) ** 0.9, a = Math.abs(x), f = front(a), b = back(a), th = 0.075 * (1 - a) ** 1.6 + 0.004;
    return Array.from({ length: k }, (_, j) => { const t = (j / k) * TAU; return V(x * o.span, Math.sin(t) * th * (Math.sin(t) > 0 ? 1.25 : 0.6), (f + b) / 2 + (Math.cos(t) * (f - b)) / 2); });
  })), (p) => (p.y < -0.001 ? o.belly : noise(p.x * 22 + 5, p.z * 22) > 0.66 ? o.spot : mix(o.back, o.spot, 0.3 * fbm(p.x * 6, p.z * 6))));
  g.limb([[0, 0.01, -0.27], [0, 0.015, -0.27 - o.tail * 0.5], [0, 0, -0.27 - o.tail]], [0.02, 0.01, 0.002], o.back, 7);
  for (const x of [-1, 1]) {
    g.eye([x * (o.horns ? 0.15 : 0.065), 0.055, o.nose * 0.62], 0.02, 0xe8d890);
    if (o.horns) g.add(new THREE.SphereGeometry(1, 12, 8), o.back, place([x * 0.1, -0.01, o.nose + 0.05], [0, x * 0.12, 0], [0.022, 0.035, 0.1]));
  }
  return g.done();
}

// ── 해조류
export function weed(kind: 'wakame' | 'kelp'): THREE.BufferGeometry {
  const long = kind === 'kelp', rnd = random(long ? 306 : 304), g = new Shape((p) => [0.1 * p.y ** 2 * 0.5, 0, 0.07 * p.y ** 2 * 0.5, p.y * 3 + p.x * 2]);
  for (let i = 0; i < (long ? 6 : 10); i++) {
    const a = i * 2.4, h = (long ? 1.2 : 0.7) + rnd() * 0.5, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x), n = 26;
    g.add(loft(Array.from({ length: n + 1 }, (_, k) => {
      const u = k / n, w = (long ? 0.085 : 0.12 * (0.75 + 0.25 * Math.sin(u * 38))) * Math.sin(Math.PI * (0.06 + 0.93 * u)) ** 0.6, wave = 0.03 * Math.sin(u * 30 + i);
      const c = V(0, h * u, 0).addScaledVector(dir, 0.05 + (long ? 0.28 : 0.42) * u * u);
      return [-1, -0.5, 0, 0.5, 1].map((x) => c.clone().addScaledVector(side, x * w).addScaledVector(dir, wave * x * x));
    }), false), (p, k) => mix(long ? 0x4a4a1a : 0x2f7a3a, long ? 0xb89a3a : 0xb0e060, p.y / h).multiplyScalar(k % 5 === 2 ? 1.2 : 0.95));
  }
  return g.done();
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { random } from '../world/noise';
import { type Builder, Foliage, type P3, paint } from './builder';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** 굵기가 변하는 가지 */
function limb(points: THREE.Vector3[], r0: number, r1: number, color: number, sides = 7): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points), n = Math.max(4, Math.round(points.length * (sides > 4 ? 1.6 : 1))), g = new THREE.TubeGeometry(curve, n, 1, sides), p = g.attributes.position as THREE.BufferAttribute, c = V(), q = V();
  for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, c); const r = r0 + (r1 - r0) * (i / n); for (let k = 0; k <= sides; k++) { const j = i * (sides + 1) + k; q.fromBufferAttribute(p, j).sub(c).multiplyScalar(r).add(c); p.setXYZ(j, q.x, q.y, q.z); } }
  return paint(g, color);
}
const tint = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

export interface TreeStyle { height: number; spread: number; stems: number; leaf: [number, number]; dense: number; dark: number; light: number; bare?: number; bark?: number; droop?: number; steps?: number }
/** 가는 줄기 여럿이 올라가 가지를 치고 뾰족한 잎이 어긋나게 달리는 실내 나무 */
export function tree(b: Builder, at: P3, o: TreeStyle, seed: number): void {
  const rnd = random(seed), wood: THREE.BufferGeometry[] = [], leaves = new Foliage(), bark = o.bark ?? 0x5b4632, bare = o.bare ?? 0.3;
  const twig = (from: THREE.Vector3, dir: THREE.Vector3, length: number, r: number, deep: number) => {
    const pts = [from.clone()], d = dir.clone(), bend = V(rnd() - 0.5, rnd() * 0.35 - (o.droop ?? 0.1), rnd() - 0.5).multiplyScalar(0.55), n = 5;
    for (let i = 0; i < n; i++) { d.addScaledVector(bend, 1 / n).normalize(); pts.push(pts[i].clone().addScaledVector(d, length / n)); }
    wood.push(limb(pts, r, r * 0.45, bark, deep ? 3 : 4));
    const curve = new THREE.CatmullRomCurve3(pts);
    if (deep < 1) for (let i = 0; i < 4; i++) {
      const t = 0.3 + 0.17 * i + rnd() * 0.06, a = i * 2.4 + rnd(), q = curve.getPoint(t), tan = curve.getTangent(t), out = V(Math.cos(a), 0.35, Math.sin(a)).addScaledVector(tan, 0.9).normalize();
      twig(q, out, length * (0.62 - 0.08 * i), r * 0.55, deep + 1);
    }
    const count = Math.round(length * o.dense * (deep ? 1 : 0.55)), side = V().crossVectors(d, UP).normalize();
    for (let i = 0; i < count; i++) {
      const t = 0.22 + 0.78 * ((i + rnd() * 0.6) / count), q = curve.getPoint(Math.min(1, t)), tan = curve.getTangent(Math.min(1, t)), k = i % 2 ? 1 : -1;
      const out = side.clone().multiplyScalar(k * (0.75 + rnd() * 0.5)).addScaledVector(tan, 0.65 + rnd() * 0.4).add(V((rnd() - 0.5) * 0.7, rnd() * 0.5 - 0.15, (rnd() - 0.5) * 0.7)).normalize();
      const high = THREE.MathUtils.clamp((q.y - at[1]) / o.height, 0, 1), s = 0.7 + rnd() * 0.55;
      leaves.leaf(q, out, V(rnd() - 0.5, 1.6, rnd() - 0.5).normalize(), o.leaf[0] * s, o.leaf[1] * s, tint(o.dark, o.light, THREE.MathUtils.clamp(high * 0.5 + rnd() * 0.6 - 0.1, 0, 1)), 0.35 + rnd() * 0.5, o.steps ?? 3);
    }
  };
  for (let s = 0; s < o.stems; s++) {
    const a = (s / o.stems) * Math.PI * 2 + rnd() * 1.4, lean = o.spread * (0.25 + rnd() * 0.45), tall = o.height * (0.78 + rnd() * 0.24), foot = V(at[0] + Math.cos(a) * 0.05, at[1], at[2] + Math.sin(a) * 0.05);
    const pts = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return foot.clone().add(V(Math.cos(a) * lean * t ** 1.6 + (rnd() - 0.5) * 0.06, tall * 0.82 * t, Math.sin(a) * lean * t ** 1.6 + (rnd() - 0.5) * 0.06)); });
    const r = 0.011 + 0.006 * o.height; wood.push(limb(pts, r, r * 0.4, bark));
    const curve = new THREE.CatmullRomCurve3(pts), n = Math.round(4 + o.height * 2.4);
    for (let i = 0; i < n; i++) {
      const t = bare + (1 - bare) * ((i + 0.5) / n), az = i * 2.39996 + s * 1.3 + rnd() * 0.5, up = 0.35 + 0.8 * t;
      twig(curve.getPoint(t), V(Math.cos(az), up, Math.sin(az)).normalize(), o.spread * (1.05 - 0.55 * t) * (0.75 + rnd() * 0.4), r * 0.42, 0);
    }
  }
  b.solid('bark', bark, mergeGeometries(wood), undefined, 12);
  b.foliage(leaves);
}

export interface PalmStyle { height: number; fronds: number; length: number; pairs: number; leaf: [number, number]; dark: number; light: number; rise?: number; droop?: number }
/** 밑동에서 활처럼 휘는 깃꼴 잎이 솟는 야자. 고사리도 같은 모양이다 */
export function fronds(b: Builder, at: P3, o: PalmStyle, seed: number): void {
  const rnd = random(seed), wood: THREE.BufferGeometry[] = [], leaves = new Foliage();
  for (let i = 0; i < o.fronds; i++) {
    const layer = i / o.fronds, az = i * 2.39996 + rnd() * 0.4, stalk = o.height * (0.55 + 0.45 * (1 - layer) * (0.8 + rnd() * 0.4)), len = o.length * (0.8 + rnd() * 0.35), h = V(Math.cos(az), 0, Math.sin(az)), side = V(-h.z, 0, h.x), n = 10;
    let angle = (o.rise ?? 1.35) - layer * 0.55 + (rnd() - 0.5) * 0.12;
    const pts = [V(at[0] + h.x * 0.04, at[1], at[2] + h.z * 0.04)], total = stalk + len;
    for (let k = 0; k < n; k++) { const t = k / n; pts.push(pts[k].clone().addScaledVector(h, Math.cos(angle) * total / n).addScaledVector(UP, Math.sin(angle) * total / n)); angle -= ((o.droop ?? 1.5) / n) * (0.3 + 1.6 * t); }
    wood.push(limb(pts, 0.004 + total * 0.0028, 0.0018, o.dark, 3));
    const curve = new THREE.CatmullRomCurve3(pts), s0 = stalk / total, tone = tint(o.dark, o.light, rnd() * 0.75 + (1 - layer) * 0.25);
    for (let k = 0; k < o.pairs; k++) {
      const u = (k + 0.5) / o.pairs, t = s0 + (1 - s0) * u, q = curve.getPoint(t), tan = curve.getTangent(t), up = V().crossVectors(side, tan).normalize(); if (up.y < 0) up.negate();
      const size = o.leaf[0] * Math.sin(Math.PI * (0.16 + 0.78 * u)) * (0.9 + rnd() * 0.2);
      for (const e of [-1, 1]) leaves.leaf(q, side.clone().multiplyScalar(e).addScaledVector(tan, 0.55 + 0.6 * u).addScaledVector(up, 0.22).normalize(), up, size, o.leaf[1], tone.clone().multiplyScalar(0.85 + rnd() * 0.3), 0.55 + rnd() * 0.3, 2);
    }
  }
  b.solid('bark', o.dark, mergeGeometries(wood), undefined, 12);
  b.foliage(leaves);
}

/** 길고 가는 잎이 활처럼 휘어 쏟아지는 풀 */
export function blades(b: Builder, at: P3, o: { count: number; length: number; width: number; dark: number; light: number; spread?: number; droop?: number }, seed: number): void {
  const rnd = random(seed), leaves = new Foliage(), spread = o.spread ?? 0.05;
  for (let i = 0; i < o.count; i++) {
    const a = i * 2.39996 + rnd(), lean = 0.15 + rnd() * 0.75, s = 0.6 + rnd() * 0.5;
    leaves.leaf(V(at[0] + Math.cos(a) * spread * rnd(), at[1], at[2] + Math.sin(a) * spread * rnd()), V(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize(), V(-Math.cos(a), 0.4, -Math.sin(a)).normalize(), o.length * s, o.width * s, tint(o.dark, o.light, rnd()), (o.droop ?? 1.3) * (0.6 + rnd() * 0.6) * (0.5 + lean), 6);
  }
  b.foliage(leaves);
}

/** 바깥에 선 코코넛 야자 */
export function coconut(b: Builder, at: P3, height: number, lean: [number, number], seed: number): void {
  const pts = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return V(at[0] + lean[0] * t ** 1.7, at[1] + height * t, at[2] + lean[1] * t ** 1.7); });
  b.solid('bark', 0x54493c, limb(pts, 0.15, 0.09, 0x54493c, 9), undefined, 20);
  const top = pts[6];
  fronds(b, [top.x, top.y, top.z], { height: 0.1, fronds: 17, length: 2.5, pairs: 26, leaf: [0.62, 0.05], dark: 0x35581f, light: 0x7a9440, rise: 1.05, droop: 1.9 }, seed);
}

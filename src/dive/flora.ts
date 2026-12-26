import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Strands, loft } from '../props/kit';
import { noise, random } from '../world/noise';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
type Rnd = () => number;
type Tone = [number, number, number]; // 밑동, 가운데, 끝

/** 멀리서 볼 간단한 모양을 만드는 중인지 */
let plain = false;
/** 산호 하나를 모으는 그릇 */
class Reef {
  private parts: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: (p: THREE.Vector3, i: number) => THREE.Color): this {
    const pos = geo.attributes.position, c = new Float32Array(pos.count * 3), p = V();
    for (let i = 0; i < pos.count; i++) color(p.fromBufferAttribute(pos, i), i).toArray(c, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.parts.push(geo);
    return this;
  }
  /** 끝이 둥근 통통한 가지 */
  finger(path: THREE.Vector3[], r0: number, r1: number, tone: (t: number) => THREE.Color, sides = 7, steps = 5): this {
    if (plain) [sides, steps] = [sides > 5 ? 4 : 3, Math.min(steps, 2)];
    const curve = new THREE.CatmullRomCurve3(path), frame = curve.computeFrenetFrames(steps), rings: THREE.Vector3[][] = [], at: number[] = [];
    const ring = (t: number, i: number, r: number, push = 0) => {
      const c = curve.getPointAt(t).addScaledVector(frame.tangents[i], push);
      at.push(t);
      rings.push(Array.from({ length: sides }, (_, k) => { const a = (k / sides) * Math.PI * 2; return c.clone().addScaledVector(frame.normals[i], Math.cos(a) * r).addScaledVector(frame.binormals[i], Math.sin(a) * r); }));
    };
    for (let i = 0; i <= steps; i++) ring(i / steps, i, THREE.MathUtils.lerp(r0, r1, i / steps) * (1 + 0.12 * Math.sin(i * 2.6 + path[0].x * 40)));
    if (!plain) ring(1, steps, r1 * 0.76, r1 * 0.62);
    ring(1, steps, 0.001, r1 * 0.95);
    return this.add(loft(rings), (_, i) => tone(at[Math.floor(i / sides)]));
  }
  done(): THREE.BufferGeometry { return mergeGeometries(this.parts); }
}
const ramp = (tone: Tone) => {
  const [a, b, c] = tone.map((h) => new THREE.Color(h));
  return (t: number) => { const k = clamp(t, 0, 1); return k < 0.55 ? a.clone().lerp(b, k / 0.55) : b.clone().lerp(c, (k - 0.55) / 0.45); };
};

/** 가지 산호: 굵은 손가락처럼 위로 갈라진다 */
function branching(rnd: Rnd, tone: Tone, high = 1): THREE.BufferGeometry {
  const reef = new Reef(), color = ramp(tone);
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, r: number, level: number, t: number) => {
    const bend = V(rnd() - 0.5, 0.35, rnd() - 0.5).multiplyScalar(length * 0.45), to = from.clone().addScaledVector(dir, length).add(bend);
    const mid = from.clone().lerp(to, 0.5).addScaledVector(bend, -0.35), t1 = t + 0.3;
    reef.finger([from, mid, to], r, r * 0.8, (u) => color(t + (t1 - t) * u + 0.12 * (level === 0 ? u : 0)), level ? 8 : 7, level ? 4 : 5);
    if (!level) return;
    const n = 2 + (rnd() < 0.55 ? 1 : 0), turn = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.28, out = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.62 + 0.3 * rnd());
      grow(to.clone().addScaledVector(dir, -r * 0.4), dir.clone().add(out).add(V(0, 0.3, 0)).normalize(), length * (0.62 + 0.3 * rnd()), r * 0.76, level - 1, t1);
    }
  };
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + rnd() * 0.6, k = i ? 0.85 : 0.15;
    grow(V(Math.cos(a) * 0.07, -0.08, Math.sin(a) * 0.07), V(Math.cos(a) * k, high, Math.sin(a) * k).normalize(), 0.24 + 0.1 * rnd(), 0.062, 2, 0.05);
  }
  return reef.done();
}

/** 덤불 산호: 짧은 잔가지가 빽빽한 뭉게구름 같은 덩어리 여럿 */
function bush(rnd: Rnd, tone: Tone): THREE.BufferGeometry {
  const reef = new Reef(), color = ramp(tone);
  const heads: [THREE.Vector3, number][] = [[V(0, 0.2, 0), 0.34], [V(0.34, 0.1, 0.1), 0.25], [V(-0.28, 0.12, 0.22), 0.27], [V(-0.08, 0.08, -0.34), 0.26], [V(0.12, 0.42, 0.06), 0.2]];
  for (const [at, size] of heads) {
    const core = new THREE.SphereGeometry(size * 0.86, plain ? 7 : 10, plain ? 5 : 7).translate(at.x, at.y, at.z), n = Math.round(size * (plain ? 105 : 120)), thick = plain ? 0.039 : 0.036;
    core.deleteAttribute('uv');
    reef.add(core, (p) => color(0.05 + 0.25 * smooth(p.y, 0, 0.5)));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / n) * 1.35, a = i * 2.39996 + rnd() * 0.5, s = Math.sqrt(Math.max(0, 1 - y * y)), d = V(Math.cos(a) * s, y, Math.sin(a) * s);
      const from = at.clone().addScaledVector(d, size * 0.8), long = size * (0.34 + 0.3 * rnd()), to = from.clone().addScaledVector(d, long).add(V((rnd() - 0.5) * 0.07, 0.03, (rnd() - 0.5) * 0.07)), lit = 0.35 + 0.65 * smooth(from.y, -0.05, 0.55);
      reef.finger([from, to], thick, thick * 0.92, (u) => color(0.12 + (0.25 + 0.6 * lit) * u), 5, 1);
    }
  }
  return reef.done();
}

/** 용설란처럼 뾰족한 잎이 둥글게 벌어진 푸른 바다 식물 */
function agave(rnd: Rnd, tone: Tone): THREE.BufferGeometry {
  const reef = new Reef(), color = ramp(tone), n = plain ? 20 : 30;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, inner = 1 - i / n, h = 0.5 + 0.42 * inner + 0.14 * rnd(), out = 0.62 - 0.45 * inner, w = (plain ? 0.07 : 0.055) + 0.02 * rnd();
    const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a)), rows = plain ? 3 : 7;
    const rings = Array.from({ length: rows + 1 }, (_, j) => {
      const t = j / rows, c = dir.clone().multiplyScalar(0.03 + out * t ** 0.8).setY(-0.04 + h * (t - 0.32 * t * t * (1 - inner))), k = w * Math.sin(Math.PI * (0.16 + 0.84 * t) ** 0.8) + 0.003;
      const lift = V(0, 1, 0).addScaledVector(dir, -0.8).normalize();
      return [c.clone().addScaledVector(side, -k).addScaledVector(lift, k * 0.55), c.clone().addScaledVector(lift, -k * 0.16), c.clone().addScaledVector(side, k).addScaledVector(lift, k * 0.55), c.clone().addScaledVector(lift, k * 0.12)];
    });
    reef.add(loft(rings), (_, v) => { const t = Math.floor(v / 4) / rows, c = color(0.1 + 0.9 * t); return v % 4 === 3 ? c.multiplyScalar(0.72) : v % 4 === 1 ? c.multiplyScalar(0.8) : c.multiplyScalar(1.15); });
  }
  return reef.done();
}

/** 선반 산호: 조개처럼 물결진 반원 판이 기와처럼 겹친다. 바위 옆면에 붙는다 (앞은 +y) */
function shelves(rnd: Rnd, tone: Tone): THREE.BufferGeometry {
  const reef = new Reef(), color = ramp(tone);
  for (let i = 0; i < 13; i++) {
    const row = Math.floor(i / 3), x = ((i % 3) - 1) * 0.24 + (row % 2) * 0.12 + (rnd() - 0.5) * 0.1, z = -0.42 + row * 0.23 + (rnd() - 0.5) * 0.06, size = 0.2 + 0.11 * rnd(), seed = rnd() * 9, cols = plain ? 8 : 16;
    const line = (r: number, y: number) => Array.from({ length: cols + 1 }, (_, k) => {
      const a = (k / cols) * Math.PI * 1.16 - 0.25, wave = 1 + 0.07 * Math.sin(a * 6 + seed);
      return V(x + Math.cos(a) * size * r * wave, -0.1 - 0.75 * x * x + Math.sin(a) * size * r * wave * 1.25, z + size * (y + 0.09 * r * Math.sin(a * 6 + seed)));
    });
    const rows: [number, number][] = plain ? [[0.03, -0.12], [0.85, 0.34], [1, 0.58]] : [[0.03, -0.12], [0.45, -0.02], [0.85, 0.34], [1, 0.58], [0.97, 0.62], [0.8, 0.4], [0.4, 0.06]];
    reef.add(loft(rows.map(([r, y]) => line(r, y)), false), (_, v) => { const k = Math.floor(v / (cols + 1)); return color((plain ? [0.1, 0.72, 1] : [0.1, 0.4, 0.72, 1, 0.8, 0.3, 0.05])[k]).multiplyScalar(v % 2 ? 0.92 : 1.06); });
  }
  return reef.done();
}

/** 연잎 산호: 한쪽이 트인 얇은 분홍 접시가 높낮이를 달리해 모여 있다 (참고 그림 3) */
function lily(rnd: Rnd, tone: Tone): THREE.BufferGeometry {
  const reef = new Reef(), color = ramp(tone);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + rnd(), d = i ? 0.42 + 0.25 * rnd() : 0, h = 0.16 + 0.42 * rnd(), size = 0.3 + 0.2 * rnd(), turn = rnd() * 6.28, seed = rnd() * 9, n = plain ? 13 : 28;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, tilt = [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3];
    reef.finger([V(cx * 0.4, -0.06, cz * 0.4), V(cx * 0.8, h * 0.5, cz * 0.8), V(cx, h - 0.01, cz)], 0.03, 0.022, () => color(0), 6, 4);
    const rows: [number, number][] = plain ? [[0.02, 0], [0.6, 0.02], [1, 0.05]] : [[0.02, 0], [0.4, 0.012], [0.8, 0.03], [0.98, 0.055], [1, 0.045], [0.8, 0.01], [0.02, -0.02]];
    reef.add(loft(rows.map(([r, y]) => Array.from({ length: n + 1 }, (_, k) => {
      const b = turn + 0.14 + (k / n) * (6.283 - 0.28), w = 1 + 0.06 * Math.sin(b * 3 + seed) + 0.03 * Math.sin(b * 7), x = Math.cos(b) * size * r * w, z = Math.sin(b) * size * r * w;
      return V(cx + x, h + y * (1 + 0.6 * Math.sin(b * 4 + seed)) * size * 2.4 + x * tilt[0] + z * tilt[1], cz + z);
    }).reverse()), false), (_, v) => { const k = Math.floor(v / (n + 1)); return color((plain ? [0.35, 0.65, 1] : [0.35, 0.55, 0.8, 1, 0.9, 0.25, 0.1])[k]); });
  }
  return reef.done();
}

/** 뇌 산호: 골이 구불구불한 둥근 덩어리 */
function brain(rnd: Rnd, tone: Tone): THREE.BufferGeometry {
  const seed = rnd() * 50, n = plain ? 22 : 52, m = plain ? 10 : 24, color = ramp(tone), depth: number[] = [];
  const geo = loft(Array.from({ length: m + 1 }, (_, j) => {
    const b = (j / m) * Math.PI * 0.62;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, p = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
      const g = Math.min(1, Math.abs(noise(p.x * 6.5 + seed + p.y * 3, p.z * 6.5 - p.y * 3 + seed) - 0.5) * 4.8), lump = 0.9 + 0.25 * noise(p.x * 1.6 + seed, p.z * 1.6);
      depth.push(g);
      return p.multiplyScalar((0.44 + 0.06 * g) * lump).multiply(V(1, 0.78, 1));
    }).reverse();
  }));
  return new Reef().add(geo, (_, i) => color(0.12 + 0.88 * depth[Math.floor(i / n) * n + (n - 1 - (i % n))])).done();
}

/** 부채 산호: 한 평면에서 잘게 갈라진다 */
function fan(rnd: Rnd, tone: Tone): THREE.BufferGeometry {
  const reef = new Reef(), color = ramp(tone);
  const grow = (from: THREE.Vector3, a: number, length: number, r: number, level: number) => {
    const to = from.clone().add(V(Math.sin(a) * length, Math.cos(a) * length, (rnd() - 0.5) * 0.03)), t = 1 - level / 6;
    reef.finger([from, from.clone().lerp(to, 0.5).add(V((rnd() - 0.5) * length * 0.2, 0, 0)), to], r, r * 0.8, (u) => color(t + u / 6), 5, 2);
    if (level <= (plain ? 1 : 0)) return;
    const n = level > 4 || rnd() < 0.3 ? 3 : 2;
    for (let i = 0; i < n; i++) grow(to, clamp(a + (i - (n - 1) / 2) * (0.62 - level * 0.02) + (rnd() - 0.5) * 0.24, -1.5, 1.5), length * (0.78 + 0.2 * rnd()), r * 0.76, level - 1);
  };
  grow(V(0, -0.08, 0), 0, 0.24, 0.036, 5);
  return reef.done();
}

const CORAL: [(rnd: Rnd, tone: Tone) => THREE.BufferGeometry, Tone][] = [
  [branching, [0xa0205e, 0xff2f6c, 0xff7f9c]], [branching, [0xa82c48, 0xff4a5c, 0xff9a86]], [branching, [0x4c2270, 0xa648b4, 0xe48ce0]], [branching, [0xb8607c, 0xf79ab4, 0xffe0e0]],
  [bush, [0x2a1a5c, 0x6a42b4, 0xb48cec]], [bush, [0x4a1c5e, 0x9a3f9c, 0xf08cc8]], [bush, [0x7c2850, 0xe84a80, 0xffa8b8]],
  [agave, [0x0c5a78, 0x1fa6c4, 0x9af0f0]], [agave, [0x1c3c94, 0x2f7ad8, 0x9cd4ff]], [agave, [0x2a7a78, 0x6cc8c0, 0xe4fff4]],
  [shelves, [0x123e8c, 0x2a7cd0, 0x7ce0f0]], [shelves, [0x0e5c74, 0x27b4c4, 0xa8f4e8]],
  [lily, [0x9c5c74, 0xf2a4b4, 0xffdcdc]], [lily, [0x6c6a9c, 0xb8b0e4, 0xf0e4ff]],
  [brain, [0x8c5a6c, 0xe8b0a8, 0xfff0dc]], [brain, [0x5c5088, 0xa89cd8, 0xe8e0ff]],
  [fan, [0x7c1c58, 0xe04488, 0xff9cc0]], [fan, [0x3c2c80, 0x8c6cd8, 0xd8b8ff]],
];
export const CORALS = CORAL.length;
/** simple면 같은 생김새를 훨씬 적은 면으로 만든다 */
export const coralShape = (i: number, simple = false): THREE.BufferGeometry => {
  plain = simple;
  const geo = CORAL[i][0](random(401 + i * 7), CORAL[i][1]);
  plain = false;
  return geo;
};
/** 이름으로 고르는 산호 묶음 */
export const KIND = { finger: [0, 1, 2, 3], bush: [4, 5, 6], agave: [7, 8, 9], shelf: [10, 11], lily: [12, 13], brain: [14, 15], fan: [16, 17] };

// ── 흔들리는 풀

const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
export const WEEDS = 6; // 0~1 금빛 물결 해초, 2~3 초록 해초, 4 넓은 잎 풀, 5 청록 덤불
export const GOLD = [0, 1], GREEN = [2, 3], LEAFY = 4, SHRUB = 5;
export function weedShape(i: number): THREE.BufferGeometry {
  const weeds = new Strands(), rnd = random(500 + i * 3), steps = (n: number) => Array.from({ length: n + 1 }, (_, k) => k / n);
  if (i < 4) { // 띠처럼 긴 해초. 금빛은 넓고 가장자리가 꼬불꼬불하다
    const gold = i < 2, count = gold ? 6 : 10;
    for (let n = 0; n < count; n++) {
      const a = rnd() * 6.28, d = (gold ? 0.5 : 0.75) * Math.sqrt(rnd()), h = (gold ? 1.9 : 1.4) + rnd() * 2.6, t = rnd() * 6.28, side = V(Math.cos(t), 0, Math.sin(t)), lean = V(Math.sin(t), 0, -Math.cos(t)), s = steps(gold ? 18 : 10), tint = rnd();
      const mid = s.map((u) => V(Math.cos(a) * d, h * u, Math.sin(a) * d).addScaledVector(lean, 0.13 * u * u * h + (gold ? 0.13 : 0.06) * Math.sin(u * 13 + t)).addScaledVector(side, gold ? 0.09 * Math.sin(u * 9 + t * 2) * u : 0));
      weeds.ribbon(mid, side, s.map((u, k) => (gold ? 0.13 : 0.07) * Math.sin(Math.PI * (0.1 + 0.9 * u)) * (gold ? (k % 2 ? 1.18 : 0.84) : 1) + (u < 1 ? 0.012 : 0)), V(lean.x * 0.5, 0.85, lean.z * 0.5).normalize(),
        s.map((u) => (gold ? mix(0x9c6a18, tint > 0.4 ? 0xffd34a : 0xf6b83c, smooth(u, 0, 0.45)).lerp(new THREE.Color(0xfff0a0), smooth(u, 0.6, 1) * 0.6) : mix(0x1c6a58, tint > 0.5 ? 0x9cd46c : 0x5cc49c, u))), s.map((u) => [t, u * u * 5, u * 2.6]));
    }
  } else if (i === LEAFY) { // 곧은 줄기에 넓은 잎이 어긋나게 달린 키 큰 풀 (참고 그림 3의 뒤쪽)
    for (let n = 0; n < 5; n++) {
      const a = n * 1.3 + rnd(), d = n ? 0.4 * Math.sqrt(rnd()) + 0.15 : 0, h = 1.8 + rnd() * 1.8, t = rnd() * 6.28, bend = V(Math.sin(t), 0, Math.cos(t)), at = (u: number) => V(Math.cos(a) * d, h * u, Math.sin(a) * d).addScaledVector(bend, 0.35 * u * u), sway = (u: number): [number, number, number] => [t, u * u * 3.4, u * 2.2];
      const s = steps(8);
      weeds.ribbon(s.map(at), V(Math.cos(t), 0, -Math.sin(t)), s.map((u) => 0.03 * (1 - 0.7 * u)), V(0, 1, 0), s.map((u) => mix(0x2c5a4c, 0x8cb46c, u)), s.map(sway));
      const leaves = Math.round(h * 5);
      for (let k = 1; k <= leaves; k++) {
        const u = k / leaves, b = k * 2.4 + t, out = V(Math.cos(b), 0, Math.sin(b)), side = V(-Math.sin(b), 0.2, Math.cos(b)).normalize(), length = 0.42 * (1.1 - 0.6 * u) + 0.1 * rnd(), q = [0, 0.3, 0.65, 1];
        weeds.ribbon(q.map((v) => at(u * 0.98).addScaledVector(out, length * v).add(V(0, length * (0.55 * v - 0.6 * v * v), 0))), side, [0.015, 0.085, 0.075, 0], V(out.x * 0.35, 0.9, out.z * 0.35).normalize(),
          q.map((v) => mix(0x3a8c74, u > 0.75 ? 0xf0e08c : 0xa4d49c, 0.2 + 0.8 * v * (0.5 + 0.5 * u))), q.map((v) => { const w = sway(u); return [w[0], w[1] + v * 0.5, w[2] + v]; }));
      }
    }
  } else { // 청록 덤불
    for (let n = 0; n < 46; n++) {
      const a = n * 2.39996, d = 0.55 * Math.sqrt(n / 46), h = 0.45 + 0.75 * rnd() * (1.2 - d), t = rnd() * 6.28, out = V(Math.cos(a), 0, Math.sin(a)), side = V(Math.cos(t), 0, Math.sin(t)), s = [0, 0.35, 0.7, 1];
      const at = (u: number) => V(Math.cos(a) * d * 0.4, h * u - 0.04, Math.sin(a) * d * 0.4).addScaledVector(out, d * 0.9 * u ** 1.3);
      weeds.ribbon(s.map(at), side, [0.03, 0.04, 0.032, 0], V(out.x * 0.5, 0.8, out.z * 0.5).normalize(), s.map((u) => mix(0x154c50, 0x5cb8a8, u * (0.6 + 0.5 * rnd()))), s.map((u) => [t, u * u * 0.9, u * 1.8]));
      for (const k of [0.45, 0.72]) {
        const twig = V(Math.cos(a + k * 9), 0.7, Math.sin(a + k * 9)).normalize();
        weeds.ribbon([0, 0.5, 1].map((v) => at(k).addScaledVector(twig, 0.26 * v)), side, [0.018, 0.028, 0], V(0, 1, 0), [0.4, 0.8, 1.1].map((v) => mix(0x154c50, 0x7cd0b8, v * 0.8)), [0, 0.5, 1].map((v) => [t, k * k * 0.9 + 0.2 * v, 1.2 + v]));
      }
    }
  }
  return weeds.geometry();
}
/** 바닥의 바다풀 한 줌 */
export function grassShape(i: number): THREE.BufferGeometry {
  const weeds = new Strands(), rnd = random(540 + i);
  for (let n = 0; n < 26; n++) {
    const a = rnd() * 6.28, d = 1.2 * Math.sqrt(rnd()), h = 0.16 + rnd() * 0.42, t = rnd() * 6.28, tint = rnd();
    const side = V(Math.cos(t), 0, Math.sin(t)), lean = V(Math.sin(t), 0, -Math.cos(t)).multiplyScalar(h * 0.45);
    weeds.ribbon([0, 0.35, 0.7, 1].map((u) => V(Math.cos(a) * d, h * u, Math.sin(a) * d).addScaledVector(lean, u * u)), side, [0.022, 0.024, 0.016, 0], V(0, 1, 0),
      [0.1, 0.45, 0.75, 1].map((u) => mix(0x2c7c5c, tint > 0.5 ? 0xc4e08c : 0x8cd8b0, u)), [0, 0.2, 0.7, 1.5].map((s) => [t, 0, s]));
  }
  return weeds.geometry();
}

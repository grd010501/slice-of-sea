import * as THREE from 'three';
import { SPECS, type FishName, type FishSpec } from '../dive/fishes';
import { curve } from '../dive/shape';
import { Clay, type Hue, TAU, V, bell, clamp, lerp, mix, noise, soft } from './clay';

/** 몸 길이 1, 옆으로 누운 생선. 머리가 +x, 등이 -z(화면 위쪽), 위를 보는 옆구리가 +y */
const LONG = 0.82, X = (s: number) => 0.5 - s * LONG;
/** 종류마다 다른 인상: 턱, 입 크기, 뺨의 가시, 비늘의 크기와 윤기, 머리의 우툴두툴함 */
interface Face { mouth?: number; jaw?: number; scale?: number; gloss?: number; bumpy?: number; chub?: number; blunt?: number }
const FACE: Partial<Record<FishName, Face>> = {
  seabass: { mouth: 0.1, jaw: 0.012, scale: 1, gloss: 0.92 }, // 농어: 날렵하고 은빛
  rockfish: { mouth: 0.12, jaw: 0.02, scale: 0.8, gloss: 0.7, bumpy: 1, chub: 1.18, blunt: 0.8 }, // 우럭: 뭉툭하고 거칠다
  grouper: { mouth: 0.13, jaw: 0.022, bumpy: 0.5, chub: 1.12, blunt: 0.78 }, cod: { mouth: 0.1, jaw: -0.008, scale: 0.35 }, seabream: { mouth: 0.05, scale: 1.1 }, snapper: { mouth: 0.07, scale: 1.1 },
  mackerel: { scale: 0.18, gloss: 1 }, tuna: { scale: 0.15, gloss: 1 }, yellowtail: { scale: 0.3, gloss: 1 }, wahoo: { scale: 0.2, gloss: 1, mouth: 0.13 }, mahi: { scale: 0.5, gloss: 0.98 }, hairtail: { scale: 0, gloss: 1, mouth: 0.09, jaw: 0.012 }, eel: { scale: 0, gloss: 1 },
  barracuda: { mouth: 0.14, jaw: 0.014, scale: 0.6 }, puffer: { scale: 0, bumpy: 0.7, mouth: 0.03 }, flounder: { scale: 0.5, mouth: 0.06 }, sardine: { scale: 1.2, gloss: 1 }, salmon: { mouth: 0.1, scale: 0.7 }, trout: { mouth: 0.09, scale: 0.6 },
  stripedRockfish: { mouth: 0.1, jaw: 0.014, scale: 0.8, gloss: 0.8 }, soldierfish: { mouth: 0.08, scale: 1.2 }, alfonsino: { mouth: 0.09, scale: 0.9, gloss: 0.98 }, conger: { scale: 0, gloss: 1, mouth: 0.09 }, moray: { scale: 0, gloss: 0.95, mouth: 0.1 }, blindFish: { scale: 0.4, gloss: 0.96 }, flashlight: { scale: 0.9, gloss: 0.8 }, coelacanth: { mouth: 0.1, jaw: 0.014, scale: 1.6, gloss: 0.6, bumpy: 0.4 },
};

interface Shape { mid: (s: number) => number; half: (s: number) => number; thick: (s: number) => number; bend: (s: number) => number; lift: number; f: FishSpec; face: Face; gill: number }
function shapeOf(name: FishName): Shape {
  const f = SPECS[name] as FishSpec, top = curve(f.top), bottom = curve(f.bottom), face = FACE[name] ?? {}, raw = (s: number) => Math.max((top(s) - bottom(s)) / 2, 0.004);
  // 주둥이는 뾰족하게 두지 않고 둥글게 만다
  const snout = raw(0.13) * (face.blunt ?? 0.62), half = (s: number) => (s < 0.13 ? Math.max(raw(s), snout * Math.sqrt(Math.max(0, 1 - (1 - s / 0.1) ** 2)) * (s < 0.1 ? 1 : 0), 0.004) : raw(s));
  const thick = (s: number) => Math.min(half(s) * 1.05, Math.max(half(s) * f.width * (1 - 0.4 * s ** 2) * (face.chub ?? 1) * (1 + 0.1 * bell(s - 0.18, 0.12)), 0.008));
  const most = Math.max(...Array.from({ length: 21 }, (_, i) => thick(i / 20)));
  const long = ['eel', 'hairtail', 'conger', 'moray'].includes(name); // 긴 몸은 S자로 놓는다
  return { f, face, half, thick, mid: (s) => (top(s) + bottom(s)) / 2, bend: long ? (s) => 0.085 * Math.sin(s * 7.2) : (s) => -0.028 * (s - 0.35) ** 2 * 3, lift: most * 0.72, gill: f.gill === 0 ? 0.25 : f.gill ?? 0.235 };
}
/** 몸 겉면의 한 점. a는 0 배 → π 등을 위쪽으로 돌아 2π. 아래 면은 바닥에 눌려 납작하다 */
function skinPoint(h: Shape, s: number, a: number, hot: number): THREE.Vector3 {
  const { face } = h, up = Math.sin(a), v = -Math.cos(a), t = h.thick(s) * (1 - 0.06 * hot), H = h.half(s) * (1 - 0.03 * hot);
  let y = Math.sign(up) * Math.abs(up) ** 0.92 * t * (up < 0 ? 0.72 : 1), z = -(h.mid(s) + v * H);
  if (up > 0 && face !== undefined) {
    // 아가미뚜껑: 초승달 모양으로 솟았다가 뒤에서 뚝 떨어진다
    const edge = h.gill + 0.035 * Math.sin((v * 0.5 + 0.5) * Math.PI) - 0.012, gap = s - edge, on = soft(up, 0.12, 0.5);
    y += on * h.half(h.gill) * (0.085 * soft(-gap, 0, 0.004) * soft(s, 0.08, 0.2) - 0.05 * bell(gap - 0.006, 0.007) - 0.026 * bell(gap + 0.062 - 0.014 * v, 0.006));
    // 입: 주둥이에서 비스듬히 내려가는 골
    const m = face.mouth ?? 0.07, line = v + 0.18 + (s / m) * 0.42;
    if (s < m * 1.15) y -= on * 0.35 * t * bell(line, 0.16 + 0.05 * hot) * soft(m * 1.1 - s, 0, 0.02);
    y += on * (face.bumpy ?? 0) * 0.02 * (noise(s * 70, v * 9) - 0.4) * soft(0.36 - s, 0, 0.12); // 거친 머리
  }
  if (s < 0.05) z += (face.jaw ?? 0) * soft(-v, 0, 1) * (1 - s / 0.05) * 0.5;
  return V(X(s), h.lift + y, z + h.bend(s));
}
/** 익은 색: 등은 짙게, 배와 옆은 노릇하게 */
const seared = (c: Hue, v: number, n: number) => mix(new THREE.Color(c).lerp(new THREE.Color(0xc8883c), 0.34).multiplyScalar(0.92), 0x7a4418, 0.18 * n + 0.1 * v);

/** 몸의 한 구간. 앞뒤가 잘린 자리면 살과 뼈가 드러난 단면을 붙인다 */
function trunk(c: Clay, h: Shape, s0: number, s1: number, meat: Hue, done: Hue): void {
  const rows = Math.max(8, Math.round((s1 - s0) * 118)), sides = 44, { f } = h;
  const at = (hot: number) => (u: number, v: number) => skinPoint(h, lerp(s0, s1, s0 < 0.01 ? u ** 1.25 : u), v * TAU, hot);
  const tone = (u: number, v: number, p: THREE.Vector3) => {
    const s = lerp(s0, s1, s0 < 0.01 ? u ** 1.25 : u), a = v * TAU, w = clamp(0.5 - Math.cos(a) * 0.5, 0, 1), col = new THREE.Color(f.paint(s, w, V(0, p.z * -1, p.x)));
    const edge = h.gill + 0.035 * Math.sin(w * Math.PI) - 0.012, gap = s - edge;
    if (Math.sin(a) > 0.1) { col.lerp(new THREE.Color(0x5a1c1c), 0.8 * bell(gap - 0.006, 0.008)); const m = h.face.mouth ?? 0.07; if (s < m) col.lerp(new THREE.Color(0x3a1a18), 0.75 * bell(w * 2 - 1 + 0.18 + (s / m) * 0.42, 0.1)); }
    return col;
  };
  c.sheet({
    nu: rows, nv: sides, wrapV: true, flip: true, at: at(0), done: at(1), kind: 'scale', gloss: h.face.gloss ?? 0.88, thin: 0.12, mark: (h.face.scale ?? 0.85) * 0.7,
    color: tone, cooked: (u, v, p) => seared(tone(u, v, p), 0.5 - Math.cos(v * TAU) * 0.5, noise(p.x * 14, p.z * 14)),
    coord: (u, v) => { const s = lerp(s0, s1, u), w = -Math.cos(v * TAU), k = soft(s, 0.24, 0.29); return [s * LONG * 1.35, (h.mid(s) + w * h.half(s)) * 1.35, k]; },
  });
  for (const [s, face] of [[s0, 1], [s1, -1]] as const) {
    if (s < 0.01 || s > 0.99) continue;
    const bone = 0.17, cap = (hot: number) => (u: number, v: number) => {
      const p = skinPoint(h, s, v * TAU, hot), o = V(X(s), h.lift, -h.mid(s) + h.bend(s)), k = u;
      const q = o.lerp(p, k), bulge = 0.022 * (0.4 + hot) * (1 - k ** 4) - 0.01 * bell(k - 0.24, 0.07);
      return q.add(V(face * (bulge + (k < 0.16 ? 0.006 : 0)), 0, 0));
    };
    const paint = (base: Hue, hot: boolean) => (u: number, v: number, p: THREE.Vector3) => {
      const o = -h.mid(s) + h.bend(s), dz = (p.z - o) / h.half(s), dy = (p.y - h.lift) / h.thick(s);
      if (u < bone) return mix(0xfff4e2, 0xd8b8a0, bell(u - bone * 0.35, 0.03)); // 등뼈
      if (u < bone + 0.07) return hot ? 0xc89a80 : 0xb84a44;
      if (u > 0.97) return tone(0.5, v, p);
      const blood = bell(dz, 0.13) * soft(Math.abs(dy), 0.45, 0.95), belly = soft(dz, 0.35, 0.6) * soft(0.5 - Math.abs(dy), 0, 0.3) * (s < 0.55 ? 1 : 0);
      return mix(mix(base, hot ? 0x9a6a50 : 0x9a3038, 0.75 * blood), hot ? 0x8a6a5a : 0x7a2c30, 0.8 * belly);
    };
    c.sheet({ nu: 16, nv: sides, wrapV: true, flip: face > 0, at: cap(0), done: cap(1), kind: 'fiber', gloss: 0.95, thin: 0.45, mark: 1, color: paint(meat, false), cooked: paint(done, true), coord: (u, v) => [u * 2.4 + 0.1 * Math.cos(v * TAU * 4), Math.cos(v * TAU) * 0.35, 0] });
  }
}

/** 살이 도톰한 지느러미. 살대가 도드라지고 끝이 물결친다 */
function fin(c: Clay, o: { base: (u: number) => THREE.Vector3; tip: (u: number) => THREE.Vector3; root: Hue; edge: Hue; rays: number; thick: number; up?: THREE.Vector3; droop?: number; spiny?: boolean }): void {
  const at = (hot: number) => (u: number, w: number) => {
    const ray = Math.abs(Math.sin(u * Math.PI * o.rays)), cut = 1 - (o.spiny ? 0.2 : 0.06) * (1 - ray) * w * w - 0.09 * hot * w, p = o.base(u).lerp(o.tip(u), w * cut);
    p.y += (o.droop ?? 0) * w * w + 0.008 * Math.sin(u * o.rays * 1.7) * w + 0.016 * hot * Math.sin(u * 17 + 2) * w;
    return p;
  };
  c.blade({
    nu: Math.max(16, o.rays * 4), nw: 7, up: o.up, at: at(0), done: at(1), thick: (u, w) => (o.thick * (1 - w) ** 1.3 + 0.0028) * (0.82 + 0.3 * Math.abs(Math.sin(u * Math.PI * o.rays)) ** 1.5), gloss: 0.85, thin: 0.55,
    color: (u, w) => mix(mix(o.root, o.edge, w ** 1.5), 0xfff4e4, 0.2 * Math.abs(Math.sin(u * Math.PI * o.rays)) ** 6 * (1 - w)),
    cooked: (u, w) => mix(mix(o.root, 0xb87434, 0.45), 0x3f2010, 0.12 + 0.68 * soft(w + 0.15 * Math.sin(u * 23), 0.45, 1)),
  });
}
const OUT = { sail: (u: number) => soft(u, 0, 0.18) * (1 - 0.72 * soft(u, 0.12, 1)), round: (u: number) => Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.88)) ** 0.55, spiny: (u: number) => Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.8)) ** 0.7, shark: (u: number) => (1 - u) * 0.94 + 0.06 };

function fins(c: Clay, h: Shape, s0: number, s1: number): void {
  const { f } = h, top = (s: number) => h.mid(s) + h.half(s), bot = (s: number) => h.mid(s) - h.half(s), inside = (s: number) => s >= s0 && s < s1;
  const ridge = (list: FishSpec['dorsal'], side: number, line: (s: number) => number) => list?.forEach((d) => {
    const from = Math.max(d.from, s0), to = Math.min(d.to, s1);
    if (to - from < 0.012) return;
    const S = (u: number) => lerp(from, to, u), U = (s: number) => (s - d.from) / (d.to - d.from);
    fin(c, { root: d.root, edge: d.edge ?? mix(d.root, 0x2a2420, 0.25), rays: Math.max(3, Math.round((to - from) * 46)), thick: 0.011, spiny: d.kind === 'spiny', droop: -0.035 * (d.h / 0.1),
      base: (u) => V(X(S(u)), h.lift, -line(S(u)) + side * 0.014 + h.bend(S(u))),
      tip: (u) => { const s = S(u), k = d.h * OUT[d.kind ?? 'round'](U(s)); return V(X(s) - (d.lean ?? 0.35) * k - (d.kind === 'shark' ? d.h * 0.35 * (1 - U(s)) : 0), h.lift, -line(s) - side * k + h.bend(s)); } });
  });
  ridge(f.dorsal, 1, top);
  ridge(f.anal, -1, bot);
  if (s1 > 0.99 && f.tail.h > 0.01) {
    const t = f.tail, x = X(1), b = h.half(1) * 0.95, o = -h.mid(1) + h.bend(1);
    fin(c, { root: t.root, edge: t.edge ?? mix(t.root, 0x2a2420, 0.25), rays: 13, thick: 0.02, base: (u) => V(x + 0.03, h.lift, o + (u * 2 - 1) * b), droop: -h.lift * 0.45, tip: (u) => { const w = u * 2 - 1, a = Math.abs(w); return V(x - t.l * (1 - t.fork + t.fork * a ** 1.5), h.lift, o + Math.sign(w) * a ** 0.75 * t.h); } });
  }
  // 가슴지느러미는 옆구리 위에 살짝 들려 있고, 배지느러미는 배 아래로 나온다
  const p = f.pectoral;
  if (p && inside(p.s ?? 0.29)) {
    const s = (p.s ?? 0.29) + 0.005, w = (p.v ?? 0.34) * 2 - 1, y = h.lift + h.thick(s) * Math.sqrt(Math.max(0.1, 1 - w * w)) + 0.004, z = -(h.mid(s) + w * h.half(s)) + h.bend(s);
    fin(c, { root: p.root, edge: p.edge ?? mix(p.root, 0xffffff, 0.15), rays: 8, thick: 0.012, base: (u) => V(X(s) - 0.004, y - 0.004, z + (u - 0.5) * 0.035), droop: 0.0, tip: (u) => { const l = p.l * (0.62 + 0.42 * Math.sin(Math.PI * (0.1 + 0.72 * u))), a = lerp(-0.5, 0.62, u); return V(X(s) - Math.cos(a) * l, y + 0.022, z + Math.sin(a) * l * 0.9 + 0.012); } });
  }
  const q = f.pelvic;
  if (q && inside(q.s ?? 0.38)) { const s = q.s ?? 0.38; fin(c, { root: q.root, edge: q.edge ?? q.root, rays: 6, thick: 0.007, base: (u) => V(X(s + u * 0.05), h.lift * 0.8, -bot(s + u * 0.05) - 0.012 + h.bend(s)), droop: -h.lift * 0.5, tip: (u) => V(X(s + 0.03 + u * 0.075), h.lift * 0.8, -bot(s) + q.l * (0.55 + 0.45 * Math.sin(Math.PI * (0.25 + 0.6 * u))) + h.bend(s)) }); }
}
function eye(c: Clay, h: Shape): void {
  const e = h.f.eye ?? { s: 0.11, v: 0.62, r: 0.02 }, w = e.v * 2 - 1, r = e.r * 1.12, y = h.lift + h.thick(e.s) * Math.sqrt(1 - w * w) * 0.98, z = -(h.mid(e.s) + w * h.half(e.s)) + h.bend(e.s), x = X(e.s);
  // 눈두덩, 홍채, 동공. 익으면 눈이 하얗게 익는다
  c.sheet({ nu: 5, nv: 24, wrapV: true, flip: true, at: (u, v) => { const a = v * TAU, k = [0.7, 0.98, 1.16, 1.34, 1.6][Math.round(u * 4)] ?? 1.6, g = [-0.1, 0.24, 0.26, 0.08, -0.5][Math.round(u * 4)] ?? -0.5; return V(x + Math.cos(a) * r * k, y + g * r, z + Math.sin(a) * r * k); }, color: () => mix(h.f.paint(e.s, e.v, V(0, 0, 0.4)), 0x2a2420, 0.35), cooked: () => mix(h.f.paint(e.s, e.v, V(0, 0, 0.4)), 0x7a4a20, 0.55), gloss: 0.8 });
  c.ball([x, y - r * 0.12, z], [r, r * 0.42, r], (p) => { const d = Math.hypot(p.x, p.z); return d < 0.54 ? 0x0a0a0c : d < 0.62 ? 0x3a2c18 : e.iris ?? 0xe2c468; }, { gloss: 1, seg: 28, cooked: (p) => (Math.hypot(p.x, p.z) < 0.42 ? 0xd8d2c4 : 0xfbf6ea) });
}

const RED: Partial<Record<FishName, [Hue, Hue]>> = { salmon: [0xf4774a, 0xf6a67c], trout: [0xf08a5c, 0xf4b48c], tuna: [0xb82f3c, 0xc08a78], mackerel: [0xd89a96, 0xe8d4c4], sardine: [0xc88a88, 0xe0ccba], yellowtail: [0xf0b8b0, 0xf6e4d4], jack: [0xe8b8b0, 0xf2e2d2], wahoo: [0xecc4b8, 0xf4e6d8], eel: [0xf0d8c4, 0xf0cf9c], conger: [0xf6e4d8, 0xf6dcb4], moray: [0xf4e4d6, 0xf8ecd4] };
export const fishMeat = (n: FishName): [Hue, Hue] => RED[n] ?? [0xf4dcd0, 0xfffaf0];

/** 통생선 */
export function wholeFish(name: FishName): THREE.BufferGeometry {
  const c = new Clay(), h = shapeOf(name), [raw, hot] = fishMeat(name);
  trunk(c, h, 0, 1, raw, hot);
  fins(c, h, 0, 1);
  eye(c, h);
  if (name === 'flounder') { c.ball([X(0.15), h.lift + h.thick(0.15) * 0.8, -h.mid(0.15) - 0.085], [0.024, 0.013, 0.024], (p) => (Math.hypot(p.x, p.z) < 0.5 ? 0x0a0a0c : 0xd8b860), { gloss: 1, seg: 20, cooked: 0xf4eee0 }); }
  return c.done();
}
/** n번 썬 생선의 토막들. 제자리에 있어서 붙이면 한 마리가 된다 */
export function fishSteaks(name: FishName, n: number): THREE.BufferGeometry[] {
  const h = shapeOf(name), [raw, hot] = fishMeat(name), at = (k: number) => (k === 0 ? 0 : k === n + 1 ? 1 : lerp(0.275, 0.86, (k - 1) / Math.max(1, n - 1)));
  return Array.from({ length: n + 1 }, (_, k) => { const c = new Clay(); trunk(c, h, at(k), at(k + 1), raw, hot); fins(c, h, at(k), at(k + 1)); if (k === 0) eye(c, h); return c.done(); });
}
/** 칼집을 낼 자리 (재질의 uCuts에 넣는다): x, z, 기운 각도, 반길이 */
export function scoreLines(name: FishName, n: number): [number, number, number, number][] {
  const h = shapeOf(name);
  return Array.from({ length: n }, (_, i) => { const s = lerp(0.44, 0.78, i / Math.max(1, n - 1)); return [X(s), -h.mid(s) + h.bend(s), -0.42, h.half(s) * 0.86]; });
}


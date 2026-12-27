import * as THREE from 'three';
import { noise } from '../world/noise';
import { loft } from '../props/kit';
import { type Hue, Shape, V, curve, mix, step } from './shape';

type FinKind = 'sail' | 'round' | 'spiny' | 'shark';
interface Fin { from: number; to: number; h: number; lean?: number; kind?: FinKind; root: Hue; edge?: Hue }

/** 몸 길이는 1. s는 코 0 → 꼬리 1, v는 배 0 → 등 1 */
export interface FishSpec {
  top: number[][];
  bottom: number[][];
  width: number; // 몸 높이에 대한 두께
  paint: (s: number, v: number, p: THREE.Vector3) => Hue;
  tail: { h: number; l: number; fork: number; root: Hue; edge?: Hue; lift?: number; flat?: boolean };
  dorsal?: Fin[];
  anal?: Fin[];
  pectoral?: { l: number; root: Hue; edge?: Hue; s?: number; v?: number; drop?: number };
  pelvic?: { l: number; root: Hue; edge?: Hue; s?: number };
  eye?: { s: number; v: number; r: number; iris?: Hue };
  gill?: number;
  skin?: number; // 겉의 질감 (shape.ts)
  wave?: number; // 꼬리를 흔드는 폭
  rows?: number;
  sides?: number;
  extra?: (shape: Shape, z: (s: number) => number) => void;
}

const LONG = 0.82; // 꼬리지느러미를 뺀 몸통 길이
const outline: Record<FinKind, (u: number) => number> = {
  sail: (u) => step(u, 0, 0.18) * (1 - 0.72 * step(u, 0.12, 1)),
  round: (u) => Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.88)) ** 0.55,
  spiny: (u) => Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.8)) ** 0.7 * (0.82 + 0.18 * Math.abs(Math.cos(u * 22))),
  shark: (u) => (1 - u) * 0.94 + 0.06,
};

export function fish(f: FishSpec): THREE.BufferGeometry {
  const rows = f.rows ?? 48, sides = f.sides ?? 24, top = curve(f.top), bottom = curve(f.bottom), wave = f.wave ?? 0.1, flat = f.tail.flat;
  const z = (s: number) => 0.5 - s * LONG;
  const shape = new Shape((p) => {
    const t = Math.max(0.3 - p.z, 0) ** 2 * wave * 1.6;
    return [flat ? 0 : t, flat ? t : 0, 0, p.z * 4.5];
  });
  shape.skin = f.skin ?? 1;
  const middle = (s: number) => (top(s) + bottom(s)) / 2, half = (s: number) => Math.max((top(s) - bottom(s)) / 2, 0.002);
  const thick = (s: number) => half(s) * f.width * (1 - 0.45 * s ** 2);
  shape.add(loft(Array.from({ length: rows + 1 }, (_, i) => {
    const s = (i / rows) ** 1.15;
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + Math.PI / 2;
      return V(Math.cos(a) * thick(s), middle(s) + Math.sin(a) * half(s), z(s));
    });
  })), (p) => {
    const s = (0.5 - p.z) / LONG, v = THREE.MathUtils.clamp((p.y - bottom(s)) / (half(s) * 2), 0, 1);
    const c = new THREE.Color(f.paint(s, v, p));
    const gill = f.gill ?? 0.23;
    if (gill && v > 0.15 && v < 0.85) c.multiplyScalar(1 - 0.38 * Math.max(0, 1 - Math.abs(s - gill - 0.035 * Math.sin(v * Math.PI)) / 0.014));
    return c.multiplyScalar(0.9 + 0.14 * v);
  });

  const t = f.tail, end = z(1), b = half(1) * 0.9, mid = middle(1), edge = t.edge ?? t.root;
  const span = (u: number, y: number, zz: number) => (flat ? V(y, mid, zz) : V(0, mid + y, zz));
  shape.fin((u) => span(u, (u * 2 - 1) * b, end + 0.015), (u) => {
    const w = u * 2 - 1, a = Math.abs(w), side = w > 0 ? 1 + (t.lift ?? 0) : 1 - (t.lift ?? 0) * 0.6;
    return span(u, Math.sign(w) * a ** 0.75 * t.h * side, end - t.l * (1 - t.fork + t.fork * a ** 1.5 * (w > 0 ? side : 1)));
  }, t.root, edge, 22);

  const ridge = (fins: Fin[] | undefined, side: number, line: (s: number) => number) => fins?.forEach((d) => {
    const at = (u: number) => d.from + (d.to - d.from) * u, lean = d.lean ?? 0.35;
    shape.fin((u) => V(0, line(at(u)) - side * 0.008, z(at(u))), (u) => {
      const h = d.h * outline[d.kind ?? 'round'](u);
      return V(0, line(at(u)) + side * h, z(at(u)) - lean * h - (d.kind === 'shark' ? d.h * 0.35 * (1 - u) : 0));
    }, d.root, d.edge ?? d.root, 16);
  });
  ridge(f.dorsal, 1, top);
  ridge(f.anal, -1, bottom);

  for (const x of [-1, 1]) {
    for (const [fin, s0, v0, out] of [[f.pectoral, f.pectoral?.s ?? 0.29, f.pectoral?.v ?? 0.34, 0.75], [f.pelvic, f.pelvic?.s ?? 0.38, 0.06, 0.2]] as const) {
      if (!fin) continue;
      const drop = 'drop' in fin ? fin.drop ?? 0.35 : 0.8;
      const y = bottom(s0) + half(s0) * 2 * v0, w = thick(s0) * Math.sqrt(Math.max(1 - (v0 * 2 - 1) ** 2, 0.05));
      shape.fin((u) => V(x * w * 0.9, y, z(s0 + u * 0.07)), (u) => {
        const l = fin.l * (0.45 + 0.55 * Math.sin(Math.PI * (0.2 + 0.7 * u)));
        return V(x * (w * 0.9 + l * out), y - l * drop, z(s0 + u * 0.12) - l * 0.7);
      }, fin.root, fin.edge ?? fin.root, 8);
    }
    if (f.eye) {
      const { s, v, r } = f.eye, k = v * 2 - 1;
      shape.eye([x * thick(s) * Math.sqrt(1 - k * k) * 0.94, middle(s) + half(s) * k, z(s)], r, f.eye.iris);
    }
  }
  f.extra?.(shape, z);
  return shape.done();
}

// ── 무늬 도구
const band = (s: number, at: number, w: number) => 1 - step(Math.abs(s - at), w * 0.7, w);
const blot = (p: THREE.Vector3, k: number, o = 0) => noise(p.z * k + o + p.x * k, p.y * k + o * 2);
/** 등과 배의 색이 다른 기본 물고기 색 */
const shade = (back: Hue, side: Hue, belly: Hue) => (v: number) => (v > 0.5 ? mix(side, back, step(v, 0.55, 0.85)) : mix(belly, side, step(v, 0.12, 0.45)));

// ── 몸매
const slim = (h: number) => ({
  top: [[0, 0], [0.1, h * 0.42], [0.3, h * 0.92], [0.45, h], [0.75, h * 0.6], [1, h * 0.17]],
  bottom: [[0, -0.008], [0.1, -h * 0.38], [0.3, -h * 0.85], [0.5, -h * 0.9], [0.75, -h * 0.52], [1, -h * 0.17]],
});
const deep = (h: number, brow = 0.7) => ({
  top: [[0, 0], [0.08, h * brow * 0.55], [0.2, h * brow * 1.05], [0.4, h * 1.1], [0.72, h * 0.66], [0.92, h * 0.26], [1, h * 0.22]],
  bottom: [[0, -0.015], [0.1, -h * 0.4], [0.35, -h * 0.82], [0.6, -h * 0.72], [0.9, -h * 0.24], [1, -h * 0.2]],
});

export const SPECS = {
  trout: { // 송어: 분홍 띠와 잔점
    ...slim(0.125), width: 0.62,
    paint: (s, v, p) => { const c = shade(0x6f8a68, 0xc9cfc0, 0xf4efe4)(v); c.lerp(new THREE.Color(0xe8788a), band(v, 0.52, 0.13) * 0.85); return v > 0.5 && blot(p, 85) > 0.68 ? c.multiplyScalar(0.35) : c; },
    tail: { h: 0.13, l: 0.17, fork: 0.25, root: 0x8a8a62, edge: 0x6d6a4a }, dorsal: [{ from: 0.42, to: 0.58, h: 0.1, kind: 'sail', root: 0x9a9470 }, { from: 0.83, to: 0.87, h: 0.035, root: 0x8a7a5a }],
    anal: [{ from: 0.72, to: 0.83, h: 0.07, root: 0xd98a72 }], pectoral: { l: 0.11, root: 0xc98a6a }, pelvic: { l: 0.08, root: 0xd98a72, s: 0.55 }, eye: { s: 0.1, v: 0.6, r: 0.02 },
  },
  salmon: { // 연어: 붉은 옆구리
    ...slim(0.14), width: 0.6,
    paint: (s, v, p) => { const c = shade(0x4f6f7c, 0xe58a72, 0xf6e6dc)(v); if (s < 0.24) c.lerp(new THREE.Color(0x6f8a88), 0.75); return v > 0.68 && blot(p, 60) > 0.7 ? c.multiplyScalar(0.4) : c; },
    tail: { h: 0.14, l: 0.17, fork: 0.35, root: 0x6f8288 }, dorsal: [{ from: 0.4, to: 0.55, h: 0.1, kind: 'sail', root: 0x5f7a84 }, { from: 0.83, to: 0.87, h: 0.035, root: 0x5f7a84 }],
    anal: [{ from: 0.7, to: 0.83, h: 0.07, root: 0xc98a7a }], pectoral: { l: 0.11, root: 0x8a8f90 }, pelvic: { l: 0.08, root: 0xc98a7a, s: 0.55 }, eye: { s: 0.1, v: 0.6, r: 0.02 },
  },
  tuna: { // 참치: 통통한 유선형, 노란 토막지느러미
    ...slim(0.17), width: 0.78, wave: 0.07,
    paint: (s, v) => shade(0x16305e, 0x9fb6c8, 0xf0f4f4)(Math.min(1, v + 0.04 * Math.sin(s * 20))),
    tail: { h: 0.23, l: 0.19, fork: 0.8, root: 0x22385e, edge: 0x4a5a72 },
    dorsal: [{ from: 0.33, to: 0.5, h: 0.11, kind: 'sail', root: 0x2b4468 }, { from: 0.53, to: 0.6, h: 0.14, kind: 'shark', lean: 0.7, root: 0xe8c03a }, ...[0.66, 0.72, 0.78, 0.84, 0.9].map((s) => ({ from: s, to: s + 0.025, h: 0.025, root: 0xffd84a }))],
    anal: [{ from: 0.57, to: 0.64, h: 0.14, kind: 'shark', lean: 0.7, root: 0xe8c03a }, ...[0.7, 0.76, 0.82, 0.88].map((s) => ({ from: s, to: s + 0.025, h: 0.025, root: 0xffd84a }))],
    pectoral: { l: 0.2, root: 0x2b4468, v: 0.5, drop: 0.1 }, eye: { s: 0.09, v: 0.58, r: 0.022, iris: 0xdfe6e0 },
  },
  mackerel: { // 고등어: 등에 물결 줄무늬
    ...slim(0.11), width: 0.72,
    paint: (s, v) => { const c = shade(0x2f8a86, 0xc9dcd8, 0xf8f6ee)(v); return v > 0.55 && Math.sin(s * 85 + Math.sin(v * 16) * 1.6) > 0.25 ? c.multiplyScalar(0.22) : c; },
    tail: { h: 0.13, l: 0.16, fork: 0.72, root: 0x5a7472 }, dorsal: [{ from: 0.32, to: 0.46, h: 0.085, kind: 'sail', root: 0x6a8a86 }, { from: 0.62, to: 0.72, h: 0.045, kind: 'sail', root: 0x6a8a86 }, ...[0.77, 0.83, 0.89].map((s) => ({ from: s, to: s + 0.025, h: 0.018, root: 0x6a8a86 }))],
    anal: [{ from: 0.64, to: 0.74, h: 0.04, kind: 'sail', root: 0xb0c0b8 }], pectoral: { l: 0.09, root: 0x8aa09a, v: 0.5 }, eye: { s: 0.1, v: 0.58, r: 0.021 },
  },
  jack: { // 전갱이: 노란 꼬리와 옆줄
    ...slim(0.13), width: 0.55,
    paint: (s, v) => { const c = shade(0x5f8a76, 0xd4ddd0, 0xffffff)(v); if (band(v, 0.52 - 0.08 * step(s, 0.45, 0.6), 0.04)) c.lerp(new THREE.Color(0xe0b83a), 0.8); return s > 0.24 && s < 0.28 && v > 0.6 && v < 0.75 ? 0x1c2422 : c; },
    tail: { h: 0.15, l: 0.17, fork: 0.7, root: 0xe8c04a, edge: 0xc9a23a }, dorsal: [{ from: 0.3, to: 0.42, h: 0.08, kind: 'spiny', root: 0x9aa88a }, { from: 0.46, to: 0.88, h: 0.07, kind: 'sail', root: 0xb8b070 }],
    anal: [{ from: 0.55, to: 0.88, h: 0.06, kind: 'sail', root: 0xd8c86a }], pectoral: { l: 0.13, root: 0xd8c88a }, eye: { s: 0.1, v: 0.6, r: 0.026 },
  },
  seabream: { // 참돔: 분홍 몸에 푸른 점
    ...deep(0.2, 0.85), width: 0.42,
    paint: (s, v, p) => { const c = shade(0xe0566a, 0xf79aa0, 0xffeae4)(v); return v > 0.45 && s > 0.25 && blot(p, 70) > 0.74 ? 0x58b8ff : c; },
    tail: { h: 0.16, l: 0.18, fork: 0.5, root: 0xe86a78, edge: 0xb83a4c }, dorsal: [{ from: 0.26, to: 0.86, h: 0.085, kind: 'spiny', root: 0xf08a90, edge: 0xffb0a8 }],
    anal: [{ from: 0.62, to: 0.86, h: 0.06, root: 0xf5a0a0 }], pectoral: { l: 0.17, root: 0xff9a94 }, pelvic: { l: 0.1, root: 0xff9a94 }, eye: { s: 0.13, v: 0.64, r: 0.028 },
  },
  snapper: { // 붉은퉁돔: 사진의 레드 스내퍼
    ...deep(0.17), width: 0.5,
    paint: (s, v, p) => shade(0xd8402e, 0xf47a58, 0xffdcc8)(v).multiplyScalar(0.9 + 0.2 * blot(p, 45)),
    tail: { h: 0.15, l: 0.17, fork: 0.4, root: 0xe0603a, edge: 0xb8442a }, dorsal: [{ from: 0.28, to: 0.86, h: 0.1, kind: 'spiny', root: 0xe8683e, edge: 0xffa050 }],
    anal: [{ from: 0.65, to: 0.83, h: 0.08, root: 0xf08050 }], pectoral: { l: 0.15, root: 0xff8a5a }, pelvic: { l: 0.11, root: 0xf0703e }, eye: { s: 0.13, v: 0.64, r: 0.026 },
  },
  rockbream: { // 돌돔: 검은 세로줄
    ...deep(0.21, 0.75), width: 0.42,
    paint: (s, v) => (Math.sin(s * 44 - 0.6) > 0.1 ? mix(0x23262c, 0x3a3f48, 1 - v) : shade(0x9aa4ac, 0xe4e8e6, 0xffffff)(v)),
    tail: { h: 0.14, l: 0.15, fork: 0.2, root: 0x4a4e56, edge: 0x1f2228 }, dorsal: [{ from: 0.28, to: 0.88, h: 0.085, kind: 'spiny', root: 0x4a4e56, edge: 0x23262c }],
    anal: [{ from: 0.62, to: 0.88, h: 0.08, root: 0x4a4e56 }], pectoral: { l: 0.12, root: 0x3a3d44 }, pelvic: { l: 0.11, root: 0x23262c }, eye: { s: 0.12, v: 0.64, r: 0.024 },
  },
  mahi: { // 만새기: 높은 이마, 긴 등지느러미, 노랑과 청록
    top: [[0, 0], [0.05, 0.1], [0.14, 0.15], [0.3, 0.155], [0.7, 0.085], [1, 0.022]], bottom: [[0, -0.03], [0.12, -0.08], [0.3, -0.1], [0.7, -0.06], [1, -0.022]], width: 0.45,
    paint: (s, v, p) => { const c = shade(0x1f7f8e, 0x8ec84a, 0xffe24a)(v); return blot(p, 75) > 0.72 ? 0x2a6ac8 : c; },
    tail: { h: 0.19, l: 0.2, fork: 0.78, root: 0x4aa06a, edge: 0x2a6f7a }, dorsal: [{ from: 0.12, to: 0.95, h: 0.12, kind: 'sail', root: 0x2a8a9a, edge: 0xb8d84a }],
    anal: [{ from: 0.55, to: 0.95, h: 0.055, kind: 'sail', root: 0xc8d850 }], pectoral: { l: 0.12, root: 0xc8d850 }, pelvic: { l: 0.13, root: 0x8ab84a, s: 0.3 }, eye: { s: 0.12, v: 0.5, r: 0.022 },
  },
  wahoo: { // 삼치: 길고 날렵한 몸, 푸른 줄무늬
    ...slim(0.085), width: 0.68,
    paint: (s, v) => { const c = shade(0x3a5f86, 0xb8ccd8, 0xf6f8f6)(v); return v > 0.4 && Math.sin(s * 60) > 0.5 ? c.lerp(new THREE.Color(0x24466e), 0.7) : c; },
    tail: { h: 0.16, l: 0.16, fork: 0.82, root: 0x3a5878 }, dorsal: [{ from: 0.26, to: 0.58, h: 0.055, kind: 'spiny', root: 0x4a6f90 }, { from: 0.6, to: 0.68, h: 0.06, kind: 'sail', root: 0x4a6f90 }, ...[0.72, 0.78, 0.84, 0.9].map((s) => ({ from: s, to: s + 0.022, h: 0.016, root: 0x4a6f90 }))],
    anal: [{ from: 0.62, to: 0.7, h: 0.05, kind: 'sail', root: 0x7f98a8 }], pectoral: { l: 0.08, root: 0x5a7890 }, eye: { s: 0.11, v: 0.6, r: 0.017 },
  },
  swordfish: { // 황새치: 긴 칼과 높은 등지느러미
    ...slim(0.1), width: 0.72, wave: 0.07,
    paint: (s, v) => shade(0x26425f, 0x7f9cb0, 0xf0f0ea)(v),
    tail: { h: 0.21, l: 0.17, fork: 0.85, root: 0x2b4663 }, dorsal: [{ from: 0.24, to: 0.4, h: 0.2, kind: 'shark', lean: 0.45, root: 0x2b4663 }, { from: 0.88, to: 0.92, h: 0.03, root: 0x2b4663 }],
    anal: [{ from: 0.64, to: 0.76, h: 0.09, kind: 'shark', root: 0x4a657c }], pectoral: { l: 0.2, root: 0x3a5670, v: 0.2, drop: 0.8 }, eye: { s: 0.1, v: 0.56, r: 0.024 },
    extra: (shape) => shape.limb([[0, 0, 0.46], [0, 0.008, 0.68], [0, 0.012, 0.92]], [0.022, 0.012, 0.002], 0x3a4f66, 8),
  },
  marlin: { // 청새치: 돛 같은 등지느러미, 하늘색 줄
    ...slim(0.12), width: 0.62, wave: 0.07,
    paint: (s, v) => { const c = shade(0x12357e, 0x4a86c8, 0xf4f4ee)(v); return v > 0.3 && Math.sin(s * 52) > 0.7 ? c.lerp(new THREE.Color(0x8ad8ff), 0.8) : c; },
    tail: { h: 0.23, l: 0.17, fork: 0.85, root: 0x1c3a78 }, dorsal: [{ from: 0.16, to: 0.8, h: 0.17, kind: 'sail', lean: 0.25, root: 0x2350a8, edge: 0x3f7fd8 }],
    anal: [{ from: 0.62, to: 0.74, h: 0.08, kind: 'shark', root: 0x2f5a98 }], pectoral: { l: 0.19, root: 0x24488c, drop: 0.5 }, eye: { s: 0.1, v: 0.56, r: 0.02 },
    extra: (shape) => shape.limb([[0, 0, 0.46], [0, 0.01, 0.6], [0, 0.02, 0.76]], [0.022, 0.012, 0.002], 0x24406e, 8),
  },
  barracuda: { // 꼬치고기: 뾰족한 턱과 은빛 몸
    top: [[0, 0], [0.12, 0.03], [0.25, 0.055], [0.5, 0.068], [0.8, 0.045], [1, 0.02]], bottom: [[0, -0.02], [0.12, -0.045], [0.3, -0.06], [0.55, -0.062], [0.8, -0.04], [1, -0.02]], width: 0.75,
    paint: (s, v) => { const c = shade(0x5f7078, 0xc4d2d4, 0xffffff)(v); return v > 0.45 && Math.sin(s * 70) > 0.6 ? c.multiplyScalar(0.6) : c; },
    tail: { h: 0.12, l: 0.16, fork: 0.65, root: 0x55666c, edge: 0x2f3c42 }, dorsal: [{ from: 0.42, to: 0.5, h: 0.07, kind: 'sail', root: 0x6a7a80 }, { from: 0.72, to: 0.82, h: 0.065, kind: 'sail', root: 0x6a7a80 }],
    anal: [{ from: 0.72, to: 0.82, h: 0.06, kind: 'sail', root: 0x9aa6a8 }], pectoral: { l: 0.08, root: 0x8a9a9c }, pelvic: { l: 0.05, root: 0x9aa6a8 }, eye: { s: 0.14, v: 0.66, r: 0.019 }, gill: 0.27,
  },
  cod: { // 대구: 큰 머리, 얼룩, 등지느러미 셋
    top: [[0, 0], [0.08, 0.07], [0.25, 0.13], [0.45, 0.12], [0.75, 0.065], [1, 0.025]], bottom: [[0, -0.025], [0.12, -0.08], [0.35, -0.13], [0.6, -0.09], [0.85, -0.04], [1, -0.025]], width: 0.72,
    paint: (s, v, p) => { const c = shade(0x8a7f5a, 0xb8ae88, 0xf4f0e2)(v); if (v > 0.4 && blot(p, 48) > 0.6) c.multiplyScalar(0.62); return band(v, 0.56, 0.035) ? mix(c, 0xf6f2dc, 0.7) : c; },
    tail: { h: 0.11, l: 0.14, fork: 0.12, root: 0x8f8560 }, dorsal: [[0.27, 0.4, 0.1], [0.44, 0.62, 0.085], [0.67, 0.84, 0.07]].map(([from, to, h]) => ({ from, to, h, kind: 'sail' as const, root: 0x9a8f68 })),
    anal: [[0.5, 0.65, 0.06], [0.7, 0.84, 0.05]].map(([from, to, h]) => ({ from, to, h, kind: 'sail' as const, root: 0xb0a682 })), pectoral: { l: 0.13, root: 0xa09468 }, pelvic: { l: 0.09, root: 0xc8bc94, s: 0.28 }, eye: { s: 0.11, v: 0.66, r: 0.024 },
    extra: (shape) => shape.limb([[0, -0.05, 0.42], [0, -0.09, 0.42], [0, -0.115, 0.4]], [0.006, 0.004, 0.001], 0xc8bc94, 5),
  },
  seabass: { // 농어: 은빛 몸, 사진의 줄무늬 농어
    ...slim(0.145), width: 0.55,
    paint: (s, v, p) => { const c = shade(0x6a7a48, 0xc2c890, 0xfaf6e2)(v); return v > 0.38 && Math.sin(s * 36 + 0.8) > 0.55 ? c.multiplyScalar(0.42) : c.multiplyScalar(0.92 + 0.16 * blot(p, 60)); },
    tail: { h: 0.14, l: 0.16, fork: 0.3, root: 0xe87040, edge: 0xd04a28 }, dorsal: [{ from: 0.28, to: 0.52, h: 0.12, kind: 'spiny', root: 0x8a8a50 }, { from: 0.56, to: 0.78, h: 0.09, kind: 'round', root: 0x9a9a58 }],
    anal: [{ from: 0.66, to: 0.8, h: 0.09, root: 0xf07a3e }], pectoral: { l: 0.13, root: 0xf08a4a }, pelvic: { l: 0.12, root: 0xf0683a }, eye: { s: 0.12, v: 0.62, r: 0.023 },
  },
  rockfish: { // 우럭: 검은 얼룩과 가시 돋친 등
    ...deep(0.175, 0.7), width: 0.62,
    paint: (s, v, p) => mix(shade(0x3a3630, 0x5f5a4e, 0xb8b09c)(v), 0x1f1c1a, step(blot(p, 26), 0.5, 0.66) * (v > 0.25 ? 0.8 : 0.1)),
    tail: { h: 0.12, l: 0.13, fork: -0.12, root: 0x4a463e, edge: 0x24211e }, dorsal: [{ from: 0.24, to: 0.86, h: 0.115, kind: 'spiny', root: 0x4a463e, edge: 0x6a6456 }],
    anal: [{ from: 0.65, to: 0.83, h: 0.09, root: 0x4a463e }], pectoral: { l: 0.17, root: 0x5a5448 }, pelvic: { l: 0.11, root: 0x4a463e }, eye: { s: 0.13, v: 0.7, r: 0.031 },
  },
  yellowtail: { // 방어: 노란 옆줄
    ...slim(0.135), width: 0.68,
    paint: (s, v) => { const c = shade(0x2f6484, 0xb8ccd4, 0xffffff)(v); return c.lerp(new THREE.Color(0xf2c832), band(v, 0.55, 0.08)); },
    tail: { h: 0.17, l: 0.18, fork: 0.72, root: 0xe8bc3a, edge: 0xb8923a }, dorsal: [{ from: 0.34, to: 0.42, h: 0.045, kind: 'spiny', root: 0x7a8a72 }, { from: 0.45, to: 0.9, h: 0.075, kind: 'sail', root: 0xa8a45a }],
    anal: [{ from: 0.6, to: 0.9, h: 0.055, kind: 'sail', root: 0xd8c060 }], pectoral: { l: 0.11, root: 0xd8c060 }, pelvic: { l: 0.09, root: 0xe0c860 }, eye: { s: 0.1, v: 0.58, r: 0.019 },
  },
  sardine: { // 정어리: 옆구리에 점이 줄지어 있다
    ...slim(0.1), width: 0.5, rows: 30, sides: 14,
    paint: (s, v) => { const c = shade(0x2a6a8a, 0xdfeaec, 0xffffff)(v); return s > 0.26 && band(v, 0.62, 0.06) && Math.sin(s * 62) > 0.3 ? 0x1f3f58 : c; },
    tail: { h: 0.11, l: 0.15, fork: 0.7, root: 0x7f98a4 }, dorsal: [{ from: 0.42, to: 0.55, h: 0.07, kind: 'sail', root: 0x8aa4b0 }], anal: [{ from: 0.75, to: 0.88, h: 0.025, root: 0xc4d2d6 }], pectoral: { l: 0.07, root: 0xc4d2d6 }, eye: { s: 0.1, v: 0.6, r: 0.022, iris: 0xf4f6f0 },
  },
  hairtail: { // 갈치: 은빛 띠 같은 몸
    top: [[0, 0], [0.05, 0.022], [0.12, 0.036], [0.4, 0.04], [0.75, 0.022], [1, 0.002]], bottom: [[0, -0.012], [0.05, -0.022], [0.15, -0.032], [0.4, -0.034], [0.75, -0.018], [1, -0.002]], width: 0.28, wave: 0.16, rows: 50, sides: 12,
    paint: (s, v) => mix(0xf6fbff, 0x9fb8cc, step(v, 0.75, 1)), tail: { h: 0.003, l: 0.12, fork: 0, root: 0xcfdce6 },
    dorsal: [{ from: 0.07, to: 0.97, h: 0.028, kind: 'sail', root: 0xdfeaf2, edge: 0x7f98ac }], pectoral: { l: 0.04, root: 0xdfeaf2 }, eye: { s: 0.055, v: 0.62, r: 0.011, iris: 0xf0ead0 }, gill: 0.12,
  },
  eel: { // 장어
    top: [[0, 0], [0.05, 0.018], [0.14, 0.03], [0.5, 0.033], [0.85, 0.022], [1, 0.012]], bottom: [[0, -0.01], [0.05, -0.02], [0.15, -0.03], [0.5, -0.033], [0.85, -0.022], [1, -0.012]], width: 0.95, wave: 0.18, rows: 50, sides: 14,
    paint: (s, v) => shade(0x3f4430, 0x6a6a44, 0xe8dcae)(v), tail: { h: 0.018, l: 0.05, fork: -0.4, root: 0x4a4c34 },
    dorsal: [{ from: 0.3, to: 1, h: 0.022, root: 0x55583c }], anal: [{ from: 0.45, to: 1, h: 0.02, root: 0x8a845a }], pectoral: { l: 0.045, root: 0x55583c, s: 0.13 }, eye: { s: 0.05, v: 0.66, r: 0.01 }, gill: 0.11,
  },
  puffer: { // 복어: 둥근 배와 점무늬
    top: [[0, 0], [0.06, 0.07], [0.2, 0.15], [0.42, 0.17], [0.72, 0.08], [0.92, 0.035], [1, 0.035]], bottom: [[0, -0.03], [0.08, -0.11], [0.3, -0.2], [0.5, -0.19], [0.75, -0.07], [0.92, -0.032], [1, -0.032]], width: 0.95, rows: 48, sides: 26,
    paint: (s, v, p) => (v < 0.42 ? 0xfffaf0 : blot(p, 42) > 0.6 ? 0x4a3420 : mix(0xe8d49a, 0xc09a52, step(v, 0.5, 0.9))),
    tail: { h: 0.075, l: 0.13, fork: -0.15, root: 0xd8b45a, edge: 0xb08a3a }, dorsal: [{ from: 0.68, to: 0.78, h: 0.08, root: 0xd8b45a }], anal: [{ from: 0.7, to: 0.8, h: 0.07, root: 0xe8cc7a }], pectoral: { l: 0.11, root: 0xe8c86a, s: 0.32, v: 0.5, drop: 0 }, eye: { s: 0.13, v: 0.76, r: 0.034 }, gill: 0,
  },
  grouper: { // 능성어: 큰 입, 굵은 줄
    ...deep(0.175, 0.62), width: 0.64,
    paint: (s, v, p) => { const c = shade(0x7a5a3a, 0xb08a5e, 0xecd8b4)(v); if (Math.sin(s * 26 + 0.5) > 0.35) c.multiplyScalar(0.55); return blot(p, 65) > 0.75 ? 0xe8c890 : c; },
    tail: { h: 0.11, l: 0.14, fork: -0.2, root: 0x8a6842, edge: 0x4a3624 }, dorsal: [{ from: 0.28, to: 0.87, h: 0.095, kind: 'spiny', root: 0x8a6842, edge: 0x5a422a }],
    anal: [{ from: 0.67, to: 0.84, h: 0.085, root: 0x8a6842 }], pectoral: { l: 0.15, root: 0xb08a52 }, pelvic: { l: 0.11, root: 0x8a6842 }, eye: { s: 0.13, v: 0.7, r: 0.024 },
  },
  flounder: { // 광어: 눕혀서 쓴다
    top: [[0, 0], [0.1, 0.1], [0.3, 0.2], [0.5, 0.21], [0.8, 0.1], [1, 0.035]], bottom: [[0, -0.01], [0.1, -0.1], [0.3, -0.19], [0.5, -0.2], [0.8, -0.1], [1, -0.035]], width: 0.22, wave: 0.05,
    paint: (s, v, p) => mix(0x8a7040, blot(p, 30) > 0.6 ? 0x4a3a20 : 0xb89a5e, step(blot(p, 14, 5), 0.3, 0.7)),
    tail: { h: 0.1, l: 0.14, fork: -0.2, root: 0x8a7040, edge: 0x5a4628 }, dorsal: [{ from: 0.1, to: 0.93, h: 0.075, root: 0x9a7e48, edge: 0x5f4a2a }], anal: [{ from: 0.2, to: 0.93, h: 0.075, root: 0x9a7e48, edge: 0x5f4a2a }], pectoral: { l: 0.08, root: 0x9a7e48 }, gill: 0.22,
    extra: (shape, z) => { shape.eye([0.03, 0.03, z(0.1)], 0.02); shape.eye([0.034, 0.085, z(0.14)], 0.02); },
  },
  clown: { // 흰동가리
    ...deep(0.18, 0.75), width: 0.5,
    paint: (s, v) => { const e = [[0.27, 0.05], [0.57, 0.06], [0.93, 0.05]]; for (const [a, w] of e) { const d = Math.abs(s - a - 0.03 * Math.sin(v * 3)); if (d < w) return 0xffffff; if (d < w + 0.022) return 0x1c1512; } return mix(0xffa22e, 0xff6a10, v); },
    tail: { h: 0.1, l: 0.14, fork: -0.2, root: 0xff8a1e, edge: 0x1c1512 }, dorsal: [{ from: 0.28, to: 0.55, h: 0.09, kind: 'round', root: 0xff7a14, edge: 0x1c1512 }, { from: 0.58, to: 0.86, h: 0.09, kind: 'round', root: 0xff7a14, edge: 0x1c1512 }],
    anal: [{ from: 0.64, to: 0.84, h: 0.085, root: 0xff7a14, edge: 0x1c1512 }], pectoral: { l: 0.13, root: 0xff8a1e, edge: 0x1c1512 }, pelvic: { l: 0.1, root: 0xff8a1e, edge: 0x1c1512 }, eye: { s: 0.12, v: 0.64, r: 0.024 }, gill: 0,
  },
  yellowTang: {
    ...deep(0.26, 0.6), width: 0.24, paint: (s, v) => mix(0xffe84a, 0xf2b80e, v), tail: { h: 0.13, l: 0.15, fork: 0.25, root: 0xffd21a, edge: 0xe8a80a },
    dorsal: [{ from: 0.26, to: 0.93, h: 0.1, root: 0xffd21a, edge: 0xe8a80a }], anal: [{ from: 0.5, to: 0.93, h: 0.09, root: 0xffd21a, edge: 0xe8a80a }], pectoral: { l: 0.11, root: 0xffe04a }, pelvic: { l: 0.08, root: 0xffd21a }, eye: { s: 0.17, v: 0.68, r: 0.023 },
  },
  blueTang: {
    ...deep(0.21, 0.75), width: 0.32,
    paint: (s, v) => ((v > 0.72 && s > 0.12) || (s > 0.3 && s < 0.85 && band(v, 0.55 + 0.12 * Math.sin(s * 6), 0.07) > 0.5) || (s > 0.8 && v > 0.55) ? 0x101a48 : mix(0x1f5cf0, 0x3f8aff, v)),
    tail: { h: 0.13, l: 0.15, fork: 0.2, root: 0xffd21a, edge: 0xf2c00e }, dorsal: [{ from: 0.24, to: 0.93, h: 0.07, root: 0x1c4ad8, edge: 0x101a48 }], anal: [{ from: 0.52, to: 0.93, h: 0.06, root: 0x1c4ad8, edge: 0x101a48 }], pectoral: { l: 0.12, root: 0x2a62e8, edge: 0xffd21a }, eye: { s: 0.14, v: 0.66, r: 0.022 },
  },
  butterfly: { // 줄무늬 나비고기: 긴 주둥이
    top: [[0, 0], [0.13, 0.025], [0.24, 0.13], [0.45, 0.24], [0.7, 0.22], [0.92, 0.06], [1, 0.045]], bottom: [[0, -0.012], [0.13, -0.03], [0.24, -0.11], [0.45, -0.19], [0.7, -0.18], [0.92, -0.055], [1, -0.04]], width: 0.24,
    paint: (s) => (Math.sin(s * 36 - 1.2) > 0.15 && s > 0.14 ? 0x2fa8a0 : mix(0xfffaf0, 0xffc890, band(s, 0.05, 0.1))),
    tail: { h: 0.08, l: 0.12, fork: -0.1, root: 0xfff0d8 }, dorsal: [{ from: 0.36, to: 0.92, h: 0.09, root: 0xffe0b0, edge: 0x2fa8a0 }], anal: [{ from: 0.5, to: 0.92, h: 0.08, root: 0xffe0b0, edge: 0x2fa8a0 }], pectoral: { l: 0.1, root: 0xfff0d8 }, pelvic: { l: 0.1, root: 0xffd0a0 }, eye: { s: 0.21, v: 0.62, r: 0.022 }, gill: 0,
  },
  // ── 밤에만 나오는 물고기: 어두운 곳을 보느라 눈이 크다
  stripedRockfish: { // 볼락: 금빛이 도는 갈색 몸에 흐린 세로줄
    ...deep(0.172, 0.78), width: 0.52,
    paint: (s, v, p) => { const c = shade(0x5c4a34, 0xb8925c, 0xf6e8cc)(v); if (v > 0.3 && Math.sin(s * 25 + 0.6) > 0.35) c.multiplyScalar(0.68); return c.multiplyScalar(0.92 + 0.16 * blot(p, 50)); },
    tail: { h: 0.12, l: 0.14, fork: 0.06, root: 0xa07c4c, edge: 0x5c4a34 }, dorsal: [{ from: 0.26, to: 0.62, h: 0.1, kind: 'spiny', root: 0x9a7848, edge: 0xd8b070 }, { from: 0.63, to: 0.85, h: 0.085, kind: 'round', root: 0xa07c4c }],
    anal: [{ from: 0.65, to: 0.83, h: 0.08, root: 0xb08a54 }], pectoral: { l: 0.16, root: 0xd0a868 }, pelvic: { l: 0.11, root: 0xb08a54 }, eye: { s: 0.135, v: 0.68, r: 0.038, iris: 0xf4c452 },
  },
  soldierfish: { // 얼게돔: 붉은 몸에 흰 가로줄
    ...deep(0.18, 0.82), width: 0.46,
    paint: (s, v) => { const c = shade(0xd02c34, 0xf4605a, 0xffd4c8)(v); return s > 0.24 && v > 0.12 && Math.sin(v * 34) > 0.45 ? c.lerp(new THREE.Color(0xfff2ea), 0.72) : c; },
    tail: { h: 0.14, l: 0.17, fork: 0.6, root: 0xf0504e, edge: 0xffb0a4 }, dorsal: [{ from: 0.25, to: 0.62, h: 0.1, kind: 'spiny', root: 0xe8403e, edge: 0xffe8de }, { from: 0.65, to: 0.82, h: 0.1, kind: 'sail', root: 0xf0605a }],
    anal: [{ from: 0.65, to: 0.82, h: 0.09, kind: 'sail', root: 0xf47068, edge: 0xffe0d8 }], pectoral: { l: 0.14, root: 0xff8a80 }, pelvic: { l: 0.11, root: 0xff8a80, edge: 0xffffff }, eye: { s: 0.135, v: 0.66, r: 0.042, iris: 0xffe2d0 },
  },
  alfonsino: { // 금눈돔: 새빨간 몸, 커다란 금빛 눈
    ...deep(0.182, 0.92), width: 0.44,
    paint: (s, v, p) => shade(0xd81c26, 0xff5040, 0xffc0ac)(v).multiplyScalar(0.94 + 0.12 * blot(p, 60)),
    tail: { h: 0.16, l: 0.19, fork: 0.62, root: 0xf03630, edge: 0xc41a24 }, dorsal: [{ from: 0.36, to: 0.6, h: 0.13, kind: 'sail', root: 0xf03c34, edge: 0xff8a70 }],
    anal: [{ from: 0.56, to: 0.84, h: 0.08, kind: 'sail', root: 0xf4463c }], pectoral: { l: 0.18, root: 0xff6a58 }, pelvic: { l: 0.13, root: 0xff6a58 }, eye: { s: 0.14, v: 0.64, r: 0.048, iris: 0xffd23c },
  },
  conger: { // 붕장어: 옆구리에 흰 점이 줄지어 있다
    top: [[0, 0.004], [0.04, 0.024], [0.13, 0.036], [0.5, 0.037], [0.85, 0.022], [1, 0.008]], bottom: [[0, -0.014], [0.05, -0.026], [0.15, -0.035], [0.5, -0.036], [0.85, -0.02], [1, -0.008]], width: 0.95, wave: 0.18, rows: 64, sides: 16,
    paint: (s, v) => shade(0x7a6048, 0xb09474, 0xfaf2e2)(v), tail: { h: 0.014, l: 0.05, fork: -0.4, root: 0x8a7058, edge: 0x3a2e28 },
    dorsal: [{ from: 0.2, to: 1, h: 0.024, root: 0xb89c7c, edge: 0x3a2e28 }], anal: [{ from: 0.42, to: 1, h: 0.021, root: 0xd8c4a4, edge: 0x3a2e28 }], pectoral: { l: 0.05, root: 0xc4a888, s: 0.13 }, eye: { s: 0.05, v: 0.7, r: 0.0125, iris: 0xf6ecd4 }, gill: 0.11,
    extra: (shape, z) => { for (const x of [-1, 1]) for (let i = 0; i < 22; i++) { const s = 0.14 + i * 0.035, r = 0.034 * (1 - 0.45 * s ** 2) * (s > 0.5 ? 1 - 0.75 * (s - 0.5) : 1); shape.ball([x * r, 0.008, z(s)], [0.0025, 0.004, 0.0045], 0xfffaf0, 6); } },
  },
  // ── 해저동굴의 물고기
  blindFish: { // 눈먼동굴고기: 연분홍 진줏빛 몸. 눈 대신 감은 눈꺼풀이 살짝 웃는다
    top: [[0, 0.004], [0.06, 0.062], [0.18, 0.108], [0.36, 0.122], [0.7, 0.072], [1, 0.026]], bottom: [[0, -0.024], [0.07, -0.07], [0.2, -0.108], [0.4, -0.112], [0.72, -0.058], [1, -0.024]], width: 0.72, skin: 3, gill: 0.25,
    paint: (s, v, p) => { const c = shade(0xf6b4b8, 0xffdcd8, 0xfff8f2)(v); return c.lerp(new THREE.Color(0xe8c8f4), 0.35 * step(blot(p, 14), 0.45, 0.75)).lerp(new THREE.Color(0xff9aa4), 0.45 * Math.max(0, 1 - Math.hypot((s - 0.13) / 0.05, (v - 0.36) / 0.16))); }, // 발그레한 볼
    tail: { h: 0.12, l: 0.17, fork: 0.35, root: 0xffc4c4, edge: 0xfff4f0 }, dorsal: [{ from: 0.42, to: 0.62, h: 0.1, kind: 'sail', root: 0xffc0c4, edge: 0xfff4f0 }],
    anal: [{ from: 0.62, to: 0.8, h: 0.07, root: 0xffc8c8, edge: 0xfff4f0 }], pectoral: { l: 0.13, root: 0xffc4c4, edge: 0xfff4f0 }, pelvic: { l: 0.09, root: 0xffd0d0, edge: 0xfff4f0 },
    extra: (shape, z) => { for (const x of [-1, 1]) shape.limb([[x * 0.052, 0.034, z(0.072)], [x * 0.064, 0.022, z(0.1)], [x * 0.07, 0.034, z(0.13)]], [0.003, 0.0042, 0.003], 0xb86a7c, 6, 10); },
  },
  flashlight: { // 손전등고기: 짙은 남색 몸, 눈 밑에서 깜빡이는 빛
    ...deep(0.172, 0.9), width: 0.52,
    paint: (s, v, p) => shade(0x2a3660, 0x465690, 0x7484b4)(v).multiplyScalar(0.9 + 0.2 * blot(p, 55)),
    tail: { h: 0.14, l: 0.17, fork: 0.5, root: 0x3a4878, edge: 0x7c90c8 }, dorsal: [{ from: 0.3, to: 0.46, h: 0.075, kind: 'spiny', root: 0x3a4878 }, { from: 0.5, to: 0.78, h: 0.11, kind: 'sail', root: 0x3f4e84, edge: 0x8ca4dc }],
    anal: [{ from: 0.6, to: 0.8, h: 0.09, kind: 'sail', root: 0x3f4e84, edge: 0x8ca4dc }], pectoral: { l: 0.13, root: 0x4a5a90, edge: 0x8ca4dc }, pelvic: { l: 0.1, root: 0x4a5a90 }, eye: { s: 0.14, v: 0.66, r: 0.036, iris: 0xc8d8f0 },
    extra: (shape, z) => shape.as(5, () => { for (const x of [-1, 1]) shape.ball([x * 0.074, -0.022, z(0.15)], [0.016, 0.026, 0.05], (p) => mix(0x5cf0d8, 0xe8fff8, step(1 - Math.abs(p.z), 0.2, 0.9)), 14); }),
  },
  moray: { // 곰치: 통통하고 둥근 얼굴, 겨자색 몸에 크림색 점
    top: [[0, 0.01], [0.03, 0.03], [0.09, 0.05], [0.18, 0.058], [0.5, 0.052], [0.85, 0.032], [1, 0.008]], bottom: [[0, -0.02], [0.03, -0.036], [0.1, -0.05], [0.2, -0.055], [0.5, -0.05], [0.85, -0.03], [1, -0.008]], width: 0.86, wave: 0.2, rows: 120, sides: 36, skin: 3, gill: 0,
    paint: (s, v, p) => { const c = shade(0x9a7a34, 0xd0a850, 0xf8e8b8)(v); return mix(c.multiplyScalar(0.9 + 0.2 * blot(p, 16)), 0xfff4d4, 0.85 * step(blot(p, 26, 3), 0.56, 0.7)); },
    tail: { h: 0.012, l: 0.04, fork: -0.4, root: 0xc09a48, edge: 0xfff0c8 }, dorsal: [{ from: 0.1, to: 1, h: 0.036, root: 0xc8a04c, edge: 0xfff0c8 }], anal: [{ from: 0.5, to: 1, h: 0.022, root: 0xd8b868, edge: 0xfff0c8 }], eye: { s: 0.05, v: 0.7, r: 0.0125, iris: 0xfff2c8 },
    extra: (shape, z) => { for (const x of [-1, 1]) shape.limb([[x * 0.006, -0.014, z(-0.002)], [x * 0.029, -0.012, z(0.03)], [x * 0.041, -0.003, z(0.068)]], [0.0016, 0.0024, 0.0014], 0x6a4c24, 5, 10); }, // 웃는 입
  },
  coelacanth: { // 실러캔스: 짙은 푸른 몸에 흰 반점, 살이 도톰한 지느러미
    top: [[0, 0.01], [0.05, 0.07], [0.16, 0.12], [0.36, 0.142], [0.68, 0.112], [0.9, 0.072], [1, 0.05]], bottom: [[0, -0.034], [0.06, -0.085], [0.2, -0.122], [0.42, -0.13], [0.7, -0.1], [0.9, -0.066], [1, -0.05]], width: 0.62, wave: 0.07, rows: 96, sides: 44, gill: 0.26,
    paint: (s, v, p) => { const c = shade(0x24406a, 0x3f6a98, 0x7c9cb8)(v); return mix(c.multiplyScalar(0.88 + 0.24 * blot(p, 60)), 0xe4f0f4, 0.8 * step(s, 0.1, 0.16) * step(blot(p, 26, 7), 0.6, 0.74)); },
    tail: { h: 0.115, l: 0.15, fork: -0.35, root: 0x35598a, edge: 0x7ca4c8 }, dorsal: [{ from: 0.36, to: 0.5, h: 0.11, kind: 'sail', lean: 0.3, root: 0x35598a, edge: 0x7ca4c8 }], eye: { s: 0.1, v: 0.66, r: 0.03, iris: 0xbfe8c8 },
    extra: (shape, z) => {
      const flesh = (p: THREE.Vector3) => mix(0x2c4c7a, 0x4a78a8, step(blot(p, 40), 0.3, 0.7)), root = 0x3f6a98, edge = 0x8cb4d4;
      const lobe = (x: number, y: number, s: number, out: number, down: number, back: number, size: number) => { // 팔처럼 도톰한 자루 끝에 부채꼴 지느러미
        const a = V(x, y, z(s)), dir = V(out, down, -back).normalize(), b = a.clone().addScaledVector(dir, size), side = V(0, -dir.z, dir.y).lengthSq() > 0.01 ? V(0, -dir.z, dir.y).normalize() : V(0, 0, 1);
        shape.limb([a.toArray(), a.clone().addScaledVector(dir, size * 0.55).toArray(), b.toArray()] as [number, number, number][], [size * 0.3, size * 0.3, size * 0.2], flesh, 12, 8);
        shape.fin((u) => b.clone().addScaledVector(side, (u - 0.5) * size * 0.4).addScaledVector(dir, -size * 0.2), (u) => b.clone().addScaledVector(side, (u - 0.5) * size * 1.5).addScaledVector(dir, size * (0.35 + 0.55 * Math.sin(Math.PI * u))), root, edge, 12);
      };
      for (const x of [-1, 1]) { lobe(x * 0.07, -0.03, 0.3, x * 0.8, -0.45, 0.5, 0.1); lobe(x * 0.03, -0.11, 0.5, x * 0.45, -0.7, 0.6, 0.08); }
      lobe(0, 0.09, 0.68, 0, 0.8, 0.6, 0.085); lobe(0, -0.085, 0.72, 0, -0.8, 0.6, 0.085);
      shape.limb([[0, 0, z(0.98)], [0, 0, z(1.1)], [0, 0, z(1.2)]], [0.045, 0.03, 0.014], flesh, 10, 8); // 꼬리 가운데의 작은 지느러미
      shape.fin((u) => V(0, (u - 0.5) * 0.03, z(1.17)), (u) => V(0, (u - 0.5) * 0.1, z(1.17) - 0.05 - 0.03 * Math.sin(Math.PI * u)), root, edge, 8);
    },
  },
} satisfies Record<string, FishSpec>;

export type FishName = keyof typeof SPECS;
export function makeFish(name: FishName): THREE.BufferGeometry {
  const g = fish(SPECS[name] as FishSpec);
  if (name === 'flounder') g.rotateZ(Math.PI / 2); // 바닥에 눕힌다
  return g;
}

// ── 상어와 고래
const sharkBody = { ...slim(0.095), width: 0.9, wave: 0.12, gill: 0, rows: 60, sides: 28 };
const gills = (s: number, v: number) => s > 0.21 && s < 0.29 && v > 0.3 && v < 0.68 && Math.sin(s * 370) > 0.35;
const sharkFins = (c: Hue, tip: Hue = c) => ({
  tail: { h: 0.15, l: 0.17, fork: 0.72, lift: 0.4, root: c, edge: tip },
  dorsal: [{ from: 0.36, to: 0.5, h: 0.13, kind: 'shark' as const, root: c, edge: tip }, { from: 0.78, to: 0.84, h: 0.035, kind: 'shark' as const, root: c, edge: tip }],
  anal: [{ from: 0.78, to: 0.84, h: 0.035, kind: 'shark' as const, root: c }], pectoral: { l: 0.2, root: c, edge: tip, v: 0.22, drop: 0.3 }, pelvic: { l: 0.06, root: c, s: 0.65 },
});
const whaleTail = (c: Hue) => ({ h: 0.15, l: 0.13, fork: 0.55, root: c, flat: true });

export const giants = {
  oarfish: () => { // 산갈치: 은빛 띠 같은 긴 몸, 붉은 볏과 끝까지 이어진 붉은 지느러미
    const red = 0xf0504a, pink = 0xffa090;
    const g = fish({ skin: 3,
      top: [[0, 0.006], [0.02, 0.022], [0.06, 0.034], [0.25, 0.038], [0.65, 0.029], [1, 0.006]], bottom: [[0, -0.012], [0.02, -0.024], [0.07, -0.034], [0.25, -0.036], [0.65, -0.027], [1, -0.006]], width: 0.42, wave: 0, rows: 90, sides: 18, gill: 0.075,
      paint: (s, v, p) => { const c = mix(0xf4fafc, 0xa8c8dc, step(v, 0.62, 0.98)); return s > 0.09 && blot(p, 70) > 0.74 ? c.lerp(new THREE.Color(0x5f8fb4), 0.55) : c; },
      tail: { h: 0.012, l: 0.05, fork: -0.3, root: red, edge: pink }, dorsal: [{ from: 0.035, to: 0.99, h: 0.026, kind: 'round', lean: 0.5, root: red, edge: pink }], pectoral: { l: 0.028, root: red, edge: pink, s: 0.085 }, eye: { s: 0.032, v: 0.6, r: 0.0135, iris: 0xf6f0dc },
      extra: (shape, z) => {
        for (let i = 0; i < 6; i++) { const a = z(0.028 + i * 0.006), h = 0.115 - i * 0.012; shape.limb([[0, 0.026, a], [0, 0.03 + h * 0.6, a + 0.004 - i * 0.007], [0, 0.03 + h, a - 0.035 - i * 0.012]], [0.0034, 0.0026, 0.0014], red, 5, 10).ball([0, 0.03 + h, a - 0.035 - i * 0.012], [0.003, 0.006, 0.008], pink, 8); }
        for (const x of [-1, 1]) shape.limb([[x * 0.008, -0.03, z(0.09)], [x * 0.02, -0.085, z(0.13)], [x * 0.022, -0.12, z(0.2)]], [0.003, 0.0022, 0.0014], red, 5, 10).ball([x * 0.022, -0.12, z(0.2)], [0.004, 0.005, 0.011], pink, 8); // 노처럼 끝이 둥근 배지느러미
      } });
    const at = g.attributes.position, move = g.attributes.aMove; // 물결이 머리에서 꼬리로 흘러간다
    for (let i = 0; i < at.count; i++) { const z = at.getZ(i); move.setXYZW(i, 0.012 + 0.05 * step(0.5 - z, 0, 0.8), 0, 0, z * 10); }
    return g;
  },
  hammerhead: () => fish({ skin: 3,
    ...sharkBody, ...sharkFins(0x7f93a0), paint: (s, v) => (gills(s, v) ? 0x4a5a66 : mix(0xf2f4f0, 0x7f97a6, step(v, 0.3, 0.55))),
    extra: (g, z) => { g.ball([0, 0.012, z(0.035)], [0.15, 0.022, 0.05], (p) => mix(0xe8ecea, 0x7f97a6, p.y * 3 + 0.5), 28); for (const x of [-1, 1]) g.eye([x * 0.148, 0.014, z(0.02)], 0.013, 0xe8c040); },
  }),
  blacktip: () => fish({ skin: 3, ...sharkBody, ...sharkFins(0xa89c90, 0x1c1a1a), paint: (s, v) => (gills(s, v) ? 0x6a605a : mix(0xfbf8f0, 0xa89c92, step(v, 0.35, 0.55))), eye: { s: 0.08, v: 0.6, r: 0.012, iris: 0xe8c878 } }),
  whaleShark: () => fish({ skin: 3,
    ...sharkBody, ...sharkFins(0x2a4866, 0x3a5f80), rows: 150, sides: 80, wave: 0.08,
    top: [[0, 0.03], [0.05, 0.065], [0.2, 0.1], [0.4, 0.11], [0.75, 0.06], [1, 0.02]], bottom: [[0, -0.025], [0.05, -0.055], [0.25, -0.09], [0.45, -0.085], [0.75, -0.045], [1, -0.02]], width: 1.15,
    paint: (s, v, p) => {
      if (v < 0.3) return mix(0xe8f6f4, 0x4f98a8, step(v, 0.12, 0.3));
      const a = Math.atan2(p.x, p.y + 0.02) * 6, u = s * 34, odd = Math.floor(u) % 2 ? 0.5 : 0, w = a + odd;
      const d = Math.hypot(u - Math.floor(u) - 0.5, w - Math.floor(w) - 0.5);
      return d < 0.27 ? 0xf2fbff : Math.abs(u - Math.round(u)) < 0.07 ? 0x55809c : 0x1f3c58;
    }, eye: { s: 0.06, v: 0.42, r: 0.008 },
  }),
  whale: () => fish({ skin: 3, // 혹등고래: 흰 배의 주름, 긴 가슴지느러미
    top: [[0, 0.01], [0.08, 0.05], [0.25, 0.1], [0.45, 0.115], [0.75, 0.055], [1, 0.016]], bottom: [[0, -0.02], [0.06, -0.09], [0.22, -0.145], [0.4, -0.13], [0.7, -0.055], [1, -0.016]], width: 0.9, wave: 0.12, rows: 80, sides: 56, gill: 0,
    paint: (s, v, p) => { const jaw = 0.44 - 0.1 * step(s, 0.1, 0.5) - 0.3 * step(s, 0.5, 0.62); return v < jaw ? mix(0xf4f8fa, 0xa9c4d8, Math.sin(p.x * 260) > 0.2 ? 0.75 : 0) : mix(0x2f4f78, 0x1c3355, step(v, 0.5, 0.9)).multiplyScalar(0.85 + 0.3 * blot(p, 20)); },
    tail: { h: 0.2, l: 0.12, fork: 0.5, root: 0x24406a, flat: true }, dorsal: [{ from: 0.64, to: 0.72, h: 0.028, kind: 'shark', root: 0x1f3a60 }], pectoral: { l: 0.27, root: 0x2f4f78, edge: 0xc8dcea, s: 0.27, v: 0.2, drop: 0.45 }, eye: { s: 0.17, v: 0.5, r: 0.009, iris: 0x3a4a5a },
  }),
  dolphin: () => fish({ skin: 3,
    top: [[0, 0], [0.09, 0.014], [0.13, 0.06], [0.28, 0.105], [0.45, 0.11], [0.75, 0.055], [1, 0.018]], bottom: [[0, -0.018], [0.09, -0.034], [0.15, -0.065], [0.35, -0.095], [0.6, -0.07], [1, -0.018]], width: 0.85, wave: 0.2, rows: 56, sides: 26, gill: 0,
    paint: (_, v) => mix(0xf4f8fa, mix(0x7f9fb8, 0x4a6c8c, step(v, 0.6, 0.85)), step(v, 0.25, 0.45)), tail: whaleTail(0x4f7292), dorsal: [{ from: 0.42, to: 0.56, h: 0.11, kind: 'shark', root: 0x4a6c8c }], pectoral: { l: 0.13, root: 0x4f7292, v: 0.22, drop: 0.7 }, eye: { s: 0.17, v: 0.48, r: 0.012, iris: 0x2a3440 },
  }),
  orca: () => fish({ skin: 3,
    top: [[0, 0.01], [0.06, 0.05], [0.22, 0.11], [0.42, 0.125], [0.75, 0.06], [1, 0.02]], bottom: [[0, -0.02], [0.08, -0.06], [0.3, -0.115], [0.55, -0.09], [1, -0.02]], width: 0.92, wave: 0.14, rows: 80, sides: 40, gill: 0,
    paint: (s, v) => (Math.hypot((s - 0.2) / 0.065, (v - 0.64) / 0.09) < 1 || v < 0.24 - 0.1 * step(s, 0.7, 0.8) || (s < 0.16 && v < 0.4) || Math.hypot((s - 0.66) / 0.13, (v - 0.34) / 0.13) < 1 ? 0xf6f8fa : Math.hypot((s - 0.56) / 0.08, (v - 0.95) / 0.16) < 1 ? 0x8a94a4 : 0x141a2a),
    tail: whaleTail(0x141a2a), dorsal: [{ from: 0.38, to: 0.52, h: 0.2, kind: 'shark', root: 0x141a2a }], pectoral: { l: 0.17, root: 0x141a2a, v: 0.25, drop: 0.6 }, eye: { s: 0.14, v: 0.52, r: 0.008, iris: 0x2a3440 },
  }),
};

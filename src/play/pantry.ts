import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { relief } from '../core/surface';
import { Clay, type Hue, TAU, V, bell, lerp, mix, noise, soft } from '../food/clay';
import { foodMaterial } from '../food/material';
import { Kit, place } from '../props/kit';
import { patch } from '../props/patch';
import { FONT } from './plate';
import { PANTRY } from './recipes';

/**
 * 찬장과 양념 트레이에 놓이는 부재료와 양념 47가지. 실제 크기의 비율로 만든다(1 = 약 13cm). 바닥이 y=0이고 앞이 +z다.
 * 재질마다 한 덩이로 합쳐 하나에 그리기 명령이 서너 번이다.
 */
type Stuff = 'solid' | 'gloss' | 'metal' | 'wood' | 'glass' | 'fluid' | 'grain' | 'dust';
type P3 = [number, number, number];
const vertex = (extra: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, ...extra });
/** 유리: 가장자리와 빛이 맺힌 곳만 또렷하다 */
const clear = patch(vertex({ roughness: 0.04, transparent: true, depthWrite: false, opacity: 0.16, envMapIntensity: 1.6 }), 'clear', (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
    { float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
      diffuseColor.a = clamp(opacity + 0.5 * rim + 0.6 * dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.333)), 0.0, 0.94); }
    #include <opaque_fragment>`);
});
/** 병 속의 액체: 빛이 지나 가운데가 환하다 */
const fluid = patch(vertex({ roughness: 0.08, clearcoat: 1 }), 'fluid', (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
    { float mid = abs(dot(normal, normalize(vViewPosition))); outgoingLight = outgoingLight * (0.72 + 0.3 * mid) + diffuseColor.rgb * 0.3 * mid * mid; }
    #include <opaque_fragment>`);
});
const LOOKS: Record<Stuff, THREE.Material> = {
  solid: vertex({ roughness: 0.72 }), gloss: vertex({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }), metal: vertex({ roughness: 0.26, metalness: 0.92 }),
  wood: relief(vertex({ roughness: 0.6 }), 'wood'), glass: clear, fluid, grain: relief(vertex({ roughness: 0.75 }), 'grain'), dust: relief(vertex({ roughness: 0.95 }), 'dust'),
};
const fresh = foodMaterial();

// ── 이름표 한 장에 모두 그려 둔다
const TAGS = ['소금', '후추', '설탕', '고춧가루', '카레가루', '강황', '참깨', '간장', '식초', '식용유', '올리브유', '참기름', '맛술', '화이트와인', '마요네즈', '고추장', '된장', '고추냉이', '밀가루', '빵가루', '쌀', '파스타면', '국수', '김', '우유', '생크림', '콩물', '코코넛밀크', '버터', '두부', '김치'];
/** 바탕, 글씨, 띠의 색 */
const DRESS: Record<string, [string, string, string]> = {
  간장: ['#f3e3bf', '#5a1c10', '#a32a1c'], 식초: ['#f4f1da', '#3f5a22', '#9ab24a'], 식용유: ['#fff3c4', '#a4500c', '#e39a1c'], 올리브유: ['#f1ecd2', '#3f4a18', '#6f7d2c'], 참기름: ['#f0d9a6', '#5a2c0c', '#b5762a'], 맛술: ['#f6f0dc', '#6a4a1c', '#c9a458'],
  화이트와인: ['#f5efdf', '#4a4630', '#b9a15a'], 마요네즈: ['#fff6d6', '#b8261c', '#d83a2a'], 고추장: ['#c02418', '#fff2d8', '#f0c04a'], 된장: ['#8a5524', '#fff2d8', '#e8c27a'], 고추냉이: ['#7fa844', '#ffffff', '#e8f0c0'], 우유: ['#ffffff', '#1f6fb4', '#2f8fd4'], 생크림: ['#fff4e0', '#a8542c', '#e8a868'],
  콩물: ['#f6ecd0', '#6a4c1c', '#c8a860'], 코코넛밀크: ['#e9f4ec', '#1f6a48', '#3f9a6a'], 버터: ['#fbe6a0', '#8a4a0c', '#e0a42c'], 두부: ['#f4f8f2', '#2f6a4a', '#6fae86'], 김: ['#1f4a34', '#f6e8b8', '#c9a94a'], 김치: ['#fff3e4', '#b5301c', '#d8502c'],
};
let tags: THREE.MeshStandardMaterial | null = null;
function tagSheet(): THREE.MeshStandardMaterial {
  if (tags) return tags;
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, S = 256;
  canvas.width = S * 8;
  canvas.height = S * 4;
  TAGS.forEach((name, i) => {
    const [paper, ink, band] = DRESS[name] ?? ['#f7efdd', '#4a3a2a', '#b79a6c'];
    c.save();
    c.translate((i % 8) * S, Math.floor(i / 8) * S);
    c.fillStyle = paper; c.fillRect(0, 0, S, S);
    for (let k = 0; k < 260; k++) { c.fillStyle = `rgba(90,60,30,${0.03 * Math.abs(Math.sin(k * 7.3))})`; c.fillRect((k * 97) % S, (k * 61) % S, 3, 2); }
    c.fillStyle = band; c.fillRect(0, 0, S, 34); c.fillRect(0, S - 34, S, 34);
    c.strokeStyle = band; c.lineWidth = 3; c.strokeRect(14, 48, S - 28, S - 96);
    let size = 92;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink;
    do c.font = `700 ${size}px ${FONT}`; while (c.measureText(name).width > S - 48 && (size -= 4) > 20);
    c.fillText(name, S / 2, S / 2 + 4);
    c.restore();
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return (tags = new THREE.MeshStandardMaterial({ map, roughness: 0.66, side: THREE.DoubleSide }));
}

/** 물건 하나를 재질별로 모은다 */
class Make {
  private kits = new Map<Stuff, Kit>();
  private stickers: THREE.BufferGeometry[] = [];
  readonly clay = new Clay();
  organic = false;
  constructor(private name: string) {}
  kit(s: Stuff): Kit { let k = this.kits.get(s); if (!k) this.kits.set(s, (k = new Kit(900 + this.name.charCodeAt(0)))); return k; }
  lathe(s: Stuff, profile: number[][], color: Parameters<Kit['add']>[1], m?: THREE.Matrix4, sides = 40): this { this.kit(s).add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides), color, m); return this; }
  block(s: Stuff, w: number, h: number, d: number, at: P3, color: THREE.ColorRepresentation, round = 0.04, rot: P3 = [0, 0, 0]): this { this.kit(s).add(new RoundedBoxGeometry(w, h, d, 3, Math.min(round, h / 2.05, w / 2.05, d / 2.05)), color, place(at, rot)); return this; }
  /** 둥근 통에 감은 이름표 */
  wrap(r: number, y0: number, y1: number, arc = 1.9, r1 = r): this { return this.stick(new THREE.CylinderGeometry(r1 + 0.006, r + 0.006, y1 - y0, 24, 1, true, -arc / 2, arc).translate(0, (y0 + y1) / 2, 0)); }
  /** 판판한 이름표 */
  face(w: number, h: number, at: P3, rot: P3 = [0, 0, 0]): this { return this.stick(new THREE.PlaneGeometry(w, h).applyMatrix4(place(at, rot))); }
  private stick(g: THREE.BufferGeometry): this {
    const i = TAGS.indexOf(this.name), uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 8) + 0.01 + 0.98 * uv.getX(k)) / 8, 1 - (Math.floor(i / 8) + 0.99 - 0.98 * uv.getY(k)) / 4);
    this.stickers.push(g);
    return this;
  }
  food(build: (c: Clay) => void): this { this.organic = true; build(this.clay); return this; }
  done(): [THREE.BufferGeometry, THREE.Material][] {
    const out: [THREE.BufferGeometry, THREE.Material][] = [];
    if (this.organic) { const g = this.clay.done(); g.morphAttributes = {}; out.push([g, fresh]); }
    for (const [s, k] of this.kits) out.push([k.mesh(LOOKS[s]).geometry, LOOKS[s]]);
    if (this.stickers.length) out.push([mergeGeometries(this.stickers), tagSheet()]);
    return out;
  }
}

// ── 자주 쓰는 그릇
const GLASS = 0xf4fbfa, BAMBOO = 0xcaa06a;
/** 뚜껑 덮인 유리병과 그 속 */
const canister = (m: Make, r: number, h: number, fill: number, color: number, kind: Stuff, lid: 'wood' | 'metal' = 'wood') => {
  const f = h * fill;
  m.lathe('glass', [[0, 0], [r * 0.94, 0], [r, 0.04], [r, h - 0.08], [r * 0.9, h]], GLASS);
  m.lathe(kind, [[0, 0.03], [r * 0.9, 0.03], [r * 0.95, 0.07], [r * 0.95, f - 0.03], [r * 0.8, f + 0.01], [r * 0.4, f + 0.035], [0, f + 0.03]], color);
  if (lid === 'wood') m.lathe('wood', [[0, h - 0.02], [r * 0.94, h - 0.02], [r * 1.03, h], [r * 1.03, h + 0.12], [r * 0.97, h + 0.15], [0, h + 0.15]], BAMBOO);
  else m.lathe('metal', [[r * 0.97, h - 0.07], [r * 1.02, h - 0.06], [r * 1.02, h + 0.06], [r * 0.95, h + 0.085], [0, h + 0.085]], 0xc9ced2);
};
/** 목이 긴 병 */
const bottle = (m: Make, o: { r: number; h: number; neck: number; color: number; full?: number; glass?: number; cap: number; capStuff?: Stuff; label?: [number, number]; square?: boolean; shoulder?: number }) => {
  const { r, h, neck, full = 0.8 } = o, s = o.shoulder ?? 0.62, sides = o.square ? 4 : 40, turn = o.square ? place([0, 0, 0], [0, Math.PI / 4, 0]) : undefined, R = o.square ? r * 1.3 : r;
  const shape = (k: number) => [[0, 0.01], [R * 0.9 * k, 0.01], [R * k, 0.06], [R * k, h * s], [lerp(R, neck, 0.45) * k, h * (s + 0.09)], [neck * 1.15 * k, h * (s + 0.17)], [neck * k, h * (s + 0.24)], [neck * k, h * 0.97]];
  m.lathe('glass', shape(1), o.glass ?? GLASS, turn, sides);
  const inner = shape(0.93).filter(([, y]) => y < h * full), top = inner[inner.length - 1];
  m.lathe('fluid', [...inner, [top[0], h * full], [0, h * full]], o.color, turn, sides);
  m.lathe(o.capStuff ?? 'gloss', [[neck * 1.02, h * 0.9], [neck * 1.3, h * 0.905], [neck * 1.3, h], [neck * 1.15, h * 1.015], [0, h * 1.015]], o.cap);
  const [a, b] = o.label ?? [0.16, 0.5];
  if (o.square) m.face(R * 1.28, h * (b - a), [0, h * (a + b) / 2, R * 0.707 + 0.012]); else m.wrap(r, h * a, h * b, 2.3);
};
/** 네모난 장 통 */
const tub = (m: Make, body: number, lid: number) => {
  m.block('gloss', 0.98, 0.72, 0.74, [0, 0.36, 0], body, 0.07).block('gloss', 1.04, 0.12, 0.8, [0, 0.76, 0], lid, 0.05).block('gloss', 0.86, 0.03, 0.62, [0, 0.83, 0], lid, 0.015);
  m.face(0.78, 0.5, [0, 0.37, 0.374]);
};
/** 우유갑 */
const carton = (m: Make, w: number, h: number, paper: number, band: number) => {
  m.block('solid', w, h, w, [0, h / 2, 0], paper, 0.025);
  const roof = new THREE.BufferGeometry(), a = w / 2, y = h - 0.01, t = h + w * 0.5;
  roof.setAttribute('position', new THREE.Float32BufferAttribute([-a, y, a, a, y, a, a, t, 0.015, -a, y, a, a, t, 0.015, -a, t, 0.015, a, y, -a, -a, y, -a, -a, t, -0.015, a, y, -a, -a, t, -0.015, a, t, -0.015, -a, y, -a, -a, y, a, -a, t, 0, a, y, a, a, y, -a, a, t, 0], 3));
  roof.computeVertexNormals();
  roof.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(36), 2));
  m.kit('solid').add(roof, paper).box(w, 0.13, 0.035, [0, t + 0.05, 0], band).box(w + 0.004, 0.09, w + 0.004, [0, h - 0.1, 0], band);
  m.face(w * 0.9, w * 0.9, [0, h * 0.45, w / 2 + 0.006]);
};

// ── 채소와 과일
type At = [number, number, number, number?]; // x, z, 도는 각, 크기
const spread = (c: Clay, spots: At[], build: (i: number) => void) => spots.forEach(([x, z, turn, s = 1], i) => c.within(place([x, 0, z], [0, turn, 0], s), () => build(i)));
/** 여러 값을 부드럽게 잇는다. t는 0~1 */
const curve = (t: number, k: number[]) => { const f = Math.min(0.9999, Math.max(0, t)) * (k.length - 1), i = Math.floor(f), at = (n: number) => k[Math.min(k.length - 1, Math.max(0, n))], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], x = f - i; return b + 0.5 * x * (c - a + x * (2 * a - 5 * b + 4 * c - d + x * (3 * (b - c) + d - a))); };
const garlic = (c: Clay) => {
  c.sheet({ nu: 30, nv: 72, wrapV: true, flip: true, kind: 'fiber', mark: 0.35, gloss: 0.4, thin: 0.35,
    at: (u, v) => { const a = v * TAU, y = 1 - u, R = curve(y, [0.1, 0.27, 0.325, 0.32, 0.27, 0.19, 0.11, 0.06, 0.042]), clove = 1 + 0.1 * (Math.abs(Math.cos(a * 4)) ** 0.6 - 0.6) * soft(R, 0.05, 0.28); return V(Math.cos(a) * R * clove, y * 0.6, Math.sin(a) * R * clove); },
    color: (u, v) => mix(mix(0xfdf6e8, 0xe4d2b4, 0.5 * u), 0xb88aa4, 0.32 * bell(Math.sin(v * TAU * 9 + noise(v * 20, u * 3) * 2), 0.35) * soft(u, 0.15, 0.6)) });
  c.limb([[0, 0.56, 0], [0.01, 0.68, 0.01], [0.03, 0.78, 0]], [0.035, 0.03, 0.036], 0xe2d0a8, { kind: 'fiber', rows: 6 });
};
const onion = (c: Clay, i: number) => {
  c.sheet({ nu: 34, nv: 60, wrapV: true, flip: true, kind: 'fiber', mark: 0.5, gloss: 0.72, thin: 0.25, coord: (u, v) => [u * 2, Math.sin(v * TAU) * 0.6, Math.cos(v * TAU) * 0.6],
    at: (u, v) => { const a = v * TAU, b = u * Math.PI, r = Math.sin(b) ** 0.82 * 0.36 * (1 + 0.012 * Math.sin(a * 11)), y = 0.33 + Math.cos(b) * 0.33 + (u < 0.14 ? (0.14 - u) * 0.9 : 0); return V(Math.cos(a) * Math.max(0.018, r * (u < 0.14 ? 0.35 + u * 4.6 : 1)), y, Math.sin(a) * Math.max(0.018, r * (u < 0.14 ? 0.35 + u * 4.6 : 1))); },
    color: (u, v) => mix(mix(0xd98a38, 0xb0601c, 0.5 + 0.5 * Math.sin(v * TAU * 17 + i + 2 * noise(v * 9, u * 2))), u < 0.1 ? 0xc8a26a : 0xf0b468, u < 0.1 ? 0.7 : 0.35 * noise(v * 14 + i, u * 4)) });
  for (let k = 0; k < 7; k++) c.limb([[0, 0.02, 0], [Math.cos(k * 0.9) * 0.05, 0.004, Math.sin(k * 0.9) * 0.05]], [0.006, 0.003], 0xd8c090, { rows: 2, sides: 5 });
};
const ginger = (c: Clay) => {
  const skin = (t: number, a: number): Hue => mix(mix(0xd8b27a, 0xb88a50, noise(t * 7, a * 2)), 0x8f6a3a, 0.5 * bell(Math.sin(t * 34), 0.2));
  const lump = (path: P3[], r: number[]) => c.limb(path, r, skin, { kind: 'skin', mark: 0.7, gloss: 0.35, rows: 18, sides: 16 });
  lump([[-0.42, 0.15, 0.02], [-0.12, 0.17, 0], [0.18, 0.15, 0.03], [0.42, 0.19, -0.04]], [0.12, 0.165, 0.15, 0.1]);
  lump([[-0.1, 0.18, 0], [-0.16, 0.3, -0.04], [-0.24, 0.42, -0.02]], [0.12, 0.11, 0.07]);
  lump([[0.12, 0.15, 0.05], [0.18, 0.13, 0.2], [0.27, 0.13, 0.32]], [0.12, 0.115, 0.08]);
  lump([[0.2, 0.18, -0.02], [0.3, 0.3, -0.05], [0.33, 0.38, -0.05]], [0.1, 0.09, 0.06]);
};
const scallion = (c: Clay, i: number) => {
  const z = (i - 2) * 0.13, y = 0.075 + (i % 2) * 0.1, b = 0.05 * Math.sin(i * 2.1), tone = (t: number): Hue => (t < 0.3 ? mix(0xfcfcf2, 0xe6f0c4, t / 0.3) : mix(0xc4dd88, 0x4c8a2c, soft(t, 0.3, 0.55)));
  c.limb([[-1, y, z], [-0.5, y, z * 0.9], [0, y + 0.02, z * 0.8], [0.3, y + 0.03, z]], (t) => lerp(0.085, 0.068, t) * (t < 0.06 ? 0.8 + t * 3.3 : 1), tone, { rows: 20, sides: 14, gloss: 0.75, thin: 0.5, kind: 'fiber', mark: 0.3 });
  for (let k = 0; k < 3; k++) { const s = (k - 1) * 0.08; c.limb([[0.26, y + 0.03, z], [0.55, y + 0.05 + 0.03 * k, z + s], [0.86, y + 0.04 + 0.05 * (k % 2), z + s * 1.9 + b], [1.12 + 0.07 * k, y - 0.02 + 0.03 * k, z + s * 2.4 + b]], [0.045, 0.05, 0.042, 0.012], (t) => mix(0x6fa63c, 0x3c7a26, t), { rows: 14, sides: 9, flat: 0.55, gloss: 0.7, thin: 0.45, kind: 'fiber', mark: 0.4 }); }
  for (let k = 0; k < 6; k++) c.limb([[-1, y, z], [-1.07, y - 0.02 + 0.02 * Math.sin(k), z + 0.03 * Math.cos(k * 1.1)], [-1.14 - 0.02 * (k % 3), y - 0.05, z + 0.05 * Math.cos(k * 1.1)]], [0.007, 0.005, 0.003], 0xe8dcc0, { rows: 4, sides: 5 });
};
const chili = (c: Clay, i: number) => {
  const red = i !== 3, z = (i - 2) * 0.13, y = 0.07 + (i % 2) * 0.09, bend = 0.1 * Math.sin(i * 1.9);
  c.limb([[-0.46, y + 0.02, z], [-0.15, y, z + bend * 0.4], [0.2, y, z + bend], [0.56, y + 0.03, z + bend * 2.2]], [0.072, 0.08, 0.064, 0.008], (t) => (red ? mix(0xd8200e, 0x9c1208, 0.6 * t + 0.3 * noise(t * 8, i)) : mix(0x5a9a2c, 0x3a7420, t)), { rows: 22, sides: 14, gloss: 0.95, thin: 0.25 });
  c.limb([[-0.5, y + 0.02, z], [-0.46, y + 0.02, z]], [0.05, 0.075], 0x5a8f2c, { rows: 3, sides: 12, gloss: 0.6 });
  c.limb([[-0.5, y + 0.02, z], [-0.62, y + 0.05, z - 0.01], [-0.72, y + 0.1, z]], [0.018, 0.015, 0.02], 0x6f9a38, { rows: 6, sides: 7 });
};
const radish = (c: Clay) => {
  c.limb([[-0.86, 0.3, 0], [-0.55, 0.3, 0], [0.1, 0.3, 0], [0.62, 0.3, 0]], (t, a) => [0.03, 0.17, 0.265, 0.3, 0.3, 0.27][Math.min(4, Math.floor(t * 5))] * (1 - (t * 5) % 1) + [0.03, 0.17, 0.265, 0.3, 0.3, 0.27][Math.min(5, Math.floor(t * 5) + 1)] * ((t * 5) % 1) + 0.004 * Math.sin(a * 5 + t * 30), (t, a) => mix(mix(0xfdfdf6, 0xeef0dc, noise(t * 12, a)), 0xa9cc6a, 0.8 * soft(t, 0.72, 1)), { rows: 32, sides: 30, gloss: 0.72, thin: 0.35, kind: 'fiber', mark: 0.4 });
  for (let k = 0; k < 8; k++) { const a = k * 0.8, y = 0.3 + 0.1 * Math.sin(a), z = 0.1 * Math.cos(a); c.limb([[0.66, y, z], [0.82, y + 0.05 * Math.sin(a), z * 1.5], [0.98 + 0.04 * (k % 3), y + 0.12 * Math.sin(a) + 0.03, z * 2]], [0.035, 0.028, 0.024], (t) => mix(0xd4e4a0, 0x7fae48, t), { rows: 8, sides: 8, flat: 0.6 }); }
};
const potato = (c: Clay, i: number) => c.ball([0, 0.25, 0], [0.4, 0.25, 0.29], (d) => mix(mix(0xdcb478, 0xb98c4e, noise(d.x * 4 + i, d.y * 4 + d.z * 3)), 0x8a6234, 0.6 * soft(noise(d.x * 9 + i * 3, d.z * 9 + d.y * 5), 0.72, 0.86)), { seg: 40, kind: 'skin', mark: 1.1, gloss: 0.3, lump: (d) => 0.07 * (noise(d.x * 1.8 + i * 4, d.z * 1.8 + d.y) - 0.5) - 0.05 * soft(noise(d.x * 6 + i * 7, d.y * 6 + d.z * 6), 0.76, 0.9) });
const tomato = (c: Clay, i: number) => {
  c.sheet({ nu: 28, nv: 56, wrapV: true, flip: true, gloss: 0.96, thin: 0.35,
    at: (u, v) => { const a = v * TAU, b = u * Math.PI, lobes = 1 + 0.03 * Math.cos(a * 5 + i) * Math.sin(b), r = Math.sin(b) ** 0.86 * 0.36 * lobes; return V(Math.cos(a) * r, 0.3 + Math.cos(b) * 0.29 - 0.075 * Math.exp(-((u / 0.12) ** 2)), Math.sin(a) * r); },
    color: (u, v) => mix(mix(0xe02a14, 0xc41c0c, noise(v * 6 + i, u * 4)), 0xe8842c, 0.5 * Math.exp(-((u / 0.16) ** 2))) });
  for (let k = 0; k < 5; k++) { const a = k * 1.257 + i; c.limb([[0, 0.535, 0], [Math.cos(a) * 0.1, 0.57, Math.sin(a) * 0.1], [Math.cos(a) * 0.2, 0.555 + 0.02 * (k % 2), Math.sin(a) * 0.2]], [0.028, 0.03, 0.004], 0x4a8a2c, { rows: 8, sides: 7, flat: 0.35, gloss: 0.4 }); }
  c.limb([[0, 0.53, 0], [0.01, 0.62, 0], [0.04, 0.7, 0.01]], [0.02, 0.018, 0.024], 0x5a8f34, { rows: 5, sides: 8 });
};
const lemon = (c: Clay, i: number) => c.limb([[-0.36, 0.26, 0], [-0.2, 0.26, 0], [0.2, 0.26, 0], [0.38, 0.26, 0]], (t) => 0.262 * Math.max(0.12, Math.sin(Math.PI * lerp(0.06, 0.95, t)) ** 0.62) * (t > 0.9 ? 0.86 : 1), (t, a) => mix(mix(0xffdf38, 0xf2bc14, noise(t * 6 + i, a)), 0xb9c23a, 0.5 * bell(t, 0.07) + 0.4 * bell(t - 1, 0.05)), { rows: 30, sides: 30, kind: 'skin', mark: 0.8, gloss: 0.7, thin: 0.2 });
const shroom = (c: Clay, i: number) => {
  c.limb([[0, 0, 0], [0, 0.14, 0], [0.01, 0.3, 0]], [0.1, 0.075, 0.085], (t, a) => mix(0xf8efdc, 0xe0ccaa, noise(t * 5, a * 3)), { rows: 12, sides: 16, kind: 'fiber', mark: 0.6, gloss: 0.3 });
  c.sheet({ nu: 26, nv: 44, wrapV: true, flip: true, kind: 'skin', mark: 0.5, gloss: 0.42, thin: 0.15,
    at: (u, v) => { const a = v * TAU, k = u * 1.5, b = Math.min(1, k) * 1.62, r = (k <= 1 ? Math.sin(b) : 1 - (k - 1) * 1.7) * 0.31 * (1 + 0.025 * Math.sin(a * 3 + i)); return V(Math.cos(a) * r, 0.28 + (k <= 1 ? Math.cos(b) * 0.21 : -0.012 + (k - 1) * 0.05), Math.sin(a) * r); },
    color: (u, v) => (u > 0.68 ? mix(0xe8d4b0, 0xb89468, 0.5 + 0.5 * Math.sin(v * TAU * 26)) : mix(mix(0x8a5a34, 0x6a4024, noise(v * 9 + i, u * 6)), 0xd8b48a, 0.5 * soft(noise(v * 34 + i, u * 24), 0.7, 0.84))) });
};
/** 잎 하나를 그 자리에서 세운다. lean은 바깥으로 눕는 정도 */
const frond = (c: Clay, turn: number, long: number, wide: number, lean: number, tone: [Hue, Hue], o: { frill?: number; from?: number; curl?: number; seed?: number; fine?: number; shape?: number[]; cup?: number } = {}) => {
  const { frill = 0.12, from = 0.05, curl = 0.5, seed = 0, fine = 1, cup = 0, shape = [0.3, 0.42, 0.6, 0.8, 0.96, 1, 0.9, 0.6, 0.12] } = o;
  c.within(place([0, 0, 0], [0, turn, 0]), () => c.blade({ nu: Math.round(20 * fine), nw: Math.round(10 * fine), up: V(0, 0.25 + 0.6 * Math.sin(lean), 0.7), kind: 'leaf', mark: 0.7, gloss: 0.6, thin: 0.5, thick: (u, w) => 0.004 + 0.02 * bell(w - 0.5, 0.08) * (1 - 0.7 * u),
    at: (u, w) => { // 뿌리에서 lean만큼 눕고, cup이면 끝이 다시 안으로 오므라든다
      const q = w * 2 - 1, W = wide * 0.5 * curve(u, shape), bend = lean + 0.55 * u - cup * u * u * 2, ripple = frill * 0.1 * Math.sin(u * 15 + q * 4 + seed * 2.1) * Math.abs(q) ** 3 * soft(u, 0.15, 0.6);
      return V(Math.sin(q * curl) / Math.max(0.3, curl) * W, Math.cos(bend * 0.8) * long * u + ripple * 0.7 + 0.01, from + Math.sin(bend * 0.8) * long * u - (1 - Math.cos(q * curl)) * W * 1.1 + ripple); },
    coord: (u, w) => [w * 2 - 1, u, seed], color: (u, w) => mix(mix(tone[1], tone[0], soft(u, 0.1, 0.55)), tone[1], 0.75 * bell(w - 0.5, 0.06) * (1 - 0.55 * u)) }));
};
const lettuce = (c: Clay) => {
  for (let k = 0; k < 8; k++) frond(c, k * 0.785, 0.86 + 0.05 * (k % 3), 0.92, 0.42, [0x5a9a28, 0xdcecb0], { frill: 0.75, from: 0.1, curl: 0.9, cup: 0.1, seed: k });
  for (let k = 0; k < 7; k++) frond(c, k * 0.9 + 0.4, 0.96, 0.86, 0.2, [0x7cb638, 0xe8f2c4], { frill: 0.3, from: 0.09, curl: 1.0, cup: 0.32, fine: 1.2, seed: k + 20 });
  for (let k = 0; k < 6; k++) frond(c, k * 1.05 + 0.2, 0.92, 0.66, 0.06, [0xa6d05a, 0xf2f8d4], { frill: 0.12, from: 0.06, curl: 1.1, cup: 0.42, fine: 1.2, seed: k + 40 });
  c.limb([[0, 0, 0], [0, 0.1, 0]], [0.14, 0.13], 0xf0f2d8, { rows: 3, sides: 18 });
};
const basil = (m: Make) => {
  m.lathe('solid', [[0, 0], [0.26, 0], [0.33, 0.42], [0.37, 0.42], [0.375, 0.54], [0.33, 0.54], [0.31, 0.46], [0, 0.46]], (p) => mix(0xc46a42, 0xa85030, noise(p.x * 5, p.y * 6 + p.z * 5)));
  m.lathe('dust', [[0, 0.5], [0.31, 0.47]], 0x4a3322);
  m.food((c) => { for (let s = 0; s < 7; s++) { const a = s * 2.4, d = 0.06 + 0.13 * Math.sqrt(s / 7), top = 0.96 + 0.16 * Math.sin(s * 1.7), x = Math.cos(a) * d, z = Math.sin(a) * d; c.limb([[x, 0.46, z], [x * 1.4, 0.7, z * 1.4], [x * 1.9, top, z * 1.9]], [0.016, 0.014, 0.01], 0x7aa040, { rows: 8, sides: 7 });
    for (let k = 0; k < 7; k++) { const t = 0.35 + 0.65 * (k / 6), turn = k * 1.57 + s; c.within(place([x * (1 + 0.9 * t), lerp(0.5, top, t), z * (1 + 0.9 * t)], [0, 0, 0]), () => frond(c, turn, k === 6 ? 0.16 : 0.27, k === 6 ? 0.12 : 0.21, 0.95 - 0.35 * t, [0x458a22, 0x86bc48], { from: 0.012, frill: 0.05, curl: 0.55, seed: s + k, fine: 0.55, shape: [0.15, 0.62, 0.95, 1, 0.94, 0.8, 0.58, 0.32, 0.04] })); } } });
};

// ── 하나씩
const BUILD: Record<string, (m: Make) => void> = {
  소금: (m) => { m.lathe('glass', [[0, 0], [0.2, 0], [0.23, 0.04], [0.23, 0.2], [0.17, 0.54]], GLASS); m.lathe('dust', [[0, 0.03], [0.2, 0.03], [0.215, 0.2], [0.185, 0.36], [0, 0.38]], 0xffffff); m.lathe('metal', [[0.18, 0.5], [0.19, 0.54], [0.185, 0.64], [0.13, 0.71], [0, 0.73]], 0xd0d5d8); for (let k = 0; k < 7; k++) m.kit('solid').add(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 8), 0x26282a, place([k ? Math.cos(k * 1.05) * 0.07 : 0, 0.722 - (k ? 0.008 : 0), k ? Math.sin(k * 1.05) * 0.07 : 0])); m.wrap(0.222, 0.08, 0.36, 1.7, 0.2); },
  후추: (m) => { // 나무 후추갈이
    m.lathe('wood', [[0, 0], [0.21, 0], [0.225, 0.03], [0.22, 0.14], [0.15, 0.3], [0.14, 0.4], [0.18, 0.54], [0.175, 0.58], [0, 0.58]], 0x8a5530, undefined, 44).lathe('metal', [[0.165, 0.58], [0.165, 0.6]], 0xc8ccd0).lathe('wood', [[0.17, 0.6], [0.19, 0.64], [0.19, 0.76], [0.13, 0.86], [0, 0.88]], 0x8a5530).lathe('metal', [[0.045, 0.87], [0.05, 0.9], [0.03, 0.95], [0, 0.96]], 0xd2d6d8); m.wrap(0.226, 0.025, 0.15, 1.6, 0.226); },
  설탕: (m) => { canister(m, 0.27, 0.5, 0.74, 0xfffdf6, 'grain'); m.wrap(0.27, 0.1, 0.36, 1.5); },
  고춧가루: (m) => { canister(m, 0.27, 0.5, 0.78, 0xb8200c, 'grain'); m.wrap(0.27, 0.1, 0.36, 1.5); },
  카레가루: (m) => { canister(m, 0.27, 0.5, 0.72, 0xc98a1c, 'dust'); m.wrap(0.27, 0.1, 0.36, 1.5); },
  강황: (m) => { canister(m, 0.27, 0.5, 0.66, 0xeea40c, 'dust'); m.wrap(0.27, 0.1, 0.36, 1.5); },
  참깨: (m) => { canister(m, 0.27, 0.5, 0.76, 0xe2c48a, 'grain'); m.wrap(0.27, 0.1, 0.36, 1.5); },
  간장: (m) => bottle(m, { r: 0.25, h: 1.7, neck: 0.085, color: 0x2a0f06, glass: 0x6a3a22, full: 0.74, cap: 0xc4281c, label: [0.16, 0.48] }),
  식초: (m) => bottle(m, { r: 0.23, h: 1.55, neck: 0.075, color: 0xf0dc9a, full: 0.78, cap: 0x5a8a34 }),
  식용유: (m) => { bottle(m, { r: 0.28, h: 1.62, neck: 0.1, color: 0xf6bc26, full: 0.76, cap: 0xe8a21c, shoulder: 0.6 }); for (const y of [0.1, 0.86, 0.92]) m.lathe('glass', [[0.281, y], [0.292, y + 0.02], [0.281, y + 0.04]], 0xfff0b0); },
  올리브유: (m) => bottle(m, { r: 0.23, h: 1.72, neck: 0.075, color: 0x8f941c, glass: 0x9aa84a, full: 0.72, cap: 0x2c3018, square: true, capStuff: 'metal' }),
  참기름: (m) => bottle(m, { r: 0.21, h: 1.42, neck: 0.07, color: 0x7a3a0c, glass: 0xa8622c, full: 0.76, cap: 0xd8a838, capStuff: 'metal' }),
  맛술: (m) => bottle(m, { r: 0.23, h: 1.6, neck: 0.08, color: 0xeed28a, glass: 0xe4eec8, full: 0.8, cap: 0x2f5a8a }),
  화이트와인: (m) => { bottle(m, { r: 0.24, h: 1.95, neck: 0.085, color: 0xc9c65a, glass: 0xa9bc62, full: 0.7, cap: 0xe8dcb0, shoulder: 0.56, label: [0.17, 0.44] }); m.lathe('gloss', [[0.09, 1.42], [0.098, 1.44], [0.1, 1.9], [0, 1.985]], 0xd9c88a); },
  마요네즈: (m) => { m.lathe('gloss', [[0, 0], [0.24, 0], [0.27, 0.05], [0.26, 0.42], [0.22, 0.56], [0.27, 0.72], [0.22, 0.9], [0.1, 0.98], [0, 0.98]], 0xfff0c4).lathe('gloss', [[0.115, 0.95], [0.12, 1.12], [0.07, 1.16], [0.035, 1.28], [0, 1.29]], 0xd42a1c); m.wrap(0.27, 0.08, 0.42, 1.8, 0.262); },
  고추장: (m) => tub(m, 0xb01c10, 0x8c140a), 된장: (m) => tub(m, 0x80501f, 0xe0b45c),
  고추냉이: (m) => { m.block('gloss', 0.34, 0.13, 0.26, [0, 0.065, 0], 0xf4f6ec, 0.05); m.kit('gloss').add(squeezed(0.2, 0.16, 0.92), 0x86b048, place([0, 0.12, 0])).box(0.46, 0.1, 0.022, [0, 1.08, 0], 0x6f9838); m.face(0.3, 0.44, [0, 0.46, 0.128], [-0.17, 0, 0]); },

  밀가루: (m) => { canister(m, 0.44, 1.25, 0.72, 0xfbf5e8, 'dust'); m.wrap(0.44, 0.26, 0.8, 1.3); }, 빵가루: (m) => { canister(m, 0.4, 1.1, 0.74, 0xe0a85c, 'grain'); m.wrap(0.4, 0.22, 0.72, 1.35); }, 쌀: (m) => { canister(m, 0.47, 1.3, 0.78, 0xfbf7ea, 'grain'); m.wrap(0.47, 0.26, 0.82, 1.25); },
  파스타면: (m) => { canister(m, 0.33, 1.78, 0.02, 0xf2d27a, 'dust', 'metal'); strands(m, 0.27, 1.62, 0xf0c45e, 0.013); m.wrap(0.33, 0.5, 0.98, 1.6); }, 국수: (m) => { canister(m, 0.33, 1.6, 0.02, 0xf8efd8, 'dust', 'metal'); strands(m, 0.27, 1.42, 0xfaf0d8, 0.01); m.wrap(0.33, 0.44, 0.92, 1.6); },
  빵: (m) => loaf(m), 또띠아: (m) => tortilla(m),
  김: (m) => { for (let k = 0; k < 9; k++) m.kit('gloss').add(wavy(1.06, 0.8, k), mix(0x16241a, 0x24382a, 0.5 + 0.5 * Math.sin(k * 3)), place([0.012 * Math.sin(k * 2), 0.02 + k * 0.021, 0.012 * Math.cos(k * 3)], [0, 0.03 * Math.sin(k * 4), 0]), 0.1); m.block('solid', 0.36, 0.23, 0.86, [0, 0.112, 0], 0xf3e8cc, 0.02); m.face(0.33, 0.33, [0, 0.231, 0], [-Math.PI / 2, 0, 0]); m.face(0.34, 0.2, [0, 0.112, 0.432]); },
  우유: (m) => carton(m, 0.62, 1.12, 0xfbfdff, 0x2f8fd4), 생크림: (m) => carton(m, 0.5, 0.72, 0xfff6e6, 0xe0924c),
  콩물: (m) => { bottle(m, { r: 0.27, h: 1.38, neck: 0.12, color: 0xf2e4bc, full: 0.82, cap: 0xf0f0ea, shoulder: 0.58 }); m.kit('metal').add(new THREE.TorusGeometry(0.15, 0.012, 8, 28), 0xb9bec2, place([0, 1.23, 0], [Math.PI / 2, 0, 0])).tube([[0.15, 1.22, 0], [0.18, 1.34, 0], [0.1, 1.45, 0], [-0.1, 1.45, 0], [-0.18, 1.34, 0], [-0.15, 1.22, 0]], 0.012, 0xb9bec2, 8); },
  코코넛밀크: (m) => { m.lathe('metal', [[0, 0.02], [0.27, 0.02], [0.29, 0], [0.3, 0.03], [0.28, 0.06], [0.28, 0.8], [0.3, 0.83], [0.29, 0.86], [0.27, 0.84], [0, 0.84]], 0xc6cbce); m.lathe('solid', [[0.283, 0.07], [0.286, 0.08], [0.286, 0.78], [0.283, 0.79]], 0xeef6f0); m.wrap(0.286, 0.1, 0.76, 2.2); m.kit('metal').add(new THREE.TorusGeometry(0.07, 0.012, 8, 20), 0xaeb4b8, place([0, 0.86, 0.06], [Math.PI / 2 - 0.12, 0, 0])); },
  버터: (m) => { m.lathe('gloss', [[0, 0.02], [0.4, 0.02], [0.52, 0.07], [0.54, 0.09], [0.4, 0.05], [0, 0.05]], 0xf4f0e6, place([0, 0, 0], [0, 0, 0], [1.16, 1, 0.8])); m.food((c) => c.ball([0.06, 0.25, 0], [0.42, 0.2, 0.24], (d) => mix(0xffe27c, 0xf6cc50, noise(d.x * 4, d.y * 5)), { ...squared, gloss: 0.7, thin: 0.35, seg: 48 })); m.block('solid', 0.52, 0.41, 0.5, [-0.2, 0.256, 0], 0xf6e3a6, 0.03); m.face(0.42, 0.34, [-0.2, 0.25, 0.256]); m.kit('solid').add(wavy(0.12, 0.44, 3), 0xf6ecc8, place([0.08, 0.46, 0], [0, 0, 0.5])); },
  치즈: (m) => { m.food((c) => cheese(c)); },
  두부: (m) => { m.block('glass', 1, 0.42, 0.72, [0, 0.21, 0], 0xf4fbf8, 0.06); m.food((c) => c.ball([0, 0.22, 0], [0.45, 0.17, 0.31], () => 0xfdf9ec, { ...squared, gloss: 0.6, thin: 0.4, seg: 48, kind: 'fiber', mark: 0.4 })); m.block('gloss', 1.06, 0.025, 0.78, [0, 0.425, 0], 0xf2f8f4, 0.012); m.face(0.7, 0.44, [0, 0.4395, 0], [-Math.PI / 2, 0, 0]); m.face(0.4, 0.3, [0, 0.2, 0.368]); },
  달걀: (m) => { // 종이 판에 담긴 여섯 알
    m.block('solid', 1.3, 0.2, 0.9, [0, 0.1, 0], 0xb9ab94, 0.06); for (let k = 0; k < 6; k++) { const x = (k % 3 - 1) * 0.41, z = (k < 3 ? -1 : 1) * 0.21; m.lathe('solid', [[0.17, 0.12], [0.2, 0.25], [0.21, 0.25], [0.2, 0.17]], 0xa99a82, place([x, 0, z])); m.food((c) => c.within(place([x, 0.34, z]), () => c.sheet({ nu: 26, nv: 30, wrapV: true, flip: true, at: (u, v) => { const a = v * TAU, b = u * Math.PI, y = Math.cos(b), r = Math.sin(b) * 0.168 * (1 - 0.16 * y); return V(Math.cos(a) * r, y * 0.225, Math.sin(a) * r); }, color: () => mix(k % 3 ? 0xe6b88e : 0xf2d2ae, 0xc48a5c, 0.2 * noise(k * 9, 2)), gloss: 0.4, thin: 0.25, kind: 'skin', mark: 0.25 }))); } },
  마늘: (m) => m.food((c) => { spread(c, [[-0.32, 0.02, 0.3], [0.32, -0.08, 1.4, 0.94], [0.04, 0.38, 2.2, 0.86]], () => garlic(c)); }),
  양파: (m) => m.food((c) => spread(c, [[-0.38, -0.06, 0.2], [0.38, -0.12, 1, 0.96], [0.02, 0.44, 2, 0.88]], (i) => onion(c, i))),
  생강: (m) => m.food((c) => spread(c, [[0, 0, 0.15, 1.25]], () => ginger(c))),
  대파: (m) => { m.food((c) => { for (let i = 0; i < 5; i++) scallion(c, i); }); m.lathe('gloss', [[0.33, -0.05], [0.335, 0], [0.33, 0.05]], 0xd8402c, place([-0.36, 0.13, 0], [0, 0, Math.PI / 2], [0.52, 1, 1])); },
  고추: (m) => m.food((c) => { for (let i = 0; i < 5; i++) chili(c, i); }),
  무: (m) => m.food((c) => spread(c, [[-0.05, 0, 0.12]], () => radish(c))),
  감자: (m) => m.food((c) => spread(c, [[-0.4, -0.1, 0.3], [0.42, -0.06, -0.5, 0.94], [0.02, 0.4, 0.1, 0.86]], (i) => potato(c, i))),
  토마토: (m) => m.food((c) => spread(c, [[-0.38, -0.08, 0.2], [0.38, -0.1, 1.2, 0.95], [0.02, 0.44, 2.1, 0.9]], (i) => tomato(c, i))),
  레몬: (m) => m.food((c) => { spread(c, [[-0.34, -0.12, 0.5], [0.34, 0.02, -0.4, 0.95]], (i) => lemon(c, i)); c.within(place([-0.02, 0.27, 0.36], [0, 0, 0]), () => half(c)); }),
  버섯: (m) => m.food((c) => spread(c, [[-0.3, -0.08, 0], [0.3, -0.12, 1, 1.05], [0.02, 0.32, 2, 0.86]], (i) => shroom(c, i))),
  허브: (m) => basil(m), 채소: (m) => m.food((c) => c.within(place([0, 0, 0], [0, 0.3, 0], 0.98), () => lettuce(c))),
  김치: (m) => { m.lathe('glass', [[0, 0], [0.42, 0], [0.46, 0.05], [0.46, 0.62], [0.42, 0.7]], GLASS); m.lathe('gloss', [[0.45, 0.67], [0.47, 0.68], [0.47, 0.8], [0.44, 0.83], [0, 0.83]], 0xc8371f); m.lathe('fluid', [[0, 0.03], [0.4, 0.03], [0.42, 0.08], [0.42, 0.34], [0, 0.34]], 0xb8300f); m.food((c) => { for (let k = 0; k < 26; k++) { const a = k * 2.4, d = 0.2 + 0.05 * (k % 2); c.within(place([Math.cos(a) * d, 0.13 + 0.018 * k, Math.sin(a) * d], [0.2 * Math.sin(k), a, 0.3 * Math.cos(k * 2)]), () => c.blade({ nu: 12, nw: 6, thick: () => 0.012, kind: 'leaf', mark: 0.5, gloss: 0.96, thin: 0.4, at: (u, w) => V((u - 0.5) * 0.26, 0.04 * Math.sin(u * 7 + k) + 0.03 * Math.cos(w * 9), (w - 0.5) * 0.2), coord: (u, w) => [w * 2 - 1, u, k], color: (u, w) => mix(k % 3 ? 0xd43c14 : 0xf0c488, 0xa8240c, noise(u * 6 + k, w * 5)) })); } }); m.wrap(0.46, 0.2, 0.52, 1.1); },
};
/** 네모에 가깝게 부푼 덩어리 */
const squared = { lump: (d: THREE.Vector3) => { const q = (Math.abs(d.x) ** 7 + Math.abs(d.y) ** 7 + Math.abs(d.z) ** 7) ** (-1 / 7); return q - 1; } };
/** 병에 꽂힌 마른 면 */
const strands = (m: Make, r: number, h: number, color: number, thick: number) => { const k = m.kit('gloss'); for (let i = 0; i < 90; i++) { const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / 90), b = a + 0.25 * Math.sin(i * 3); k.rod([Math.cos(a) * d, 0.03, Math.sin(a) * d], [Math.cos(b) * d * 0.96, h * (0.95 + 0.05 * Math.sin(i * 5)), Math.sin(b) * d * 0.96], thick, thick, color, 0.1, 6); } };
/** 아래는 둥글고 위는 납작하게 눌린 튜브 */
const squeezed = (r: number, d: number, h: number) => { const g = new THREE.CylinderGeometry(1, 1, h, 40, 12, true).translate(0, h / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getY(i) / h); p.setX(i, p.getX(i) * lerp(r, r * 1.14, t)); p.setZ(i, p.getZ(i) * lerp(d, 0.01, t ** 1.1)); } g.computeVertexNormals(); return g; };
const wavy = (w: number, d: number, seed: number) => { const g = new THREE.BoxGeometry(w, 0.008, d, 16, 1, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.007 * Math.sin(p.getX(i) * 9 + seed) * Math.cos(p.getZ(i) * 7 + seed * 2)); g.computeVertexNormals(); return g; };
const half = (c: Clay) => c.within(place([0, 0, 0], [1.25, 0.2, 0]), () => {
  c.sheet({ nu: 16, nv: 36, wrapV: true, at: (u, v) => { const a = v * TAU, b = u * Math.PI / 2; return V(Math.cos(a) * Math.sin(b) * 0.255, -Math.cos(b) * 0.27, Math.sin(a) * Math.sin(b) * 0.255); }, color: () => 0xf8cc20, kind: 'skin', mark: 0.8, gloss: 0.7 });
  c.sheet({ nu: 14, nv: 90, wrapV: true, flip: true, at: (u, v) => { const a = v * TAU, r = u * 0.255; return V(Math.cos(a) * r, 0.006 * Math.sin(a * 9) ** 2 * u, Math.sin(a) * r); }, gloss: 1, thin: 0.7, color: (k, v) => { const s = Math.abs((v * 9) % 1 - 0.5) * 2; return k > 0.95 ? 0xf2c21c : k > 0.84 ? 0xfffbe4 : k < 0.1 ? 0xfff8dc : s > 0.86 ? 0xfffbe6 : mix(0xffe65a, 0xf6cc2c, noise(v * 60, k * 7)); } });
});
const cheese = (c: Clay) => {
  const holes: [number, number, number][] = [[-0.12, 0.3, 0.075], [0.22, 0.2, 0.1], [0.3, 0.42, 0.055], [-0.32, 0.14, 0.05], [0.04, 0.12, 0.05]], dent = (x: number, y: number) => holes.reduce((s, [hx, hy, r]) => s + r * 0.75 * soft(1 - Math.hypot(x - hx, y - hy) / r, 0, 0.55), 0);
  const rind = 0xe9a62c, body = (x: number, y: number) => mix(0xffcf4c, 0xd8901c, Math.min(1, dent(x, y) * 14));
  c.within(place([0, 0, 0], [0, -0.35, 0]), () => {
    const X = (u: number) => lerp(-0.55, 0.55, u), Z = (u: number) => lerp(0.02, 0.46, u); // 쐐기: 왼쪽이 뾰족하다
    for (const s of [1, -1]) c.sheet({ nu: 60, nv: 34, flip: s < 0, gloss: 0.6, thin: 0.35, at: (u, v) => { const x = X(u), y = v * 0.56; return V(x, y, s * (Z(u) - dent(s * x * 0.9, y))); }, color: (u, v) => body(s * X(u) * 0.9, v * 0.56) });
    for (const y of [0, 0.56]) c.sheet({ nu: 24, nv: 12, flip: y > 0, gloss: 0.55, thin: 0.3, at: (u, v) => V(X(u), y + (y ? 0.006 * noise(u * 9, v * 6) : 0), lerp(-1, 1, v) * Z(u)), color: () => 0xffd257 });
    c.sheet({ nu: 12, nv: 24, flip: true, gloss: 0.7, at: (u, v) => V(0.55 + 0.045 * Math.cos((v - 0.5) * 2.6), u * 0.56, lerp(-0.46, 0.46, v)), color: () => rind });
  });
};
const loaf = (m: Make) => m.food((c) => {
  // 식빵: 봉긋한 산 두 개와 썰어 놓은 두 장
  const outline = (v: number, k = 1): [number, number] => { const a = v * TAU, x = Math.cos(a), y = Math.sin(a), X = Math.sign(x) * Math.abs(x) ** 0.34 * 0.4, top = y > 0 ? 0.7 + 0.1 * Math.sqrt(Math.max(0, 1 - (x * 0.98) ** 2)) : 0; return [X * k * (y > 0.35 ? 1.06 : 1), lerp(0.36, y > 0 ? top : 0.015, Math.abs(y) ** 0.3) * (y > 0 ? k : 1)]; };
  const slice = (from: number, to: number, turn = 0, lean = 0, at: P3 = [0, 0, 0]) => c.within(place(at, [lean, turn, 0]), () => {
    c.sheet({ nu: 20, nv: 60, wrapV: true, kind: 'bread', mark: 0.4, gloss: 0.4, at: (u, v) => { const [x, y] = outline(v, 1 + 0.02 * Math.sin(u * 16)); return V(x, y, lerp(from, to, u)); }, color: (u, v) => { const y = Math.sin(v * TAU); return mix(mix(0xd9994c, 0x8f4a1a, soft(y, -0.2, 0.9)), 0xe8b878, 0.25 * noise(u * 9, v * 12)); } });
    for (const z of [from, to]) c.sheet({ nu: 14, nv: 60, wrapV: true, flip: z === from, kind: 'bread', mark: 1.3, gloss: 0.1, thin: 0.3, at: (u, v) => { const [x, y] = outline(v); return V(x * u, lerp(0.38, y, u), z); }, color: (u) => (u > 0.93 ? 0xb06a2c : mix(0xfdf3da, 0xf4dfb4, u)) });
  });
  c.within(place([0.1, 0, 0], [0, 0.95, 0]), () => { slice(-0.66, 0.28); slice(0.33, 0.45); slice(0, 0.12, 0, 0.42, [0, 0, 0.55]); });
});
const tortilla = (m: Make) => { m.food((c) => { for (let k = 0; k < 6; k++) c.within(place([0.015 * Math.sin(k * 2), 0.02 + k * 0.036, 0.015 * Math.cos(k * 3)], [0, k, 0]), () => { const y = (a: number, u: number) => 0.012 * Math.sin(a * 3 + k) * u * u; c.sheet({ nu: 26, nv: 54, wrapV: true, flip: true, kind: 'bread', mark: 0.5, gloss: 0.2, thin: 0.4, at: (u, v) => { const a = v * TAU, q = u * 1.12, r = Math.min(1, q) * 0.56 * (1 + 0.012 * Math.sin(a * 5 + k)); return V(Math.cos(a) * r, y(a, Math.min(1, q)) + (q > 1 ? 0.03 * (1 - (q - 1) * 14) : 0.03), Math.sin(a) * r); }, color: (u, v) => { const a = v * TAU, x = Math.cos(a) * u * 7, z = Math.sin(a) * u * 7; return mix(mix(0xf8e6b8, 0xeccf8c, noise(x + k * 3, z)), 0xa8692c, 0.75 * soft(noise(x * 1.5 + k * 5, z * 1.5), 0.7, 0.84)); } }); }); }); m.lathe('gloss', [[0, 0.004], [0.5, 0.004], [0.64, 0.03], [0.66, 0.05], [0.5, 0.022], [0, 0.022]], 0xdfe8e6); };

const cache = new Map<string, { parts: [THREE.BufferGeometry, THREE.Material][]; size: THREE.Vector3 }>();
/** 양념이나 부재료 하나. userData.tall은 높이, userData.wide는 폭이다 */
export function jar(name: string): THREE.Group {
  let made = cache.get(name);
  if (!made) {
    const m = new Make(name), box = new THREE.Box3();
    BUILD[name](m);
    const parts = m.done();
    for (const [g] of parts) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    cache.set(name, (made = { parts, size: box.getSize(new THREE.Vector3()) }));
  }
  const group = new THREE.Group();
  for (const [g, material] of made.parts) {
    const mesh = new THREE.Mesh(g, material), glass = material === clear;
    mesh.castShadow = !glass;
    mesh.receiveShadow = !glass;
    if (glass) mesh.renderOrder = 6;
    group.add(mesh);
  }
  group.name = name;
  Object.assign(group.userData, { tall: made.size.y, wide: made.size.x });
  return group;
}
/** 병이나 통에 든 것은 기울여 붓고, 나머지는 냄비 위에서 조각이 된다 */
export const pours = (name: string): boolean => (PANTRY[name].fall !== 'chunk' || /고추장|된장|고추냉이|마요네즈|파스타면|국수|김치/.test(name)) && name !== '달걀';

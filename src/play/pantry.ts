import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { relief } from '../core/surface';
import { Clay, TAU, V, lerp, mix, noise, soft } from '../food/clay';
import { foodMaterial } from '../food/material';
import { Kit, place } from '../props/kit';
import { patch } from '../props/patch';
import { FONT } from './plate';
import { HARVEST } from './harvest';
import { ROOTS } from './roots';
import { BLOCK, BLOCKS, type Block } from './blocks';
import { BOTTLED, BOTTLES, type Bottled, isTinted } from './bottles';
import { CREAMY, type Creamy, DAIRY } from './dairy';
import { PANTRY } from './recipes';
import { GRIT, type Grit, SPICES } from './spices';
import { STAPLE, STAPLES, type Staple } from './staples';

/**
 * 찬장과 양념 트레이에 놓이는 부재료와 양념 47가지. 실제 크기의 비율로 만든다(1 = 약 13cm). 바닥이 y=0이고 앞이 +z다.
 * 재질마다 한 덩이로 합쳐 하나에 그리기 명령이 서너 번이다.
 */
type Stuff = Grit | Staple | Bottled | Creamy | Block | 'solid' | 'gloss' | 'metal' | 'wood' | 'glass' | 'fluid' | 'grain' | 'dust';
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
  wood: relief(vertex({ roughness: 0.6 }), 'wood'), glass: clear, fluid, ...GRIT, ...STAPLE, ...BOTTLED, ...CREAMY, ...BLOCK, grain: relief(vertex({ roughness: 0.75 }), 'grain'), dust: relief(vertex({ roughness: 0.95 }), 'dust'),
};
const fresh = foodMaterial();

// ── 이름표 한 장에 모두 그려 둔다
const TAGS = ['김', '김치'];
/** 바탕, 글씨, 띠의 색 */
const DRESS: Record<string, [string, string, string]> = {
 
 
  김: ['#1f4a34', '#f6e8b8', '#c9a94a'], 김치: ['#fff3e4', '#b5301c', '#d8502c'],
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
export class Make {
  private kits = new Map<Stuff, Kit>();
  private stickers: THREE.BufferGeometry[] = [];
  private loose: [Stuff, THREE.BufferGeometry][] = [];
  private lids = new Map<Stuff, Kit>();
  readonly clay = new Clay();
  /** 곁에 놓인 것. 부을 때는 함께 기울지 않는다 */
  beside: { at: P3; g: THREE.BufferGeometry; stuff: Stuff } | null = null;
  organic = false;
  constructor(private name: string) {}
  kit(s: Stuff): Kit { let k = this.kits.get(s); if (!k) this.kits.set(s, (k = new Kit(900 + this.name.charCodeAt(0)))); return k; }
  /** 부을 때 여는 뚜껑 */
  lid(s: Stuff): Kit { let k = this.lids.get(s); if (!k) this.lids.set(s, (k = new Kit(700))); return k; }
  caps(): [THREE.BufferGeometry, THREE.Material][] { return [...this.lids].map(([s, k]) => [k.mesh(LOOKS[s]).geometry, LOOKS[s]]); }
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
  /** 이미 다 빚은 모양 (위치, 법선, 색) */
  raw(s: Stuff, g: THREE.BufferGeometry): this { this.loose.push([s, g]); return this; }
  shift(s: Stuff, m: THREE.Matrix4): this { for (const [k, g] of this.loose) if (k === s) g.applyMatrix4(m); return this; }
  aside(at: P3, build: (c: Clay) => void, stuff: Stuff = 'root'): this { const c = new Clay(); build(c); this.beside = { at, g: c.done(), stuff }; this.beside.g.morphAttributes = {}; return this; }
  done(): [THREE.BufferGeometry, THREE.Material][] {
    const out: [THREE.BufferGeometry, THREE.Material][] = [];
    if (this.organic) { const g = this.clay.done(); g.morphAttributes = {}; out.push([g, fresh]); }
    for (const s of new Set(this.loose.map(([k]) => k))) out.push([mergeGeometries(this.loose.filter(([k]) => k === s).map(([, g]) => g)), LOOKS[s]]);
    for (const [s, k] of this.kits) out.push([k.mesh(LOOKS[s]).geometry, LOOKS[s]]);
    if (this.stickers.length) out.push([mergeGeometries(this.stickers), tagSheet()]);
    return out;
  }
}

// ── 자주 쓰는 그릇
const GLASS = 0xf4fbfa;


// ── 하나씩
const BUILD: Record<string, (m: Make) => void> = {
  ...SPICES, ...STAPLES, ...BOTTLES, ...DAIRY, ...BLOCKS, ...ROOTS, ...HARVEST,
  빵: (m) => loaf(m), 또띠아: (m) => tortilla(m),
  김: (m) => { for (let k = 0; k < 9; k++) m.kit('gloss').add(wavy(1.06, 0.8, k), mix(0x16241a, 0x24382a, 0.5 + 0.5 * Math.sin(k * 3)), place([0.012 * Math.sin(k * 2), 0.02 + k * 0.021, 0.012 * Math.cos(k * 3)], [0, 0.03 * Math.sin(k * 4), 0]), 0.1); m.block('solid', 0.36, 0.23, 0.86, [0, 0.112, 0], 0xf3e8cc, 0.02); m.face(0.33, 0.33, [0, 0.231, 0], [-Math.PI / 2, 0, 0]); m.face(0.34, 0.2, [0, 0.112, 0.432]); },
  달걀: (m) => { // 종이 판에 담긴 여섯 알
    m.block('solid', 1.3, 0.2, 0.9, [0, 0.1, 0], 0xb9ab94, 0.06); for (let k = 0; k < 6; k++) { const x = (k % 3 - 1) * 0.41, z = (k < 3 ? -1 : 1) * 0.21; m.lathe('solid', [[0.17, 0.12], [0.2, 0.25], [0.21, 0.25], [0.2, 0.17]], 0xa99a82, place([x, 0, z])); m.food((c) => c.within(place([x, 0.34, z]), () => c.sheet({ nu: 26, nv: 30, wrapV: true, flip: true, at: (u, v) => { const a = v * TAU, b = u * Math.PI, y = Math.cos(b), r = Math.sin(b) * 0.168 * (1 - 0.16 * y); return V(Math.cos(a) * r, y * 0.225, Math.sin(a) * r); }, color: () => mix(k % 3 ? 0xe6b88e : 0xf2d2ae, 0xc48a5c, 0.2 * noise(k * 9, 2)), gloss: 0.4, thin: 0.25, kind: 'skin', mark: 0.25 }))); } },
  김치: (m) => { m.lathe('glass', [[0, 0], [0.42, 0], [0.46, 0.05], [0.46, 0.62], [0.42, 0.7]], GLASS); m.lathe('gloss', [[0.45, 0.67], [0.47, 0.68], [0.47, 0.8], [0.44, 0.83], [0, 0.83]], 0xc8371f); m.lathe('fluid', [[0, 0.03], [0.4, 0.03], [0.42, 0.08], [0.42, 0.34], [0, 0.34]], 0xb8300f); m.food((c) => { for (let k = 0; k < 26; k++) { const a = k * 2.4, d = 0.2 + 0.05 * (k % 2); c.within(place([Math.cos(a) * d, 0.13 + 0.018 * k, Math.sin(a) * d], [0.2 * Math.sin(k), a, 0.3 * Math.cos(k * 2)]), () => c.blade({ nu: 12, nw: 6, thick: () => 0.012, kind: 'leaf', mark: 0.5, gloss: 0.96, thin: 0.4, at: (u, w) => V((u - 0.5) * 0.26, 0.04 * Math.sin(u * 7 + k) + 0.03 * Math.cos(w * 9), (w - 0.5) * 0.2), coord: (u, w) => [w * 2 - 1, u, k], color: (u, w) => mix(k % 3 ? 0xd43c14 : 0xf0c488, 0xa8240c, noise(u * 6 + k, w * 5)) })); } }); m.wrap(0.46, 0.2, 0.52, 1.1); },
};
const wavy = (w: number, d: number, seed: number) => { const g = new THREE.BoxGeometry(w, 0.008, d, 16, 1, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.007 * Math.sin(p.getX(i) * 9 + seed) * Math.cos(p.getZ(i) * 7 + seed * 2)); g.computeVertexNormals(); return g; };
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

/** 열린 그릇의 입술까지의 거리. 부을 때 가운데가 아니라 이 끝에서 쏟아진다 */
const LIP: Record<string, number> = { 설탕: 0.22, 고춧가루: 0.29, 카레가루: 0.29, 강황: 0.26, 밀가루: 0.3, 빵가루: 0.37, 참깨: 0.29, 쌀: 0.37, 생크림: 0.15, 콩물: 0.3, 코코넛밀크: 0.27, 고추장: 0.33, 된장: 0.29, 고추냉이: 0.3 };
/** 멀리서는 낱알의 일부만 그린다. 낱알은 자리가 뒤섞여 있어 앞에서부터 잘라도 고르게 성기다 */
const SPARSE = new Set<THREE.Material>([GRIT.crystal, GRIT.chip, GRIT.powder, STAPLE.flour, STAPLE.crumb, STAPLE.seed, STAPLE.rice]);
const sparse = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const f = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) f.setAttribute(k, g.attributes[k]); f.setDrawRange(0, Math.floor((g.attributes.position.count * 0.42) / 3) * 3); return f; };
/** 가까이 볼 때와 멀리서 볼 때를 바꾼다 */
export const detail = (root: THREE.Object3D, near: boolean): void => root.traverse((o) => { const l = o.userData.lod as [THREE.BufferGeometry, THREE.BufferGeometry] | undefined; if (l) (o as THREE.Mesh).geometry = l[near ? 0 : 1]; });
/** 곡물 찬장은 깊고 넓어 큰 그릇에 담는다 */
const GROWN: Record<string, number> = { 빵가루: 1.28, 쌀: 1.28, 고추장: 1.12, 고추냉이: 1.18 };
const cache = new Map<string, { parts: [THREE.BufferGeometry, THREE.Material][]; caps: [THREE.BufferGeometry, THREE.Material][]; beside: Make['beside']; size: THREE.Vector3; mouth: number }>();
/** 양념이나 부재료 하나. userData.tall은 높이, wide는 폭, lip은 입술까지의 거리, mouth는 뚜껑을 연 주둥이의 높이다 */
export function jar(name: string): THREE.Group {
  let made = cache.get(name);
  if (!made) {
    const m = new Make(name), box = new THREE.Box3();
    BUILD[name](m);
    const parts = m.done();
    for (const [g] of parts) { if (GROWN[name]) g.scale(GROWN[name], GROWN[name], GROWN[name]); g.computeBoundingBox(); box.union(g.boundingBox!); }
    const mouth = box.max.y, caps = m.caps();
    for (const [g] of caps) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    if (m.beside) box.union(m.beside.g.boundingBox!.clone().translate(new THREE.Vector3(...m.beside.at)));
    cache.set(name, (made = { parts, caps, beside: m.beside, size: box.getSize(new THREE.Vector3()), mouth }));
  }
  const group = new THREE.Group();
  for (const [g, material] of made.parts) {
    const mesh = new THREE.Mesh(g, material), glass = material === clear || material === GRIT.jar || isTinted(material);
    const grains = SPARSE.has(material); // 낱알의 그림자는 그릇과 바탕의 그림자에 묻힌다
    if (grains) mesh.userData.lod = [g, sparse(g)];
    mesh.castShadow = !glass && !grains;
    mesh.receiveShadow = !glass;
    mesh.renderOrder = glass ? 6 : material.transparent ? 5 : 0;
    group.add(mesh);
  }
  if (made.caps.length) { const lid = new THREE.Group(); lid.name = 'lid'; for (const [g, material] of made.caps) { const mesh = new THREE.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true; lid.add(mesh); } group.add(lid); }
  if (made.beside) { const mesh = new THREE.Mesh(made.beside.g, LOOKS[made.beside.stuff]); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'beside'; mesh.position.set(...made.beside.at); group.add(mesh); }
  group.name = name;
  Object.assign(group.userData, { tall: made.size.y, wide: made.size.x, lip: LIP[name] ?? 0, mouth: made.mouth });
  return group;
}
/** 병이나 통에 든 것은 기울여 붓고, 나머지(면 다발도)는 냄비 위에서 조각이 된다 */
export const pours = (name: string): boolean => (PANTRY[name].fall !== 'chunk' || /고추장|된장|고추냉이|마요네즈|김치/.test(name)) && name !== '달걀';

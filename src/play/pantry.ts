import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { relief } from '../core/surface';
import { Clay } from '../food/clay';
import { foodMaterial } from '../food/material';
import { Kit, place } from '../props/kit';
import { patch } from '../props/patch';
import { HARVEST } from './harvest';
import { ROOTS } from './roots';
import { BASIC, BASICS, type Basic } from './basics';
import { BLOCK, BLOCKS, type Block } from './blocks';
import { BOTTLED, BOTTLES, type Bottled, isTinted } from './bottles';
import { CREAMY, type Creamy, DAIRY } from './dairy';
import { nameSheet, written } from './names';
import { PANTRY } from './recipes';
import { GRIT, type Grit, SPICES } from './spices';
import { STAPLE, STAPLES, type Staple } from './staples';

/**
 * 찬장과 양념 트레이에 놓이는 부재료와 양념 47가지. 실제 크기의 비율로 만든다(1 = 약 13cm). 바닥이 y=0이고 앞이 +z다.
 * 재질마다 한 덩이로 합쳐 하나에 그리기 명령이 서너 번이다.
 */
type Stuff = Grit | Staple | Bottled | Creamy | Block | Basic | 'solid' | 'gloss' | 'metal' | 'wood' | 'glass' | 'fluid' | 'grain' | 'dust';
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
  wood: relief(vertex({ roughness: 0.6 }), 'wood'), glass: clear, fluid, ...GRIT, ...STAPLE, ...BOTTLED, ...CREAMY, ...BLOCK, ...BASIC, grain: relief(vertex({ roughness: 0.75 }), 'grain'), dust: relief(vertex({ roughness: 0.95 }), 'dust'),
};
const fresh = foodMaterial();

/** 물건 하나를 재질별로 모은다 */
export class Make {
  private kits = new Map<Stuff, Kit>();
  private names: THREE.BufferGeometry[] = [];
  private loose: [Stuff, THREE.BufferGeometry][] = [];
  private lids = new Map<Stuff, Kit>();
  readonly clay = new Clay();
  /** 곁에 놓인 것. 부을 때는 함께 기울지 않는다 */
  beside: { at: P3; g: THREE.BufferGeometry; stuff: Stuff } | null = null;
  organic = false;
  constructor(readonly title: string) {}
  kit(s: Stuff): Kit { let k = this.kits.get(s); if (!k) this.kits.set(s, (k = new Kit(900 + this.title.charCodeAt(0)))); return k; }
  /** 부을 때 여는 뚜껑 */
  lid(s: Stuff): Kit { let k = this.lids.get(s); if (!k) this.lids.set(s, (k = new Kit(700))); return k; }
  caps(): [THREE.BufferGeometry, THREE.Material][] { return [...this.lids].map(([s, k]) => [k.mesh(LOOKS[s]).geometry, LOOKS[s]]); }
  lathe(s: Stuff, profile: number[][], color: Parameters<Kit['add']>[1], m?: THREE.Matrix4, sides = 40): this { this.kit(s).add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides), color, m); return this; }
  block(s: Stuff, w: number, h: number, d: number, at: P3, color: THREE.ColorRepresentation, round = 0.04, rot: P3 = [0, 0, 0]): this { this.kit(s).add(new RoundedBoxGeometry(w, h, d, 3, Math.min(round, h / 2.05, w / 2.05, d / 2.05)), color, place(at, rot)); return this; }
  /** 이름을 적는다 */
  name(at: Parameters<typeof written>[1], nu?: number, nv?: number): this { this.names.push(written(this.title, at, nu, nv)); return this; }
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
    if (this.names.length) out.push([mergeGeometries(this.names), nameSheet()]);
    return out;
  }
}

const BUILD: Record<string, (m: Make) => void> = { ...SPICES, ...STAPLES, ...BOTTLES, ...DAIRY, ...BLOCKS, ...ROOTS, ...HARVEST, ...BASICS };

/** 열린 그릇의 입술까지의 거리. 부을 때 가운데가 아니라 이 끝에서 쏟아진다 */
const LIP: Record<string, number> = { 설탕: 0.22, 고춧가루: 0.29, 카레가루: 0.29, 강황: 0.26, 밀가루: 0.3, 빵가루: 0.37, 참깨: 0.29, 쌀: 0.37, 생크림: 0.15, 콩물: 0.3, 코코넛밀크: 0.27, 고추장: 0.33, 된장: 0.29, 고추냉이: 0.3, 김치: 0.66 };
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
    const mesh = new THREE.Mesh(g, material), label = material === nameSheet(), glass = material === clear || material === GRIT.jar || isTinted(material);
    const grains = SPARSE.has(material); // 낱알의 그림자는 그릇과 바탕의 그림자에 묻힌다
    if (grains) mesh.userData.lod = [g, sparse(g)];
    mesh.castShadow = !glass && !grains && !label;
    mesh.receiveShadow = !glass;
    mesh.renderOrder = label ? 7 : glass ? 6 : material.transparent ? 5 : 0;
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

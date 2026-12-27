import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { stage as display } from '../core/stage';
import { relief, surroundings } from '../core/surface';
import { type Bite, type Dress, bite, isFish, isKept, pieces, scatter, scores, shape, steak, tiles as segments, whole } from '../food/cast';
import { ball, bread } from '../food/bits';
import { type Heap, noodles, rice } from '../food/grain';
import { liquid as makeLiquid } from '../food/liquid';
import { foodClock } from '../food/material';
import { meatOf } from '../food/meat';
import { nigiri } from '../food/nigiri';
import { brothOf, kebab, noodleOf, riceTint, sauceOf } from '../food/broth';
import { type Batch, GARNISH, batch, bitBite, hasBit, rest } from '../food/stand';
import { Kit, place } from '../props/kit';
import type { Menu } from './menus';
import { type Goods, createLarder } from './larder';
import { pours as tips } from './pantry';
import { createReveal } from './reveal';
import { createFlask } from './flask';
import { type PlaceId, SPOT, createRoom } from './room';
import { PANTRY, type Step, type Vessel, seasoning } from './recipes';
import type { Kind } from './techniques';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp } = THREE.MathUtils;
const paint = (extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, ...extra });
/** 모서리를 둥글린 상자 */
const slab = (kit: Kit, w: number, h: number, d: number, at: [number, number, number], color: number, jitter = 0, round = 0.03, rot: [number, number, number] = [0, 0, 0]) => kit.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(round, h / 2.01, d / 2.01)), color, place(at, rot), jitter);
/** 그릇 안쪽 바닥의 높이와 반지름 */
const FLOOR: Record<Vessel, [number, number]> = { board: [0.12, 1.1], bowl: [0.16, 0.74], pan: [0.505, 0.86], pot: [0.72, 0.8], grill: [0.625, 0.92], steamer: [0.915, 0.8], tray: [0.505, 0.86], fryer: [0.72, 0.8] };
/** 국물이 차는 높이와 넓이 */
const BRIM: Partial<Record<Vessel, [number, number]>> = { pot: [1.02, 0.915], fryer: [1.0, 0.915], pan: [0.56, 0.985], bowl: [0.4, 0.9], tray: [0.58, 0.97] };
const HOT = /pan|pot|fryer|steamer|tray|grill/;
/** 도마에서 통째로 놓고 하는 손질 */
const PREP = /^(wash|scale|scrub|fillet|shuck|pound|knead|bones)$/;
/** 조리하는 자리와, 아랫장에서 꺼내는 도구. 볼은 늘 상판에 있다 */
const spotOf = (v: Vessel) => (v === 'board' || v === 'bowl' ? SPOT[v] : SPOT.hob);
const TOOL: Record<Exclude<Vessel, 'bowl'>, ['low' | 'side', string]> = { board: ['low', '도마와 칼'], pan: ['low', '후라이팬'], pot: ['low', '냄비'], steamer: ['low', '찜기'], grill: ['side', '그릴팬'], tray: ['side', '그라탱 그릇'], fryer: ['side', '튀김 냄비'] };
const VESSEL = new Map(Object.entries(TOOL).map(([v, [, name]]) => [name, v as Exclude<Vessel, 'bowl'>]));
export const isTool = (name: string): boolean => VESSEL.has(name);
/** 이 과정들에 필요한 도구의 이름 */
export const toolsOf = (steps: Step[]): string[] => [...new Set(steps.filter((s) => s.on !== 'bowl').map((s) => TOOL[s.on as 'pan'][1]))];
/** 보는 곳: 주방 전체, 열어 본 곳, 조리하는 자리 */
export type Gaze = 'room' | 'work' | PlaceId;

interface Drop { p: THREE.Vector3; v: THREE.Vector3; size: number; color: THREE.Color; stay: boolean; landed: number; spin: number }
/** 자리를 옮겨 다니는 조각. from에서 to로 포물선을 그리며 간다 */
interface Part { pace?: number; mesh: THREE.Object3D; from: Pose; to: Pose; t: number; hop: number; float: number; seed: number }
interface Pose { p: THREE.Vector3; q: THREE.Quaternion; s: number }

/** 3D 주방: 도마, 그릇, 불, 재료와 양념. 진행은 cooking.ts가 정하고 여기서는 모습만 만든다 */
export function createCooktop(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27, 1, 0.5, 70), work = new THREE.Group();
  const sun = new THREE.DirectionalLight(0xffecd2, 2.35), sky = new THREE.HemisphereLight(0xffffff, 0xd8c0a4, 0.52), fire = new THREE.PointLight(0xff5a2a, 0, 5, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3, bottom: -3, near: 1, far: 44 });
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  fire.position.set(0, 0.5, 1.25);
  scene.add(sun, sun.target, sky, work);
  work.add(fire);
  const kitchen = createRoom(scene), larder = createLarder(scene, kitchen);
  scene.background = new THREE.Color(0xe9e0d0);
  scene.environment = surroundings(renderer, 'room');
  scene.environmentIntensity = 0.62;

  // ── 조리대와 그릇
  const wood = relief(paint({ roughness: 0.62 }), 'wood'), stone = paint({ roughness: 0.3 });
  const glazed = relief(new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.16 }), 'glaze');
  const iron = paint({ roughness: 0.4, metalness: 0.55 }), steel = paint({ roughness: 0.2, metalness: 0.95 }), enamel = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  const lathe = (kit: Kit, profile: number[][], color: THREE.ColorRepresentation) => kit.add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 48), color);
  const make = (material: THREE.Material, build: (kit: Kit) => void) => { const kit = new Kit(810), group = new THREE.Group(); build(kit); group.add(kit.mesh(material)); group.visible = false; scene.add(group); return group; };
  const vessels: Record<Vessel, THREE.Group> = {
    board: make(wood, (k) => { slab(k, 3, 0.12, 1.7, [0, 0.06, 0], 0xe9c08a, 0, 0.045); for (const z of [-0.72, 0.72]) k.box(2.66, 0.004, 0.035, [0, 0.12, z], 0xa8743e); for (const x of [-1.33, 1.33]) k.box(0.035, 0.004, 1.47, [x, 0.12, 0], 0xa8743e); }),
    bowl: make(glazed, (k) => lathe(k, [[0, 0.06], [0.46, 0.08], [0.92, 0.42], [1.02, 0.72], [1.07, 0.72], [0.98, 0.36], [0.5, 0], [0, 0]], 0xf2ede2)),
    pan: make(iron, (k) => { lathe(k, [[0, 0.5], [0.94, 0.5], [1.12, 0.78], [1.16, 0.78], [0.98, 0.46], [0, 0.46]], 0x3a4146); k.rod([1.08, 0.72, 0.1], [2.25, 0.92, 0.5], 0.075, 0.09, 0x7a4a30, 0, 14); }),
    pot: make(enamel, (k) => { lathe(k, [[0, 0.5], [0.86, 0.5], [0.92, 0.58], [0.92, 1.24], [0.97, 1.26], [0.98, 1.22], [0.97, 0.52], [0.9, 0.46], [0, 0.46]], 0x2f6478); for (const x of [-1, 1]) k.add(new THREE.TorusGeometry(0.15, 0.045, 8, 18), 0x24505f, place([x * 1.05, 1.02, 0], [Math.PI / 2, 0, 0])); }),
    fryer: make(iron, (k) => { lathe(k, [[0, 0.5], [0.86, 0.5], [0.92, 0.58], [0.92, 1.24], [0.97, 1.26], [0.98, 1.22], [0.97, 0.52], [0.9, 0.46], [0, 0.46]], 0x4a545a); k.rod([0.95, 1.16, 0], [2, 1.3, 0.3], 0.06, 0.07, 0x2b3034, 0, 12); }),
    grill: make(iron, (k) => { // 골이 진 네모난 그릴팬
      slab(k, 2.36, 0.06, 1.96, [0, 0.49, 0], 0x2c3134, 0, 0.03); for (const x of [-1.17, 1.17]) slab(k, 0.08, 0.3, 2, [x, 0.61, 0], 0x33393d, 0, 0.03); for (const z of [-0.97, 0.97]) slab(k, 2.42, 0.3, 0.08, [0, 0.61, z], 0x33393d, 0, 0.03);
      for (let i = 0; i < 13; i++) slab(k, 0.075, 0.1, 1.84, [-0.99 + i * 0.165, 0.565, 0], 0x3a4146, 0, 0.03);
      k.rod([1.18, 0.66, 0.1], [2.35, 0.86, 0.45], 0.08, 0.1, 0x2b3034, 0, 16);
    }),
    steamer: make(wood, (k) => { lathe(k, [[0, 0.46], [0.9, 0.46], [0.9, 0.7], [0, 0.7]], 0x7c878c); lathe(k, [[0, 0.88], [0.94, 0.88], [0.94, 1.16], [1.02, 1.16], [1.02, 0.7], [0, 0.7]], 0xd8ac68); for (const y of [0.78, 1.08]) lathe(k, [[1.03, y], [1.045, y + 0.02], [1.03, y + 0.04]], 0xa87a40); for (let i = 0; i < 13; i++) k.box(0.05, 0.02, 1.8 * Math.cos(((i - 6) / 7) * 1.4), [(i - 6) * 0.14, 0.9, 0], 0xb88a4c); }),
    tray: make(enamel, (k) => lathe(k, [[0, 0.5], [0.94, 0.5], [1.06, 0.84], [1.13, 0.84], [1.02, 0.44], [0, 0.44]], 0xd0603f)),
  };
  vessels.board.position.copy(SPOT.board); vessels.bowl.position.copy(SPOT.bowl);
  for (const v of ['pan', 'pot', 'grill', 'steamer', 'tray', 'fryer'] as const) vessels[v].position.copy(SPOT.hob);
  const soup = makeLiquid(scene.environment);
  work.add(soup.mesh);
  // 병에서 흘러내리는 줄기
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1, 1, 14, 8, true).translate(0, -0.5, 0), new THREE.MeshPhysicalMaterial({ roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.88, envMap: scene.environment, side: THREE.DoubleSide }));
  stream.visible = false;
  work.add(stream);
  const cloudy = document.createElement('canvas'); // 김 한 덩이의 부드러운 그림
  cloudy.width = cloudy.height = 64;
  { const c = cloudy.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
  const steam = Array.from({ length: 12 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cloudy), transparent: true, depthWrite: false, opacity: 0 })); s.renderOrder = 24; work.add(s); return s; });

  // ── 도구
  const tool = (material: THREE.Material, build: (k: Kit) => void) => { const kit = new Kit(820); build(kit); const m = kit.mesh(material); m.visible = false; work.add(m); return m; };
  const knife = tool(steel, (k) => { // 날이 아래(-y), 손잡이가 +z
    const blade = new THREE.Shape([[-0.5, 0], [0.42, 0], [0.42, 0.26], [-0.3, 0.26], [-0.46, 0.14]].map(([x, y]) => new THREE.Vector2(x, y)));
    k.add(new THREE.ExtrudeGeometry(blade, { depth: 0.022, bevelEnabled: false }), 0xdfe8ec, place([0, 0, 0], [0, -Math.PI / 2, 0], 1.25));
    slab(k, 0.09, 0.15, 0.62, [0, 0.24, 0.82], 0x3a2418, 0, 0.04); for (const z of [0.66, 0.84, 1.02]) k.add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 12), 0xf0e8d8, place([0, 0.24, z], [0, 0, Math.PI / 2]));
  });
  const resting = new THREE.Mesh(knife.geometry, steel); // 쉬는 칼은 도마 오른쪽에 눕혀 둔다. 왼쪽은 양념 트레이와 겹친다
  resting.castShadow = resting.receiveShadow = true;
  resting.position.set(SPOT.board.x + 1.99, 0.05, SPOT.board.z - 0.2); resting.rotation.set(0, 0.04, Math.PI / 2);
  scene.add(resting);
  const ladle = tool(stone, (k) => { k.rod([0, 0.06, 0], [0.32, 1.5, 0.12], 0.032, 0.04, 0xb98a56, 0, 10); k.add(new THREE.SphereGeometry(0.17, 20, 10, 0, 6.3, 1.4, 1.75), 0xb98a56, place([0, 0.14, 0])); });

  // 과정마다 쓰는 도구. 끝이 원점에 오고 손잡이는 위쪽 오른편을 향한다
  const LEAN: [number, number, number] = [0.52, 0.95, 0.3], wire = paint({ roughness: 0.3, metalness: 0.8 });
  const helpers: Partial<Record<Kind, THREE.Mesh>> = {
    scale: tool(steel, (k) => { slab(k, 0.34, 0.05, 0.2, [0, 0.03, 0], 0xcfd8dc, 0, 0.02); for (let i = 0; i < 6; i++) k.box(0.02, 0.05, 0.19, [-0.14 + i * 0.056, 0, 0], 0xeef4f6); k.rod([0.05, 0.06, 0.02], [0.62, 0.52, 0.3], 0.036, 0.05, 0x8a5a34, 0, 12); }),
    scrub: tool(stone, (k) => { slab(k, 0.52, 0.11, 0.24, [0, 0.17, 0], 0xc9935a, 0, 0.05); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) k.rod([-0.21 + i * 0.052, 0, -0.08 + j * 0.053], [-0.2 + i * 0.05, 0.13, -0.075 + j * 0.05], 0.013, 0.016, 0xf4ead2, 0, 6); }),
    pound: tool(wood, (k) => { k.add(new THREE.CylinderGeometry(0.21, 0.21, 0.42, 28), 0xd9ab6c, place([0, 0.21, 0])); k.rod([0.12, 0.24, 0.04], [1.15, 0.5, 0.36], 0.05, 0.06, 0xb98a56, 0, 14); }),
    shuck: tool(steel, (k) => { k.add(new THREE.ConeGeometry(0.06, 0.42, 4), 0xdfe8ec, place([0.13, 0.17, 0.06], [0.2, 0.3, Math.PI - 0.72], [1, 1, 0.35])); k.rod([0.25, 0.32, 0.12], [0.62, 0.74, 0.3], 0.06, 0.075, 0x7a4a30, 0, 14); }),
    squeeze: tool(glazed, (k) => { k.add(new THREE.SphereGeometry(0.3, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2), 0xf7cf2e, place([0, 0, 0], [0, 0, 0], [1, 1.12, 1])); k.add(new THREE.CylinderGeometry(0.298, 0.29, 0.03, 30), 0xfdf3c4, place([0, -0.012, 0])); for (let i = 0; i < 8; i++) k.add(new THREE.SphereGeometry(0.075, 10, 6), 0xf6d84a, place([Math.cos(i * 0.785) * 0.155, -0.026, Math.sin(i * 0.785) * 0.155], [0, -i * 0.785, 0], [1.35, 0.2, 0.68])); k.add(new THREE.SphereGeometry(0.05, 12, 8), 0xf0c020, place([0, 0.335, 0])); }),
    sauce: tool(stone, (k) => { for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) k.rod([-0.1 + i * 0.033, 0, -0.03 + j * 0.03], [-0.03 + i * 0.03, 0.2, 0.02 + j * 0.028], 0.014, 0.016, 0xf6ecd6, 0, 6); slab(k, 0.28, 0.12, 0.13, [0.06, 0.25, 0.05], 0xc8ccd0, 0, 0.03); k.rod([0.07, 0.3, 0.05], LEAN, 0.04, 0.05, 0xb5713c, 0, 12); }),
    baste: tool(wire, (k) => { k.add(new THREE.SphereGeometry(0.2, 26, 12, 0, 6.3, 1.65, 1.5), 0xdfe5e8, place([0, 0.2, 0], [0, 0, 0], [1.2, 0.8, 0.85])); k.rod([0.2, 0.18, 0.02], [0.95, 0.82, 0.36], 0.03, 0.045, 0xe4eaec, 0, 12); }),
    torch: tool(iron, (k) => { k.add(new THREE.CylinderGeometry(0.17, 0.17, 0.62, 24), 0xc8452e, place([0.72, 0.98, 0.32], [0.18, 0, -0.45], 0.86)); k.rod([0.5, 0.74, 0.2], [0.24, 0.42, 0.09], 0.055, 0.075, 0x59636a, 0, 14); k.rod([0.24, 0.42, 0.09], [0.15, 0.31, 0.055], 0.085, 0.09, 0xb8c0c4, 0, 16); }),
    bones: tool(steel, (k) => { for (const e of [-1, 1]) { k.rod([0, 0, 0], [0.16 + e * 0.035, 0.36, 0.08], 0.012, 0.022, 0xe8eef0, 0, 8); k.rod([0.16 + e * 0.035, 0.36, 0.08], [0.36, 0.72, 0.18], 0.022, 0.022, 0xe8eef0, 0, 8); } }),
    drain: tool(wire, (k) => { for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(0.2 + i * 0.14, 0.014, 6, 44), 0xc6d0d4, place([0, 0.02 * i * i * 0.35, 0], [Math.PI / 2, 0, 0])); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.rod([0, 0, 0], [Math.cos(a) * 0.9, 0.17, Math.sin(a) * 0.9], 0.01, 0.01, 0xc6d0d4, 0, 6); } k.rod([0.88, 0.17, 0.1], [2, 0.5, 0.36], 0.04, 0.05, 0x7a4a30, 0, 12); }),
  };
  const flame = new THREE.Group(); // 토치의 불꽃: 바깥은 푸르고 속은 희다
  for (const [r, h, color, o] of [[0.085, 0.42, 0x2f7df0, 0.62], [0.048, 0.24, 0xc9ecff, 0.95]] as const) flame.add(new THREE.Mesh(new THREE.ConeGeometry(r, h, 16, 1, true).translate(0, -h / 2, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })));
  flame.position.set(0.15, 0.31, 0.055); flame.rotation.set(0.17, 0, -0.45);
  helpers.torch!.add(flame);
  // 뽑을 가시와 걷어 낼 거품
  const pinShape = new THREE.CylinderGeometry(0.006, 0.013, 0.3, 8).translate(0, 0.09, 0), pinPaint = new THREE.MeshStandardMaterial({ color: 0xfffdf2, roughness: 0.35 });
  const foamShape = (() => { const k = new Kit(77); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 0.034 * Math.sqrt(i); k.add(new THREE.SphereGeometry(0.075 - 0.0021 * i + 0.012 * Math.sin(i * 3.7), 14, 8), new THREE.Color(0xf3e6c8).lerp(new THREE.Color(0xe2cda0), (i * 0.37) % 1), place([Math.cos(a) * d * 1.35, 0.004 + 0.012 * Math.sin(i * 1.9), Math.sin(a) * d], [0, 0, 0], [1.1, 0.34, 1])); } return k.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.6, transparent: true, opacity: 0.93 })); })();

  // ── 가루와 튀는 물, 반짝임
  const MAX = 420, drops: Drop[] = [], grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.4 }), MAX);
  grains.frustumCulled = false;
  grains.castShadow = true;
  grains.setColorAt(0, new THREE.Color());
  work.add(grains);
  const spill = (d: Drop) => { if (drops.length >= MAX) { const i = drops.findIndex((o) => !o.stay || o.landed); drops.splice(Math.max(0, i), 1); } drops.push(d); };

  // ── 재료. main은 주재료, side는 부재료
  const food = new THREE.Group(), extras = new THREE.Group(), shapes = new THREE.Group(), bed = new THREE.Group();
  const reveal = createReveal(work), flask = createFlask(); // 해마주의 술병
  scene.add(flask.group);
  work.add(food, extras, shapes, bed);
  let menu: Menu, on: Vessel = 'board', main: Batch = batch(), side: Batch = batch(), doughs: Batch = batch();
  let parts: Part[] = [], garnish: (Part & { name: string; melt: boolean })[] = [], spots: { x: number; z: number; r: number }[] = [], heaps: { heap: Heap; t: number }[] = [], temporary: THREE.BufferGeometry[] = [];
  let stage: 'whole' | 'tiles' | 'loose' = 'whole', heat = 0, cooked = 0, cookAt = 0, brown = 0, turn = 0, spin = 0, flip = 0, chop = 9, chopAt = 0, shake = 0, time = 0, cuts = 0, total = 0, scoring = false, served = 0, gone = false, fresh = true, red = false;
  let pouring: { it: Goods; name: string; t: number; from: THREE.Vector3 }[] = [], creamy = 0, coat = 0, oil = 0, oily = 0, soak = 0, tint = new THREE.Color(), names: string[] = [];
  const zero = new THREE.Quaternion();
  // 과정마다의 움직임. grown 이 과정을 마친 만큼 0~1, rubbing 문지르는 자리, squash 눌린 정도, press 힘을 준 정도, blow 마지막으로 친 뒤 흐른 시간
  let craft: Kind = 'tools', grown = 0, rubbing = 0, squash = 0, pressing = 0, blow = 9, struck = 0, lift = 0, drained = false, filleted = false, sheen = 0, ridge = 0, burning = 0;
  let brewed = 0, aside = 0, filled = 0; // 볼에 술이 찬 만큼, 볼이 비켜난 만큼, 술병에 담은 만큼
  let marks: { mesh: THREE.Object3D | null; at: THREE.Vector3; gone: number }[] = [];
  const tip = V(), goal = V(), base = V(), spins = new Map<THREE.Object3D, number>();
  const sprinkle = (n: number, at: THREE.Vector3, wide: number, up: number, size: number, color: number) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = Math.random() * wide; spill({ p: V(at.x + Math.cos(a) * d, at.y, at.z + Math.sin(a) * d), v: V(Math.cos(a) * up * 0.5, up * (0.5 + Math.random() * 0.7), Math.sin(a) * up * 0.5), size: size * (0.7 + Math.random() * 0.6), color: new THREE.Color(color).multiplyScalar(0.88 + Math.random() * 0.14), stay: false, landed: 0, spin: Math.random() * 6 }); } };

  const drop = (list: Part[], g: THREE.Group) => { for (const o of list) g.remove(o.mesh); };
  /** 조각들을 새로 놓는다 */
  const lay = (list: Bite[], pose: (i: number, b: Bite) => Pose, hop = 0) => {
    drop(parts, food);
    for (const g of temporary) if (!isKept(g)) g.dispose();
    temporary = [];
    main.meshes.length = 0;
    parts = list.map((b, i) => { const mesh = main.add(b.geo, b.glass), to = pose(i, b), from = { p: to.p.clone().add(V(0, hop ? 0.9 : 0.25, 0)), q: to.q.clone(), s: to.s }; food.add(mesh); return { mesh, from, to, t: -i * 0.03, hop, float: 0, seed: i }; });
    main.cook(cooked);
  };
  /** 도마나 그릇 하나에 모두 놓는 자리 */
  const spread = (list: Bite[], v: Vessel) => {
    const [floor, room] = FLOOR[v], wet = level(v), shrink = v === 'board' ? 1 : v === 'grill' ? 1 : 0.9;
    const single = list.length === 1, row = !single && list.every((b) => b.long && !b.roll) && list.length <= 3;
    const fit = single ? Math.min(1, (room * 1.02) / (list[0].r * (list[0].long ? 1.32 : 1.02))) : shrink * Math.min(room / (list[0].r * 1.6), clamp(Math.sqrt((room * room * (v === 'board' ? 0.6 : 0.62)) / list.reduce((a, b) => a + b.r * b.r, 0)), 0.75, 1.55));
    const at = scatter(list.map((b) => ({ r: b.r * fit * (b.long ? 0.82 : 0.95) })), room, list.length + menu.name.length, [], v === 'board' || v === 'grill' ? 1.18 : 1);
    spots = [];
    return (i: number, b: Bite): Pose => {
      const s = b.s * fit * (single && v === 'board' ? 1.18 : 1), o = single ? { x: 0, z: 0, turn: v === 'board' ? 0.06 : 0.3, tier: 0 } : row ? { x: 0.05 * (i - 1), z: (i - (list.length - 1) / 2) * room * 0.52, turn: 0.22 - 0.12 * i, tier: 0 } : at[i];
      const r = rest({ ...b, s }, o.turn, single || row ? 0 : 0.16 * Math.sin(i * 2.7)), sunk = wet > 0 ? Math.max(floor, wet - r.h * (0.52 + 0.16 * Math.sin(i * 1.9))) : floor + o.tier * 0.09 + (v === 'bowl' ? 0.1 + 0.2 * Math.hypot(o.x, o.z) : 0);
      spots.push({ x: o.x, z: o.z, r: b.r * fit * (b.long ? 0.55 : 0.8) });
      return { p: V(o.x, sunk + r.lift + bedTop(o.x, o.z), o.z), q: r.q, s };
    };
  };
  const bedTop = (x: number, z: number) => (heaps.length && bed.visible ? 0.1 * Math.sqrt(Math.max(0, 1 - x * x - z * z)) + (on === 'bowl' ? 0.16 : 0.05) : 0);
  /** 이 그릇에 차 있는 국물의 높이. 없으면 0 */
  const level = (v: Vessel): number => (v === 'pot' ? BRIM.pot![0] : v === 'fryer' ? 0.62 + 0.38 * Math.min(1, oil) : 0);
  /** 손질을 마친 뒤 담기는 모습 */
  const dressOf = (): Bite[] => {
    const { style, name, main: s } = menu, is = (re: RegExp) => re.test(name), more = menu.needs.slice(1).flatMap(({ s: o }) => (['clam', 'mussel'].includes(o.id) ? whole(o).slice(0, 4) : pieces(o, 'soup').slice(0, 3)));
    if (is(/볶음$/)) { const list = pieces(s, 'topping'); return list.concat(list); }
    if (is(/갈치 구이/)) return pieces(s, 'soup').slice(0, 6);
    if (style === 'whole' || is(/게장|해마주/)) return whole(s);
    if (style === 'steak' && !is(/훈제/)) return steak(s);
    if (style === 'fried') return isFish(s) || s.id === 'manta' ? (isFish(s) && s.size <= 1.9 ? whole(s).map((b) => ({ ...b, s: b.s * 0.86, r: b.r * 0.86 })) : whole(s)) : pieces(s, 'batter').concat(more);
    if (style === 'bun') return is(/훈제/) ? pieces(s, 'slices').slice(0, 5) : is(/토스트/) ? whole(s) : pieces(s, is(/타코/) ? 'chunks' : 'patty');
    if (style === 'balls') return pieces(s, s.id === 'octopus' ? 'batter' : 'chunks');
    if (style === 'feast') return pieces(s, 'chunks').slice(0, 6);
    if (style === 'raw') return stage === 'whole' && cooked < 0.1 && /숙회|수육|갈리시아|타다키/.test(name) ? whole(s) : pieces(s, 'slices', is(/타다키/));
    const how: Dress = style === 'soup' ? 'soup' : style === 'skewer' || style === 'salad' ? 'chunks' : 'topping';
    return pieces(s, how).concat(style === 'soup' || style === 'rice' ? more : []);
  };
  const toWhole = (v: Vessel) => { stage = 'whole'; const list = menu.style === 'raw' || craft === 'soak' || (v === 'board' && cooked < 0.1) ? whole(menu.main) : dressOf(); lay(list, spread(list, v), v === 'board' ? 0 : 1); };
  const toLoose = (v: Vessel) => {
    stage = 'loose';
    const list = dressOf(), pose = spread(list, v);
    lay(list, craft === 'pound' ? (i, b) => { const o = pose(i, b); o.s *= 0.68; o.p.x *= 0.8; o.p.z *= 0.74; return o; } : pose, 1); // 두드려 펴면 넓어지므로 도마를 넘지 않게 작게 놓는다
  };
  /** 썰 수 있게 토막으로 바꾼다. 처음에는 붙어 있다 */
  const toTiles = (kind: 'slice' | 'even', n: number) => {
    stage = 'tiles';
    const { geos, s } = segments(menu, kind, n, cooked > 0.3), base = new THREE.Box3();
    for (const g of geos) { g.computeBoundingBox(); base.union(g.boundingBox!); }
    const list = geos.map((geo) => ({ geo, s, r: 0.2, h: 0.2, roll: 0 }));
    lay(list, () => ({ p: V(-(base.max.x + base.min.x) / 2 * s, FLOOR.board[0] - base.min.y * s, -(base.max.z + base.min.z) / 2 * s), q: zero.clone(), s }));
    temporary = geos;
    parts.forEach((o) => { o.t = 0; o.mesh.userData.home = o.to.p.clone(); });
  };

  /** 부재료 조각을 병 자리에서 떨어뜨린다 */
  const toss = (name: string) => {
    const g = GARNISH[name], [floor, room] = FLOOR[on], wet = on === 'fryer' ? 0 : level(on) || (on === 'pan' && creamy ? BRIM.pan![0] : 0), list = Array.from({ length: g.n }, (_, i) => bitBite(name, i));
    const free = g.top && !wet ? [] : [...spots, ...garnish.map((o) => ({ x: o.to.p.x, z: o.to.p.z, r: 0.07 }))], at = scatter(list, g.top && !wet && spots.length === 1 ? room * 0.45 : room * 0.95, name.charCodeAt(0) + g.n, free, on === 'board' || on === 'grill' ? 1.2 : 1);
    list.forEach((b, i) => {
      const mesh = side.add(b.geo), o = at[i], r = rest(b, o.turn, 0.14 * Math.sin(i * 2.2)), under = wet ? wet - b.h * 0.4 : Math.max(floor + (on === 'bowl' ? 0.1 + 0.24 * Math.hypot(o.x, o.z) : 0) + bedTop(o.x, o.z), over(o.x, o.z)) + 0.012 * i;
      extras.add(mesh);
      garnish.push({ mesh, name, melt: !!g.melt, from: { p: V(0.1 * Math.sin(i), 1.5, 0.1), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(i, i * 2, 1)), s: b.s * 0.7 }, to: { p: V(o.x, under + r.lift, o.z), q: r.q, s: b.s }, t: -0.62 - i * 0.075, hop: 0.12, float: 0, seed: i + name.length * 3 });
      mesh.visible = false;
    });
  };
  const ray = new THREE.Raycaster();
  /** 그 자리에 놓인 재료의 윗면 높이 */
  const over = (x: number, z: number): number => {
    let y = 0;
    food.updateWorldMatrix(true, false);
    for (const o of parts) { const d = Math.hypot(o.to.p.x - x, o.to.p.z - z); if (d > 1) continue; o.mesh.position.copy(o.to.p); o.mesh.quaternion.copy(o.to.q); o.mesh.scale.setScalar(o.to.s); o.mesh.updateMatrixWorld(true); ray.set(V(x, 3, z).add(food.position).add(work.position), V(0, -1, 0)); const b = new THREE.Box3().copy((o.mesh as THREE.Mesh).geometry.boundingBox!).applyMatrix4(o.mesh.matrixWorld); if (ray.ray.origin.x < b.min.x || ray.ray.origin.x > b.max.x || ray.ray.origin.z < b.min.z || ray.ray.origin.z > b.max.z) continue; const hit = ray.intersectObject(o.mesh, false)[0]; if (hit) y = Math.max(y, hit.point.y - work.position.y); }
    return y;
  };
  /** 그릇에 깔리는 밥과 면 */
  const spreadBed = (name: string) => {
    const [a, b, r] = noodleOf(name), wide = BRIM[on]?.[1] ?? 0.9, heap = name === '쌀' ? rice(950, (x, z) => 0.13 * Math.sqrt(Math.max(0, 1 - x * x - z * z)) + 0.02 * Math.sin(x * 7) * Math.cos(z * 6), { radius: wide * 0.97, size: 0.06, tint: riceTint(menu.name) }) : noodles(54, { color: a, done: b, r, radius: wide * 0.88, high: 0.22, seed: 4 });
    // 초밥의 밥은 지어서 가져온다
    heap.cook(menu.style === 'sushi' || on === 'bowl' || on === 'board' ? 1 : 0);
    heap.mesh.userData.k = -1;
    bed.add(heap.mesh);
    bed.visible = true;
    heaps.push({ heap, t: 0 });
    // 이미 들어 있던 재료는 밥 위로 올라온다
    for (const o of parts) { o.from = { p: o.mesh.position.clone(), q: o.mesh.quaternion.clone(), s: o.to.s }; o.to.p.y += on === 'pot' ? 0.04 : bedTop(o.to.p.x, o.to.p.z); o.t = 0; o.hop = 0.1; }
  };

  /** 도마 위에 하나씩 만드는 것: 초밥, 빵과 속, 꼬치, 동그란 반죽 */
  const form = (i: number): { mesh: THREE.Object3D; at: THREE.Vector3; turn: number } => {
    const { style, main: s, name } = menu, group = new THREE.Group(), put = (b: Bite, y: number, turn = 0, x = 0, z = 0, to: Batch = main, tilt = 0) => { const m = to.add(b.geo, b.glass), r = rest(b, turn, tilt); m.quaternion.copy(r.q); m.scale.setScalar(b.s); m.position.set(x, y + r.lift, z); group.add(m); return m; };
    const out = (x = 0, y = 0, z = 0, turn = 0) => ({ mesh: group, at: V(x, y, z), turn });
    if (style === 'sushi') { const g = nigiri(meatOf(s.id), i); g.scale.setScalar(1.3); group.add(g); return out(-0.84 + i * 0.56, 0, 0, Math.PI / 2 - 0.2); }
    if (style === 'skewer') { const k = kebab(s, names.includes('토마토') || names.includes('양파'), i, main, side); temporary.push(k.userData.geo); group.add(k); return out(-0.72 + i * 0.48, 0, 0, 0.12); }
    if (style === 'balls') { put(bite(shape(`raw${i % 3}`, () => ball(false, i % 3)), 1.05), 0, i, 0, 0, main); return out(-0.55 + (i % 3) * 0.55, 0, i < 3 ? -0.3 : 0.3); }
    if (style === 'feast') { const o = menu.needs[i + 1]?.s; if (o) (/obster$/.test(o.id) ? pieces(o, 'grill') : ['tuna'].includes(o.id) ? steak(o).map((b) => ({ ...b, s: 0.7 })) : whole(o).slice(0, 2)).forEach((b, k) => put({ ...b, s: b.s * 0.8 }, 0, i + k * 1.4, k * 0.4 - 0.1, k * 0.22)); else { const b = bitBite('채소', i); for (let k = 0; k < 3; k++) put({ ...b, s: 1.3 }, 0, k * 2, 0.12 * k, 0.1 * k, side); put(bitBite('레몬', 0), 0.05, 0.3, 0.1, 0.05, side); } return out(Math.cos(i * 1.57 + 0.8) * 0.72, 0, Math.sin(i * 1.57 + 0.8) * 0.36); }
    // 빵: 아래, 채소, 속, 위
    const kind = /베이글/.test(name) ? 'bagel' : /토스트/.test(name) ? 'toast' : /롤/.test(name) ? 'roll' : /타코/.test(name) ? 'taco' : 'burger', loafs = (part: Parameters<typeof bread>[0], k = 1.1, turn = 0.4) => put(bite(shape(`bread${part}`, () => bread(part)), k), 0, turn, 0, 0, doughs), open = kind !== 'bagel' && kind !== 'burger', y = kind === 'burger' ? [0, 0.17, 0.2, 0.5][i] : kind === 'bagel' ? [0, 0.13, 0.2, 0.36][i] : kind === 'roll' ? [0, 0.32, 0.4, 0.5][i] : kind === 'toast' ? [0, 0.16, 0.2, 0.32][i] : [0, 0.3, 0.32, 0.46][i];
    if (i === 0) loafs(kind === 'bagel' ? 'bagelBottom' : kind === 'burger' ? 'bottom' : kind, open ? 1.3 : 1.1, open ? 0.15 : 0.4);
    if (i === 1) for (let k = 0; k < (open ? 4 : 7); k++) put({ ...bitBite('채소', k), s: open ? 0.95 : 1.35 }, 0, -k * 0.9, open ? -0.45 + k * 0.3 : Math.cos(k * 0.9) * 0.48, open ? 0.02 * (k % 2) : Math.sin(k * 0.9) * 0.48, side, 0.06);
    if (i === 2) { const list = dressOf(); if (open) list.slice(0, 5).forEach((b, k, all) => put({ ...b, s: Math.min(b.s, b.long ? 0.85 : b.s * 0.95) }, 0.02 * (k % 2), kind === 'toast' ? 1.2 + 0.1 * k : k * 1.3, -0.42 + (0.84 * k) / Math.max(1, all.length - 1), 0.03 * (k % 2))); else list.forEach((b, k) => put({ ...b, s: kind === 'burger' ? 1.95 : b.s }, 0.02 * k, 0.6 + k, kind === 'burger' ? 0 : Math.cos(k) * 0.28, kind === 'burger' ? 0 : Math.sin(k) * 0.28)); }
    if (i === 3) { if (open) { put({ ...bitBite('허브', 0), s: 1.4 }, 0, 0.6, 0.1, 0, side); put({ ...bitBite('토마토', 0), s: 0.8 }, 0, 1, -0.3, 0.02, side); put({ ...bitBite('레몬', 1), s: 0.8 }, 0, 0.4, 0.42, 0.04, side, 0.4); } else loafs(kind === 'bagel' ? 'bagelTop' : 'top', 1.1, 0.8); }
    return out(0, y, 0);
  };

  const wipe = () => {
    drop(parts, food); drop(garnish, extras);
    food.clear(); extras.clear(); shapes.clear();
    for (const { heap } of heaps) heap.mesh.traverse((o) => { if (o instanceof THREE.Mesh) { if (!(o instanceof THREE.InstancedMesh)) o.geometry.dispose(); else o.dispose(); (o.material as THREE.Material).dispose(); } });
    bed.clear();
    for (const g of temporary) if (!isKept(g)) g.dispose();
    reveal.clear();
    flask.hide();
    brewed = aside = filled = 0;
    gone = false;
    for (const b of [main, side, doughs]) b.dispose();
    main = batch(); side = batch(); doughs = batch();
    parts = []; garnish = []; heaps = []; temporary = []; spots = [];
    served = 0;
    pouring = [];
    for (const o of marks) o.mesh?.removeFromParent();
    marks = [];
    spins.clear();
    stream.visible = false;
    drops.length = 0;
  };
  const move = (o: Part, dt: number, speed = 2.6): number => {
    o.t = Math.min(1, o.t + dt * (o.pace ?? speed));
    const k = clamp(o.t, 0, 1), e = k * k * (3 - 2 * k);
    o.mesh.visible = o.t >= 0;
    o.mesh.position.lerpVectors(o.from.p, o.to.p, e).y += Math.sin(k * Math.PI) * o.hop * 0.5;
    o.mesh.quaternion.slerpQuaternions(o.from.q, o.to.q, e);
    o.mesh.scale.setScalar(lerp(o.from.s, o.to.s, e));
    return k;
  };

  // ── 아랫장의 도구. 늘 모두 들어 있다
  for (const [v, [cabinet, name]] of Object.entries(TOOL) as [Exclude<Vessel, 'bowl'>, ['low' | 'side', string]][]) {
    const body = new THREE.Group(), copy = vessels[v].clone();
    copy.traverse((o) => { o.visible = true; });
    body.add(copy);
    if (v === 'board') { // 세워 둔 도마에 칼을 기대어 놓는다
      copy.position.set(0, 0.9, 0); copy.rotation.x = Math.PI / 2 - 0.16;
      const blade = new THREE.Mesh(knife.geometry, steel); blade.castShadow = true; blade.position.set(-0.25, 0.62, 0.32); blade.rotation.set(-0.16, Math.PI / 2, 0, 'YXZ'); body.add(blade);
    } else copy.position.set(0, -0.46, 0);
    larder.stock(cabinet, v, name, body, v === 'pan' || v === 'grill' ? 1.12 : v === 'board' ? 0 : 0.24, v === 'fryer' ? -1.1 : 0);
  }
  /** 꺼내 두었지만 아직 넣지 않은 재료 */
  const waiting = new Set<string>();
  /** 이번에 넣을 것은 조리하는 자리 뒤로, 나중에 쓸 것은 도마 왼쪽 뒤로 옮긴다 */
  const lineup = (items: string[]) => {
    const gap = Math.min(0.95, 4.5 / items.length), rest = [...waiting].filter((x) => !items.includes(x)), near = on === 'board';
    items.forEach((name, i) => larder.slide(name, V(Math.max(work.position.x, 1.35) + (i - (items.length - 1) / 2) * gap + (near ? 0.3 * rest.length : 0), 0, -2.02), gap * 1.25));
    rest.forEach((name, i) => larder.slide(name, V(-0.55 + i * 0.62, 0, -2.02), 0.75));
  };

  // ── 카메라
  let gaze: Gaze = 'room', snap = true, laying = false, box = { x: 0, y: 0, w: 1, h: 1 };
  const now = { at: V(), dir: V(0, 0, 1), away: 20, ox: 0, oy: 0, wide: 10 }, sunny = V(-3.2, 5.4, 5.4).normalize(), whole0 = { at: V(-1.2, 1.75, 0), dir: V(0, 0.15, 1), w: 21.2, h: 13.2 };
  /** 보는 곳을 화면의 빈 자리(box) 가운데에 맞춘다 */
  const aim = (dt: number) => {
    const flat = on === 'board' || on === 'bowl', high = served ? 0.2 : flat ? 0.3 : 0.58, view = gaze === 'room' ? whole0 : gaze === 'work' && craft === 'fill' && !served ? { at: V(-0.02, 0.72, 0).add(spotOf(on)), dir: V(0, 0.5, 0.86), w: 3.5, h: 2.75 } : gaze === 'work' ? { at: V(0, high + (laying ? 0.16 : 0), laying ? -0.42 : 0).add(spotOf(on)), dir: V(0, 0.6, 0.8), w: served ? 3.2 : 3.5, h: served ? 2.5 : laying ? 3.2 : flat ? 2.35 : 2.6 } : kitchen.places[gaze].view;
    const { w: W, h: H } = display, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2, away = Math.max(view.h / (box.h / H), view.w / ((W / H) * (box.w / W))) / tan, k = snap ? 1 : 1 - Math.exp(-dt * (gaze === 'work' ? 5.5 : 6.5));
    now.at.lerp(view.at, k); now.dir.lerp(V().copy(view.dir).normalize(), k).normalize();
    now.away = Math.exp(lerp(Math.log(now.away), Math.log(away), k));
    now.ox = lerp(now.ox, W / 2 - box.x - box.w / 2, k); now.oy = lerp(now.oy, H / 2 - box.y - box.h / 2, k);
    now.wide = lerp(now.wide, gaze === 'work' ? 4.6 : Math.max(view.w, view.h) * 0.62, k);
    snap = false;
    camera.position.copy(now.at).addScaledVector(now.dir, now.away);
    camera.lookAt(now.at);
    camera.aspect = W / H;
    camera.setViewOffset(W, H, now.ox, now.oy, W, H);
    camera.updateMatrixWorld();
    // 그림자는 보는 만큼만 촘촘하게 만든다
    const r = now.wide, c = sun.shadow.camera;
    if (Math.abs(c.right - r) > 0.01) { Object.assign(c, { left: -r, right: r, top: r, bottom: -r }); c.updateProjectionMatrix(); }
    sun.target.position.copy(now.at);
    sun.position.copy(now.at).addScaledVector(sunny, 20);
  };
  const p2 = new THREE.Vector2(), p3 = V(), ground = new THREE.Plane(V(0, 1, 0)), caster = new THREE.Raycaster();
  let flips: THREE.Object3D[] = [];
  /** 놓인 자리에서 폴짝 뛴다 */
  const hopOne = (o: Part, high: number) => { o.from = { p: o.to.p.clone(), q: o.to.q.clone(), s: o.to.s }; o.t = 0; o.hop = high; o.pace = 1.9 + 0.8 * Math.random(); };

  return {
    scene, camera, larder, places: kitchen.places,
    get gaze() { return gaze; },
    /** 보는 곳을 바꾼다. 찬장이나 냉장고면 문이 열린다 */
    look(to: Gaze): void { gaze = to; kitchen.open(to === 'room' || to === 'work' || to === 'tray' ? null : to); },
    /** 화면에서 가리지 않는 자리 */
    frame(x: number, y: number, w: number, h: number): void { box = { x, y, w, h }; },
    /** 화면의 점이 가리키는 물건이나 문 */
    find(x: number, y: number) { return gaze === 'work' ? null : larder.find(p2.set((x / display.w) * 2 - 1, 1 - (y / display.h) * 2), camera, gaze === 'room' ? null : gaze); },
    /** 3D 자리를 화면의 점으로 */
    project(at: THREE.Vector3): { x: number; y: number } { p3.copy(at).project(camera); return { x: ((p3.x + 1) / 2) * display.w, y: ((1 - p3.y) / 2) * display.h }; },
    /** 지금 조리하는 자리 */
    get center() { return p3.set(0, FLOOR[on][0], 0).add(work.position).clone(); },
    /** 재료를 집어 조리하는 자리 뒤에 늘어놓는다. i번째, 모두 n개 */
    bring(name: string, i: number, n: number, landed: () => void): void {
      const gap = Math.min(0.95, 4.5 / n), x = Math.max(work.position.x, 1.35) + (i - (n - 1) / 2) * gap;
      larder.take(name, V(x, 0, -2.02), gap * 1.25, landed);
    },
    /** 아랫장의 도구를 제자리에 놓는다 */
    fetch(name: string, landed: () => void): void {
      const v = VESSEL.get(name)!;
      larder.take(name, V(0, v === 'board' ? 0 : 0.46, 0).add(spotOf(v)), 9, () => { vessels[v].visible = true; larder.goods.get(name)!.mode = 'gone'; landed(); });
    },
    /** 새 요리를 시작한다. 주문을 기다리는 동안의 빈 주방도 이것으로 차린다 */
    begin(m: Menu, dark: boolean, steps: Step[], plain = false, smooth = false): void {
      wipe();
      kitchen.night(dark);
      sun.color.set(dark ? 0xffcf96 : 0xffecd2); sun.intensity = dark ? 1.35 : 2.45; sky.intensity = dark ? 0.16 : 0.4; scene.environmentIntensity = dark ? 0.3 : 0.52; // 밤에는 천장등 하나만 켠 듯 어둑하고 따뜻하게
      for (const g of Object.values(vessels)) g.visible = false;
      vessels.bowl.visible = steps.some((s) => s.on === 'bowl');
      resting.visible = false;
      fresh = true;
      snap = !smooth; // 주방을 보던 중이면 화면이 튀지 않게 이어서 움직인다
      larder.reset();
      menu = m;
      names = plain ? [] : seasoning(m);
      waiting.clear();
      for (const name of names) waiting.add(name);
      coat = oil = oily = creamy = heat = cooked = cookAt = brown = turn = spin = flip = shake = cuts = soak = 0;
      chop = blow = 9;
      grown = rubbing = squash = pressing = lift = sheen = burning = 0;
      drained = filleted = false;
      craft = 'tools';
      for (const m of Object.values(helpers)) m.visible = false;
      scoring = false;
      tint.set(brothOf(m.name).color);
      const [color] = sauceOf(m);
      red = /매운|해물탕|꽃게탕|부야베스|조림/.test(m.name);
      main.state.uSauce.value.set(red ? brothOf(m.name).color : color);
      side.state.uSauce.value.set(color);
      on = 'board';
      work.position.copy(SPOT.board);
      food.rotation.set(0, 0, 0);
      toWhole('board');
      food.visible = extras.visible = shapes.visible = false;
    },
    clear: wipe,
    /** 다음 과정의 그릇과 도구를 꺼낸다 */
    step(s: Step): void {
      const from = on;
      laying = s.kind === 'season'; // 늘어놓은 재료까지 보이게 조금 물러선다
      const before = craft;
      craft = s.kind;
      if (before === 'soak' && /elly/.test(menu.main.id)) stage = 'tiles';
      grown = rubbing = squash = pressing = struck = ridge = 0;
      blow = 9;
      for (const m of Object.values(helpers)) m.visible = false;
      for (const o of marks) o.mesh?.removeFromParent();
      marks = [];
      spins.clear();
      if (s.kind === 'tools') { knife.visible = ladle.visible = false; heat = 0; return; }
      on = s.on;
      larder.putAway(waiting);
      const moved = V().subVectors(spotOf(from), spotOf(on));
      work.position.copy(spotOf(on));
      if (spotOf(on) === SPOT.hob) for (const v of ['pan', 'pot', 'grill', 'steamer', 'tray', 'fryer'] as const) vessels[v].visible = v === on;
      vessels[on].visible = true;
      if (s.kind === 'season') lineup(s.items);
      if (fresh && on === 'board') toWhole('board'); // 재료를 도마에 올린다
      const begun = fresh;
      fresh = false;
      shapes.visible = true;
      heat = 0;
      ladle.visible = s.kind === 'stir';
      const helper = helpers[s.kind];
      if (helper) { helper.visible = true; tip.set(0.9, FLOOR[on][0] + 1.1, 0.5); goal.set(0, FLOOR[on][0] + 0.5, 0.1); }
      if (on !== 'fryer') { drained = false; lift = 0; }
      const prep = on === 'board' && PREP.test(s.kind);
      if (prep && from !== on && !fresh) toWhole('board');
      if (s.kind === 'pound' && stage === 'tiles' && !filleted) toLoose('board');
      knife.visible = ['score', 'slice', 'even', 'fillet'].includes(s.kind);
      cuts = 0;
      if (s.kind === 'slice' || s.kind === 'even') { total = s.kind === 'even' ? 4 : 5; food.rotation.y = 0; if (!(s.kind === 'even' && filleted)) toTiles(s.kind, total); filleted = false; if (cooked > 0.3) { drop(garnish, extras); garnish = []; } }
      if (s.kind === 'score') { total = 4; scoring = true; const k = scores(menu.main, 4); main.state.uDepth.value = k.depth; main.state.uMeat.value.set(k.meat); }
      if (s.flip) flip = 1;
      const shaped = shapes.children.length > 0, cutting = knife.visible || prep;
      if (!cutting && !shaped && (from !== on || (stage === 'tiles' && on !== 'board') || (stage === 'tiles' && s.kind === 'season')) && s.kind !== 'shape') {
        bed.visible = heaps.length > 0;
        if (stage === 'whole') toWhole(on); else if (stage === 'tiles') toLoose(on); else { const list = dressOf(); lay(list, spread(list, on), 1); }
        if (garnish.length && from !== on) { if (on === 'fryer' || on === 'grill') { drop(garnish, extras); garnish = []; } else for (const o of garnish) { o.from = { p: o.mesh.position.clone(), q: o.mesh.quaternion.clone(), s: o.mesh.scale.x }; o.to.p.y += FLOOR[on][0] - FLOOR[from][0]; o.t = 0; } }
      }
      if (moved.lengthSq() > 0.1 && !begun) for (const o of [...parts, ...garnish]) if (o.t < 1) { o.from.p.add(moved); o.hop = 2.4; o.pace = 1.7; }
      if (from !== on && !(on === 'fryer')) drops.length = 0;
      food.visible = s.kind !== 'shape' && !shaped;
      extras.visible = s.kind !== 'shape' && !shaped;
      if (s.kind === 'shape') drops.length = 0;
      bed.visible = !['board', 'fryer', 'grill'].includes(on) && heaps.length > 0;
      if (menu.style === 'bottle' && on === 'bowl') { // 해마는 도마 위의 술병에 들어가 있고, 볼에서는 술만 섞는다
        drop(parts, food); parts = []; spots = [];
        if (!flask.on) flask.set(V(0.98, 0.12, 0.1).add(SPOT.board));
        if (s.kind === 'fill') { flask.go(V(-0.66, 0, 0.52).add(SPOT.bowl)); ladle.visible = true; tip.set(0.6, 0.6, -0.5); }
      }
      if (menu.style === 'sushi' && on === 'bowl') food.visible = false; // 생선은 두고 밥만 양념한다
      if (on === 'fryer' && s.kind === 'season' && !cooked) food.visible = false; // 기름을 먼저 붓는다
      if (on === 'fryer' && s.kind === 'heat') for (let i = 0; i < 26; i++) spill({ p: V(Math.cos(i) * 0.5, 1.05, Math.sin(i) * 0.5), v: V(Math.cos(i) * 0.7, 1.2 + Math.random(), Math.sin(i) * 0.7), size: 0.018 + Math.random() * 0.014, color: OIL.clone(), stay: false, landed: 0, spin: 0 });
      if (shaped && from !== on) for (const m of shapes.children) m.userData.t = 0;
    },
    /** 조리하는 자리 안의 한 점이 화면의 어디인지 */
    spot(at: THREE.Vector3): { x: number; y: number } { return this.project(p3.copy(at).add(base)); },
    /** 화면의 한 점이 재료 위의 어디인지 */
    locate(x: number, y: number): THREE.Vector3 {
      ground.constant = -(base.y + this.plane);
      caster.setFromCamera(p2.set((x / display.w) * 2 - 1, 1 - (y / display.h) * 2), camera);
      const hit = V();
      if (!caster.ray.intersectPlane(ground, hit)) return hit;
      return hit.sub(base);
    },
    /** 손으로 다루는 높이. 화면의 표시도 여기에 놓인다 */
    get plane() { return Math.max(FLOOR[on][0] + 0.16, level(on)); },
    /** 재료의 윗면 높이 */
    get ridge() { return (ridge ||= Math.max(FLOOR[on][0] + 0.06, level(on), ...(shapes.children.length ? [FLOOR[on][0] + 0.26] : [over(0, 0), over(0.35, 0.05), over(-0.35, -0.05)]))); },
    /** 도구 끝을 옮긴다 */
    follow(x: number, z: number, up = 0): void { goal.set(x, this.ridge + 0.03 + up, z); },
    /** 이 과정을 마친 만큼 */
    grow(k: number): void { grown = Math.max(grown, k); },
    /** 좌우로 문지른 자리 -1~1 */
    rub(x: number): void { rubbing = x; },
    /** 도구를 대고 있는지 */
    hold(on: boolean): void { burning = on ? 1 : 0; },
    /** 힘을 준 정도 */
    push(k: number): void { pressing = k; },
    /** 한 번 해냈다. n은 1부터 */
    strike(n: number): void {
      blow = 0;
      struck = n;
      const [floor] = FLOOR[on], top = V((rubbing || 0) * 0.7, this.ridge + 0.05, 0);
      if (craft === 'scale') sprinkle(16, top, 0.2, 1.7, 0.017, 0xdfeaf0);
      if (craft === 'scrub') { sprinkle(14, top, 0.3, 0.9, 0.022, 0xf4fbff); sprinkle(5, top, 0.3, 0.8, 0.011, 0x8a7a5c); }
      if (craft === 'soak') { sprinkle(12, V(rubbing * 0.4, 0.45, 0), 0.5, 1.5, 0.016, 0xc4ecf6); if (/clam|mussel/.test(menu.main.id)) sprinkle(7, V(0, 0.42, 0), 0.6, 0.4, 0.009, 0xb0946a); }
      if (craft === 'dredge') sprinkle(16, V(0, floor + 0.35, 0), 0.6, 1.1, 0.012, 0xfaf0d8);
      if (craft === 'drain') sprinkle(16, V(0, floor + 0.55, 0), 0.6, 0.2, 0.016, 0xf5a828);
      if (craft === 'shuck') { const o = parts[(n - 1) % parts.length]; if (o) { hopOne(o, 0.8); sprinkle(12, V(o.to.p.x, this.ridge, o.to.p.z), 0.1, 1.5, 0.013, 0xe6f2f4); } }
      if (craft === 'squeeze') { const at = V(0, this.ridge + 0.62, 0.05); for (let i = 0; i < 30; i++) spill({ p: V(at.x + (Math.random() - 0.5) * 0.3, at.y - Math.random() * 0.12, at.z + (Math.random() - 0.5) * 0.24), v: V((Math.random() - 0.5) * 0.9, -0.4 - Math.random(), (Math.random() - 0.5) * 0.7), size: 0.013 + Math.random() * 0.012, color: new THREE.Color(0xffe45a), stay: false, landed: 0, spin: 0 }); }
      if (craft === 'pound' || craft === 'knead') { squash = 1; if (on === 'bowl') for (const o of [...parts, ...garnish]) hopOne(o, 0.35); }
      if (craft === 'toss') for (const o of [...parts, ...garnish]) hopOne(o, 1 + 0.5 * Math.random());
    },
    /** 누를 자리들. 가시, 거품, 뒤집을 조각 */
    targets(n: number): THREE.Vector3[] {
      if (craft === 'turn') {
        const list: { mesh: THREE.Object3D; at: THREE.Vector3 }[] = shapes.children.length ? shapes.children.map((m) => ({ mesh: m, at: (m.userData.home as THREE.Vector3).clone().multiplyScalar(menu.style === 'skewer' ? 0.95 : 0.9).setY(FLOOR[on][0] + 0.2) })) : parts.map((o) => ({ mesh: o.mesh, at: o.to.p.clone().setY(this.ridge) }));
        marks = list.length === 1 ? [0, 1].map((i) => ({ mesh: list[0].mesh, at: list[0].at.clone().setX(i ? 0.34 : -0.34), gone: 0 })) : list.slice(0, 6).map((o) => ({ ...o, gone: 0 }));
        for (const o of marks) o.mesh = null; // 조각 자체는 지우지 않는다
        flips = list.length === 1 ? [list[0].mesh, list[0].mesh] : list.slice(0, 6).map((o) => o.mesh);
      } else for (let i = 0; i < n; i++) {
        const a = i * 2.4 + 0.5, d = Math.sqrt((i + 0.6) / n), at = craft === 'bones' ? V(-0.56 + (i / (n - 1)) * 1.12, 0, i % 2 ? 0.12 : -0.13) : V(Math.cos(a) * d * 0.62, 0, Math.sin(a) * d * 0.56), mesh = craft === 'bones' ? new THREE.Mesh(pinShape, pinPaint) : foamShape.clone();
        if (craft === 'bones') { at.y = Math.max(FLOOR[on][0], over(at.x, at.z)); mesh.rotation.set(0.35, 0, 0.3 - 0.12 * i); mesh.castShadow = true; } else { at.y = Math.max(level(on), over(at.x, at.z)) || this.ridge; mesh.rotation.y = i; mesh.scale.setScalar(1.25); }
        mesh.position.copy(at);
        work.add(mesh);
        marks.push({ mesh, at, gone: 0 });
      }
      return marks.map((o) => o.at);
    },
    pluck(i: number): void {
      const o = marks[i];
      o.gone = 0.001;
      blow = 0;
      goal.copy(o.at);
      if (craft === 'turn') spins.set(flips[i], 1);
      if (craft === 'skim') sprinkle(6, o.at, 0.1, 0.8, 0.014, 0xfff6e4);
    },
    /** 손질이 끝나 모습이 바뀌는 것 */
    settle(): void {
      if (craft === 'fillet') {
        if (menu.style === 'steak' && !/훈제/.test(menu.name)) { stage = 'whole'; const list = steak(menu.main); lay(list, spread(list, 'board'), 0.7); } else { toTiles('even', 4); total = 4; filleted = true; }
        sprinkle(10, V(0, 0.4, 0), 0.6, 0.9, 0.012, 0xffffff);
      }
      if (craft === 'shuck' && menu.style !== 'whole' && !/플래터/.test(menu.name)) { stage = 'tiles'; const list = pieces(menu.main, 'topping'); lay(list, spread(list, on), 1); }
      if (craft === 'drain') drained = true;
      if (craft === 'fill') flask.close();
    },
    /** i번째 칼질. i는 1부터 */
    cut(i: number): void {
      cuts = i;
      chop = 0;
      chopAt = i;
      if (scoring && stage === 'whole') { const k = scores(menu.main, 4).lines; k.sort((a, b) => a[0] - b[0]); main.state.uCuts.value[i - 1]?.set(...k[i - 1]); return; }
      parts.forEach((o, k) => { // 잘린 자리마다 벌어지고, 떨어져 나간 토막은 조금씩 돌아눕는다
        const open = (Math.min(k, i) - i / 2) * 0.085, off = k < i || i === total;
        o.from = { p: o.mesh.position.clone(), q: o.mesh.quaternion.clone(), s: o.to.s };
        o.to = { p: (o.mesh.userData.home as THREE.Vector3).clone().add(V(open, 0, off ? 0.035 * Math.sin(k * 2.7) : 0)), q: new THREE.Quaternion(), s: o.to.s };
        o.t = 0; o.hop = k === i - 1 ? 0.08 : 0;
      });
    },
    /** 씻기: 물이 튄다 */
    rinse(): void {
      shake = 1;
      for (let i = 0; i < 46; i++) spill({ p: V((Math.random() - 0.5) * 1.7, 1.4 + Math.random() * 0.9, (Math.random() - 0.5) * 1), v: V((Math.random() - 0.5) * 0.4, -2, (Math.random() - 0.5) * 0.4), size: 0.014 + Math.random() * 0.012, color: new THREE.Color(0xc4ecf6), stay: false, landed: 0, spin: 0 });
    },
    /** 가져다 둔 것을 넣는다. 병은 기울여 붓고 채소는 조각이 되어 떨어진다 */
    pour(name: string): void {
      const it = larder.goods.get(name)!;
      waiting.delete(name);
      it.mode = 'pour';
      pouring.push({ it, name, t: 0, from: it.body.position.clone().sub(work.position) });
      if (/우유|생크림|코코넛밀크|콩물/.test(name)) creamy = Math.min(1, creamy + 0.5);
      if (/식용유|올리브유|버터|참기름/.test(name)) { if (on === 'fryer') oil = 0.01; else oily = 1; }
      if (menu.style === 'fried' && /밀가루|빵가루|달걀/.test(name)) coat = Math.min(1, coat + 0.45);
      if (/후라이/.test(menu.name) && /밀가루|빵가루|달걀/.test(name)) coat = Math.min(1, coat + 0.4);
      if (/쌀|파스타면|국수/.test(name)) spreadBed(name); else if (hasBit(name)) toss(name);
      if (/간장|고추장|고춧가루|맛술|된장/.test(name)) soak = Math.min(1, soak + 0.4);
      if (/토마토|고추장|고춧가루/.test(name)) tint.lerp(new THREE.Color(0xc83c18), 0.3);
    },
    get pouring() { return pouring.some((o) => o.t < 0.98); },
    /** 불의 세기 0~1과 익은 정도 */
    fire(power: number, done: number): void { heat = power; cookAt = Math.max(cookAt, done); },
    /** 국자가 돈 각도 */
    stir(angle: number): void { turn = angle; },
    shape(i: number): void {
      const { mesh, at, turn: a } = form(i);
      Object.assign(mesh.userData, { t: 0, home: at, turn: a });
      shapes.add(mesh);
      main.cook(cooked);
    },
    /** 펑! 연기가 그릇을 가린 사이에 완성 사진으로 바꾼다 */
    serve(photo: ImageBitmap | null): void {
      served = 0.001;
      heat = 0;
      knife.visible = ladle.visible = false;
      for (const m of Object.values(helpers)) m.visible = false;
      larder.putAway();
      reveal.start(photo);
    },
    update(dt: number): void {
      time += dt;
      foodClock.value = time;
      const [floor, room] = FLOOR[on], ease = (a: number, b: number, k: number) => lerp(a, b, 1 - Math.exp(-dt * k));
      blow += dt;
      squash = Math.max(0, squash - dt * 4.2);
      base.copy(spotOf(on));
      const jolt = craft === 'toss' && blow < 0.42 ? Math.sin((blow / 0.42) * Math.PI) : 0; // 팬을 튕기면 자루 쪽으로 당겼다 민다
      work.position.copy(base); work.position.x += 0.16 * jolt; work.position.y += 0.1 * jolt;
      aside = ease(aside, craft === 'fill' ? 1 : 0, 5);
      const ox = 0.5 * aside, oz = -0.52 * aside; // 술병에 자리를 내준다
      if (on !== 'board') { vessels[on].position.copy(work.position); vessels[on].position.x += ox; vessels[on].position.z += oz; vessels[on].rotation.z = 0.12 * jolt; }
      shake = Math.max(0, shake - dt * 2.5);
      chop += dt;
      spin = ease(spin, turn, 10);
      if (oil > 0) oil = Math.min(1, oil + dt * 0.9);

      // 익는 정도: 색과 모양, 노릇함이 함께 바뀐다
      const raw = /회$|초밥|게장|물회|세비체|카르파초|플래터|훈제 연어|훈제 송어/.test(menu?.name ?? ''), dry = /pan|grill|tray|fryer/.test(on), sear = /타다키/.test(menu?.name ?? '');
      cooked = ease(cooked, raw ? 0 : cookAt * (sear ? 0.55 : 1), 6);
      if (heat > 0 && dry) brown = Math.max(brown, cookAt * (on === 'fryer' ? 0.35 : on === 'grill' ? 0.6 : 0.9));
      if (main.state.uCook.value !== cooked) main.cook(cooked);
      const warm = clamp(HOT.test(on) ? Math.max(side.state.uCook.value, heat > 0 ? cookAt : 0) : side.state.uCook.value, 0, 1);
      if (warm > side.state.uCook.value) side.cook(ease(side.state.uCook.value, warm, 6));
      doughs.cook(0);
      if (craft === 'torch' || craft === 'baste' || craft === 'sauce') sheen = Math.max(sheen, grown * (craft === 'torch' ? 0.62 : craft === 'baste' ? 0.16 : 0.06));
      if (craft === 'baste' || craft === 'sauce') soak = Math.max(soak, 0.55 + 0.45 * grown);
      if (craft === 'dredge') coat = Math.max(coat, 0.45 + 0.55 * grown);
      main.state.uBrown.value = ease(main.state.uBrown.value, Math.min(1, brown + sheen), 5);
      if (sheen) for (const m of shapes.children) { const own = (m.children[0]?.userData.state ?? null) as typeof main.state | null; if (own) { own.uCook.value = ease(own.uCook.value, sheen, 5); own.uBrown.value = ease(own.uBrown.value, sheen * 1.4, 5); } } // 회는 겉만 살짝 익는다
      side.state.uBrown.value = ease(side.state.uBrown.value, brown * 0.3, 5);
      main.state.uGrill.value = ease(main.state.uGrill.value, on === 'grill' && !/clam|mussel|scallop|oyster|abalone|conch|urchin|nautilus/i.test(menu.main.id) ? cookAt * 0.9 : main.state.uGrill.value, 5);
      main.state.uCoat.value = ease(main.state.uCoat.value, coat, 4);
      main.state.uSoak.value = ease(main.state.uSoak.value, menu ? Math.max(sauceOf(menu)[1] * soak, on === 'pot' && red ? 0.3 * cookAt : 0) : 0, 2);
      side.state.uSoak.value = main.state.uSoak.value * 0.4;
      for (const h of heaps) { h.t = Math.min(1, h.t + dt * 1.6); h.heap.mesh.scale.set(0.4 + 0.6 * h.t, Math.max(0.01, h.t), 0.4 + 0.6 * h.t); if (on !== 'bowl' && cookAt > 0) h.heap.cook(clamp(cookAt * 1.15, 0, 1)); h.heap.state.uSauce.value.set(sauceOf(menu)[0]); h.heap.state.uSoak.value = main.state.uSoak.value * 0.6; }

      // 국물과 기름
      const wet = on === 'pot' || on === 'fryer', tub = craft === 'soak' && on === 'bowl', rices = heaps.length > 0 && names.includes('쌀'), brine = on === 'bowl' && !!menu && /게장|재우|해마주|물회|육포/.test(menu.name);
      if (menu?.style === 'bottle' && pouring.some((o) => o.t > 0.5) || brewed) brewed = Math.min(1, brewed + dt * 1.1);
      const shallow = on === 'pan' && (creamy > 0 || /감바스|소스|조림/.test(menu?.name ?? '')) ? 0.075 : 0, show = !gone && ((on === 'fryer' ? oil > 0 : on === 'pot') || (on === 'pan' && creamy + oily > 0) || (on === 'tray' && creamy > 0) || (brine && (menu.style !== 'bottle' || brewed > 0)) || tub);
      soup.mesh.visible = show;
      let line = -9;
      if (show) {
        const wine = menu.style === 'bottle' && brine, b = brothOf(menu.name), [y0, r0] = BRIM[on]!, y = wine ? lerp(0.13, y0, brewed) - 0.2 * filled : y0, r = wine ? Math.min(r0, 0.46 + 1.32 * (y - 0.08)) : r0, thin = on === 'pan' && !creamy && !shallow, boil = heat * (on === 'fryer' ? 1 : on === 'pot' ? 0.9 : thin ? 0.2 : 0.35);
        // 밥물은 익으면서 잦아든다
        line = on === 'fryer' ? 0.62 + 0.38 * oil : y + shallow - (on === 'pot' && rices ? 0.16 * cookAt : 0);
        soup.color.copy(on === 'fryer' ? OIL : thin && !shallow ? OIL : tub ? WATER : wine ? WINE : brine && !/물회/.test(menu.name) ? SOY : tint).lerp(MILK, on === 'fryer' ? 0 : creamy * 0.6);
        if (rices && on === 'pot' && !/죽|국밥/.test(menu.name)) soup.color.set(0xf2ead2);
        soup.set({ clear: on === 'fryer' ? 0.6 : thin ? 0.93 : creamy ? 0.08 : tub ? 0.86 : wine ? 0.5 : brine ? 0.4 : b.clear, boil: ease(soup.mesh.userData.boil ?? 0, boil, 4), oil: on === 'fryer' || thin ? 1 : 0, foam: on === 'fryer' ? 0.2 + 0.5 * heat : thin ? 0.12 * heat : 0.12 + 0.3 * heat, swirl: spin * 0.35 + rubbing * 0.4 });
        soup.mesh.userData.boil = ease(soup.mesh.userData.boil ?? 0, boil, 4);
        soup.mesh.scale.set(r, 1, r);
        soup.mesh.position.set(ox, line, oz);
        for (const o of [main.state, side.state, ...heaps.map((h) => h.heap.state)]) { o.uLevel.value = line + work.position.y; o.uMurk.value.copy(soup.color); o.uDeep.value = thin ? 0 : on === 'fryer' ? 2.4 : lerp(9, 2.4, b.clear); }
      } else for (const o of [main.state, side.state, ...heaps.map((h) => h.heap.state)]) o.uLevel.value = -99;

      // 조각들: 제자리로 날아가고, 끓으면 둥실거린다
      const bob = heat * (wet ? 1 : on === 'pan' ? 0.25 : 0);
      for (const o of [...parts, ...garnish]) {
        const k = move(o, dt, 'name' in o ? 1.9 : 3.2);
        if (k < 1) continue;
        if (bob > 0) { o.mesh.position.y += bob * 0.022 * Math.sin(time * 7 + o.seed * 2.1); o.mesh.rotateX(bob * 0.035 * Math.sin(time * 5 + o.seed)); o.mesh.rotateZ(bob * 0.03 * Math.cos(time * 6 + o.seed * 1.7)); }
        if (shake > 0) { o.mesh.position.x += 0.02 * shake * Math.sin(time * 43 + o.seed); o.mesh.rotateY(0.05 * shake * Math.sin(time * 37 + o.seed * 2)); }
      }
      for (const o of garnish) if (o.melt && o.t >= 1) { // 버터와 장은 녹아 사라진다
        const go = heat > 0 || ladle.visible && Math.abs(turn) > 2 || wet; if (go) o.to.s = Math.max(0.0001, o.to.s - dt * 0.42); o.mesh.visible = o.to.s > 0.03;
      }
      const swirl = on === 'board' ? 0 : -spin * 0.35;
      food.rotation.y = extras.rotation.y = bed.rotation.y = swirl;
      food.position.y = 0;
      food.rotation.x = 0;
      shapes.rotation.x = 0;
      if (flip > 0) { // 한 바퀴 뒤집기
        flip = Math.max(0, flip - dt * 1.6);
        const g = shapes.children.length ? shapes : food, a = (1 - flip) * Math.PI * 2, mid = floor + 0.15;
        g.rotation.x = a;
        g.position.y = (g === shapes ? shapes.position.y : 0);
        if (g === food) food.position.set(0, mid - mid * Math.cos(a) + Math.sin(flip * Math.PI) * 0.75, -mid * Math.sin(a)); 
      } else food.position.z = 0;
      // 문지르기, 두드리기, 건지기에 맞춰 함께 움직인다
      lift = ease(lift, craft === 'drain' || drained ? 0.52 : 0, 6);
      const sway = craft === 'soak' || craft === 'drain' ? 0.16 : craft === 'dredge' ? 0.1 : craft === 'scale' || craft === 'scrub' ? 0.02 : 0, flat = 1 - 0.3 * squash - (craft === 'pound' ? 0.26 * grown : 0);
      for (const g of [food, extras]) {
        g.position.x = rubbing * sway + ox;
        if (flip <= 0) g.position.z = oz;
        if (flip <= 0) g.position.y = lift + (floor + (on === 'bowl' ? 0.1 : 0)) * (1 - flat);
        g.scale.set(1 + (1 - flat) * 0.35, flat, 1 + (1 - flat) * 0.35);
        if (flip <= 0) g.rotation.z = craft === 'dredge' || craft === 'soak' ? rubbing * -0.12 : craft === 'drain' ? rubbing * 0.05 : 0;
      }
      if (craft === 'dredge') food.rotation.y += rubbing * 0.5;
      bed.position.x = 0;
      for (const [m, k] of spins) { // 하나씩 뒤집기
        const left = Math.max(0, k - dt * 1.9), a = (1 - left) * Math.PI * 2;
        if (m.parent !== shapes) { m.position.y += Math.sin(left * Math.PI) * 0.6; m.rotateX(a); }
        if (left) spins.set(m, left); else spins.delete(m);
      }
      for (const o of marks) if (o.mesh) {
        if (craft === 'skim') { o.mesh.position.set(o.at.x + 0.02 * Math.sin(time * 1.3 + o.at.x * 9), o.at.y + 0.008 * Math.sin(time * 3 + o.at.z * 7), o.at.z); }
        if (!o.gone) continue;
        o.gone = Math.min(1, o.gone + dt * 2.6);
        o.mesh.position.y = o.at.y + o.gone * 0.75;
        if (craft === 'skim') o.mesh.scale.setScalar(1.25 * (1 - o.gone) + 0.001); else o.mesh.position.x = o.at.x + o.gone * 0.4;
        o.mesh.visible = o.gone < 1;
      }

      // 칼: 다음 자를 자리 위에서 기다리다 내려친다
      resting.visible = vessels.board.visible && !knife.visible;
      const helper = helpers[craft];
      if (helper?.visible) {
        tip.lerp(goal, 1 - Math.exp(-dt * 16));
        helper.position.copy(tip);
        helper.rotation.set(0, 0, 0);
        helper.scale.setScalar(1);
        const hit = blow < 0.3 ? Math.sin((blow / 0.3) * Math.PI) : 0, high = this.ridge;
        if (craft === 'scale' || craft === 'scrub') { helper.position.set(rubbing * 0.72, high + 0.015, 0.06 * Math.sin(rubbing * 5)); helper.rotation.z = rubbing * -0.06; }
        if (craft === 'pound') { const side = struck % 2 ? 0.28 : -0.28, k = blow < 0.12 ? 1 - blow / 0.12 : Math.min(1, (blow - 0.12) / 0.35); helper.position.set(side, lerp(floor + 0.24, high + 0.75, k), 0); helper.rotation.z = 0.35 * k; }
        if (craft === 'shuck') { const o = parts[struck % Math.max(1, parts.length)], at = o?.to.p ?? goal; helper.position.set(at.x + 0.06 - 0.05 * pressing, high * 0.6 + 0.1 - 0.06 * pressing + 0.25 * hit, at.z + 0.05); helper.rotation.z = 0.35 * pressing + 0.04 * pressing * Math.sin(time * 40); }
        if (craft === 'squeeze') { helper.position.set(0, high + 0.66, 0.05); helper.rotation.set(-1.05, 0, 0.12 * Math.sin(time * 2)); const k = Math.max(pressing, hit); helper.scale.set(1 - 0.26 * k + 0.02 * pressing * Math.sin(time * 38), 1 + 0.12 * k, 1 + 0.08 * k); }
        if (craft === 'bones') helper.position.y += 0.12 + 0.6 * Math.min(1, blow * 3) * (blow < 0.4 ? 1 : 0.4);
        if (craft === 'drain') helper.position.set(rubbing * 0.16, floor + lift - 0.06, 0);
        if (craft === 'baste') { helper.position.y += 0.1; helper.rotation.z = burning ? -0.5 : 0; }
        flame.visible = craft === 'torch' && burning > 0;
        flame.scale.set(0.9 + 0.12 * Math.sin(time * 61), 0.9 + 0.16 * Math.sin(time * 47), 1);
        if (craft === 'torch') { helper.position.y += 0.02; if (burning && Math.random() < dt * 16) spill({ p: V(tip.x, high + 0.03, tip.z), v: V((Math.random() - 0.5) * 0.7, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.7), size: 0.007, color: new THREE.Color(0xffa03a), stay: false, landed: 0, spin: 0 }); }
        if (craft === 'baste' && burning && Math.random() < dt * 60) spill({ p: V(tip.x - 0.1, tip.y + 0.12, tip.z), v: V((Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4), size: 0.012 + Math.random() * 0.01, color: tmp.set(names.includes('버터') ? 0xffd25a : on === 'steamer' ? 0xe0a040 : 0x9a4a1c).clone(), stay: false, landed: 0, spin: 0 });
      }
      if (knife.visible && craft === 'fillet') { // 칼을 눕혀 살과 뼈 사이로 민다
        const k = grown;
        knife.position.set(ease(knife.position.x, -0.95 + 1.9 * k, 14), ease(knife.position.y, floor + 0.2, 14), 0.1 + 0.09 * Math.sin(k * 5));
        knife.rotation.set(0, 0.16 * Math.sin(time * 9) * burning, 1.35);
      } else if (knife.visible) {
        const wide = scoring && stage === 'whole' ? lerp(-0.5, 0.36, clamp(cuts, 0, 3) / 3) : lerp(-0.6, 0.64, clamp((chop < 0.16 ? chopAt - 1 : cuts) / Math.max(1, total - 1), 0, 1)) + (cuts - total / 2) * 0.02;
        const down = chop < 0.16 ? Math.sin((chop / 0.16) * Math.PI) : 0;
        knife.position.set(ease(knife.position.x, wide, 16), 0.95 - down * 0.8 + Math.sin(time * 3) * 0.02, -0.05);
        knife.rotation.set(-0.12 + down * 0.1, scoring && stage === 'whole' ? 0.5 : 0.28, 0);
      }
      if (craft === 'skim') { ladle.visible = !served; tip.lerp(goal, 1 - Math.exp(-dt * 12)); ladle.position.set(tip.x, tip.y + 0.02 + 0.3 * Math.min(1, blow * 2.5), tip.z); } else if (ladle.visible) ladle.position.set(Math.cos(turn) * room * 0.62, (show && wet ? line - 0.12 : floor + (heaps.length ? 0.12 : 0.02)), Math.sin(turn) * room * 0.62);
      if (craft === 'fill') { // 국자로 떠서 깔때기에 붓는다
        const up = clamp(pressing / 0.2, 0, 1), e = up * up * (3 - 2 * up), lean = clamp((pressing - 0.2) / 0.16, 0, 1);
        goal.set(lerp(ox - 0.15, -0.66 + 0.24, e), lerp(line > 0 ? line - 0.14 : 0.2, flask.mouth + 0.1, e) + 0.45 * Math.sin(e * Math.PI), lerp(oz + 0.1, 0.52, e));
        tip.lerp(goal, 1 - Math.exp(-dt * (pressing ? 30 : 7)));
        ladle.position.copy(tip);
        ladle.rotation.z = ease(ladle.rotation.z, 0.95 * lean, 12);
        filled = Math.max(filled, Math.min(1, (struck + 0.85 * clamp((pressing - 0.3) / 0.6, 0, 1)) / 3));
        flask.fill(filled, pressing > 0.34);
      } else ladle.rotation.z = 0;
      flask.update(dt);
      bed.position.y = on === 'pot' ? 0.9 : on === 'bowl' ? 0.32 : floor + 0.005;

      // 불과 김
      kitchen.fire(served || !/pan|pot|fryer|steamer|tray|grill/.test(on) ? 0 : heat, Math.sin(time * 9));
      kitchen.update(dt);
      larder.update(dt, camera.view ? Math.min(1.3, display.h / 720) : 1, gaze === 'room' || gaze === 'work' ? null : gaze);
      aim(dt);
      fire.intensity = (served ? 0 : Math.max(heat, craft === 'torch' && burning ? 1.6 : 0)) * 0.18 * (0.9 + 0.1 * Math.sin(time * 21));
      const hot = heat > 0.05 && !served ? heat : served > 0.7 && menu && !raw && !/회|샐러드|무침|냉채|주$/.test(menu.name) ? 0.42 : 0;
      steam.forEach((s, i) => {
        const k = (time * 0.42 + i / 12) % 1, m = s.material as THREE.SpriteMaterial;
        s.visible = hot > 0;
        s.position.set(Math.sin(i * 2.4) * room * 0.7 + 0.1 * Math.sin(time * 1.3 + i), (gone ? 0.35 : floor + 0.25) + k * 1.5, Math.cos(i * 2.4) * room * 0.5);
        s.scale.setScalar(0.3 + k * 0.75);
        m.color.set(on === 'grill' && !served ? 0xb8b0a8 : 0xffffff);
        m.opacity = 0.42 * hot * Math.sin(k * Math.PI);
      });
      if (heat > 0.05 && show && Math.random() < dt * (on === 'fryer' ? 46 : on === 'pan' ? 26 : 10)) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * room * 0.8; spill({ p: V(Math.cos(a) * d, line + 0.02, Math.sin(a) * d), v: V(0, 0.9 + Math.random() * 0.6, 0), size: 0.008 + Math.random() * 0.01, color: tmp.copy(soup.color).lerp(MILK, 0.3).clone(), stay: false, landed: 0, spin: 0 }); }

      // 넣기: 그릇 위로 와서 기울이거나 조각이 되고, 병은 물러난다
      stream.visible = false;
      for (const o of [...pouring]) {
        o.t += dt;
        const { it, name } = o, { fall, color } = PANTRY[name], t = o.t - 0.34, body = it.body, pour = tips(name), solid = hasBit(name) || fall === 'chunk' || name === '쌀', surface = line > 0 ? line : floor + 0.05, come = clamp(o.t / 0.34, 0, 1), near = come * come * (3 - 2 * come);
        if (!pour) {
          tmp3.set(0, floor + 1.15, 0.1);
          body.position.lerpVectors(o.from, tmp3, near).add(work.position); body.position.y += 0.6 * Math.sin(near * Math.PI);
          body.rotation.set(0.3 * near, near * 1.2 + t, 0);
          body.scale.setScalar(it.size * (1 - 0.35 * near) * Math.max(0.001, 1 - clamp((t - 0.12) / 0.3, 0, 1) ** 2));
          if (t > 0.45) it.mode = 'gone';
          if (t > 0.7) pouring.splice(pouring.indexOf(o), 1);
          continue;
        }
        const tilt = clamp(t / 0.22, 0, 1) * (t > 0.85 ? Math.max(0, 1 - (t - 0.85) / 0.22) : 1), away = clamp((t - 0.98) / 0.36, 0, 1), k0 = near * (1 - away * away * (3 - 2 * away)), a = tilt * (it.lip ? (it.tall > 0.4 ? 1.65 : 1.2) : solid ? 1.75 : fall === 'powder' ? 2.2 : 2), size = lerp(it.size, Math.min(it.size, 0.92), near), h = it.mouth * size, w = it.lip * size * tilt;
        // 주둥이가 그릇 가운데 위에 오도록 몸통의 자리를 거꾸로 구한다
        const mx = -0.02, my = surface + (fall === 'powder' ? 0.85 : 0.72) + (fall === 'powder' ? 0.05 * Math.sin(t * 34) * tilt : 0);
        tmp3.set(mx + Math.sin(a) * h + Math.cos(a) * w, my - Math.cos(a) * h + Math.sin(a) * w + (1 - tilt) * h, 0.1);
        body.position.lerpVectors(o.from, tmp3, k0).add(work.position); body.position.y += 0.5 * Math.sin(k0 * Math.PI) * (away ? 0.4 : 1);
        body.rotation.set(0, 0, a);
        body.scale.setScalar(size);
        const lid = body.getObjectByName('lid');
        if (lid) lid.visible = k0 < 0.35; // 기울이기 전에 뚜껑을 연다
        body.getObjectByName('beside')?.scale.setScalar(Math.max(0.001, 1 - 1.6 * k0)); // 곁에 놓인 뿌리는 두고 간다
        if (fall === 'liquid' && !solid && t > 0.18 && t < 0.86) { // 매끈한 물줄기
          const k = clamp((t - 0.18) / 0.12, 0, 1), end = clamp((0.86 - t) / 0.14, 0, 1), top = V(mx, my, 0.1), high = (top.y - surface) * k;
          stream.visible = true;
          stream.position.copy(top); stream.position.y -= (top.y - surface) * (1 - end);
          const w = 0.036 * (0.85 + 0.12 * Math.sin(time * 31)); stream.scale.set(w * 0.8, Math.max(0.01, high * end), w * 0.8);
          stream.rotation.set(0, time * 3, 0);
          (stream.material as THREE.MeshPhysicalMaterial).color.set(color);
        }
        if (fall === 'powder' && !solid && t > 0.2 && t < 0.8) { const coarse = /참깨|빵가루/.test(name); for (let i = 0; i < (coarse ? 3 : 6); i++) { const q = Math.random() * 6.28, d = Math.sqrt(Math.random()) * room * 0.75; spill({ p: V(mx, my, 0.1), v: V((Math.cos(q) * d - mx) / 0.42, -0.6, (Math.sin(q) * d - 0.1) / 0.42), size: coarse ? 0.012 + Math.random() * 0.005 : 0.004 + Math.random() * 0.004, color: new THREE.Color(color).multiplyScalar(0.88 + Math.random() * 0.15), stay: true, landed: 0, spin: Math.random() * 6 }); } }
        if (t > 1.34) { it.mode = 'row'; pouring.splice(pouring.indexOf(o), 1); }
      }
      if (craft === 'fill' && pressing > 0.34) { stream.visible = true; stream.position.set(ladle.position.x - 0.2, ladle.position.y - 0.03, ladle.position.z); stream.scale.set(0.028, 0.24, 0.028); (stream.material as THREE.MeshPhysicalMaterial).color.copy(WINE); }
      // 떨어지는 것들
      let n = 0;
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        if (!d.landed) {
          d.v.y -= dt * 5.5;
          d.p.addScaledVector(d.v, dt);
          let ground = line > 0 ? line : floor + 0.01;
          if (d.stay && line < 0 && d.p.y < floor + 0.8) { const near = parts.find((o) => o.t >= 1 && Math.hypot(o.to.p.x - d.p.x, o.to.p.z - d.p.z) < 0.9) && food.visible; if (near) { if (d.spin < 100) d.spin = 100 + over(d.p.x, d.p.z); ground = Math.max(ground, d.spin - 100 + 0.004); } }
          if (d.v.y < 0 && d.p.y < ground) { if (!d.stay || line > 0) { drops.splice(i, 1); continue; } d.landed = 1; d.p.y = ground; }
        } else if (heat > 0 || (ladle.visible && Math.abs(turn) > 3)) { d.size -= dt * 0.004; if (d.size <= 0) { drops.splice(i, 1); continue; } }
        if (n >= MAX) continue;
        const a = d.landed ? swirl : 0, fine = d.size < 0.012;
        mat4.makeScale(d.size * (fine ? 1 : 1.3), d.size * (d.landed && !fine ? 0.6 : 1), d.size);
        quat.setFromEuler(euler.set(0, d.spin, d.landed ? 0.2 : time * 3 + d.spin));
        rot.makeRotationFromQuaternion(quat).multiply(mat4);
        rot.setPosition(d.p.x * Math.cos(a) + d.p.z * Math.sin(a), d.p.y, -d.p.x * Math.sin(a) + d.p.z * Math.cos(a));
        grains.setMatrixAt(n, rot);
        grains.setColorAt(n++, d.color);
      }
      grains.count = n;
      grains.instanceMatrix.needsUpdate = grains.instanceColor!.needsUpdate = true;

      // 만들어 놓은 것과 완성한 접시
      shapes.visible = !gone;
      shapes.position.y = ease(shapes.position.y, floor, 12);
      shapes.scale.setScalar(on === 'board' ? 1 : menu?.style === 'skewer' ? 0.95 : 0.9);
      for (const m of shapes.children) {
        const t = (m.userData.t = Math.min(1, m.userData.t + dt * 2.6)), k = Math.min(1, t / 0.45), home = m.userData.home as THREE.Vector3, press = Math.sin(clamp((t - 0.45) / 0.4, 0, 1) * Math.PI);
        m.position.set(home.x, home.y + (1 - k * k) * 0.7, home.z);
        m.rotation.y = m.userData.turn;
        m.scale.set(1 + 0.08 * press, 1 - 0.13 * press, 1 + 0.08 * press);
        const over = spins.get(m);
        m.rotation.x = m.rotation.z = 0;
        if (over) { m.position.y += Math.sin(over * Math.PI) * 0.5; if (menu.style === 'skewer') m.rotateZ((1 - over) * Math.PI * 2); else m.rotateX((1 - over) * Math.PI * 2); }
      }
      if (served) {
        served += dt;
        if (!gone && reveal.covered) { // 연기에 다 가려졌으니 쓰던 것을 치운다
          gone = true;
          flask.hide();
          vessels[on].visible = food.visible = extras.visible = shapes.visible = bed.visible = soup.mesh.visible = false;
          drops.length = 0;
        }
        reveal.update(dt);
      }
    },
    /** 화면 가득 그린다 */
    render(renderer: THREE.WebGLRenderer): void {
      if (served) reveal.fit(camera, now.at.y - work.position.y, now.away * (box.h / display.h));
      renderer.getDrawingBufferSize(larder.aura.size).divideScalar(renderer.getPixelRatio());
      const shadows = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.needsUpdate = true;
      renderer.clear();
      renderer.render(scene, camera);
      renderer.shadowMap.needsUpdate = shadows;
    },
  };
}
const tmp3 = new THREE.Vector3(), tmp = new THREE.Color(), OIL = new THREE.Color(0xf59a14), SOY = new THREE.Color(0x3a1808), WINE = new THREE.Color(0xd08c08), WATER = new THREE.Color(0xcfeaf0), MILK = new THREE.Color(0xfff2dc);
const mat4 = new THREE.Matrix4(), rot = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler();

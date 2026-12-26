import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { relief } from '../core/surface';
import { Kit, place as at } from '../props/kit';

/**
 * 주방 한 칸. 1 = 약 13cm이고 상판이 y=0, 벽이 z=-2.6이다.
 * 왼쪽부터 냉장고, 양념 트레이, 도마 자리, 볼 자리, 인덕션이 있고 위에 찬장 셋, 아래에 도구장이 있다.
 */
export type PlaceId = 'veg' | 'herb' | 'grain' | 'fridge' | 'tray' | 'low' | 'side';
export interface View { at: THREE.Vector3; dir: THREE.Vector3; w: number; h: number }
interface Door { pivot: THREE.Group; turn: number }
export interface Place {
  id: PlaceId; label: string; view: View;
  /** 누를 수 있는 앞면 */
  hit: THREE.Box3;
  doors: Door[];
  /** 문이 열렸을 때만 보이는 속 */
  inside: THREE.Group;
  /** 물건을 놓는 자리 */
  slots: Record<string, THREE.Vector3>;
  /** 마우스를 올렸을 때 테두리가 빛나는 겉면 */
  skins: THREE.Object3D[];
  open: number; speed: number; want: number; ajar: number;
}
type P3 = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WALL = -2.6, FRONT = 2.1, FLOOR = -6;
const CREAM = 0xf0e9db, SEA = 0x5b7f86, OAK = 0xd9b483, BRASS = 0xc99f56, STEEL = 0xc4c9cc;
/** 조리하는 자리. 인덕션에서는 그릇 바닥(0.46)이 유리판에 닿도록 내린다 */
export const SPOT = { board: V(0.75, 0, 0.55), bowl: V(3.32, 0, 0.7), hob: V(6.62, -0.435, 0.25) };

const paint = (extra: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, ...extra });

export function createRoom(scene: THREE.Scene) {
  const M = {
    satin: paint({ roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.4 }), wall: paint({ roughness: 0.92 }), wood: relief(paint({ roughness: 0.58 }), 'wood'), quartz: relief(paint({ roughness: 0.38 }), 'quartz', true),
    tile: relief(paint({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 }), 'glaze', true), brass: paint({ roughness: 0.3, metalness: 0.95 }), steel: relief(paint({ roughness: 0.3, metalness: 0.9 }), 'brushed'),
    black: paint({ roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04 }), dull: paint({ roughness: 0.6 }), plastic: paint({ roughness: 0.32, clearcoat: 0.5 }),
  };
  type Skin = keyof typeof M;
  /** 재질별로 모아 한 번에 붙인다 */
  const build = (into: THREE.Object3D, make: (o: { slab: (m: Skin, w: number, h: number, d: number, p: P3, color: number, round?: number, jitter?: number, rot?: P3) => void; kit: (m: Skin) => Kit }) => void) => {
    const kits = new Map<Skin, Kit>(), kit = (m: Skin) => { let k = kits.get(m); if (!k) kits.set(m, (k = new Kit(700 + kits.size))); return k; };
    make({ kit, slab: (m, w, h, d, p, color, round = 0.03, jitter = 0, rot = [0, 0, 0]) => { kit(m).add(round ? new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2.05, h / 2.05, d / 2.05)) : new THREE.BoxGeometry(w, h, d), color, at(p, rot), jitter); } });
    for (const [m, k] of kits) into.add(k.mesh(M[m]));
  };
  const glow = (color: number, power: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
  const warm = glow(0xffdca8, 1.6), cool = glow(0xf2fbff, 1.5);

  // ── 벽과 바닥, 상판
  build(scene, ({ slab, kit }) => {
    slab('wall', 60, 22, 0.1, [0, 5, WALL - 0.12], 0xe9e0d0, 0);
    slab('wood', 60, 0.1, 22, [0, FLOOR - 0.05, 8], 0xb98a5c, 0);
    for (let i = 0; i < 12; i++) slab('dull', 60, 0.006, 0.02, [0, FLOOR + 0.004, -2 + i * 1.3], 0x7a5836, 0);
    // 어긋나게 붙인 벽 타일. 조리대와 찬장 사이만 붙인다
    slab('wall', 15.1, 3.75, 0.04, [1.42, 1.85, WALL - 0.03], 0xcfc7b8, 0);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 17; x++) {
      const left = -6.12 + x * 0.93 - (y % 2) * 0.465, a = Math.max(-6.1, left), b = Math.min(8.95, left + 0.9);
      if (b - a > 0.08) slab('tile', b - a, 0.43, 0.06, [(a + b) / 2, 0.24 + y * 0.462, WALL + 0.01], [0xe6efec, 0xdde9e6, 0xeef3ef, 0xe2ebe9][(x * 7 + y * 5) % 4], 0.03, 0.02);
    }
    slab('quartz', 15.12, 0.34, 4.95, [1.42, -0.17, -0.12], 0xece7dd, 0.05);
    slab('quartz', 15.1, 0.02, 0.06, [1.42, 0.01, WALL + 0.03], 0xdcd6ca, 0);
    // 오븐과 걸레받이
    slab('dull', 15.1, 0.62, 3.9, [1.42, FLOOR + 0.31, -0.5], 0x33403f, 0);
    slab('satin', 0.09, 5, 4.6, [8.93, -2.9, -0.3], SEA, 0.02);
    slab('satin', 0.09, 5, 4.6, [-6.09, -2.9, -0.3], SEA, 0.02);
    // 붙박이 오븐
    slab('black', 4.3, 4.2, 0.16, [6.7, -3.2, FRONT - 0.02], 0x17191b, 0.05);
    slab('steel', 4.3, 0.62, 0.17, [6.7, -0.78, FRONT - 0.01], STEEL, 0.04);
    slab('black', 1.25, 0.34, 0.02, [6.7, -0.78, FRONT + 0.085], 0x101214, 0.01);
    for (const x of [5.1, 5.75, 7.65, 8.3]) kit('steel').add(new THREE.CylinderGeometry(0.15, 0.17, 0.16, 28), STEEL, at([x, -0.78, FRONT + 0.15], [Math.PI / 2, 0, 0]));
    kit('steel').rod([4.95, -1.5, FRONT + 0.3], [8.45, -1.5, FRONT + 0.3], 0.06, 0.06, STEEL, 0, 16); for (const x of [5.1, 8.3]) kit('steel').rod([x, -1.5, FRONT + 0.05], [x, -1.5, FRONT + 0.3], 0.04, 0.04, STEEL, 0, 12);
    slab('black', 3.5, 2.3, 0.02, [6.7, -3.2, FRONT + 0.07], 0x2a2320, 0.05);
    for (const y of [-3.7, -3]) kit('steel').rod([5.2, y, FRONT + 0.085], [8.2, y, FRONT + 0.085], 0.012, 0.012, 0x6a6662, 0, 6);
    // 찬장 위 몰딩과 슬림 후드
    slab('satin', 15.1, 0.42, 2.5, [1.42, 8.42, WALL + 1.2], CREAM, 0.03);
    slab('steel', 4.3, 0.3, 2.9, [6.62, 3.42, WALL + 1.46], STEEL, 0.04);
    slab('dull', 3.7, 0.02, 2.1, [6.62, 3.265, WALL + 1.5], 0x5c6264, 0);
    for (let i = 0; i < 4; i++) kit('plastic').add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20), i ? 0x44494c : 0x4fb7a8, at([5.9 + i * 0.24, 3.42, WALL + 2.92], [Math.PI / 2, 0, 0]));
    // 콘센트와 걸어 둔 행주, 국자들
    slab('plastic', 0.52, 0.52, 0.05, [-0.55, 1.9, WALL + 0.06], 0xf7f4ec, 0.05); for (const x of [-0.65, -0.45]) kit('dull').add(new THREE.CylinderGeometry(0.028, 0.028, 0.01, 12), 0x5a564e, at([x, 1.9, WALL + 0.09], [Math.PI / 2, 0, 0]));
    kit('brass').rod([1.2, 2.72, WALL + 0.26], [4.1, 2.72, WALL + 0.26], 0.035, 0.035, BRASS, 0, 14); for (const x of [1.35, 3.95]) kit('brass').rod([x, 2.72, WALL], [x, 2.72, WALL + 0.26], 0.028, 0.028, BRASS, 0, 10);
    hang(kit);
    // 오른쪽 창가
    slab('satin', 4.5, 5.4, 0.16, [11.8, 4.6, WALL + 0.02], 0xf7f3ea, 0.03);
    for (const x of [10.75, 12.85]) slab('dull', 0.02, 4.7, 0.02, [x, 4.6, WALL + 0.13], 0xcfc8ba, 0);
    slab('wood', 4.9, 0.16, 0.8, [11.8, 1.85, WALL + 0.35], OAK, 0.03);
  });
  function hang(kit: (m: Skin) => Kit): void {
    [1.62, 2.22, 2.82, 3.42].forEach((x, i) => {
      const z = WALL + 0.3; kit('brass').tube([[x, 2.78, z - 0.02], [x, 2.66, z + 0.04], [x, 2.56, z]], 0.014, BRASS, 6);
      kit(i % 2 ? 'steel' : 'wood').rod([x, 1.45, z], [x, 2.6, z], 0.035, 0.05, i % 2 ? STEEL : 0xb98a56, 0, 12);
      if (i === 0) kit('wood').add(new THREE.SphereGeometry(0.22, 24, 12).scale(0.8, 1.25, 0.25), 0xb98a56, at([x, 1.25, z]));
      if (i === 1) kit('steel').add(new THREE.SphereGeometry(0.24, 28, 14, 0, 6.3, 1.5, 1.7), STEEL, at([x, 1.3, z + 0.12], [0.5, 0, 0]));
      if (i === 2) kit('wood').add(new RoundedBoxGeometry(0.34, 0.6, 0.05, 2, 0.02), 0xc79a64, at([x, 1.2, z]));
      if (i === 3) for (let k = 0; k < 7; k++) { const a = k * Math.PI / 7; kit('steel').tube([[x, 1.55, z], [x + 0.17 * Math.cos(a), 1.2, z + 0.17 * Math.sin(a)], [x, 0.95, z], [x - 0.17 * Math.cos(a), 1.2, z - 0.17 * Math.sin(a)], [x, 1.55, z]], 0.009, STEEL, 5); }
    });
  }
  /** 테를 두른 문짝 하나. 가운데가 [x, y]이고 z가 앞면이다 */
  function front(slab: Parameters<Parameters<typeof build>[1]>[0]['slab'], kit: (m: Skin) => Kit, x: number, y: number, z: number, w: number, h: number, color: number, grip: 'middle' | 'left' | 'right' | 'none', low = false): void {
    const r = 0.36, W = w - 0.05, H = h - 0.05;
    slab('satin', W - 0.3, H - 0.3, 0.09, [x, y, z - 0.07], color, 0.01);
    for (const s of [-1, 1]) { slab('satin', r, H, 0.15, [x + s * (W - r) / 2, y, z - 0.04], color, 0.018); slab('satin', W - r * 2 + 0.02, r, 0.148, [x, y + s * (H - r) / 2, z - 0.04], color, 0.018); }
    if (grip === 'none') return;
    const across = grip === 'middle', gx = across ? x : x + (grip === 'left' ? -1 : 1) * (W / 2 - 0.18), gy = across ? y : low ? y + H / 2 - 0.95 : y - H / 2 + 0.95, long = across ? 0.55 : 0.5;
    const a: P3 = across ? [gx - long, gy, z + 0.2] : [gx, gy - long, z + 0.2], b: P3 = across ? [gx + long, gy, z + 0.2] : [gx, gy + long, z + 0.2];
    kit('brass').rod(a, b, 0.045, 0.045, BRASS, 0, 16);
    for (const p of [a, b]) kit('brass').add(new THREE.SphereGeometry(0.045, 14, 10), BRASS, at(p)).rod([p[0] * 0.94 + gx * 0.06, p[1] * 0.94 + gy * 0.06, z + 0.02], [p[0] * 0.94 + gx * 0.06, p[1] * 0.94 + gy * 0.06, z + 0.2], 0.032, 0.03, BRASS, 0, 12);
  }
  // 창밖의 바다
  const outside = document.createElement('canvas'), pane = new THREE.CanvasTexture(outside);
  outside.width = 256; outside.height = 320;
  pane.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(4.05, 4.95), new THREE.MeshBasicMaterial({ map: pane, toneMapped: false }));
  glass.position.set(11.8, 4.6, WALL + 0.11);
  scene.add(glass);
  build(scene, ({ slab }) => { slab('satin', 0.14, 5, 0.12, [11.8, 4.6, WALL + 0.16], 0xf7f3ea, 0.02); slab('satin', 4.1, 0.12, 0.12, [11.8, 5.2, WALL + 0.16], 0xf7f3ea, 0.02); });

  // ── 인덕션: 검은 유리와 화구 표시, 켜지면 붉게 달아오른다
  const ring = document.createElement('canvas');
  ring.width = ring.height = 512;
  { const c = ring.getContext('2d')!; c.translate(256, 256); const g = c.createRadialGradient(0, 0, 60, 0, 0, 250); g.addColorStop(0, 'rgba(255,40,10,0.1)'); g.addColorStop(0.55, 'rgba(255,46,14,0.3)'); g.addColorStop(0.88, 'rgba(255,72,24,0.95)'); g.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 250, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,110,60,0.7)'; c.lineWidth = 3; for (let r = 90; r < 235; r += 17) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } }
  const heatMap = new THREE.CanvasTexture(ring);
  heatMap.colorSpace = THREE.SRGBColorSpace;
  const heat = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: heatMap, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  heat.position.set(SPOT.hob.x, 0.034, SPOT.hob.z);
  build(scene, ({ slab, kit }) => {
    slab('black', 4.3, 0.05, 3.95, [6.62, 0.005, 0.02], 0x0d0f11, 0.02);
    slab('steel', 4.36, 0.03, 4.01, [6.62, 0.004, 0.02], STEEL, 0.012);
    const line = (r: number, x: number, z: number) => kit('dull').add(new THREE.RingGeometry(r - 0.012, r, 72), 0xb9bdbf, at([x, 0.0325, z], [-Math.PI / 2, 0, 0]));
    line(1.3, SPOT.hob.x, SPOT.hob.z); line(0.62, SPOT.hob.x, SPOT.hob.z);
    for (let i = 0; i < 5; i++) { const x = 5.75 + i * 0.44; if (i !== 2) line(0.085, x, 1.78); }
    for (const x of [5.75, 7.51]) kit('dull').box(0.08, 0.002, 0.012, [x, 0.033, 1.78], 0xd8dcde);
    kit('dull').box(0.012, 0.002, 0.08, [7.51, 0.033, 1.78], 0xd8dcde);
  });
  const digit = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
  const screen = document.createElement('canvas'), shown = new THREE.CanvasTexture(screen);
  screen.width = 128; screen.height = 66;
  shown.colorSpace = THREE.SRGBColorSpace;
  digit.material.map = shown;
  digit.position.set(6.63, 0.036, 1.78);
  scene.add(heat, digit);
  let level = -1;
  const show = (n: number) => { // 화력 숫자
    if (n === level) return;
    level = n;
    const c = screen.getContext('2d')!, on = [[1, 1, 1, 0, 1, 1, 1], [0, 0, 1, 0, 0, 1, 0], [1, 0, 1, 1, 1, 0, 1], [1, 0, 1, 1, 0, 1, 1], [0, 1, 1, 1, 0, 1, 0], [1, 1, 0, 1, 0, 1, 1], [1, 1, 0, 1, 1, 1, 1], [1, 0, 1, 0, 0, 1, 0], [1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 0, 1, 1]][n];
    c.clearRect(0, 0, 128, 66);
    c.shadowColor = '#ff3a1a'; c.shadowBlur = 8; c.strokeStyle = '#ff6a44'; c.lineWidth = 5; c.lineCap = 'round';
    const L = 50, R = 78, T = 9, C = 33, B = 57, bars = [[L, T, R, T], [L, T, L, C], [R, T, R, C], [L, C, R, C], [L, C, L, B], [R, C, R, B], [L, B, R, B]];
    bars.forEach(([a, b, x, y], i) => { if (!on[i]) return; const h = a === x, g = 4; c.beginPath(); c.moveTo(a + (h ? 0 : g), b + (h ? g : 0)); c.lineTo(x - (h ? 0 : g), y - (h ? g : 0)); c.stroke(); });
    shown.needsUpdate = true;
  };
  show(0);

  // ── 찬장, 냉장고, 도구장, 트레이
  const places = {} as Record<PlaceId, Place>;
  const add = (id: PlaceId, label: string, hit: THREE.Box3, view: View, slots: Record<string, THREE.Vector3>): Place => {
    const inside = new THREE.Group();
    inside.visible = false;
    scene.add(inside);
    return (places[id] = { id, label, hit, view, doors: [], skins: [], inside, slots, open: 0, speed: 0, want: 0, ajar: 0 });
  };
  /** 문짝. side가 -1이면 왼쪽에 경첩이 달린다 */
  const leaf = (p: Place, side: -1 | 1, x: number, y: number, z: number, w: number, h: number, color: number, turn: number, low = false) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    build(pivot, ({ slab, kit }) => { front(slab, kit, -side * w / 2, y, 0.06, w, h, color, side < 0 ? 'right' : 'left', low); for (const s of [-1, 1]) kit('steel').add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20), STEEL, at([-side * 0.17, y + s * (h / 2 - 0.55), -0.13], [Math.PI / 2, 0, 0])); });
    scene.add(pivot);
    p.skins.push(pivot);
    p.doors.push({ pivot, turn: side * turn });
  };
  const TOP = 8.2, LOW = 3.6, DEEP = 2.2, STRONG = 1.95;
  const uppers: [PlaceId, string, number, [string, number][][]][] = [
    ['veg', '채소 찬장', -3.6, [[['대파', -0.85], ['버섯', 1.45]], [['채소', -1.35], ['무', 0.85]], [['양파', -1.2], ['감자', 1.05]]]],
    ['herb', '향채와 과일 찬장', 1.42, [[['허브', -1.78], ['코코넛밀크', -0.94], ['마늘', 0.3], ['고추', 1.76]], [['토마토', -1.45], ['레몬', 0.2], ['생강', 1.62]]]],
    ['grain', '곡물과 면 찬장', 6.44, [[['빵', -1.3], ['또띠아', 0.38], ['김', 1.68]], [['밀가루', -1.88], ['쌀', -0.98], ['빵가루', -0.14], ['파스타면', 0.6], ['국수', 1.6]]]],
  ];
  for (const [id, label, x, rows] of uppers) {
    const slots: Record<string, THREE.Vector3> = {}, pitch = (TOP - LOW - 0.1) / rows.length, base = id === 'grain' ? 3.6 : LOW;
    rows.forEach((row, i) => row.forEach(([name, dx]) => { slots[name] = V(x + dx, base + 0.1 + pitch * (rows.length - 1 - i), WALL + 1.12); }));
    const p = add(id, label, new THREE.Box3(V(x - 2.48, LOW, WALL), V(x + 2.48, TOP, WALL + DEEP + 0.35)), { at: V(x, (TOP + LOW) / 2 - 0.05, WALL + 1), dir: V(0, id === 'grain' ? 0.2 : 0.07, 1), w: 5.3, h: 4.9 }, slots);
    const shell = new THREE.Group();
    scene.add(shell);
    build(shell, ({ slab }) => {
      for (const s of [-1, 1]) slab('satin', 0.08, TOP - LOW, DEEP, [x + s * 2.45, (TOP + LOW) / 2, WALL + DEEP / 2], CREAM, 0.01);
      slab('satin', 4.98, 0.09, DEEP, [x, LOW + 0.045, WALL + DEEP / 2], CREAM, 0.01); slab('satin', 4.98, 0.09, DEEP, [x, TOP - 0.045, WALL + DEEP / 2], CREAM, 0.01);
    });
    build(p.inside, ({ slab, kit }) => {
      slab('wood', 4.86, TOP - LOW - 0.1, 0.05, [x, (TOP + LOW) / 2, WALL + 0.06], OAK, 0);
      for (const s of [-1, 1]) kit('wood').add(new THREE.BoxGeometry(TOP - LOW - 0.1, 0.02, DEEP - 0.1), OAK, at([x + s * 2.4, (TOP + LOW) / 2, WALL + DEEP / 2], [0, 0, Math.PI / 2]));
      for (let i = 0; i < rows.length; i++) slab('wood', 4.8, 0.09, DEEP - (i ? 0.16 : 0.1), [x, base + 0.055 + pitch * i, WALL + DEEP / 2 - 0.03], 0xe0bd8c, 0.02);
    });
    for (let i = 0; i < rows.length; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.03, 0.06), warm); bar.position.set(x, base + pitch * (i + 1) - 0.03, WALL + DEEP - 0.28); p.inside.add(bar); }
    for (const s of [-1, 1] as const) leaf(p, s, x + s * 2.48, (TOP + LOW) / 2, WALL + DEEP + 0.1, 2.47, TOP - LOW, CREAM, STRONG);
  }
  // 찬장 밑 조명
  const strip = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.03, 0.08), warm);
  strip.position.set(-1.1, 3.57, WALL + 1.6);
  scene.add(strip);

  // 냉장고: 위는 냉장실, 아래는 냉동실
  const FX = -8.62, FW = 4.86, FZ = 2.2;
  const fridge = add('fridge', '냉장고', new THREE.Box3(V(FX - FW / 2, -0.35, WALL), V(FX + FW / 2, 8.35, FZ + 0.6)), { at: V(FX, 4.15, 0.6), dir: V(0.03, 0.08, 1), w: 5.4, h: 7 }, {});
  const shelves = [5.62, 3.72, 1.72];
  [[['우유', -1.25], ['생크림', -0.3], ['콩물', 0.7]], [['달걀', -0.85], ['두부', 0.95]], [['김치', -1.38], ['버터', 0], ['치즈', 1.32]]].forEach((row, i) => row.forEach(([name, dx]) => { fridge.slots[name as string] = V(FX + (dx as number), shelves[i], 0.85); }));
  build(scene, ({ slab, kit }) => {
    for (const s of [-1, 1]) slab('satin', 0.16, 14.1, FZ - WALL, [FX + s * (FW / 2 - 0.08), 1.2, (FZ + WALL) / 2], 0xdfe3e0, 0.05);
    slab('satin', FW, 0.2, FZ - WALL, [FX, 8.2, (FZ + WALL) / 2], 0xdfe3e0, 0.05); slab('satin', FW - 0.1, 0.3, FZ - WALL - 0.1, [FX, -0.32, (FZ + WALL) / 2], 0xdfe3e0, 0.03);
    slab('satin', FW - 0.03, 5.15, 0.3, [FX, -3.05, FZ + 0.18], 0xe4e8e4, 0.09); slab('dull', FW - 0.3, 0.4, 0.3, [FX, FLOOR + 0.2, FZ - 0.1], 0x3a3f40, 0.02);
    kit('steel').rod([FX - 1.7, -0.95, FZ + 0.58], [FX + 1.7, -0.95, FZ + 0.58], 0.065, 0.065, STEEL, 0, 16); for (const s of [-1, 1]) kit('steel').rod([FX + s * 1.55, -0.95, FZ + 0.3], [FX + s * 1.55, -0.95, FZ + 0.58], 0.05, 0.05, STEEL, 0, 12);
  });
  const IN = FW - 0.42, clear = new THREE.MeshPhysicalMaterial({ color: 0xdff4f2, transparent: true, opacity: 0.3, roughness: 0.04, clearcoat: 1, depthWrite: false });
  build(fridge.inside, ({ slab, kit }) => {
    slab('plastic', IN, 8.3, 0.1, [FX, 3.95, -1.35], 0xf3f7f6, 0.02); for (const s of [-1, 1]) slab('plastic', 0.06, 8.3, 3.5, [FX + s * IN / 2, 3.95, 0.4], 0xf6f9f8, 0.02);
    slab('plastic', IN, 0.08, 3.5, [FX, 8.06, 0.4], 0xf6f9f8, 0.02); slab('plastic', IN, 0.08, 3.5, [FX, -0.12, 0.4], 0xf6f9f8, 0.02);
    for (const y of shelves) { slab('steel', IN - 0.04, 0.09, 0.05, [FX, y - 0.05, 1.98], 0xd8dcde, 0.015); for (const s of [-1, 1]) slab('plastic', 0.09, 0.07, 3.2, [FX + s * (IN / 2 - 0.07), y - 0.09, 0.35], 0xe6eceb, 0.02); }
    for (let i = 0; i < 9; i++) kit('dull').box(1.6, 0.03, 0.02, [FX, 6.9 + i * 0.09, -1.29], 0xd4dcdb);
    for (const s of [-1, 1]) { slab('plastic', IN / 2 - 0.12, 0.1, 0.06, [FX + s * IN / 4, 1.32, 1.95], 0xe9f1ef, 0.03); slab('plastic', 0.8, 0.09, 0.09, [FX + s * IN / 4, 1.12, 2], 0xcfd8d6, 0.03); }
  });
  for (const y of shelves) { const s = new THREE.Mesh(new THREE.BoxGeometry(IN - 0.06, 0.05, 3.2), clear); s.position.set(FX, y - 0.028, 0.36); s.renderOrder = 3; s.receiveShadow = true; fridge.inside.add(s); }
  for (const s of [-1, 1]) { const box = new THREE.Mesh(new RoundedBoxGeometry(IN / 2 - 0.1, 1.28, 3, 2, 0.08), clear); box.position.set(FX + s * IN / 4, 0.62, 0.45); box.renderOrder = 4; fridge.inside.add(box); }
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 0.24), cool);
  bulb.position.set(FX, 8, 1.2);
  fridge.inside.add(bulb);
  { // 냉장실 문. 안쪽에 문 선반이 있다
    const pivot = new THREE.Group(), H = 8.55, w = FW - 0.03;
    pivot.position.set(FX - w / 2, 0, FZ + 0.18);
    build(pivot, ({ slab, kit }) => {
      slab('satin', w, H, 0.3, [w / 2, 4, 0], 0xe4e8e4, 0.09); slab('dull', w - 0.2, H - 0.2, 0.06, [w / 2, 4, -0.17], 0xaab2b1, 0.02); slab('plastic', w - 0.5, H - 0.5, 0.08, [w / 2, 4, -0.2], 0xf4f7f6, 0.03);
      kit('steel').rod([w - 0.42, 1, 0.42], [w - 0.42, 5, 0.42], 0.065, 0.065, STEEL, 0, 16); for (const y of [1.2, 4.8]) kit('steel').rod([w - 0.42, y, 0.1], [w - 0.42, y, 0.42], 0.05, 0.05, STEEL, 0, 12);
      slab('black', 0.9, 0.34, 0.02, [w / 2, 6.9, 0.152], 0x1b2225, 0.05);
      for (const y of [0.9, 3.1, 5.3]) { slab('plastic', w - 0.7, 0.07, 0.62, [w / 2, y, -0.52], 0xeef3f2, 0.03); slab('plastic', w - 0.7, 0.5, 0.05, [w / 2, y + 0.25, -0.82], 0xe2ecea, 0.03); }
      const colors = [0x8fc7d6, 0xe9a34a, 0x7fae5a, 0xd96a4a, 0xf0dc9a];
      [0.9, 3.1].forEach((y, r) => { for (let i = 0; i < 4; i++) { const x = 0.85 + i * 1.02, h = 1 + 0.35 * ((i + r) % 2); kit('plastic').add(new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.26, 0.05], [0.26, h * 0.68], [0.12, h * 0.86], [0.11, h], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)), 28), colors[(i + r * 2) % 5], at([x, y + 0.05, -0.52])).add(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 24), 0xf4f1e8, at([x, y + 0.08 + h, -0.52])); } });
    });
    const led = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.06), glow(0x9fe8f4, 1.2));
    led.position.set(w / 2, 6.9, 0.165);
    pivot.add(led);
    scene.add(pivot);
    fridge.skins.push(pivot);
    fridge.doors.push({ pivot, turn: -1.92 });
  }

  // 아랫장 둘. 가운데는 위 칸에 냄비와 후라이팬, 아래 칸에 찜기와 도마와 칼. 왼쪽에는 나머지 도구
  const cabinet = (id: 'low' | 'side', label: string, x: number, w: number, shelf: number, view: number, slots: Record<string, THREE.Vector3>) => {
    const p = add(id, label, new THREE.Box3(V(x - w / 2, -5.4, -2), V(x + w / 2, -0.36, FRONT + 0.3)), { at: V(x, -2.72, 0.9), dir: V(0, 0.2, 1), w: view, h: 5.9 }, slots);
    build(scene, ({ slab }) => { for (const s of [-1, 1]) slab('satin', 0.08, 5, 4, [x + s * (w / 2 - 0.03), -2.9, 0], SEA, 0.01); });
    build(p.inside, ({ slab, kit }) => {
      slab('wood', w - 0.12, 4.95, 0.06, [x, -2.9, -1.75], OAK, 0); for (const s of [-1, 1]) kit('wood').add(new THREE.BoxGeometry(4.95, 0.02, 3.8), OAK, at([x + s * (w / 2 - 0.08), -2.9, 0.1], [0, 0, Math.PI / 2]));
      slab('wood', w - 0.14, 0.1, 3.75, [x, -5.25, 0.1], 0xe0bd8c, 0.02); slab('wood', w - 0.14, 0.1, 3.35, [x, shelf - 0.07, -0.08], 0xe0bd8c, 0.02);
    });
    for (const y of [-0.44, shelf - 0.15]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.65, 0.03, 0.06), warm); bar.position.set(x, y, 1.4); p.inside.add(bar); }
    for (const s of [-1, 1] as const) leaf(p, s, x + s * w / 2, -2.9, FRONT - 0.03, w / 2, 5, SEA, 1.95, true);
  };
  cabinet('low', '가운데 아랫장', 0.95, 6.95, -2.78, 7.6, { pot: V(-0.95, -2.78, 0.1), pan: V(1.8, -1.74, -0.95), steamer: V(-0.95, -5.2, 0.35), board: V(2, -5.2, 0.55) });
  cabinet('side', '왼쪽 아랫장', -4.32, 3.42, -2.78, 5.9, { fryer: V(-4.55, -2.78, 0.1), tray: V(-4.35, -5.2, 0.7), grill: V(-4.6, -4.1, -1.1) });

  // 양념 트레이: 계단처럼 놓여 뒤쪽 병도 다 보인다
  const TX = -3.5;
  const tray = add('tray', '양념 트레이', new THREE.Box3(V(TX - 2.55, 0, -2.4), V(TX + 2.55, 3.1, 1)), { at: V(TX, 1.22, -0.9), dir: V(0, 0.42, 1), w: 5.7, h: 3.9 }, {});
  tray.inside.visible = true;
  const stand = new THREE.Group();
  scene.add(stand);
  tray.skins.push(stand);
  build(stand, ({ slab }) => {
    const wood = 0xc4945e;
    slab('wood', 5.1, 0.1, 3.1, [TX, 0.05, -0.78], wood, 0.03); slab('wood', 5.1, 0.42, 0.98, [TX, 0.3, -0.95], wood, 0.03); slab('wood', 5.1, 1.16, 0.92, [TX, 0.66, -1.86], wood, 0.03);
    for (const s of [-1, 1]) slab('wood', 0.09, 0.34, 3.14, [TX + s * 2.55, 0.17, -0.78], 0xb4844e, 0.03);
    for (const [y, z] of [[0.17, 0.76], [0.62, -0.47], [1.37, -1.41]] as const) slab('wood', 5.1, y > 0.2 ? 0.14 : 0.3, 0.07, [TX, y > 0.2 ? y - 0.08 : 0.16, z], 0xb4844e, 0.025);
  });
  const line = (names: string, y: number, z: number, wide = 4.4) => names.split(' ').forEach((n, i, all) => { tray.slots[n] = V(TX + (i / (all.length - 1) - 0.5) * wide, y, z); });
  line('간장 식초 식용유 올리브유 참기름 맛술 화이트와인', 1.245, -1.88);
  for (const [n, x] of [['고추장', -1.5], ['된장', -0.52], ['고추냉이', 0.44], ['마요네즈', 1.4]] as const) tray.slots[n] = V(TX + x, 0.51, -0.95);
  line('소금 후추 설탕 고춧가루 카레가루 강황 참깨', 0.1, 0.12, 4.3);

  // ── 빛: 문을 연 곳을 비추는 등 하나를 옮겨 쓴다
  const lamp = new THREE.PointLight(0xfff0d8, 0, 9, 1.4), under = new THREE.PointLight(0xffdfb4, 6, 9, 1.6);
  under.position.set(2.2, 3.2, -1.5);
  scene.add(lamp, under);
  return {
    places, clear,
    /** 창밖을 낮이나 밤으로 바꾼다 */
    night(dark: boolean): void {
      const c = outside.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, 190);
      for (const [k, color] of dark ? [[0, '#0f1838'], [1, '#2c3f6e']] as const : [[0, '#8cc6ee'], [1, '#e6f3f2']] as const) g.addColorStop(k, color);
      c.fillStyle = g; c.fillRect(0, 0, 256, 190);
      const s = c.createLinearGradient(0, 190, 0, 320);
      for (const [k, color] of dark ? [[0, '#26406a'], [1, '#0f2446']] as const : [[0, '#5fb4c8'], [0.6, '#46a3b2'], [1, '#e6d8b0']] as const) s.addColorStop(k, color);
      c.fillStyle = s; c.fillRect(0, 190, 256, 130);
      if (dark) for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,240,${0.3 + 0.6 * Math.abs(Math.sin(i * 9))})`; c.fillRect((i * 67) % 256, (i * 41) % 170, 1.6, 1.6); }
      else for (const [x, y, r] of [[60, 70, 20], [84, 62, 26], [112, 72, 18], [190, 112, 14], [208, 106, 18]]) { c.fillStyle = 'rgba(255,255,255,0.72)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
      for (let i = 0; i < 26; i++) { c.fillStyle = dark ? 'rgba(190,210,255,0.22)' : 'rgba(255,255,255,0.4)'; c.fillRect((i * 83) % 240, 196 + ((i * 29) % 76), 10 + (i % 5) * 5, 1.4); }
      pane.needsUpdate = true;
    },
    /** 인덕션의 화력 0~1 */
    fire(power: number, pulse: number): void { heat.material.opacity = Math.min(1, power * (0.86 + 0.1 * pulse)); show(Math.round(power * 9)); },
    /** 한 곳만 열고 나머지는 닫는다 */
    open(id: PlaceId | null): void { for (const p of Object.values(places)) p.want = p.id === id ? 1 : 0; },
    update(dt: number): void {
      let lit: Place | null = null;
      for (const p of Object.values(places)) {
        if (!p.doors.length) continue;
        const goal = p.want || p.ajar * 0.09; // 마우스를 올리면 살짝 열린다
        p.speed += ((goal - p.open) * 46 - p.speed * (p.want ? 10.5 : 13)) * Math.min(dt, 0.04);
        p.open = Math.max(0, p.open + p.speed * Math.min(dt, 0.04));
        if (p.open === 0) p.speed = 0;
        for (const d of p.doors) d.pivot.rotation.y = d.turn * p.open;
        p.inside.visible = p.open > 0.004;
        if (p.open > 0.004 && (!lit || p.open > lit.open)) lit = p;
      }
      lamp.intensity = lit ? (lit.id === 'fridge' ? 8 : 7) * Math.min(1, lit.open) : 0;
      if (lit) { lamp.color.set(lit.id === 'fridge' ? 0xf2fbff : 0xfff0d8); lamp.position.copy(lit.view.at).add(V(0, lit.id === 'fridge' ? 1.6 : 0.6, lit.id === 'fridge' ? 2.4 : 2.6)); }
    },
  };
}
export type Room = ReturnType<typeof createRoom>;

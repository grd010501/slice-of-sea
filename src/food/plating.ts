import * as THREE from 'three';
import type { Menu } from '../play/menus';
import { Kit, place } from '../props/kit';
import { ball, bread, fry } from './bits';
import { type Bite, type Dress, bite, isFish, pieces, scatter, scores, shape, steak, whole } from './cast';
import { Clay, V, lerp, mix, noise } from './clay';
import { type Heap, noodles, rice } from './grain';
import { liquid } from './liquid';
import { foodMaterial, foodState } from './material';
import { meatOf } from './meat';
import { nigiri } from './nigiri';
import { type Batch, batch, bitBite, put } from './stand';

export interface Ware { glazed: THREE.Material; wood: THREE.Material; iron: THREE.Material; environment: THREE.Texture | null }
/** 국물의 색과 맑은 정도 */
export function brothOf(name: string): { color: number; clear: number } {
  const t: [RegExp, number, number][] = [[/매운|해물탕|꽃게탕/, 0xc02a08, 0.22], [/부야베스/, 0xd0561a, 0.25], [/조림/, 0x8a3c18, 0.3], [/카레/, 0xe09a2c, 0.05], [/비스크/, 0xe0783c, 0.03], [/차우더/, 0xf6ead0, 0.03], [/스튜|수프/, 0x9a5228, 0.12], [/감바스/, 0xf09010, 0.6], [/물회/, 0xcc3210, 0.35], [/대구탕/, 0xe0a070, 0.5], [/미역국/, 0xc8c088, 0.6], [/육수/, 0xc89a50, 0.6], [/뮐|굴국밥|죽/, 0xf0e6c8, 0.3], [/보양/, 0xc8a05c, 0.55], [/콩국수/, 0xf6ecd0, 0.03]];
  const f = t.find(([re]) => re.test(name));
  return f ? { color: f[1], clear: f[2] } : { color: 0xf0e4c0, clear: 0.62 };
}
/** 양념이 배는 색. 없으면 배지 않는다 */
export function sauceOf(m: Menu): [number, number] {
  const n = m.name;
  return /초무침|냉채|샐러드|세비체/.test(n) ? [0xe8d8a8, 0.12] : /무침|오징어 볶음/.test(n) ? [0xc42404, 1] : /게장/.test(n) ? [0x5a2a10, 0.5] : /육포|데리야키|간장찜|장어 덮밥|해삼 볶음/.test(n) ? [0x5a2408, 0.6] : /조림/.test(n) ? [0x8a3414, 0.6] : /찜/.test(n) ? [0x8a5426, 0.18] : /물회/.test(n) ? [0xc83c1c, 0.35] : /육회/.test(n) ? [0x9a3a20, 0.25] : /로제/.test(n) ? [0xf0906a, 0.4] : /먹물/.test(n) ? [0x141214, 0.85] : /소라 구이|전복 버터/.test(n) ? [0xa8642c, 0.2] : [0x6a3418, 0];
}
/** 밥의 색 */
export const riceTint = (name: string): number | undefined => (/먹물/.test(name) ? 0x24201f : /빠에야/.test(name) ? 0xf4c23c : /볶음밥/.test(name) ? 0xf6dc9a : /솥밥/.test(name) ? 0xf0dcb0 : /리소토/.test(name) ? 0xfaeccb : undefined);
export const noodleOf = (item: string): [number, number, number] => (item === '파스타면' ? [0xe8c468, 0xf6d884, 0.023] : [0xf4ecd8, 0xfffaee, 0.019]);

/** 완성한 요리를 그릇에 담는다. 폭은 약 2.2, 바닥이 y=0 */
export function plate(m: Menu, items: string[], ware: Ware): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group(), main = batch(), side = batch(), trash: (() => void)[] = [() => main.dispose(), () => side.dispose()], { name, style } = m, s = m.main, has = (x: string) => items.includes(x), is = (re: RegExp) => re.test(name);
  const own = <T extends THREE.BufferGeometry>(g: T) => { trash.push(() => g.dispose()); return g; };
  const vessel = (build: (k: Kit) => void, material = ware.glazed) => { const k = new Kit(77); build(k); const mesh = k.mesh(material); own(mesh.geometry); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); };
  const lathe = (k: Kit, p: number[][], c: THREE.ColorRepresentation, oval = 1) => k.add(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 72), c, place([0, 0, 0], [0, 0, 0], [oval, 1, 1]));
  const hash = [...name].reduce((a, c) => a + c.charCodeAt(0), 0), glaze = [0xfffaf0, 0xf0f6f4, 0xfaeeda, 0xe8f2f8][hash % 4], rim = [0x4f86a8, 0x8a6a4a, 0x5f8a7a, 0x3f6a98][hash % 4];
  /** 넓은 접시. 안쪽 바닥 높이는 0.07 */
  const dish = (oval = 1, c = glaze) => vessel((k) => { lathe(k, [[0, 0.07], [0.76, 0.07], [0.84, 0.095], [1.02, 0.16], [1.05, 0.155], [1.04, 0.13], [0.82, 0.04], [0.6, 0.03], [0.58, 0], [0, 0]], c, oval); lathe(k, [[1.0, 0.1575], [1.018, 0.1635], [1.032, 0.165]], rim, oval); });
  const bowl = (c = glaze) => vessel((k) => { lathe(k, [[0, 0.1], [0.4, 0.11], [0.72, 0.26], [0.9, 0.5], [0.96, 0.68], [0.99, 0.695], [1.015, 0.68], [0.96, 0.48], [0.77, 0.2], [0.5, 0.06], [0.48, 0], [0, 0]], c); lathe(k, [[1.0, 0.6], [1.008, 0.62], [1.012, 0.64]], rim); });
  const board = () => vessel((k) => { k.box(2.3, 0.09, 1.15, [0, 0.13, 0], 0xb8814a).box(0.12, 0.09, 1, [-0.8, 0.045, 0], 0x9a6838).box(0.12, 0.09, 1, [0.8, 0.045, 0], 0x9a6838); }, ware.wood);

  const add = (b: Bite, x: number, z: number, y: number, turn = 0, tilt = 0, to: Batch = main) => { const mesh = put(to.add(b.geo, b.glass), b, { x, z, turn }, y, tilt); group.add(mesh); return mesh; };
  const strew = (list: Bite[], room: number, y: number, seed = 1, to: Batch = main, keep: { x: number; z: number; r: number }[] = [], tilt = 0.12) => { const spots = scatter(list, room, seed + hash, keep); list.forEach((b, i) => add(b, spots[i].x, spots[i].z, y + spots[i].tier * 0.09, spots[i].turn, tilt * Math.sin(i * 2.1), to)); return spots.map((o, i) => ({ x: o.x, z: o.z, r: list[i].r })); };
  const garnish = (n: string, count: number, size = 1): Bite[] => Array.from({ length: count }, (_, i) => { const b = bitBite(n, i); return { ...b, s: b.s * size, r: b.r * size, h: b.h * size }; });
  const one = (n: string, x: number, z: number, y: number, turn = 0, size = 1, tilt = 0) => { const [b] = garnish(n, 1, size); add(b, x, z, y, turn, tilt, side); };
  /** 레몬 두 조각과 잎 */
  const trim = (x = 0.66, z = 0.3, y = 0.08) => { one('레몬', x, z, y, 0.4, 1.35, -0.25); one('레몬', x + 0.1, z - 0.22, y + 0.03, 1.4, 1.25, -0.5); one('허브', x - 0.06, z - 0.42, y, 2.2, 1.7); };
  const heap = (h: Heap, y: number) => { h.mesh.position.y = y; group.add(h.mesh); return h; };
  /** 국물을 채운다 */
  const pour = (level: number, r: number, color: number, clear: number) => { const l = liquid(ware.environment); l.color.set(color); l.set({ clear, foam: 0.16 }); l.mesh.position.y = level; l.mesh.scale.set(r, 1, r); group.add(l.mesh); trash.push(() => { l.mesh.geometry.dispose(); (l.mesh.material as THREE.Material).dispose(); }); for (const b of [main, side]) { b.state.uLevel.value = level; b.state.uMurk.value.set(color); b.state.uDeep.value = lerp(9, 2.2, clear); } return l; };
  const dressing = sauceOf(m);
  main.state.uSauce.value.set(dressing[0]);
  main.state.uSoak.value = dressing[1];
  if (is(/매운|해물탕|꽃게탕|부야베스/)) for (const b of [main, side]) { b.state.uSauce.value.set(brothOf(name).color); b.state.uSoak.value = b === main ? 0.3 : 0.2; }
  side.cook(0.35);
  const scallion = (n: number, room: number, y: number) => strew(garnish('대파', n, 0.8), room, y, 9, side);
  /** 곁들인 재료의 두 번째부터 */
  const extras = (how: Dress): Bite[] => m.needs.slice(1).flatMap(({ s: o }) => (['clam', 'mussel'].includes(o.id) ? whole(o).slice(0, 4) : pieces(o, how).slice(0, 4)));

  const cooked = (k: number, brown = 0, grill = 0) => { main.cook(k); main.state.uBrown.value = brown; main.state.uGrill.value = grill; };
  /** 칼집 넣은 통생선 */
  const fish = (x: number, z: number, size: number, turn: number, y = 0.075) => { const [b] = whole(s), k = scores(s, 4); k.lines.forEach((l, i) => main.state.uCuts.value[i].set(...l)); main.state.uDepth.value = k.depth; main.state.uMeat.value.set(k.meat); return add({ ...b, s: size }, x, z, y, turn); };

  if (is(/해마주/)) { // 유리병에 담근 술
    vessel((k) => { k.box(1.5, 0.08, 0.95, [0, 0.04, 0], 0xb8814a); }, ware.wood);
    const glass = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.13, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMap: ware.environment, envMapIntensity: 1.1, depthWrite: false, side: THREE.DoubleSide }), amber = new THREE.MeshPhysicalMaterial({ color: 0xa84a04, transparent: true, opacity: 0.74, roughness: 0.2, envMap: ware.environment, envMapIntensity: 0.2, depthWrite: false });
    const lat = (p: number[][], mat: THREE.Material, order: number) => { const o = new THREE.Mesh(own(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 64)), mat); o.renderOrder = order; o.position.set(-0.18, 0.08, 0); group.add(o); return o; };
    lat([[0, 0.03], [0.36, 0.03], [0.4, 0.08], [0.4, 0.78], [0, 0.78]], amber, 6);
    lat([[0, 0], [0.4, 0], [0.44, 0.06], [0.44, 0.9], [0.36, 1.06], [0.24, 1.14], [0.22, 1.34], [0.26, 1.38]], glass, 7).castShadow = true;
    trash.push(() => { glass.dispose(); amber.dispose(); });
    vessel((k) => { lathe(k, [[0, 1.4], [0.2, 1.4], [0.22, 1.42], [0.21, 1.56], [0, 1.57]], 0xb98a56); }, ware.wood);
    group.children[group.children.length - 1].position.set(-0.18, 0.02, 0);
    cooked(0.6);
    const [h] = whole(s); const o = main.add(h.geo); o.scale.setScalar(0.72); o.rotation.set(Math.PI / 2, 0, 0.15); o.position.set(-0.18, 0.47, 0); group.add(o); group.scale.setScalar(0.8);
    const cup = new Kit(5); lathe(cup, [[0, 0.03], [0.12, 0.03], [0.17, 0.1], [0.19, 0.22], [0.205, 0.22], [0.18, 0.08], [0.11, 0], [0, 0]], 0xf2ede2); const c = cup.mesh(ware.glazed); own(c.geometry); c.position.set(0.5, 0.08, 0.18); c.castShadow = true; group.add(c);
  } else if (style === 'sushi') {
    board();
    if (is(/봉초밥/)) for (let i = 0; i < 6; i++) { const g = nigiri(meatOf(s.id), i % 3); g.scale.set(0.98, 1.05, 1.15); g.position.set(-0.8 + i * 0.29, 0.175, -0.08); g.rotation.y = Math.PI / 2; group.add(g); }
    else for (let i = 0; i < 5; i++) { const g = nigiri(meatOf(s.id), i % 3); g.scale.setScalar(1.16); g.position.set(-0.86 + i * 0.4, 0.175, -0.06 + 0.02 * Math.sin(i * 3)); g.rotation.y = Math.PI / 2 - 0.22; group.add(g); }
    one('고추냉이', 0.92, 0.36, 0.175, 0.5, 0.9);
    strew(garnish('생강', 3, 0.9), 0.12, 0.175, 3, side); side.meshes.slice(-3).forEach((o) => { o.position.x += 0.62; o.position.z += 0.4; });
    one('허브', -0.95, 0.4, 0.175, 0.3, 1.4);
  } else if (style === 'bun') {
    dish(1, 0xf4ecdc);
    const br = batch(), slab = (part: Parameters<typeof bread>[0], y: number, x = 0, z = 0, turn = 0.4, k = 1) => { const b = bite(shape(`bread${part}`, () => bread(part)), k); return add(b, x, z, y, turn, 0, br); };
    trash.push(() => br.dispose());
    const leaves = (y: number, x = 0, room = 0.5, n = 7) => garnish('채소', n, 1.35).forEach((b, i) => { const a = i * (6.283 / n) + 0.4; add(b, x + Math.cos(a) * room, Math.sin(a) * room, y, -a, 0.05, side); });
    cooked(1, 1);
    side.cook(0);
    if (is(/타코/)) for (const [n, x] of [-0.36, 0.4].entries()) {
      { const t = slab('taco', 0.07, x, 0, 1.0 + 0.1 * n, 1.45); t.scale.z *= 0.72; t.rotateX(-0.16); }
      garnish('채소', 3, 0.9).forEach((b, i) => add(b, x - 0.17 + 0.17 * i, 0.3 - i * 0.28, 0.44, 1.0, 0.4, side));
      pieces(s, 'chunks').slice(0, 5).forEach((b, i) => add({ ...b, s: 0.84 }, x - 0.23 + 0.115 * i, 0.38 - i * 0.19, 0.46 + 0.03 * (i % 2), i, 0.3));
      one('토마토', x, 0.12, 0.52, 1, 0.62); one('레몬', x - 0.02, -0.3, 0.52, 0.4, 0.5, 0.6);
    } else if (is(/롤/)) {
      slab('roll', 0.075, 0, 0, 0.18, 1.08);
      garnish('채소', 5, 1).forEach((b, i) => add(b, -0.6 + i * 0.3, -0.02 + 0.09 * Math.sin(i * 2), 0.42, 0.3 + i, 0.2, side));
      cooked(1, 0.12); pieces(s, 'patty').concat(pieces(s, 'patty')).slice(0, 8).forEach((b, i) => add({ ...b, s: 0.58 }, -0.62 + i * 0.18, 0.02 - i * 0.03 + 0.07 * Math.sin(i * 2.4), 0.52 + 0.04 * (i % 2), i * 1.7, 0.25));
      one('마요네즈', 0.1, 0, 0.66, 0.4, 0.8);
    } else if (is(/토스트/)) {
      slab('toast', 0.075, 0, 0, 0.15, 1.35);
      garnish('토마토', 3, 1).forEach((b, i) => add(b, -0.45 + i * 0.44, -0.12, 0.25, i, 0, side));
      cooked(1, 0.55); for (let i = 0; i < 3; i++) add({ ...whole(s)[0], s: 0.78 }, -0.4 + i * 0.4, 0.06, 0.32, 1.2 + 0.1 * i, 0);
      one('허브', 0.36, 0.2, 0.42, 1, 1);
    } else {
      const bagel = is(/베이글/), low = slab(bagel ? 'bagelBottom' : 'bottom', 0.075, 0, 0, 0.4, 1.12);
      void low;
      leaves(0.25);
      if (bagel) { one('치즈', 0, 0, 0.29, 0.5, 2.2); cooked(0); pieces(s, 'slices').slice(0, 6).forEach((b, i) => add({ ...b, s: 0.9 }, Math.cos(i) * 0.3, Math.sin(i) * 0.3, 0.33 + 0.02 * i, i * 1.1)); garnish('양파', 3, 1.1).forEach((b, i) => add(b, Math.cos(i * 2.1) * 0.4, Math.sin(i * 2.1) * 0.4, 0.46, i, 0, side)); }
      else { if (is(/후라이/)) { main.state.uCoat.value = 1; } pieces(s, 'patty').forEach((b) => add({ ...b, s: 1.95 }, 0, 0, 0.29, 0.6)); one('치즈', 0, 0, 0.57, 0.9, 2.5); side.meshes[side.meshes.length - 1].morphTargetInfluences![0] = 1; if (has('마요네즈')) one('마요네즈', 0.1, 0.12, 0.53, 0, 1.6); if (has('양파')) garnish('양파', 3, 1.2).forEach((b, i) => add(b, Math.cos(i * 2.1) * 0.35, Math.sin(i * 2.1) * 0.35, 0.53, i, 0, side)); }
      const lid = slab(bagel ? 'bagelTop' : 'top', bagel ? 0.5 : 0.62, bagel ? 0.05 : 0, 0, 0.8, 1.12); lid.rotateX(0.07); if (bagel) lid.rotateZ(-0.1);
    }
  } else if (style === 'balls') {
    dish();
    main.cook(1);
    main.state.uBrown.value = 0.25;
    const sauce = is(/타코야키/), spots = [[-0.42, -0.3], [0.05, -0.36], [0.5, -0.24], [-0.3, 0.18], [0.18, 0.12], [-0.02, -0.08]];
    spots.forEach(([x, z], i) => add(bite(shape(`ball${sauce}${i % 3}`, () => ball(sauce, i % 3)), 0.98 + 0.05 * (i % 2)), x, z, i === 5 ? 0.42 : 0.07, i * 1.3));
    scallion(7, 0.5, sauce ? 0.42 : 0.38);
    trim(0.72, 0.42);
    if (has('마요네즈')) one('마요네즈', -0.68, 0.45, 0.08, 0, 1.2);
  } else if (style === 'skewer') {
    dish(1.12);
    leafy(3);
    cooked(1, 0.75, 0.6);
    side.cook(0.7); side.state.uGrill.value = 0.4;
    [-0.46, 0, 0.46].forEach((x, i) => { const k = kebab(s, has('토마토') || has('양파'), i, main, side); k.position.set(x, 0.12 + 0.02 * i, 0); k.rotation.y = 0.28 + 0.06 * i; group.add(k); const stick = k.userData.geo as THREE.BufferGeometry; own(stick); });
    trim(0.8, 0.34);
  } else if (style === 'gratin') {
    vessel((k) => { lathe(k, [[0, 0.09], [0.84, 0.09], [0.96, 0.38], [1.04, 0.4], [1.06, 0.37], [1.0, 0.33], [0.9, 0.02], [0, 0]], 0xb4532c, 1.12); for (const x of [-1.14, 1.14]) k.add(new THREE.TorusGeometry(0.15, 0.05, 10, 20), 0xa04824, place([x, 0.34, 0], [Math.PI / 2, 0, 0], [0.8, 1, 1])); });
    // 부풀고 군데군데 탄 치즈 겉면
    const g = new Clay(), top = (hot: number) => (u: number, v: number) => { const a = v * 6.2832, x = Math.cos(a) * u, z = Math.sin(a) * u; return V(x * 1.06, 0.33 + 0.05 * (1 - u ** 6) + 0.05 * noise(x * 4 + 3, z * 4) + 0.018 * noise(x * 13, z * 13) + 0 * hot, z * 0.95); }, burnt = (u: number, v: number) => { const a = v * 6.2832, x = Math.cos(a) * u, z = Math.sin(a) * u, k = noise(x * 5 + 7, z * 5) * 0.65 + noise(x * 14, z * 14) * 0.35; return mix(mix(0xffd674, 0xf0a030, k * 1.1), 0x7a3410, Math.max(0, k - 0.5) * 2.6 + 0.35 * u ** 10); };
    g.sheet({ nu: 44, nv: 90, wrapV: true, flip: true, at: top(0), color: burnt, kind: 'bread', mark: 0.3, gloss: 0.88, thin: 0.35 });
    const crust = new THREE.Mesh(own(g.done()), foodMaterial(foodState())); trash.push(() => (crust.material as THREE.Material).dispose()); crust.receiveShadow = crust.castShadow = true; group.add(crust);
    cooked(1, 0.5);
    strew(pieces(s, 'topping').slice(0, 5).map((b) => ({ ...b, s: b.s * 0.72, r: b.r * 0.72 })), 0.55, 0.36, 4);
    one('허브', 0, 0.1, 0.47, 0.4, 1.2);
  } else if (style === 'fried') {
    dish(1.05);
    // 기름종이
    const paper = new Clay(); paper.blade({ nu: 40, nw: 30, at: (u, w) => { const x = (u - 0.5) * 1.75, z = (w - 0.5) * 1.35, e = Math.max(Math.abs(u - 0.5), Math.abs(w - 0.5)) * 2; return V(x, 0.082 + 0.16 * e ** 7 + 0.012 * noise(x * 5, z * 5), z); }, thick: () => 0.004, color: (u, w) => mix(0xfffaf0, 0xf0dcb0, 0.7 * noise(u * 6, w * 6) ** 2), gloss: 0.3, thin: 0.4 });
    const sheet = new THREE.Mesh(own(paper.done()), side.add(garnish('마늘', 1)[0].geo).material); sheet.receiveShadow = true; sheet.rotation.y = 0.35; group.add(sheet);
    const chips = is(/튀각/);
    cooked(1, chips ? 0.5 : 0.25);
    main.state.uCoat.value = chips ? 0.25 : 1;
    if (is(/칩스/)) { for (let i = 0; i < 20; i++) { const b = bite(shape(`fry${i % 4}`, () => fry(i % 4)), 1.05); add(b, 0.38 + 0.3 * Math.cos(i * 2.4), 0.1 + 0.32 * Math.sin(i * 1.7), 0.1 + 0.03 * Math.floor(i / 4), i * 0.9, 0, side).morphTargetInfluences?.fill(0); } pieces(s, 'chunks').slice(0, 3).forEach((b, i) => add({ ...b, geo: steak(s)[0].geo, s: 0.72 }, -0.42 + 0.06 * i, -0.3 + i * 0.3, 0.1, 0.3 * i)); }
    else { const list = isFish(s) && s.size <= 1.9 ? whole(s).slice(0, 2).map((b, i) => ({ ...b, s: s.size < 0.72 ? 1.05 : i ? 0 : 1.5 })).filter((b) => b.s) : s.id === 'manta' ? whole(s) : pieces(s, 'batter').concat(extras('batter')); if (list.length < 3) list.forEach((b, i) => add(b, -0.08, (i - (list.length - 1) / 2) * 0.52, 0.1, 0.3 - i * 0.1)); else strew(list.map((b) => ({ ...b, s: b.s * 1.4, r: b.r * 1.4 })), 0.72, 0.1, 2); }
    trim(0.7, 0.46);
  } else if (style === 'soup' || is(/게장/) || is(/칼국수|콩국수|죽$|국밥/)) {
    const wide = is(/감바스|조림/), broth = is(/게장/) ? { color: 0x3a1808, clear: 0.42 } : brothOf(name);
    bowl(is(/감바스/) ? 0xb8643a : is(/매운|조림|게장/) ? 0x4a4038 : glaze);
    cooked(is(/게장|물회/) ? 0 : 1);
    const level = wide ? 0.44 : 0.5, noodle = items.find((x) => x === '국수');
    side.cook(is(/물회/) ? 0 : 1);
    if (noodle) { const [a, b, r] = noodleOf(noodle), h = heap(noodles(46, { color: a, done: b, r, radius: 0.72, high: 0.24, seed: 3 }), level - 0.14); h.cook(1); h.state.uLevel.value = level; }
    if (has('쌀')) { const h = heap(rice(520, (x, z) => 0.13 * Math.sqrt(Math.max(0, 1 - x * x - z * z)), { radius: is(/죽/) ? 0.84 : 0.7, size: 0.055, tint: riceTint(name) }), level - (is(/죽/) ? 0.055 : 0.07)); h.cook(1); }
    const list = (is(/게장/) ? whole(s).map((b) => ({ ...b, s: b.s * 0.92, r: b.r * 0.9 })) : is(/물회/) ? pieces(s, 'slices') : is(/죽/) ? pieces(s, 'topping') : pieces(s, 'soup')).slice(0, 8).concat(extras('soup')), fit = list.length > 8 ? 0.72 : list.length < 2 ? 0.86 : 0.82;
    const put1 = list.map((b) => ({ ...b, s: b.s * fit, r: b.r * fit })), keep = scatter(put1, 0.72, hash);
    put1.forEach((b, i) => add(b, keep[i].x, keep[i].z, level + (noodle || has('쌀') ? 0.03 : -Math.min(0.24, b.h * 0.42)) + keep[i].tier * 0.05, keep[i].turn, 0.2 * Math.sin(i * 2.3)));
    const veg = items.flatMap((x) => (['무', '감자', '두부', '토마토', '양파', '버섯'].includes(x) ? garnish(x, 3, 0.9) : ['마늘', '대파', '고추', '생강', '허브', '레몬'].includes(x) ? garnish(x, x === '대파' ? 7 : x === '레몬' || x === '허브' ? 1 : 4, 0.9) : []));
    const spots = scatter(veg, 0.74, hash + 3, keep.map((o, i) => ({ ...o, r: put1[i].r * 0.55 })));
    veg.forEach((b, i) => add(b, spots[i].x, spots[i].z, level - b.h * 0.35 + 0.02, spots[i].turn, 0.15 * Math.sin(i), side));
    pour(level, 0.875, broth.color, broth.clear);
  } else if (style === 'rice') {
    const black = is(/솥밥|빠에야/);
    if (black) vessel((k) => { lathe(k, [[0, 0.1], [0.86, 0.1], [0.94, 0.46], [1.0, 0.48], [1.03, 0.46], [0.98, 0.3], [0.92, 0.04], [0, 0]], 0x3c3a3a); for (const x of [-1.06, 1.06]) k.add(new THREE.TorusGeometry(0.14, 0.045, 10, 20), 0x3c3a3a, place([x, 0.4, 0], [Math.PI / 2, 0, 0])); }, ware.iron); else bowl();
    const top = black ? 0.36 : 0.45, h = heap(rice(860, (x, z) => 0.17 * Math.sqrt(Math.max(0, 1 - x * x - z * z)) + 0.02 * noise(x * 6 + 4, z * 6), { radius: black ? 0.91 : 0.85, size: 0.063, tint: riceTint(name) }), top);
    h.cook(1);
    cooked(is(/연어 덮밥|성게/) ? 0 : 1, is(/장어/) ? 0.55 : is(/볶음밥/) ? 0.2 : 0.12);
    const list = (is(/연어 덮밥/) ? pieces(s, 'slices') : isFish(s) ? pieces(s, 'chunks').slice(0, 5).map((b) => ({ ...b, s: b.s * 1.12 })) : pieces(s, 'topping')).concat(extras('topping'));
    if (is(/연어 덮밥/)) list.forEach((b, i) => { const a = -1.5 + i * 0.42; add(b, Math.sin(a) * 0.34, -Math.cos(a) * 0.12 + 0.06, top + 0.16 + 0.012 * i, a * 0.5 + 1.45, 0.16); });
    else if (s.id === 'urchin') list.forEach((b, i) => { const a = i * 2.4, d = 0.42 * Math.sqrt(i / list.length); add(b, Math.cos(a) * d, Math.sin(a) * d, top + 0.15 - 0.1 * d, a, 0.1); });
    else if (s.id === 'abalone') strew(list.map((b) => ({ ...b, s: b.s * 1.25, r: b.r * 1.2 })), 0.6, top + 0.21, 2);
    else strew(list, 0.62, top + 0.12, 2);
    side.cook(0.4);
    for (const x of items) if (['버섯', '레몬', '토마토', '김', '고추냉이', '달걀'].includes(x) && !(x === '달걀' && is(/볶음밥/))) strew(garnish(x, x === '달걀' || x === '고추냉이' ? 1 : 3, 0.95), 0.66, top + 0.13, x.charCodeAt(0), side);
    scallion(10, 0.62, top + 0.17);
  } else if (style === 'pasta') {
    dish();
    const [a, b, r] = noodleOf('파스타면'), h = heap(noodles(64, { color: a, done: b, r, radius: 0.72, high: 0.36, seed: 5 }), 0.08);
    h.cook(1); h.state.uSauce.value.set(is(/로제/) ? 0xf08a5c : is(/크림/) ? 0xfff0d0 : 0xd89a3c); h.state.uSoak.value = is(/로제/) ? 0.55 : 0.16;
    cooked(is(/성게/) ? 0.1 : 1, isFish(s) ? 0.45 : 0.1);
    strew((s.id === 'urchin' ? pieces(s, 'topping').slice(0, 9) : s.id === 'clam' ? whole(s) : pieces(s, 'topping').slice(0, 6)).map((o) => ({ ...o, s: o.s * 0.86, r: o.r * 0.86 })), s.id === 'urchin' ? 0.28 : 0.6, 0.27, 2);
    side.cook(0.7);
    for (const x of items) if (['마늘', '고추', '토마토'].includes(x)) strew(garnish(x, 4, 0.85), 0.6, 0.33, x.charCodeAt(0), side);
    one('허브', 0.05, -0.02, 0.5, 0.7, 1.3);
  } else if (style === 'salad' || (style === 'raw' && is(/무침|냉채|세비체|육회|물회/))) {
    if (is(/쌈/)) { dish(); main.cook(1); const h = heap(rice(700, (x, z) => 0.22 * Math.sqrt(Math.max(0, 1 - x * x - z * z)), { radius: 0.4, size: 0.055 }), 0.08); h.mesh.position.x = 0.45; pieces(s, 'chunks').forEach((b, i) => add({ ...b, s: 0.78 }, -0.45 + 0.1 * Math.sin(i * 2), -0.3 + i * 0.13, 0.08 + 0.02 * i, 0.3 + 0.2 * i)); one('된장', 0.1, 0.55, 0.08, 0, 1.1); strew(garnish('마늘', 5), 0.14, 0.08, 1, side); side.meshes.slice(-5).forEach((o) => { o.position.x += 0.5; o.position.z += 0.62; }); }
    else {
      bowl();
      const top = 0.42;
      side.cook(0);
      garnish('채소', 9, 1.25).forEach((b, i) => { const a = i * 0.72; add(b, Math.cos(a) * 0.5, Math.sin(a) * 0.5, top - 0.06 + 0.03 * (i % 3), -a, 0.12, side); });
      const weedy = ['wakame', 'kelp', 'jellyfish', 'bigJelly'].includes(s.id);
      cooked(weedy ? 1 : is(/훈제/) ? 0.3 : ['conch', 'octopus'].includes(s.id) ? 1 : 0, 0);
      strew(pieces(s, weedy ? 'chunks' : 'slices').concat(extras('chunks')).map((b) => ({ ...b, s: b.s * (weedy ? 1.05 : 0.9), r: b.r * 0.62 })), 0.56, top + 0.05, 3);
      for (const x of items) if (['토마토', '양파', '고추', '레몬', '무', '허브'].includes(x)) strew(garnish(x, x === '무' ? 2 : 4, 0.95), 0.6, top + 0.17, x.charCodeAt(0), side);
      if (is(/육회/)) one('달걀', 0, 0, top + 0.22, 0, 0.85);
    }
  } else if (style === 'raw') {
    if (s.id === 'oyster') { dish(1.12); cooked(0); strew(whole(s), 0.8, 0.08, 1, main, [{ x: 0, z: 0, r: 0.12 }]); one('레몬', 0, 0, 0.1, 0.3, 1.3); one('레몬', 0.12, 0.16, 0.13, 1.2, 1.2, -0.3); }
    else if (is(/육포/)) { board(); cooked(1, 0.7); for (let i = 0; i < 9; i++) { const b = pieces(s, 'slices')[i % 3]; add({ ...b, s: 1.1 }, -0.62 + (i % 5) * 0.3, 0.08 * Math.sin(i * 2), 0.18 + 0.05 * Math.floor(i / 5), 1.3 + 0.2 * Math.sin(i * 3), 0.06); } }
    else { // 부채꼴로 겹쳐 담은 회
      dish(1.1, 0xe6eef0);
      const hot = is(/숙회|수육|갈리시아|홍어/), sear = is(/타다키/), list = pieces(s, 'slices', sear), n = Math.min(9, list.length);
      cooked(hot ? 1 : 0, 0);
      for (let i = 0; i < 26; i++) { const b = bitBite('생강', i % 3); add({ ...b, s: 1.25 }, -0.52 + 0.3 * Math.cos(i * 2.4) * Math.sqrt(i / 26), -0.34 + 0.24 * Math.sin(i * 2.4) * Math.sqrt(i / 26), 0.08 + 0.05 * (1 - i / 26), i, 0, side); }
      for (const x of [-0.66, -0.4]) one('채소', x, -0.5, 0.14, 1.3 + x, 1.15, 0.5);
      if (list[0].roll || s.id === 'conch' || s.id === 'squid') strew(list.concat(list.slice(0, 4)).map((b) => ({ ...b, s: b.s * 1.4, r: b.r * 1.15 })), 0.66, 0.085, 1, main, [{ x: -0.6, z: -0.45, r: 0.26 }]);
      else for (let i = 0; i < n; i++) { const k = i / (n - 1) - 0.5; add({ ...list[i], s: 1.12, roll: 0.3 }, k * 1.35, 0.14 + 0.3 * k * k, 0.085, 1.42 - k * 0.7); }
      if (is(/갈리시아/)) strew(garnish('감자', 4), 0.7, 0.08, 5, side, [{ x: 0, z: 0.1, r: 0.5 }]);
      if (is(/홍어/)) garnish('김치', 4, 1.1).forEach((b, i) => add(b, -0.3 + i * 0.16, -0.42, 0.1 + 0.03 * i, 1.2, 0, side));
      if (is(/카르파초|타다키/)) scallion(8, 0.6, 0.16);
      if (has('고추냉이')) one('고추냉이', 0.76, 0.42, 0.08, 0, 1.05);
      if (has('고추장')) one('고추장', 0.76, 0.42, 0.08, 0, 1.1);
      one('레몬', 0.62, -0.42, 0.08, 0.3, 1.3); if (has('레몬')) one('레몬', 0.78, -0.3, 0.12, 1, 1.2, -0.4);
    }
  } else if (is(/순대/)) { // 속을 채워 찐 몸통을 도톰하게 썬 것
    dish(1.06);
    cooked(1, 0.12);
    const [ring] = pieces(s, 'topping').filter((b) => !b.long), k = 0.25 / ring.r;
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.3, d = i ? 0.47 : 0, x = Math.cos(a) * d - 0.06, z = Math.sin(a) * d * 0.9;
      add({ ...ring, s: ring.s * k, r: 0.25 }, x, z, 0.08, a * 2);
      const h = heap(rice(130, (u, v) => 0.07 + 0.05 * Math.sqrt(Math.max(0, 1 - u * u - v * v)), { radius: 0.165, size: 0.042, seed: i, tint: 0xf4e2bc }), 0.08);
      h.cook(1); h.mesh.position.x = x; h.mesh.position.z = z;
      one(i % 2 ? '대파' : '고추', x + 0.03, z, 0.2, i, 0.75);
    }
    trim(0.8, 0.5);
  } else if (is(/볶음$/)) { // 양념에 버무려 볶은 것
    dish(1.08);
    cooked(1, 0.3);
    side.cook(0.8);
    side.state.uSoak.value = 0.35;
    side.state.uSauce.value.set(dressing[0]);
    const list = pieces(s, 'topping'), more = list.concat(list).map((b) => ({ ...b, s: b.s * 1.15, r: b.r * 0.82 }));
    const at = strew(more, 0.62, 0.09, 4, main, [], 0.3);
    strew(garnish('양파', 6, 1.1).concat(garnish('고추', 5, 1), garnish('대파', 8, 1)), 0.66, 0.2, 7, side, at.map((o) => ({ ...o, r: o.r * 0.3 })), 0.3);
    if (has('참깨') || has('참기름')) scallion(8, 0.5, 0.3);
  } else if (style === 'steak') {
    dish(1.02);
    const smoked = is(/훈제/);
    cooked(smoked ? 0.55 : 1, is(/데리야키/) ? 0.6 : 0.88, smoked ? 0 : is(/데리야키/) ? 0 : 0.8);
    side.cook(0.6);
    steak(s).forEach((b, i, all) => add({ ...b, s: b.s * 1.14 }, -0.12 + 0.1 * i, all.length > 1 ? -0.26 + i * 0.52 : -0.05, 0.078, 0.3 - 0.12 * i));
    garnish('감자', 3, 1.1).forEach((b, i) => add(b, -0.66 + i * 0.24, 0.6 - 0.04 * i, 0.08, i, 0, side));
    garnish('채소', 3, 1.1).forEach((b, i) => add(b, 0.66 + 0.06 * i, -0.42 + 0.14 * i, 0.1, 0.4 + i, 0.2, side));
    if (has('버터')) { const [b] = garnish('버터', 1, 0.9); add(b, -0.14, -0.1, steak(s)[0].h * 0.95 + 0.06, 0.5, 0, side).morphTargetInfluences![0] = 0.35; }
    if (has('참깨') || is(/데리야키/)) scallion(6, 0.3, 0.36);
    trim(0.62, 0.5);
  } else if (style === 'feast') {
    dish(1.18);
    cooked(1, 0.4);
    leafy(8, 0.9);
    const list = m.needs.slice(1).flatMap(({ s: o }) => (o.id === 'lobster' ? pieces(o, 'grill') : big2(o.id) ? steak(o).map((b) => ({ ...b, s: 0.8 })) : whole(o).slice(0, 3))).map((b) => ({ ...b, s: b.s * 0.98, r: b.r * 0.9 }));
    const [st] = steak(s); add({ ...st, s: 0.95 }, -0.12, -0.32, 0.1, 0.15);
    strew(list, 0.86, 0.1, 3, main, [{ x: -0.12, z: -0.32, r: 0.34 }]);
    for (const [x, z] of [[0.9, 0.1], [-0.9, 0.1], [0, 0.72]]) one('레몬', x, z, 0.12, x * 3, 1.3, -0.3);
  } else { // 통째로 굽거나 찐 것
    dish(1.16);
    const steam = is(/찜/), sauced = dressing[1] > 0;
    cooked(1, steam ? 0 : 0.75, 0);
    side.cook(0.5);
    if (is(/갈치/)) { strew(pieces(s, 'soup').slice(0, 6).map((b) => ({ ...b, s: b.s * 1.12, r: b.r * 1.0 })), 0.72, 0.08, 2); trim(0.8, 0.5); }
    else if (isFish(s) || s.id === 'stingray' || s.id === 'whaleShark') {
      const small = s.size < 0.72;
      if (steam) garnish('생강', 6, 1.2).concat(garnish('양파', 4, 1.2)).forEach((b, i) => add(b, -0.7 + i * 0.15, 0.36 + 0.1 * Math.sin(i * 2), 0.08, i, 0, side));
      if (small) for (let i = 0; i < 3; i++) fish(-0.06, -0.4 + i * 0.36, 1.3, 0.24 - i * 0.06, 0.075 + 0.01 * i); else fish(-0.04, -0.02, s.id === 'stingray' ? 1.4 : 1.95, 0.2);
      if (steam) { const y = 0.33; scallion(14, 0.36, y); garnish('고추', 4).forEach((b, i) => add(b, -0.3 + i * 0.2, 0.05 * Math.sin(i * 2), y, i, 0, side)); }
      else { trim(0.6, 0.56); one('레몬', -0.72, 0.5, 0.08, 0.4, 1.3); if (has('허브')) one('허브', -0.1, 0, 0.32, 0.5, 1.5); }
      void small;
    } else {
      main.state.uBrown.value = steam ? 0 : 0.35;
      leafy(6, 0.86);
      const list = s.id === 'lobster' ? pieces(s, 'grill') : whole(s);
      if (list.length === 1) add({ ...list[0], s: list[0].s * 1.18 }, 0, 0, 0.09, 0.3); else strew(list.map((b) => ({ ...b, s: b.s * 1.32, r: b.r * 1.3 })), 0.76, 0.09, 1);
      if (!sauced || has('버터')) strew(garnish('마늘', 5, 0.8), 0.7, 0.2, 6, side);
      trim(0.86, 0.36);
    }
  }
  function leafy(n: number, room = 0.8): void { garnish('채소', n, 1.35).forEach((b, i) => { const a = (i / n) * 6.283 + 0.5; add(b, Math.cos(a) * room, Math.sin(a) * room * 0.86, 0.09, -a, 0.1, side); }); }
  return { group, dispose: () => trash.forEach((f) => f()) };
}
const big2 = (id: string) => ['tuna', 'marlin', 'swordfish'].includes(id);

/** 꼬치 하나: 살과 채소를 번갈아 꿴다. 막대는 z 방향 */
export function kebab(s: Menu['main'], veg: boolean, seed: number, main: Batch, side: Batch): THREE.Group {
  const g = new THREE.Group(), k = new Kit(31), list = s.id === 'starfish' ? null : pieces(s, 'chunks');
  k.rod([0, 0.13, -0.86], [0, 0.13, 0.86], 0.016, 0.02, 0xd8b47c, 0, 10);
  const stick = k.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  g.userData.geo = stick.geometry;
  stick.castShadow = true;
  g.add(stick);
  if (!list) { const b = whole(s)[0]; for (const z of [-0.42, 0.02, 0.44]) { const m = main.add(b.geo); m.scale.setScalar(0.46); m.position.set(0, 0.1, z); m.rotation.set(0.35, z * 5 + seed, 0); g.add(m); } return g; }
  for (let i = 0; i < 6; i++) {
    const z = -0.58 + i * 0.23, turn = 0.5 * Math.sin(i * 2.3 + seed);
    if (veg && i % 2) { const n = (i + seed) % 3 === 0 ? '토마토' : (i + seed) % 3 === 1 ? '양파' : '버섯', b = bitBite(n, i), m = side.add(b.geo); m.scale.setScalar(1.15); m.position.set(0, 0.06, z); m.rotation.set(0.9, turn, 0.2); g.add(m); }
    else { const b = list[i % list.length], m = main.add(b.geo); m.scale.setScalar(1.02); m.position.set(0, 0.02, z); m.rotation.set(0.1 * Math.sin(i), Math.PI / 2 + turn * 0.5, 0.12 * Math.cos(i * 3)); g.add(m); }
  }
  return g;
}

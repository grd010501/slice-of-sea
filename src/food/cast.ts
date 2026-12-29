import * as THREE from 'three';
import { cookScan, scanOf } from '../core/seafood';
import { SPECS } from '../dive/fishes';
import type { Species } from '../dive/species';
import type { Menu } from '../play/menus';
import { random } from '../world/noise';
import { hermit, lobster, shrimp, snowCrab, blueCrab } from './crusts';
import { fishMeat, fishSteaks, scoreLines, wholeFish } from './fish';
import { type Log, type Meat, crabMeat, cucumberLog, log, loaf, meatOf, rayWing, slice, squidTube, tentacle } from './meat';
import { abalone, clam, conch, conchMeat, mussel, nautilus, oyster, scallop } from './shells';
import { cucumber, jelly, octoCoin, octopus, seahorse, squid, squidRing, starfish, uni, urchin, weed } from './soft';

type G = THREE.BufferGeometry;
type FishName = Parameters<typeof wholeFish>[0];
/** 놓을 조각 하나. s 크기, r 차지하는 반지름, h 높이, roll 옆으로 눕힌 각도 */
export interface Bite { geo: G; s: number; r: number; h: number; roll: number; glass?: boolean; long?: boolean; ownMeat?: Meat }

const cache = new Map<string, G>();
/** 바닥 한가운데가 원점에 오게 옮긴다. 같은 모양은 한 번만 만든다 */
export function shape(key: string, make: () => G): G {
  let g = cache.get(key);
  if (!g) { g = settle(make()); cache.set(key, g); }
  return g;
}
export const isKept = (g: G) => [...cache.values()].includes(g);
export function settle(g: G, spin?: THREE.Matrix4): G {
  if (spin) g.applyMatrix4(spin);
  const morph = g.morphAttributes.position?.[0] as THREE.BufferAttribute | undefined;
  g.morphAttributes.position && (g.boundingBox = null);
  const b = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute), d = new THREE.Vector3(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2);
  const move = new THREE.Matrix4().makeTranslation(d);
  g.attributes.position.applyMatrix4(move);
  morph?.applyMatrix4(move);
  g.boundingBox = b.translate(d);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (b.max.y - b.min.y) / 2, 0), b.getSize(new THREE.Vector3()).length() * 0.7);
  return g;
}
export function bite(geo: G, s: number, o: Partial<Bite> = {}): Bite {
  const b = geo.boundingBox!, x = b.max.x - b.min.x, y = b.max.y - b.min.y, z = b.max.z - b.min.z;
  return { geo, s, r: ((x + z) / 4) * s * 0.92, h: y * s, roll: 0, long: Math.max(x, z) > Math.min(x, z) * 2.2, ...o };
}

const many = (n: number, f: (i: number) => Bite) => Array.from({ length: n }, (_, i) => f(i));
export const isFish = (s: Species): boolean => s.id in SPECS;
/** 모양이 거의 같아 함께 쓰는 것 */
const LIKE: Record<string, string> = { mitraSquid: 'squid', fireflySquid: 'squid', caveShrimp: 'shrimp', pearlOyster: 'oyster' };
const kin = (s: Species): string => LIKE[s.id] ?? s.id;
const big = (s: Species) => (s.size > 1.9 && s.id !== 'coelacanth') || s.id === 'manta' || s.id === 'turtle';

/** 껍데기째, 또는 통째로 놓는 모습 */
export function whole(s: Species, few = false): Bite[] {
  const n = (a: number) => (few ? Math.max(1, Math.round(a / 2.5)) : a);
  if (s.id === 'fireflySquid') return many(n(7), (i) => bite(shape('squid', squid), 0.5 + 0.04 * (i % 3)));
  switch (kin(s)) {
    case 'clam': return many(n(8), (i) => bite(shape(`clam${i % 4}`, () => clam(i % 4)), 0.36 + 0.05 * (i % 3)));
    case 'mussel': return many(n(8), (i) => bite(shape(`mussel${i % 3}`, () => mussel(i % 3)), 0.42 + 0.05 * (i % 3)));
    case 'scallop': return many(n(5), (i) => bite(shape(`scallop${i % 3}`, () => scallop(true, i % 3)), 0.52 + 0.05 * (i % 2)));
    case 'oyster': return many(n(5), (i) => bite(shape(`oyster${i % 3}`, () => oyster(true, i % 3)), 0.56 + 0.06 * (i % 2)));
    case 'abalone': return many(n(4), (i) => bite(shape('abalone', () => abalone()), 0.58 + 0.06 * (i % 3)));
    case 'conch': return many(n(3), (i) => bite(shape('conch', () => conch()), 0.66 + 0.06 * (i % 2)));
    case 'urchin': return many(n(3), (i) => bite(shape(`urchin${i % 2}`, () => urchin(i % 2 === 0)), 0.62));
    case 'shrimp': return many(n(6), (i) => bite(shape('shrimp', () => shrimp()), 0.5 + 0.04 * (i % 3)));
    case 'blueCrab': return [bite(shape('blueCrab', blueCrab), few ? 0.5 : 0.82)];
    case 'snowCrab': return [bite(shape('snowCrab', snowCrab), few ? 0.45 : 0.74)];
    case 'lobster': return [bite(shape('lobster', () => lobster()), few ? 0.6 : 0.96)];
    case 'spinyLobster': return [bite(shape('spiny', () => lobster(false, true)), few ? 0.6 : 1)];
    case 'nautilus': return many(n(2), (i) => bite(shape('nautilus', nautilus), few ? 0.5 : 0.8 - 0.1 * i));
    case 'hermit': return many(n(2), () => bite(shape('hermit', hermit), 0.72));
    case 'starfish': return many(n(2), (i) => bite(shape('starfish', starfish), 0.7 + 0.12 * i));
    case 'seahorse': return many(n(3), (i) => bite(shape('seahorse', seahorse), 0.92 + 0.08 * i));
    case 'jellyfish': case 'bigJelly': return [bite(shape(`jelly${s.id}`, () => jelly(s.id === 'bigJelly' ? 'violet' : 'jelly')), few ? 0.5 : 1, { glass: true })];
    case 'octopus': return [bite(shape('octopus', octopus), few ? 0.6 : 1.3)];
    case 'squid': return [bite(shape('squid', squid), few ? 0.7 : 1.3)];
    case 'cucumber': return many(n(2), (i) => bite(shape('cucumber', cucumber), 1 + 0.1 * i));
    case 'wakame': case 'kelp': { const id = s.id as 'wakame' | 'kelp'; return few ? many(4, (i) => bite(shape(`tuft${id}${i % 2}`, () => weed(id, i % 2, true)), 0.42)) : [bite(shape(`weed${id}`, () => weed(id)), 1.7)]; }
    case 'stingray': case 'manta': return [bite(shape(`wing${s.id}`, () => rayWing(s.id === 'manta' ? 0x3a4a60 : 0xb09a78)), 1.25)];
  }
  if (big(s) || !isFish(s)) return [bite(shape(`side${s.id}`, () => loaf(meatOf(s.id), { long: 1, wide: 0.46, high: 0.2 })), 1.7)];
  const small = s.size < 0.72;
  return many(few ? 1 : small ? 3 : 1, (i) => bite(shape(`fish${s.id}`, () => { const made = wholeFish(s.id as FishName), scan = scanOf(s.id); return scan ? cookScan(scan, made) : made; }), small ? 0.92 - 0.05 * i : few ? 1 : 1.75));
}
/** 도톰한 스테이크 */
export const steak = (s: Species): Bite[] => many(s.size < 1.4 && isFish(s) ? 2 : 1, (i) => bite(shape(`steak${s.id}${i}`, () => loaf(meatOf(s.id), { long: 0.92, wide: 0.52, high: 0.23, seed: i * 1.7 + 0.4 })), s.size < 1.4 && isFish(s) ? 1.02 : 1.45));

export type Dress = 'soup' | 'topping' | 'slices' | 'grill' | 'chunks' | 'patty' | 'batter';
/** 손질을 마친 재료: 그릇에 담길 조각들 */
export function pieces(s: Species, how: Dress, seared = false): Bite[] {
  const id = kin(s), slices = how === 'slices';
  if (s.id === 'fireflySquid') return slices ? whole(s) : many(9, (i) => (i % 3 ? bite(shape(`ring${i % 3}`, () => squidRing(i % 3)), 0.5 + 0.05 * (i % 2)) : bite(shape('squid', squid), 0.48)));
  const logs = (l: () => Log, key: string, n: number, size: number, k: number): Bite[] => many(n, (i) => { const a = lerpN(0.06, 0.9, i / n); return bite(shape(`${key}${n}${i}`, () => log(l(), a, a + (0.84 / n) * k)), size, { roll: slices ? 1.45 : i % 3 ? 0 : 1.3 }); });
  switch (id) {
    case 'octopus': return how === 'batter' ? many(5, (i) => bite(shape(`coin${i % 3}`, () => octoCoin(i % 3)), 1)) : logs(() => tentacle(), 'arm', slices ? 9 : 6, 1.25, slices ? 0.5 : 0.8);
    case 'squid': return how === 'topping' || slices ? many(8, (i) => bite(shape(`ring${i % 3}`, () => squidRing(i % 3)), 0.86 + 0.1 * (i % 3))) : logs(squidTube, 'tube', 6, 1.1, 0.8);
    case 'cucumber': return logs(() => cucumberLog(), 'sea', slices ? 9 : 7, 1.05, slices ? 0.42 : 0.6);
    case 'wakame': case 'kelp': return many(6, (i) => bite(shape(`tuft${id}${i % 3}`, () => weed(id, i % 3, true)), 0.5 + 0.06 * (i % 3)));
    case 'jellyfish': case 'bigJelly': return many(7, (i) => bite(shape(`strip${id}`, () => jelly(id === 'bigJelly' ? 'violet' : 'jelly', false)), 1.05 + 0.1 * (i % 3), { glass: false }));
    case 'urchin': return many(13, (i) => bite(shape(`uni${i % 3}`, () => uni(i % 3)), 1.7 + 0.2 * (i % 3)));
    case 'conch': case 'nautilus': return slices || id === 'nautilus' || how === 'topping' ? many(5, (i) => bite(shape('conchMeat', conchMeat), 0.56 + 0.05 * (i % 2))) : whole(s);
    case 'scallop': return how === 'topping' || how === 'soup' ? many(6, (i) => bite(shape(`adductor${i % 2}`, () => scallop(false, i % 2)), 0.6)) : whole(s);
    case 'oyster': return how === 'topping' || how === 'soup' || how === 'batter' ? many(7, (i) => bite(shape(`oysterMeat${i % 3}`, () => oyster(false, i % 3)), 0.62 + 0.05 * (i % 2))) : whole(s);
    case 'abalone': return how === 'topping' ? many(4, (i) => bite(shape('abaloneMeat', () => abalone(true, false)), 0.5 + 0.04 * (i % 2))) : whole(s);
    case 'shrimp': return how === 'grill' ? whole(s) : many(6, (i) => bite(shape('peeled', () => shrimp(true)), 0.56 + 0.05 * (i % 3)));
    case 'lobster': return how === 'patty' || how === 'topping' ? many(5, (i) => bite(shape('peeled', () => shrimp(true)), 0.66 + 0.05 * (i % 2))) : [bite(shape('halfLobster', () => lobster(true)), how === 'soup' ? 0.72 : 1)];
    case 'spinyLobster': return how === 'patty' ? many(5, (i) => bite(shape('peeled', () => shrimp(true)), 0.66 + 0.05 * (i % 2))) : [bite(shape('halfSpiny', () => lobster(true, true)), how === 'soup' || how === 'topping' ? 0.72 : 1)];
    case 'blueCrab': case 'snowCrab': return how === 'topping' || how === 'patty' ? many(8, (i) => bite(shape(`crabMeat${i % 3}`, () => log(crabMeat(i % 3), 0, 1)), 0.62 + 0.06 * (i % 3))) : whole(s);
    case 'stingray': case 'manta': if (how === 'grill') return whole(s); break;
    case 'hairtail': if (how === 'soup' || how === 'grill') return many(5, (i) => bite(shape(`silver${i % 3}`, () => loaf({ raw: 0xf0c8b8, hot: 0xf8e8cc, fat: 0.4, skin: 0x9fb0bc, thin: 0.5 }, { long: 0.5, wide: 0.27, high: 0.12, seed: i % 3, x0: 0.14, x1: 0.86 })), 1.35, { roll: Math.PI })); break; // 은빛 껍질이 위로 온다
    case 'clam': case 'mussel': case 'hermit': case 'starfish': case 'seahorse': return whole(s);
  }
  if (how === 'soup' && isFish(s) && !big(s)) return fishSteaks(id as FishName, 5).map((g, i) => bite(shape(`cut${id}${i}`, () => g), s.size < 0.72 ? 1.2 : 1.45, { roll: [0, 1.35, 0, -1.3, 1.4, 0][i] }));
  const meat = seared ? { ...meatOf(id), skin: undefined, rind: 0x7a4426 } : meatOf(id);
  if (slices) return many(9, (i) => bite(shape(`slice${id}${seared}${i % 3}`, () => slice(meat, { long: 0.62, wide: 0.29, thick: seared ? 0.075 : 0.052, bend: 0.03, seed: i % 3, curl: 1 })), 1));
  if (how === 'patty') return [bite(shape(`patty${id}`, () => loaf(meatOf(id), { long: 0.62, wide: 0.52, high: 0.15, seed: 2 })), 1.5)];
  const n = how === 'chunks' ? 8 : 6;
  return many(n, (i) => bite(shape(`chunk${id}${i % 4}`, () => loaf(meatOf(id), { long: 0.62, wide: 0.27, high: 0.2, x0: (i % 4) * 0.25, x1: (i % 4) * 0.25 + 0.25, seed: i })), how === 'chunks' ? 1.15 : 1.4 + 0.12 * (i % 3)));
}
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;

/** 도마 위에서 n번 썰어 나뉘는 토막들. 붙여 놓으면 한 덩이가 된다. 왼쪽(칼이 먼저 닿는 쪽)부터 */
export function tiles(menu: Menu, kind: 'slice' | 'even', n: number, cooked: boolean): { geos: G[]; s: number } {
  const s = menu.main, id = kin(s), at = (k: number) => (k <= 0 ? 0 : k >= n + 1 ? 1 : lerpN(0.16, 0.86, (k - 1) / Math.max(1, n - 1)));
  const row = (f: (a: number, b: number) => G, size: number) => ({ geos: Array.from({ length: n + 1 }, (_, k) => f(at(k), at(k + 1))), s: size });
  if (id === 'octopus') return row((a, b) => log(tentacle(), a, b), 1.4);
  if (id === 'squid') return row((a, b) => log(squidTube(), a, b), 1.4);
  if (id === 'cucumber') return row((a, b) => log(cucumberLog(), a, b), 1.3);
  if (id === 'wakame' || id === 'kelp') return { geos: Array.from({ length: n + 1 }, (_, k) => { const g = weed(id, k % 3, true), m = new THREE.Matrix4().makeRotationY(1.2 + 0.5 * k).premultiply(new THREE.Matrix4().makeScale(0.5, 0.6, 0.5)).setPosition((k - n / 2) * 0.17, 0, 0); g.applyMatrix4(m); g.morphAttributes.position?.[0].applyMatrix4(m); return g; }), s: 1.7 };
  if (kind === 'slice' && menu.style === 'soup' && isFish(s) && !big(s)) return { geos: fishSteaks(id as FishName, n).reverse(), s: 1.8 };
  return row((x0, x1) => loaf(cooked && /타다키/.test(menu.name) ? { ...meatOf(id), rind: 0x7a4426 } : meatOf(id), { long: 1, wide: 0.44, high: 0.2, x0, x1 }), 1.75);
}

/** 칼집 낼 자리 */
export function scores(s: Species, n: number): { lines: [number, number, number, number][]; meat: THREE.ColorRepresentation; depth: number } {
  if (isFish(s) && !big(s)) return { lines: settled(s, scoreLines(s.id as FishName, n)), meat: fishMeat(s.id as FishName)[0], depth: 0.05 };
  return { lines: Array.from({ length: n }, (_, i) => [lerpN(-0.28, 0.28, i / (n - 1)), 0, -0.35, 0.17]), meat: meatOf(s.id).raw, depth: 0.04 };
}
/** 통생선은 가운데로 옮겨 놓았으므로 칼집도 함께 옮긴다 */
function settled(s: Species, lines: [number, number, number, number][]): [number, number, number, number][] {
  const b = new THREE.Box3().setFromBufferAttribute(wholeFish(s.id as FishName).attributes.position as THREE.BufferAttribute);
  return lines.map(([x, z, a, l]) => [x - (b.max.x + b.min.x) / 2, z - (b.max.z + b.min.z) / 2, a, l]);
}

export interface Spot { x: number; z: number; turn: number; tier: number }
/** 서로 겹치지 않게 흩어 놓는다. keep은 이미 자리를 잡은 것 */
export function scatter(list: { r: number }[], room: number, seed: number, keep: { x: number; z: number; r: number }[] = [], oval = 1): Spot[] {
  const rnd = random(seed * 131 + 7), spots = list.map((b, i) => { const a = i * 2.4 + rnd() * 0.9, d = room * Math.sqrt((i + 0.35) / list.length) * 0.9; return { x: Math.cos(a) * d * oval, z: Math.sin(a) * d, r: b.r, turn: rnd() * 6.283, tier: 0 }; });
  for (let k = 0; k < 60; k++) {
    for (const a of spots) {
      for (const b of [...spots, ...keep]) {
        if (a === b) continue;
        const dx = a.x - b.x || 0.01, dz = a.z - b.z, d = Math.hypot(dx, dz), over = (a.r + b.r) * 0.92 - d;
        if (over > 0) { const f = (over / d) * 0.3; a.x += dx * f; a.z += dz * f; }
      }
      const d = Math.hypot(a.x / oval, a.z), most = Math.max(0.02, room - a.r * 0.8);
      if (d > most) { a.x *= most / d; a.z *= most / d; }
    }
  }
  // 그래도 겹치면 위에 얹힌다
  spots.forEach((a, i) => { for (const b of spots.slice(0, i)) if (Math.hypot(a.x - b.x, a.z - b.z) < (a.r + b.r) * 0.6) a.tier = Math.max(a.tier, b.tier + 1); });
  return spots;
}

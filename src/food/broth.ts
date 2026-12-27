import * as THREE from 'three';
import type { Menu } from '../play/menus';
import { Kit } from '../props/kit';
import { pieces, whole } from './cast';
import { type Batch, bitBite } from './stand';

/** 국물의 색과 맑은 정도 */
export function brothOf(name: string): { color: number; clear: number } {
  const t: [RegExp, number, number][] = [[/매운|해물탕|꽃게탕/, 0xc02a08, 0.22], [/부야베스/, 0xd0561a, 0.25], [/조림/, 0x8a3c18, 0.3], [/카레/, 0xe09a2c, 0.05], [/비스크/, 0xe0783c, 0.03], [/차우더/, 0xf6ead0, 0.03], [/스튜|수프/, 0x9a5228, 0.12], [/감바스/, 0xf09010, 0.6], [/물회/, 0xcc3210, 0.35], [/대구탕/, 0xe0a070, 0.5], [/미역국/, 0xc8c088, 0.6], [/육수/, 0xc89a50, 0.6], [/뮐|굴국밥|죽/, 0xf0e6c8, 0.3], [/보양/, 0xc8a05c, 0.55], [/콩국수/, 0xf6ecd0, 0.03]];
  const f = t.find(([re]) => re.test(name));
  return f ? { color: f[1], clear: f[2] } : { color: 0xf0e4c0, clear: 0.62 };
}
/** 양념이 배는 색. 없으면 배지 않는다 */
export function sauceOf(m: Menu): [number, number] {
  const n = m.name;
  return /초무침|초회|냉채|샐러드|세비체/.test(n) ? [0xe8d8a8, 0.12] : /무침|오징어 볶음/.test(n) ? [0xc42404, 1] : /양념구이/.test(n) ? [0xa03010, 0.75] : /게장/.test(n) ? [0x5a2a10, 0.5] : /육포|데리야키|간장찜|장어 덮밥|해삼 볶음/.test(n) ? [0x5a2408, 0.6] : /조림/.test(n) ? [0x8a3414, 0.6] : /찜/.test(n) ? [0x8a5426, 0.18] : /물회/.test(n) ? [0xc83c1c, 0.35] : /육회/.test(n) ? [0x9a3a20, 0.25] : /로제/.test(n) ? [0xf0906a, 0.4] : /먹물/.test(n) ? [0x141214, 0.85] : /소라 구이|전복 버터/.test(n) ? [0xa8642c, 0.2] : [0x6a3418, 0];
}
/** 밥의 색 */
export const riceTint = (name: string): number | undefined => (/먹물/.test(name) ? 0x24201f : /빠에야/.test(name) ? 0xf4c23c : /볶음밥/.test(name) ? 0xf6dc9a : /솥밥/.test(name) ? 0xf0dcb0 : /리소토/.test(name) ? 0xfaeccb : undefined);
export const noodleOf = (item: string): [number, number, number] => (item === '파스타면' ? [0xe8c468, 0xf6d884, 0.023] : [0xf4ecd8, 0xfffaee, 0.019]);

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

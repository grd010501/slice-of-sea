import * as THREE from 'three';
import { type Scan, scanMaps } from '../core/seafood';
import type { Bite, Spot } from './cast';
import { bit, hasBit } from './bits';
import { foodMaterial, foodState } from './material';

/** 같은 상태로 함께 익는 재료 한 무리 */
export function batch() {
  const state = foodState(), material = foodMaterial(state), meshes: THREE.Mesh[] = [];
  let glass: THREE.MeshPhysicalMaterial | null = null, cooked = 0;
  const skins = new Map<Scan, THREE.MeshPhysicalMaterial>(); // 그림을 입힌 해산물은 익는 정도를 함께 쓰는 제 재질을 갖는다
  const skinOf = (s: Scan) => skins.get(s) ?? skins.set(s, foodMaterial(state, scanMaps(s))).get(s)!;
  return {
    state, meshes,
    add(geo: THREE.BufferGeometry, see = false): THREE.Mesh {
      if (see && !glass) { glass = foodMaterial({ ...state, uGlass: { value: 1 } }, { transparent: true }); }
      const m = new THREE.Mesh(geo, geo.userData.scan ? skinOf(geo.userData.scan as Scan) : see ? glass! : material);
      m.castShadow = m.receiveShadow = true;
      if (m.morphTargetInfluences) m.morphTargetInfluences[0] = cooked;
      meshes.push(m);
      return m;
    },
    cook(k: number): void { cooked = k; state.uCook.value = k; for (const m of meshes) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = k; },
    dispose(): void { material.dispose(); glass?.dispose(); for (const m of skins.values()) m.dispose(); },
  };
}
export type Batch = ReturnType<typeof batch>;

const e = new THREE.Euler(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), b3 = new THREE.Box3();
/** 옆으로 눕힌 조각의 회전과, 바닥에 닿게 올려야 하는 높이 */
export function rest(b: Bite, turn: number, tilt = 0): { q: THREE.Quaternion; lift: number; h: number } {
  q.setFromEuler(e.set(tilt, turn, b.roll, 'YXZ'));
  m.makeRotationFromQuaternion(q);
  b3.copy(b.geo.boundingBox!).applyMatrix4(m);
  return { q: q.clone(), lift: -b3.min.y * b.s * (b.roll ? 0.92 : 1), h: (b3.max.y - b3.min.y) * b.s };
}
export function put(mesh: THREE.Mesh, b: Bite, s: { x: number; z: number; turn: number; tier?: number }, y: number, tilt = 0): THREE.Mesh {
  const r = rest(b, s.turn, tilt);
  mesh.quaternion.copy(r.q);
  mesh.scale.setScalar(b.s);
  mesh.position.set(s.x, y + r.lift + (s.tier ?? 0) * 0.07, s.z);
  return mesh;
}
export type { Spot };

/** 부재료를 몇 조각 넣는지, 얼마나 크게 보이는지, 올려 놓는 것인지 */
export const GARNISH: Record<string, { n: number; s?: number; top?: boolean; melt?: boolean }> = {
  마늘: { n: 7 }, 양파: { n: 4, s: 1.15 }, 생강: { n: 4 }, 대파: { n: 9 }, 고추: { n: 7 }, 무: { n: 4 }, 감자: { n: 5 }, 토마토: { n: 4 }, 레몬: { n: 3, top: true }, 버섯: { n: 5 }, 허브: { n: 3, s: 1.25, top: true }, 채소: { n: 5 }, 김치: { n: 5 }, 김: { n: 4, top: true },
  버터: { n: 1, s: 1.25, melt: true }, 치즈: { n: 2, top: true }, 두부: { n: 4 }, 달걀: { n: 1 }, 고추장: { n: 1, s: 1.2, melt: true }, 된장: { n: 1, s: 1.2, melt: true }, 고추냉이: { n: 1, s: 0.8 }, 마요네즈: { n: 1, s: 1.1 },
};
export const bitBite = (name: string, i: number): Bite => { const g = bit(name, i % 3), s = (GARNISH[name]?.s ?? 1) * (0.94 + 0.05 * (i % 4)); g.boundingBox ?? g.computeBoundingBox(); const b = g.boundingBox!; return { geo: g, s, r: (b.max.x - b.min.x + b.max.z - b.min.z) / 4 * s, h: b.max.y * s, roll: 0 }; };
export { hasBit };

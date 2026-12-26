import * as THREE from 'three';
import { rice } from './grain';
import { foodMaterial, foodState } from './material';
import { type Meat, slice } from './meat';

/** 초밥 한 점. 밥알이 뭉친 덩어리를 회가 덮고 양끝이 밥 아래로 살짝 휜다 */
export function nigiri(meat: Meat | null, seed = 0): THREE.Group {
  const g = new THREE.Group(), L = 0.265, W = 0.125, H = 0.2;
  const blob = rice(620, (x, z) => { const r = Math.min(1, Math.hypot(x, z)); return H * (1 - r ** 3.4) ** 0.55 * (1 + 0.05 * Math.sin(x * 6 + seed)); }, { radius: L, oval: W / L, size: 0.031, seed: seed + 3 });
  g.add(blob.mesh);
  if (meat) { const state = (g.userData.state = foodState()), top = new THREE.Mesh(slice(meat, { long: 0.7, wide: 0.3, thick: 0.058, bend: 0.125, seed }), foodMaterial(state)); top.position.set(0.0, H - 0.008, 0); top.rotation.y = 0.05 * Math.sin(seed * 3); top.castShadow = top.receiveShadow = true; g.add(top); }
  return g;
}

import * as THREE from 'three';
import { fbm } from './noise';
import { TOP, WALK, planetGeometry, ringsOf } from './planet';
import { applyUnderwater } from './underwater';

/** 섬 중심. 가운데는 집이 앉을 평평한 땅이고 앞쪽은 얕은 석호다. */
export const ISLAND = { x: -2.1, z: -2.2, shore: 2.8, radius: 4.3 };
const DEEP = { x: 3.6, z: -1.2, radius: 3.6 };

const smooth = THREE.MathUtils.smoothstep;

/** 펼친 좌표에서의 모래 바닥 높이. 소품 배치와 물 깊이 계산에도 같은 함수를 쓴다. */
export function terrainHeight(x: number, z: number): number {
  let h = -1.2 + (fbm(x * 0.45 + 11, z * 0.45 + 5) - 0.5) * 0.55;
  h -= 0.75 * (1 - smooth(Math.hypot(x - DEEP.x, z - DEEP.z), 0.8, DEEP.radius));
  // 섬에서 멀어지면 얕은 모래톱과 깊은 바다가 번갈아 나온다
  const s = Math.hypot(x - TOP.x, z - TOP.z);
  h -= 0.25 * smooth(s, 4.5, 7); // 비탈에서는 곧장 내려다보게 되므로 조금 더 깊어야 물빛이 옅어지지 않는다
  if (s > 7) h = THREE.MathUtils.lerp(h + smooth(s, 7, 11) * ((fbm(x * 0.17 + 40, z * 0.17 + 7) - 0.5) * 1.5 - 0.4), -1.6, smooth(s, WALK * 0.7, WALK * 0.9));
  // 완만한 언덕 → 물가의 해변 → 물속 경사로 이어지는 모래섬
  const wobble = (fbm(x * 0.55 + 3, z * 0.55 + 9) - 0.5) * 1.5;
  const d = Math.hypot(x - ISLAND.x, z - ISLAND.z) + wobble;
  const land = 0.1 + 0.36 * (1 - smooth(d, ISLAND.shore * 0.45, ISLAND.shore)) + (fbm(x * 1.1, z * 1.1) - 0.5) * 0.08;
  return THREE.MathUtils.lerp(land, h, smooth(d, ISLAND.shore * 0.85, ISLAND.radius));
}

export function createTerrain(): THREE.Mesh {
  const geo = planetGeometry(ringsOf(0.5), 360, terrainHeight), flat = geo.attributes.aFlat;

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const deep = new THREE.Color(0xd3c496);
  const shallow = new THREE.Color(0xf6dfae);
  const dry = new THREE.Color(0xffeecb);
  const grass = new THREE.Color(0x86a457);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = flat.getX(i), z = flat.getY(i);
    const h = terrainHeight(x, z);
    c.lerpColors(deep, shallow, smooth(h, -1.9, -0.7));
    c.lerp(dry, smooth(h, -0.15, 0.2));
    // 풀밭은 집 뒤쪽에만. 앞쪽은 모래 해변으로 남긴다
    const back = -((x - ISLAND.x) * 0.53 + (z - ISLAND.z) * 0.85) + (fbm(x * 2.4, z * 2.4) - 0.5) * 2.2;
    c.lerp(grass, smooth(h, 0.22, 0.34) * smooth(back, 0.5, 1.5) * 0.85);
    c.multiplyScalar(0.95 + fbm(x * 5, z * 5) * 0.1); // 모래 얼룩
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, applyUnderwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

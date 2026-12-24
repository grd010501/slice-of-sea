import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCK } from '../config';
import { noise } from './noise';
import { terrainHeight } from './terrain';
import { vivid } from '../props/materials';

/** 바위 무리의 위치. 산호도 이 둘레에 자란다. */
export const CLUSTERS = [[3.6, -1.6], [2.6, 2.9], [-3.9, 3.6], [0.9, 0.9], [4.7, 4.4], [-0.6, 4.6], [1.6, -4.3]];

/** 물속과 물가의 둥근 바위. 투명도와 굴절을 가늠하는 기준도 된다. */
export function createRocks(): THREE.InstancedMesh {
  const shell = new THREE.IcosahedronGeometry(1, 6);
  shell.deleteAttribute('normal');
  shell.deleteAttribute('uv');
  const geo = mergeVertices(shell); // 꼭짓점을 합쳐야 면이 각져 보이지 않는다
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(0.78 + 0.45 * noise(v.x * 1.4 + v.y + 20, v.z * 1.4 - v.y + 20));
    pos.setXYZ(i, v.x, v.y * 0.68, v.z);
  }
  geo.computeVertexNormals();

  const list: { x: number; z: number; s: number; r: number }[] = [];
  CLUSTERS.forEach(([cx, cz], c) => {
    const count = 3 + (c % 3);
    for (let i = 0; i < count; i++) {
      const a = noise(c * 7.7 + i * 3.1, 1.5) * Math.PI * 4, d = i === 0 ? 0 : 0.35 + 0.35 * noise(i * 5.3, c * 2.9);
      list.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, s: (i === 0 ? 0.34 : 0.13) + 0.1 * noise(c * 1.9, i * 4.7), r: a });
    }
  });

  const mesh = new THREE.InstancedMesh(
    geo, vivid(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), 0.22), list.length,
  );
  const m = new THREE.Object3D();
  const color = new THREE.Color();
  list.forEach((o, i) => {
    const lim = BLOCK.size / 2 - 0.6;
    const x = THREE.MathUtils.clamp(o.x, -lim, lim), z = THREE.MathUtils.clamp(o.z, -lim, lim);
    m.position.set(x, terrainHeight(x, z) + o.s * 0.2, z);
    m.rotation.y = o.r;
    m.scale.setScalar(o.s);
    m.updateMatrix();
    mesh.setMatrixAt(i, m.matrix);
    mesh.setColorAt(i, color.setHex(i % 3 ? 0x8f8a80 : 0xa89a86));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

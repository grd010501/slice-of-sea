import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise } from './noise';
import { TOP, onPlanet, settle } from './planet';
import { terrainHeight } from './terrain';
import { vivid } from '../props/materials';

/** 바위 무리의 위치. 산호도 이 둘레에 자란다. */
export const CLUSTERS = [[3.6, -1.6], [2.6, 2.9], [-3.9, 3.6], [0.9, 0.9], [4.7, 4.4], [-0.6, 4.6], [1.6, -4.3]];

/** 행성의 나머지 바다에 고르게 흩어진 산호 무리의 자리. 모양은 kind가 정하고, 같은 모양을 돌려 가며 쓴다 */
export const GROVES = (() => {
  const list: { x: number; z: number; kind: number; turn: number; size: number }[] = [], n = 84;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + 0.9, tilt = Math.acos(THREE.MathUtils.lerp(0.77, -0.72, (i + 0.5) / n)), s = 4.25 + (tilt - 0.354) * 12.5 + (noise(i * 1.7, 3.3) - 0.5) * 2.2;
    const x = TOP.x + Math.cos(a) * s, z = TOP.z + Math.sin(a) * s, bed = terrainHeight(x, z);
    if (CLUSTERS.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 2.6)) continue;
    list.push({ x, z, kind: i % 4, turn: noise(i * 3.7, 9.1) * 12.6, size: Math.min(1.1, -bed / 1.1) * (0.85 + 0.35 * noise(i * 5.1, 2.2)) });
  }
  return list;
})();

/** 카메라 쪽을 향한 무리만 그리는 묶음. update가 매 프레임 추린다 */
export function groveMeshes(parts: { geo: THREE.BufferGeometry; material: THREE.Material; kind: number }[]) {
  const meshes = parts.map(({ geo, material, kind }) => {
    const mesh = new THREE.InstancedMesh(geo, material, GROVES.filter((g) => g.kind === kind).length);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return { mesh, kind };
  });
  const spots = GROVES.map((g) => {
    const up = new THREE.Vector3(), at = onPlanet(g.x, 0, g.z, new THREE.Vector3(), up);
    const m = new THREE.Matrix4().makeRotationY(g.turn).scale(new THREE.Vector3().setScalar(g.size)).setPosition(g.x, terrainHeight(g.x, g.z) - 0.03, g.z);
    return { at, up, kind: g.kind, m: settle(m) };
  });
  const eye = new THREE.Vector3(), view = new THREE.Frustum(), screen = new THREE.Matrix4(), ball = new THREE.Sphere();
  return {
    meshes: meshes.map((m) => m.mesh),
    update(camera: THREE.PerspectiveCamera): void {
      view.setFromProjectionMatrix(screen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const seen = spots.filter((o) => eye.copy(camera.position).sub(o.at).normalize().dot(o.up) > -0.12 && view.intersectsSphere(ball.set(o.at, 1.8)));
      for (const { mesh, kind } of meshes) {
        mesh.count = 0;
        for (const o of seen) if (o.kind === kind) mesh.setMatrixAt(mesh.count++, o.m);
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/** 울퉁불퉁한 둥근 바위 */
export function rockShape(detail: number): THREE.BufferGeometry {
  const shell = new THREE.IcosahedronGeometry(1, detail);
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
  return geo;
}

/** 물속과 물가의 둥근 바위. 투명도와 굴절을 가늠하는 기준도 된다. */
export function createRocks(): THREE.InstancedMesh {
  const geo = rockShape(6);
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
    const { x, z } = o;
    m.position.set(x, terrainHeight(x, z) + o.s * 0.2, z);
    m.rotation.y = o.r;
    m.scale.setScalar(o.s);
    m.updateMatrix();
    mesh.setMatrixAt(i, settle(m.matrix));
    mesh.setColorAt(i, color.setHex(i % 3 ? 0x8f8a80 : 0xa89a86));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

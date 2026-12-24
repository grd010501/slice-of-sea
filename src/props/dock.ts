import * as THREE from 'three';
import { terrainHeight } from '../world/terrain';
import { Kit, place } from './kit';
import { DOCK, PILES, PILE_RADIUS, dockToWorld } from './layout';
import { matte, woodMaterial } from './materials';

/** 계단에서 배까지 이어지는 낮은 나무 선착장. 밧줄 난간과 구명튜브가 달려 있다. */
export function createDock(): THREE.Group {
  const wood = new Kit(41, DOCK.frame), soft = new Kit(42, DOCK.frame);
  const { length: L, width: W } = DOCK;
  const count = Math.round(L / 0.095), step = L / count;
  for (let i = 0; i < count; i++) {
    wood.box(W + wood.rnd() * 0.012, 0.024, step - 0.009, [(wood.rnd() - 0.5) * 0.008, -0.012, (i + 0.5) * step], 0xc48660, 0.15);
  }
  for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) wood.beam([x, -0.045, 0], [x, -0.045, L], 0.03, 0.045, 0xa66c4c, 0.05);

  const tops: THREE.Vector3[] = [];
  PILES.forEach(([x, z], i) => {
    const w = dockToWorld(x, 0, z);
    const top = 0.19 + (i % 6 > 3 ? 0.05 : 0);
    const bottom = terrainHeight(w.x, w.z) - w.y - 0.12;
    wood.rod([x, bottom, z], [x, top, z], PILE_RADIUS, PILE_RADIUS * 0.92, 0xc98f66, 0.1, 12);
    wood.add(new THREE.SphereGeometry(PILE_RADIUS * 0.92, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xd6a27a, place([x, top, z], [0, 0, 0], [1, 0.45, 1]));
    tops.push(new THREE.Vector3(x, top - 0.045, z));
  });

  // 늘어진 밧줄: 카메라 쪽은 끝까지, 배 쪽은 앞부분만
  const rope = (a: THREE.Vector3, b: THREE.Vector3) => {
    const points = Array.from({ length: 7 }, (_, i): [number, number, number] => {
      const s = i / 6;
      return [THREE.MathUtils.lerp(a.x, b.x, s), THREE.MathUtils.lerp(a.y, b.y, s) - 0.1 * 4 * s * (1 - s), THREE.MathUtils.lerp(a.z, b.z, s)];
    });
    soft.tube(points, 0.0075, 0xe6cfa8);
    for (const p of [a, b]) soft.add(new THREE.TorusGeometry(PILE_RADIUS + 0.004, 0.0075, 6, 16), 0xe6cfa8, place([p.x, p.y, p.z], [Math.PI / 2, 0, 0]));
  };
  // DOCK 좌표에서 -x가 카메라 쪽이다
  for (let i = 0; i < 5; i++) rope(tops[i], tops[i + 1]);
  for (let i = 6; i < 9; i++) rope(tops[i], tops[i + 1]);

  // 구명튜브: 빨간 줄무늬 네 칸
  const ring = place([-0.29, 0.045, 2.1], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 8; i++) {
    soft.add(new THREE.TorusGeometry(0.085, 0.028, 12, 12, Math.PI / 4), i % 2 ? 0xe2463a : 0xfaf6ef, ring.clone().multiply(place([0, 0, 0], [0, 0, (i * Math.PI) / 4 + 0.2])));
  }
  soft.add(new THREE.TorusGeometry(0.115, 0.005, 6, 40), 0xf2e6cf, ring);

  const group = new THREE.Group();
  group.add(wood.mesh(woodMaterial()), soft.mesh(matte()));
  return group;
}

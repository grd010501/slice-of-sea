import * as THREE from 'three';
import { terrainHeight } from '../world/terrain';

/**
 * 섬 위 배치. 기본 시점에서 참고 이미지와 같은 각도로 보이도록
 * 집을 73° 돌려, 창이 있는 면은 왼쪽, 테라스는 오른쪽에 둔다.
 */
export const HOUSE = { x: -2.5, z: -2.2, yaw: THREE.MathUtils.degToRad(73), deck: 0.66 };

/** 집 좌표(x, 데크 위 높이, z)를 월드 좌표로 */
export const houseFrame = new THREE.Matrix4()
  .makeRotationY(HOUSE.yaw)
  .setPosition(HOUSE.x, HOUSE.deck, HOUSE.z);

export function houseToWorld(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).applyMatrix4(houseFrame);
}

/** 기본 시점 기준 배치: a는 화면 오른쪽, b는 카메라 쪽 거리. 원점은 데크 가운데 */
export function onIsland(a: number, b: number): THREE.Vector3 {
  const x = -2.1 + a * 0.848 + b * 0.53, z = -2.24 - a * 0.53 + b * 0.848;
  return new THREE.Vector3(x, terrainHeight(x, z), z);
}

/** 선착장: 계단 끝에서 시작해 화면 오른쪽 바다로 뻗는다 */
export const DOCK = (() => {
  const start = houseToWorld(0.55, 0, 2.2).setY(0.31);
  const yaw = THREE.MathUtils.degToRad(103);
  const length = 3.3, width = 0.42;
  const frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(start); // +z가 바다 쪽, +x가 섬 반대편
  return { yaw, length, width, frame };
})();

export function dockToWorld(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).applyMatrix4(DOCK.frame);
}

/** 선착장 기둥 위치 (선착장 좌표 x, z) */
export const PILES: [number, number][] = [
  [-0.24, 0.12], [-0.24, 0.78], [-0.24, 1.44], [-0.24, 2.1], [-0.24, 2.7], [-0.24, 3.27],
  [0.24, 0.12], [0.24, 0.78], [0.24, 1.44], [0.24, 2.1], [0.24, 2.7], [0.24, 3.27],
];
export const PILE_RADIUS = 0.032;

/** 돛단배가 떠 있는 자리. 선착장 안쪽에 나란히 댄다 */
export const BOAT = { ...(({ x, z }) => ({ x, z }))(dockToWorld(0.68, 0, 2.55)), yaw: DOCK.yaw, length: 1.75, beam: 0.25 };

/** 상인의 배가 대는 자리. 선착장의 카메라 쪽에 뱃머리를 섬으로 두고 선다 */
export const TRADE = { ...(({ x, z }) => ({ x, z }))(dockToWorld(-0.76, 0, 2.6)), yaw: DOCK.yaw + Math.PI, length: 1.89, beam: 0.41 };

const wet = PILES.map(([x, z]) => dockToWorld(x, 0, z)).filter((p) => terrainHeight(p.x, p.z) < 0.02);

/** 물에 잠긴 기둥과 선체에서 떨어진 거리. 그 둘레에 옅은 거품을 두른다 */
export function waterlineDistance(x: number, z: number): number {
  let d = Infinity;
  for (const p of wet) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - PILE_RADIUS);
  return Math.min(d, hullDistance(BOAT, x, z));
}

/** 선체에서 떨어진 거리. 앞이 뾰족한 타원으로 본다. blunt가 크면 뭉툭한 배 */
export function hullDistance(boat: { x: number; z: number; yaw: number; length: number; beam: number }, x: number, z: number, blunt = 2): number {
  const c = Math.cos(boat.yaw), s = Math.sin(boat.yaw), dx = x - boat.x, dz = z - boat.z;
  const along = (dx * s + dz * c) / (boat.length / 2), side = dx * c - dz * s;
  const half = boat.beam * 0.92 * Math.max(1 - Math.abs(along) ** blunt, 0) ** (1 / blunt);
  return Math.abs(along) < 1 ? Math.abs(side) - half : Math.hypot(side, (Math.abs(along) - 1) * boat.length * 0.5);
}

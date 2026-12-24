import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BLOCK } from '../config';

const FOV = 24; // 낮은 화각 = 아이소메트릭에 가까운 미니어처 느낌
const AZIMUTH = THREE.MathUtils.degToRad(32);
const POLAR = THREE.MathUtils.degToRad(59);
const TARGET = new THREE.Vector3(0, 0.1, 0);

/** 화면 비율에 맞춰 블록 전체가 들어오는 거리 */
function fitDistance(aspect: number): number {
  const radius = BLOCK.size * 0.74;
  const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  return radius / (half * Math.min(1, aspect * 0.92));
}

export function createCamera(dom: HTMLElement) {
  const camera = new THREE.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 1, 300);
  const controls = new OrbitControls(camera, dom);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.7;
  controls.enablePan = false;
  controls.zoomToCursor = true; // 가리킨 곳으로 확대
  controls.zoomSpeed = 2.2; // 휠 14칸 정도면 집 바로 앞까지 간다
  controls.cursor.copy(TARGET);
  controls.maxTargetRadius = 5;
  controls.minPolarAngle = THREE.MathUtils.degToRad(18);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(80); // 바닥 아래로 내려가지 않는다

  let base = fitDistance(camera.aspect);
  const reset = () => {
    controls.target.copy(TARGET);
    camera.position.setFromSphericalCoords(base, POLAR, AZIMUTH).add(TARGET);
    controls.update();
    camera.updateMatrixWorld();
  };
  const limits = () => {
    controls.minDistance = base * 0.2;
    controls.maxDistance = base * 1.45;
  };
  limits();
  reset();

  const resize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    const next = fitDistance(camera.aspect);
    const zoom = camera.position.distanceTo(controls.target) / base;
    base = next;
    limits();
    camera.position.sub(controls.target).setLength(base * zoom).add(controls.target);
  };

  /** 멀어질수록 시선이 블록 가운데로 돌아온다 */
  const offset = new THREE.Vector3(), shift = new THREE.Vector3();
  const update = () => {
    controls.update();
    const room = 5 * THREE.MathUtils.clamp((1 - camera.position.distanceTo(controls.target) / base) / 0.35, 0, 1);
    offset.copy(controls.target).sub(TARGET).clampLength(0, room);
    offset.y = Math.max(offset.y, -1.2);
    shift.copy(TARGET).add(offset).sub(controls.target);
    controls.target.add(shift);
    camera.position.add(shift);
    camera.updateMatrixWorld(); // 다음 휠 입력이 현재 시점을 기준으로 계산되게 한다
  };

  return { camera, reset, resize, update };
}

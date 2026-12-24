import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BLOCK } from '../config';

const FOV = 24; // 낮은 화각 = 아이소메트릭에 가까운 미니어처 느낌
const AZIMUTH = THREE.MathUtils.degToRad(32);
const POLAR = THREE.MathUtils.degToRad(59);
const TARGET = new THREE.Vector3(0, -0.7, 0);

/** 화면 비율에 맞춰 블록 전체가 들어오는 거리 */
function fitDistance(aspect: number): number {
  const radius = BLOCK.size * 0.75;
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
  controls.minPolarAngle = THREE.MathUtils.degToRad(18);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(80); // 바닥 아래로 내려가지 않는다

  let base = fitDistance(camera.aspect);
  const reset = () => {
    controls.target.copy(TARGET);
    camera.position.setFromSphericalCoords(base, POLAR, AZIMUTH).add(TARGET);
    controls.update();
  };
  const limits = () => {
    controls.minDistance = base * 0.5;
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

  return { camera, controls, reset, resize };
}

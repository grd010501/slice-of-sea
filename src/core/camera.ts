import * as THREE from 'three';
import { stage } from './stage';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BLOCK } from '../config';
import { seabedHeight } from '../dive/seabed';

const AZIMUTH = THREE.MathUtils.degToRad(32);

interface View {
  fov: number;
  radius: number; // 화면에 들어올 반지름
  polar: number; // 기본 내려다보는 각도(도)
  target: THREE.Vector3;
  reach: number; // 시선을 옮길 수 있는 거리
  nearest: number; // 가장 가까이 갔을 때의 거리 비율
  ground?: (x: number, z: number) => number; // 있으면 땅의 높낮이를 따라간다
}

/** 낮은 화각 = 아이소메트릭에 가까운 미니어처 느낌 */
export const ISLAND_VIEW: View = { fov: 24, radius: BLOCK.size * 0.74, polar: 59, target: new THREE.Vector3(0, 0.1, 0), reach: 5, nearest: 0.2 };
export const DIVE_VIEW: View = { fov: 46, radius: 4.4, polar: 77, target: new THREE.Vector3(0, 1.3, 1), reach: 33, nearest: 0.35, ground: seabedHeight };

const shift2 = new THREE.Vector2();

export function createCamera(dom: HTMLElement, view: View) {
  const TARGET = view.target, POLAR = THREE.MathUtils.degToRad(view.polar);
  /** 화면 비율에 맞춰 장면이 들어오는 거리 */
  const fitDistance = (aspect: number) =>
    view.radius / (Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * Math.min(1, aspect * 0.92));
  const camera = new THREE.PerspectiveCamera(view.fov, stage.w / stage.h, view.fov > 30 ? 0.3 : 1, 300);
  const controls = new OrbitControls(camera, dom);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.7;
  // 섬: 한 손가락·왼쪽 드래그는 이동, 두 손가락·오른쪽 드래그는 각도 조절
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  if (view.ground) { // 바닷속: 드래그는 모두 각도 조절이고, 이동은 방향키가 맡는다
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.enablePan = false;
  }
  controls.zoomToCursor = !view.ground; // 가리킨 곳으로 확대
  controls.zoomSpeed = 2.2; // 휠 14칸 정도면 집 바로 앞까지 간다
  controls.minPolarAngle = THREE.MathUtils.degToRad(18);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(view.ground ? 97 : 80); // 섬에서는 바닥 아래로 내려가지 않고, 바닷속에서는 위를 올려다볼 수 있다
  // 이동은 바닥을 따라, 확대는 시선 방향으로 (OrbitControls가 한 값을 함께 쓴다)
  let fingers = 0;
  const count = (d: number) => () => { fingers = Math.max(0, fingers + d); controls.screenSpacePanning = fingers > 1; };
  dom.addEventListener('pointerdown', count(1), true);
  for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, count(-1), true);
  dom.addEventListener('wheel', () => { controls.screenSpacePanning = true; }, { capture: true, passive: true });

  let base = fitDistance(camera.aspect);
  const reset = () => {
    controls.target.copy(TARGET);
    camera.position.setFromSphericalCoords(base, POLAR, AZIMUTH).add(TARGET);
    controls.update();
    camera.updateMatrixWorld();
  };
  const limits = () => {
    controls.minDistance = base * view.nearest;
    controls.maxDistance = base * 1.45;
  };
  limits();
  reset();

  const resize = () => {
    camera.aspect = stage.w / stage.h;
    camera.updateProjectionMatrix();
    const next = fitDistance(camera.aspect);
    const zoom = camera.position.distanceTo(controls.target) / base;
    base = next;
    limits();
    camera.position.sub(controls.target).setLength(base * zoom).add(controls.target);
  };

  /** 시선이 장면 밖으로 벗어나지 않게 붙잡는다 */
  const offset = new THREE.Vector3(), shift = new THREE.Vector3(), speed = new THREE.Vector2(), ahead = new THREE.Vector3();
  /** dt 동안 키보드 방향(x 오른쪽, y 앞)으로 미끄러지듯 움직인다 */
  const update = (dt: number, push: THREE.Vector2) => {
    if (!controls.enabled) return;
    controls.update();
    speed.lerp(shift2.copy(push).clampLength(0, 1).multiplyScalar(camera.position.distanceTo(controls.target) * 0.55), 1 - Math.exp(-dt * 4));
    if (speed.lengthSq() > 1e-6) {
      camera.getWorldDirection(ahead).setY(0).normalize();
      shift.set(ahead.x * speed.y - ahead.z * speed.x, 0, ahead.z * speed.y + ahead.x * speed.x).multiplyScalar(dt);
      controls.target.add(shift);
      camera.position.add(shift);
    }
    offset.copy(controls.target).sub(TARGET);
    const y = view.ground
      ? THREE.MathUtils.damp(offset.y, view.ground(controls.target.x, controls.target.z), 3, dt)
      : THREE.MathUtils.clamp(offset.y, -1.2, 2.5);
    offset.setY(0).clampLength(0, view.reach).setY(y);
    shift.copy(TARGET).add(offset).sub(controls.target);
    controls.target.add(shift);
    camera.position.add(shift);
    if (view.ground) camera.position.y = Math.max(camera.position.y, view.ground(camera.position.x, camera.position.z) + 0.7);
    camera.updateMatrixWorld(); // 다음 휠 입력이 현재 시점을 기준으로 계산되게 한다
  };

  return { camera, controls, reset, resize, update };
}

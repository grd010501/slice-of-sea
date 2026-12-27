import * as THREE from 'three';
import { stage } from './stage';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { keepClear } from '../dive/land';
import { CORE, RADIUS, TOP, seaLevel } from '../world/planet';

const AZIMUTH = THREE.MathUtils.degToRad(32);

interface View {
  fov: number;
  radius: number; // 화면에 들어올 반지름
  polar: number; // 기본 내려다보는 각도(도)
  target: THREE.Vector3;
  reach: number; // 시선을 옮길 수 있는 거리
  nearest: number; // 가장 가까이 갔을 때의 거리 비율
  farthest: number; // 가장 멀리 갔을 때의 거리 비율. 섬에서는 행성이 화면을 채우는 데까지만 물러난다(사용자 요구)
  swim?: (eye: THREE.Vector3) => void; // 있으면 눈을 중심으로 둘러보고, 바라보는 쪽으로 헤엄친다. 눈이 갈 수 없는 곳에서 밀어낸다
}

/** 낮은 화각 = 아이소메트릭에 가까운 미니어처 느낌 */
export const ISLAND_VIEW: View = { fov: 24, radius: 5.7, polar: 70, target: new THREE.Vector3(TOP.x + 0.3, 0.35, TOP.z), reach: 7, nearest: 0.3, farthest: 1.5 };
export const DIVE_VIEW: View = { fov: 46, radius: 4.4, polar: 81, target: new THREE.Vector3(0, 1.9, 1), reach: Infinity, nearest: 0.35, farthest: 1.45, swim: keepClear };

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
  if (view.swim) { // 바닷속: 드래그는 모두 각도 조절이고, 이동은 방향키가 맡는다
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.enablePan = false;
    controls.rotateSpeed = 0.36;
  }
  controls.zoomToCursor = !view.swim; // 가리킨 곳으로 확대
  controls.zoomSpeed = 2.2; // 휠 14칸 정도면 집 바로 앞까지 간다
  controls.minPolarAngle = THREE.MathUtils.degToRad(18);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(view.swim ? 150 : 80); // 섬에서는 바닥 아래로 내려가지 않고, 바닷속에서는 위를 올려다볼 수 있다
  // 이동은 바닥을 따라, 확대는 시선 방향으로 (OrbitControls가 한 값을 함께 쓴다)
  let fingers = 0;
  const count = (d: number) => () => { fingers = Math.max(0, fingers + d); controls.screenSpacePanning = fingers > 1; };
  dom.addEventListener('pointerdown', count(1), true);
  for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, count(-1), true);
  dom.addEventListener('wheel', () => { controls.screenSpacePanning = true; }, { capture: true, passive: true });

  let base = fitDistance(camera.aspect);
  const eye = new THREE.Vector3(); // 헤엄치는 사람의 눈이 있던 자리
  let length = 0;
  const turn = new THREE.Vector2(), speed = new THREE.Vector2(), ball = new THREE.Spherical();
  const settle = () => { eye.copy(camera.position); length = eye.distanceTo(controls.target); };
  const reset = () => {
    turn.set(0, 0);
    controls.target.copy(TARGET);
    camera.position.setFromSphericalCoords(base, POLAR, AZIMUTH).add(TARGET);
    controls.update();
    settle();
    camera.updateMatrixWorld();
  };
  /** 헤엄치는 사람을 at에 세우고 look을 바라보게 한다 */
  const stand = (at: THREE.Vector3, look: THREE.Vector3) => {
    turn.set(0, 0);
    speed.set(0, 0);
    camera.position.copy(at);
    controls.target.copy(look).sub(at).setLength(base).add(at);
    controls.update();
    settle();
    camera.updateMatrixWorld();
  };
  const limits = () => {
    controls.minDistance = base * view.nearest;
    controls.maxDistance = base * view.farthest;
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
    settle();
  };

  /** 시선이 장면 밖으로 벗어나지 않게 붙잡는다 */
  const offset = new THREE.Vector3(), shift = new THREE.Vector3(), ahead = new THREE.Vector3();
  /** 고개를 돌린다 (라디안, x 오른쪽, y 아래). 아주 짧게 나누어 끊기지 않게 돈다 */
  const look = (x: number, y: number) => { turn.x += x; turn.y += y; };
  const applyLook = (dt: number) => {
    if (turn.lengthSq() < 1e-10) return;
    const k = 1 - Math.exp(-dt * 40);
    ball.setFromVector3(offset.copy(camera.position).sub(controls.target));
    ball.theta -= turn.x * k;
    ball.phi = THREE.MathUtils.clamp(ball.phi - turn.y * k, controls.minPolarAngle, controls.maxPolarAngle);
    turn.multiplyScalar(1 - k);
    camera.position.setFromSpherical(ball).add(controls.target);
  };
  /** 바닷속: 고개는 제자리에서 돌리고, 앞으로 가면 위아래까지 바라보는 방향 그대로 나아간다 */
  const swim = (dt: number, push: THREE.Vector2, clear: (eye: THREE.Vector3) => void) => {
    applyLook(dt);
    controls.update(); // 앞쪽 점을 중심으로 돈 결과에서 방향과 거리만 가져온다
    offset.copy(camera.position).sub(controls.target);
    const far = offset.length();
    ahead.copy(offset).divideScalar(-far);
    eye.addScaledVector(ahead, length - far); // 확대한 만큼은 다가간다
    speed.lerp(shift2.copy(push).clampLength(0, 1).multiplyScalar(base * 0.55), 1 - Math.exp(-dt * 4));
    shift.set(-ahead.z, 0, ahead.x).normalize();
    eye.addScaledVector(ahead, speed.y * dt).addScaledVector(shift, speed.x * dt);
    clear(eye);
    camera.position.copy(eye);
    controls.target.copy(eye).sub(offset);
    length = far;
    camera.updateMatrixWorld();
  };
  /** dt 동안 키보드 방향(x 오른쪽, y 앞)으로 미끄러지듯 움직인다 */
  const update = (dt: number, push: THREE.Vector2) => {
    if (!controls.enabled) return;
    if (view.swim) return swim(dt, push, view.swim);
    controls.update();
    speed.lerp(shift2.copy(push).clampLength(0, 1).multiplyScalar(camera.position.distanceTo(controls.target) * 0.55), 1 - Math.exp(-dt * 4));
    if (speed.lengthSq() > 1e-6) {
      camera.getWorldDirection(ahead).setY(0).normalize();
      shift.set(ahead.x * speed.y - ahead.z * speed.x, 0, ahead.z * speed.y + ahead.x * speed.x).multiplyScalar(dt);
      controls.target.add(shift);
      camera.position.add(shift);
    }
    offset.copy(controls.target).sub(TARGET);
    const y = offset.y;
    offset.setY(0).clampLength(0, view.reach);
    // 시선은 행성의 겉을 따라 내려가고, 멀리 물러날수록 행성 가운데 쪽으로 옮겨 가 둥근 모습이 잘 보인다
    const low = seaLevel(TARGET.x + offset.x, TARGET.z + offset.z), away = THREE.MathUtils.smoothstep(camera.position.distanceTo(controls.target) / base, 1.15, 2.5);
    offset.setY(THREE.MathUtils.lerp(THREE.MathUtils.clamp(y, low - 0.6, low + 2.5), CORE.y + 1.6 - TARGET.y, away));
    shift.copy(TARGET).add(offset).sub(controls.target);
    controls.target.add(shift);
    camera.position.add(shift);
    shift.copy(camera.position).sub(CORE);
    if (shift.length() < RADIUS + 0.7) camera.position.copy(shift.setLength(RADIUS + 0.7)).add(CORE); // 행성 속으로 들어가지 않는다
    camera.updateMatrixWorld(); // 다음 휠 입력이 현재 시점을 기준으로 계산되게 한다
  };

  return { camera, controls, look, reset, stand, settle, resize, update };
}

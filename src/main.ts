import * as THREE from 'three';
import { BLOCK, type WaterColor } from './config';
import { createCamera } from './core/camera';
import { createDaylight } from './core/daylight';
import { createLights } from './core/lights';
import { createRenderer } from './core/renderer';
import { createHud } from './play/hud';
import { SHELL_COUNT, createShells } from './play/shells';
import { Sound } from './play/sound';
import { createBoat } from './props/boat';
import { createDock } from './props/dock';
import { createFish } from './props/fish';
import { createFoliage } from './props/foliage';
import { createHouse } from './props/house';
import { createLamps } from './props/lamps';
import { createReef } from './props/reef';
import { createBackdrop } from './world/backdrop';
import { createBlock } from './world/block';
import { createRocks } from './world/rocks';
import { createTerrain, terrainHeight } from './world/terrain';
import { Water } from './world/water';

const renderer = createRenderer();
const scene = new THREE.Scene();
const lights = createLights();
const water = new Water(renderer, lights.sun);
const backdrop = createBackdrop(water);
const boat = createBoat(water.heightAt);
const fish = createFish();
const lamps = createLamps();
const daylight = createDaylight(renderer, lights.sun, lights.sky, backdrop.shade);
const sound = new Sound();
const hud = createHud({ night: () => { daylight.target = !daylight.target; }, sound: () => sound.toggle() });
const shells = createShells(water.ripples, (found) => {
  hud.shells(found);
  sound.chime(found, SHELL_COUNT);
});
scene.add(
  lights.group, backdrop.group, createBlock(), createTerrain(), createRocks(), createReef(),
  createHouse(), createDock(), createFoliage(), boat.group, fish.group, lamps.group, shells.group, water.group,
);
water.unreflected.push(backdrop.group);

const { camera, reset, resize, update: updateCamera } = createCamera(renderer.domElement);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  resize();
  hud.layout();
});

// 확인용 임시 키. ⑤단계에서 화면 안 패널로 바꾼다.
const colors: Record<string, WaterColor> = { Digit1: 'mint', Digit2: 'azure', Digit3: 'olive' };
window.addEventListener('keydown', (e) => {
  sound.wake();
  if (e.repeat) return;
  if (e.code === 'KeyR') reset();
  if (e.code === 'KeyN') daylight.target = !daylight.target;
  if (e.code === 'KeyM') sound.toggle();
  if (colors[e.code]) water.setColor(colors[e.code]);
  if (e.code === 'KeyQ') water.wave = Math.max(0, water.wave - 0.15);
  if (e.code === 'KeyE') water.wave = Math.min(1, water.wave + 0.15);
});

const canvas = renderer.domElement;
const raycaster = new THREE.Raycaster();
const surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const down = new THREE.Vector2();
const hit = new THREE.Vector3();

// 화면 안 버튼은 카메라보다 먼저 입력을 받는다.
window.addEventListener('pointerdown', (e) => {
  if (hud.over(e.clientX, e.clientY)) e.stopPropagation();
  down.set(e.clientX, e.clientY);
}, true);

// 드래그가 아닌 짧은 클릭: 버튼 → 조개 → 물결 순서로 확인한다.
canvas.addEventListener('pointerup', (e) => {
  sound.wake(); // 터치에서는 손을 뗄 때부터 소리를 켤 수 있다
  if (e.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (e.pointerType === 'touch' ? 10 : 5)) return;
  if (hud.press(e.clientX, e.clientY)) return;
  const shell = shells.pick(e.clientX, e.clientY, camera);
  if (shell) return shells.collect(shell);
  raycaster.setFromCamera(
    new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2), camera,
  );
  if (!raycaster.ray.intersectPlane(surface, hit)) return;
  const half = BLOCK.size / 2;
  if (Math.abs(hit.x) > half || Math.abs(hit.z) > half || terrainHeight(hit.x, hit.z) > 0) return;
  water.ripples.disturb(hit.x, hit.z);
  sound.drop();
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || e.buttons) return;
  const shell = shells.pick(e.clientX, e.clientY, camera);
  shells.hover(shell);
  canvas.style.cursor = shell || hud.over(e.clientX, e.clientY) ? 'pointer' : 'grab';
});

const timer = new THREE.Timer();
renderer.shadowMap.autoUpdate = false; // 장면을 두 번 그려도 그림자는 프레임당 한 번만
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  updateCamera();
  boat.update(dt);
  fish.update(timer.getElapsed());
  daylight.update(dt);
  lamps.update(timer.getElapsed(), daylight.night);
  shells.update(timer.getElapsed(), dt);
  sound.update(water.wave, daylight.night);
  hud.update(dt, daylight.target, daylight.night, sound.on);
  renderer.shadowMap.needsUpdate = true;
  water.update(renderer, scene, camera, dt);
  renderer.render(scene, camera);
  hud.render(renderer);
});

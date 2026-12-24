import * as THREE from 'three';
import { type WaterColor } from './config';
import { createCamera } from './core/camera';
import { createLights } from './core/lights';
import { createRenderer } from './core/renderer';
import { createBoat } from './props/boat';
import { createDock } from './props/dock';
import { createFish } from './props/fish';
import { createFoliage } from './props/foliage';
import { createHouse } from './props/house';
import { createReef } from './props/reef';
import { createSeaplane } from './props/seaplane';
import { createBackdrop } from './world/backdrop';
import { createBlock } from './world/block';
import { createRocks } from './world/rocks';
import { createTerrain } from './world/terrain';
import { Water } from './world/water';

const renderer = createRenderer();
const scene = new THREE.Scene();
const lights = createLights();
const water = new Water(renderer, lights.sun);
const backdrop = createBackdrop(water);
const boat = createBoat(water.heightAt);
const seaplane = createSeaplane(water.heightAt, water.ripples);
const fish = createFish();
scene.add(
  lights.group, backdrop, createBlock(), createTerrain(), createRocks(), createReef(),
  createHouse(), createDock(), createFoliage(), boat.group, seaplane.group, fish.group, water.group,
);
water.unreflected.push(backdrop);

const { camera, reset, resize, update: updateCamera } = createCamera(renderer.domElement);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  resize();
});

// ②단계 확인용 임시 키. ⑤단계에서 화면 안 패널로 바꾼다.
const colors: Record<string, WaterColor> = { Digit1: 'mint', Digit2: 'azure', Digit3: 'olive' };
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') reset();
  if (colors[e.code]) water.setColor(colors[e.code]);
  if (e.code === 'KeyQ') water.wave = Math.max(0, water.wave - 0.15);
  if (e.code === 'KeyE') water.wave = Math.min(1, water.wave + 0.15);
});

// 드래그가 아닌 짧은 클릭이면 그 자리에 물결을 일으킨다.
const raycaster = new THREE.Raycaster();
const surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const down = new THREE.Vector2();
const hit = new THREE.Vector3();
renderer.domElement.addEventListener('pointerdown', (e) => down.set(e.clientX, e.clientY));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  raycaster.setFromCamera(
    new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2), camera,
  );
  if (raycaster.ray.intersectPlane(surface, hit)) water.ripples.disturb(hit.x, hit.z);
});

const timer = new THREE.Timer();
renderer.shadowMap.autoUpdate = false; // 장면을 두 번 그려도 그림자는 프레임당 한 번만
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);
  updateCamera();
  boat.update(dt);
  seaplane.update(dt);
  fish.update(timer.getElapsed());
  renderer.shadowMap.needsUpdate = true;
  water.update(renderer, scene, camera, dt);
  renderer.render(scene, camera);
});

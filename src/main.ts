import * as THREE from 'three';
import { BLOCK, type WaterColor } from './config';
import { DIVE_VIEW, ISLAND_VIEW, createCamera } from './core/camera';
import { createDaylight } from './core/daylight';
import { createLights } from './core/lights';
import { createRenderer } from './core/renderer';
import { createLife } from './dive/life';
import { createSeabed } from './dive/seabed';
import { createCodex } from './play/codex';
import { createHud } from './play/hud';
import { loadGame, saveGame } from './play/save';
import { Sound } from './play/sound';
import { createBoat } from './props/boat';
import { createDock } from './props/dock';
import { createFish } from './props/fish';
import { createFoliage } from './props/foliage';
import { createHouse } from './props/house';
import { BOAT, DOCK, dockToWorld } from './props/layout';
import { createLamps } from './props/lamps';
import { createReef } from './props/reef';
import { createBackdrop } from './world/backdrop';
import { createBlock } from './world/block';
import { createRocks } from './world/rocks';
import { createTerrain, terrainHeight } from './world/terrain';
import { seaUniforms } from './world/underwater';
import { Water } from './world/water';

const renderer = createRenderer();
const scene = new THREE.Scene();
const lights = createLights();
const water = new Water(renderer, lights.sun);
const backdrop = createBackdrop(water);
const boat = createBoat(water.heightAt);
const fish = createFish();
const lamps = createLamps();
const game = loadGame();
const daylight = createDaylight(scene, lights.sun, lights.sky, water.sunDirection, backdrop.shade, game.time);
const sound = new Sound();

/** 수중맵은 처음 나갈 때 만든다 (섬 화면의 시작 시간을 늘리지 않는다) */
let sea: { seabed: ReturnType<typeof createSeabed>; life: ReturnType<typeof createLife> } | null = null;
let diving = false;
let streak = 0;
let shake = 0;
const travel = (dive: boolean) => {
  if (hud.curtain.busy || codex.open || dive === diving) return;
  hud.ask(false);
  sound.plunge();
  hud.curtain.start(dive, () => {
    if (dive && !sea) {
      const seabed = createSeabed();
      sea = {
        seabed,
        life: createLife(seabed.scene, {
          caught: (s) => {
            game.owned[s.id] = (game.owned[s.id] ?? 0) + 1;
            if (!game.seen.has(s.id)) { game.seen.add(s.id); game.fresh = true; codex.select(s.id); }
            hud.pop();
            sound.chime(streak++);
            save();
          },
          shot: () => sound.shot(),
          hit: (last) => sound.thud(last),
          warned: () => sound.growl(),
          bitten: (power) => { sound.bump(); hud.daze(power * 1.3); shake = power; },
        }),
      };
    }
    diving = dive;
    island.controls.enabled = !dive;
    reef.controls.enabled = dive;
    if (dive) reef.reset();
  });
};
const save = () => { game.time = daylight.now; saveGame(game); };
window.addEventListener('pagehide', save);
const codex = createCodex(renderer, game.owned, game.seen);
const openCodex = () => { game.fresh = false; codex.toggle(daylight.night > 0.5); };
const hud = createHud({
  nextDay: () => daylight.nextDay(),
  sound: () => sound.toggle(),
  sail: () => travel(true),
  home: () => travel(false),
  codex: openCodex,
}, codex);
scene.add(
  lights.group, backdrop.group, createBlock(), createTerrain(), createRocks(), createReef(),
  createHouse(), createDock(), createFoliage(), boat.group, fish.group, lamps.group, water.group,
);
water.unreflected.push(backdrop.group);

const island = createCamera(renderer.domElement, ISLAND_VIEW);
const reef = createCamera(renderer.domElement, DIVE_VIEW);
reef.controls.enabled = false;
const view = () => (diving ? reef : island);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  island.resize();
  reef.resize();
  hud.layout();
});

// 확인용 임시 키. ⑤단계에서 화면 안 패널로 바꾼다.
const colors: Record<string, WaterColor> = { Digit1: 'mint', Digit2: 'azure', Digit3: 'olive' };
const held = new Set<string>();
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());
const push = new THREE.Vector2();
/** WASD와 방향키 */
const steer = () => {
  const on = (...keys: string[]) => (keys.some((k) => held.has(k)) ? 1 : 0);
  return codex.open ? push.set(0, 0) : push.set(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'));
};
window.addEventListener('wheel', (e) => {
  if (!codex.open) return;
  e.stopPropagation(); // 도감을 보는 동안에는 확대 대신 책장을 넘긴다
  if (Math.abs(e.deltaY) > 20) codex.turn(Math.sign(e.deltaY));
}, true);
window.addEventListener('keydown', (e) => {
  sound.wake();
  held.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyR') view().reset();
  if (e.code === 'Escape') {
    if (codex.open) openCodex();
    else { hud.ask(false); travel(false); }
  }
  if (e.code === 'KeyB' && !hud.curtain.busy) openCodex();
  if (e.code === 'KeyN') daylight.nextDay();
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
const pointer = new THREE.Vector2();
const aim = (e: PointerEvent) =>
  raycaster.setFromCamera(pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2), view().camera);

// 선착장이나 돛단배를 가리켰는지: 넉넉한 상자로 확인한다
const dockSpot = dockToWorld(0, 0.5, DOCK.length * 0.6);
const harbor = [
  { inverse: DOCK.frame.clone().invert(), box: new THREE.Box3(new THREE.Vector3(-0.4, -0.35, 0), new THREE.Vector3(0.4, 0.3, DOCK.length + 0.15)) },
  {
    inverse: new THREE.Matrix4().makeRotationY(BOAT.yaw).setPosition(BOAT.x, 0, BOAT.z).invert(),
    box: new THREE.Box3(new THREE.Vector3(-0.25, 0, -0.9), new THREE.Vector3(0.25, 1.6, 0.9)),
  },
];
const ray = new THREE.Ray();
const onHarbor = (e: PointerEvent) => {
  aim(e);
  return harbor.some(({ inverse, box }) => ray.copy(raycaster.ray).applyMatrix4(inverse).intersectsBox(box));
};
let touches = 0; // 두 손가락 조작 뒤 떼는 손가락이 클릭이 되지 않게 한다
let multi = false;

// 화면 안 버튼은 카메라보다 먼저 입력을 받는다.
window.addEventListener('pointerdown', (e) => {
  if (hud.over(e.clientX, e.clientY)) e.stopPropagation();
  touches++;
  multi = touches > 1;
  down.set(e.clientX, e.clientY);
}, true);
for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, () => { touches = Math.max(0, touches - 1); });

// 드래그가 아닌 짧은 클릭: 버튼 → 작살(수중맵) 또는 선착장 → 물결 순서로 확인한다.
canvas.addEventListener('pointerup', (e) => {
  sound.wake(); // 터치에서는 손을 뗄 때부터 소리를 켤 수 있다
  if (multi || e.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (e.pointerType === 'touch' ? 10 : 5)) return;
  if (hud.press(e.clientX, e.clientY)) return;
  if (diving) {
    aim(e);
    sea!.life.strike(e.clientX, e.clientY, reef.camera, raycaster.ray);
    return;
  }
  const harborHit = onHarbor(e);
  hud.ask(harborHit);
  if (harborHit) return;
  if (!raycaster.ray.intersectPlane(surface, hit)) return;
  const half = BLOCK.size / 2;
  if (Math.abs(hit.x) > half || Math.abs(hit.z) > half || terrainHeight(hit.x, hit.z) > 0) return;
  water.ripples.disturb(hit.x, hit.z);
  sound.drop();
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || e.buttons) return;
  let active = hud.over(e.clientX, e.clientY);
  if (diving) {
    canvas.style.cursor = active ? 'pointer' : sea!.life.pick(e.clientX, e.clientY, reef.camera) ? 'crosshair' : 'grab';
    return;
  }
  active ||= onHarbor(e);
  canvas.style.cursor = active ? 'pointer' : 'grab';
});

const timer = new THREE.Timer();
renderer.shadowMap.autoUpdate = false; // 장면을 두 번 그려도 그림자는 프레임당 한 번만
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  const time = timer.getElapsed();
  view().update(dt, steer());
  daylight.update(dt);
  sound.update(water.wave, daylight.night, diving);
  hud.update(dt, {
    night: daylight.night, day: daylight.day, hour: daylight.label, sound: sound.on, diving, fresh: game.fresh, dock: dockSpot, view: view().camera,
    wounded: diving ? sea!.life.wounded : [], attacker: (diving && sea!.life.attacker?.phase !== 'leave' && sea!.life.attacker?.u) || null,
  });
  renderer.shadowMap.needsUpdate = true;
  if (diving && sea) {
    seaUniforms.uTime.value += dt;
    if (!codex.open) sea.life.update(time, dt, reef.camera, reef.controls.target); // 도감을 보는 동안 바다는 멈춘다
    sea.seabed.update(time, daylight.night, daylight.dusk, reef.controls.target);
    shake = Math.max(0, shake - dt * 1.6);
    const jolt = 0.22 * shake * shake;
    hit.set(Math.sin(time * 47), Math.sin(time * 61), Math.sin(time * 53)).multiplyScalar(jolt);
    reef.camera.position.add(hit);
    renderer.render(sea.seabed.scene, reef.camera);
    reef.camera.position.sub(hit);
  } else {
    boat.update(dt);
    fish.update(time);
    lamps.update(time, daylight.night);
    water.update(renderer, scene, island.camera, dt);
    renderer.render(scene, island.camera);
  }
  hud.render(renderer);
});

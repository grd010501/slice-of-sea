import { loadSeafood } from './core/seafood';
import * as THREE from 'three';
import { fitCanvas, measure, stage } from './core/stage';
import { DIVE_VIEW, ISLAND_VIEW, createCamera } from './core/camera';
import { createDaylight } from './core/daylight';
import { loadFont } from './core/font';
import { createLights } from './core/lights';
import { createRenderer } from './core/renderer';
import { surroundings } from './core/surface';
import { createLife } from './dive/life';
import { DOOR } from './dive/den';
import { ENTRY } from './dive/grotto';
import { drawLuck, gateNear } from './dive/land';
import { createSeabed } from './dive/seabed';
import { stockBooks } from './play/books';
import { createCodex } from './play/codex';
import { createCursor } from './play/cursor';
import { type Spot, createHud } from './play/hud';
import { type Lobby, createLobby } from './lobby/lobby';
import { DRAIN, EFFORT, VISIT } from './play/economy';
import { createGuide } from './play/guide';
import { createKitchen } from './play/kitchen';
import { createMarket } from './play/market';
import { MENUS, canCook } from './play/menus';
import { createShop } from './play/shop';
import { createStore } from './play/store';
import { createPanel, toggleFullscreen } from './play/panel';
import { createAlbum } from './play/photo';
import { isBare, isOpen } from './play/recipes';
import { LIVES, energyOf, hasGame, loadGame, resetGame, saveGame } from './play/save';
import { type Level, QUALITY, loadSettings, pixelRatio, saveSettings } from './play/settings';
import type { Report } from './play/service';
import { createSettle } from './play/settle';
import { Sound } from './play/sound';
import { relabel } from './play/names';
import { createTitle } from './play/title';
import { language, setLanguage } from './play/words';
import { createBoat } from './props/boat';
import { createDock } from './props/dock';
import { createFish } from './props/fish';
import { createFoliage } from './props/foliage';
import { createHouse } from './props/house';
import { createApproach } from './core/approach';
import { STAND } from './props/tradeboat';
import { BOAT, DOCK, TRADE, dockToWorld, houseFrame, houseToWorld } from './props/layout';
import { createLamps } from './props/lamps';
import { createReef } from './props/reef';
import { createTrader } from './props/trader';
import { touch, unfold } from './world/planet';
import { createRocks } from './world/rocks';
import { createTerrain, terrainHeight } from './world/terrain';
import { seaUniforms } from './world/underwater';
import { Water } from './world/water';

await Promise.all([loadFont(), loadSeafood()]);
const renderer = createRenderer();
const scene = new THREE.Scene();
const lights = createLights();
scene.environment = surroundings(renderer, 'sky');
const water = new Water(renderer, lights.sun);
const boat = createBoat(water.heightAt);
const fish = createFish();
const lamps = createLamps();
const game = loadGame();
const settings = loadSettings();
setLanguage(settings.lang);
const daylight = createDaylight(scene, lights.sun, lights.sky, water.sunDirection, game.time);
const sound = new Sound();
/** 시작 화면. 입력을 게임보다 먼저 받아야 하므로 가장 먼저 만든다 */
const title = await createTitle(hasGame(), {
  start: () => { resetGame(game); daylight.now = game.time; today = daylight.day; codex.refresh(); shop.drop(); guide.forget(); trader.vanish(); island.reset(); save(); },
  press: (x, y) => { sound.wake(); if (!stage.touch) arrow.press(x, y); },
  sound: () => sound.take(),
});

/** 수중맵은 처음 나갈 때 만든다 (섬 화면의 시작 시간을 늘리지 않는다) */
let sea: { seabed: Awaited<ReturnType<typeof createSeabed>>; life: Awaited<ReturnType<typeof createLife>> } | null = null;
let diving = false;
/** 리조트 로비. 처음 들어갈 때 만든다 */
let lobby: Lobby | null = null;
let indoors = false;
let streak = 0;
let shake = 0;
const moveTo = (dive: boolean) => {
  diving = dive;
  indoors = false;
  island.controls.enabled = !dive;
  reef.controls.enabled = dive;
  if (dive) { reef.reset(); grab(); } else if (sea?.seabed.inside) { sea.seabed.leave(); sea.life.visit(false, reef.camera.position); }
};

/** 해저동굴로 들어가거나 바다로 돌아온다. 하루의 흐름, 목숨, 에너지는 바다와 같다 */
const den = { at: new THREE.Vector3(), out: new THREE.Vector3(), front: new THREE.Vector3(), eye: new THREE.Vector3() };
let toldCave = false;
const venture = () => {
  if (!diving || !sea || hud.busy || reading() || sea.life.reeling || energy() <= 0) return;
  const { seabed, life } = sea;
  if (!seabed.inside && !gateNear(reef.camera.position, den.at, den.out)) return;
  if (!seabed.inside) { den.eye.copy(den.at).addScaledVector(den.out, 12); den.front.copy(den.eye).add(den.out); } // 나오면 입구를 등지고 선다
  hud.ask(null);
  panel.toggle(false);
  sound.plunge();
  hud.veil.start(async () => {
    try {
      if (seabed.inside) { seabed.leave(); reef.stand(den.eye, den.front); life.visit(false, den.eye); }
      else {
        await new Promise((done) => setTimeout(done, 60)); // 도는 고리가 먼저 그려지게 한다
        const first = !seabed.cave;
        await seabed.enter();
        reef.stand(ENTRY.eye, ENTRY.look);
        life.visit(true, ENTRY.eye);
        seabed.update(timer.getElapsed(), daylight.night, daylight.dusk, reef.camera, reef.controls.target);
        if (first) await renderer.compileAsync(seabed.scene, reef.camera);
        if (!toldCave) { toldCave = true; hud.notice(stage.touch ? '오른쪽 위 화살표를 누르면 바다로 돌아가요' : 'Esc 키를 누르면 바다로 돌아가요', false); }
      }
      grab();
    } catch (error) { console.error('동굴을 준비하지 못했습니다', error); } // 실패하면 바다에 남는다
  });
};
/** 가까이 있는 동굴 입구. on이면 가운데로 겨누고 있어 누르면 드나든다 */
const gate = () => {
  const eye = reef.camera.position;
  if (!diving || !gateNear(eye, den.at, den.out)) return null;
  const far = eye.distanceTo(den.at), dot = hit.copy(eye).sub(den.at).dot(den.out);
  if (far > 26 || dot < 0.5) return null;
  raycaster.setFromCamera(pointer.set(0, 0), reef.camera);
  if (sea!.seabed.inside && raycaster.ray.direction.dot(den.out) > -0.3) return null; // 동굴에서는 구멍 쪽을 볼 때만
  return { at: den.at, on: far < 19 && raycaster.ray.distanceToPoint(den.at) < DOOR.r };
};

/** 하루에 세 번 공격당하면 눈이 감기고, 다음 날 아침 메인섬에서 깨어난다 */
const lives = () => (game.hitDay === daylight.day ? Math.max(0, LIVES - game.hits) : LIVES);
const hurt = () => {
  if (hud.busy) return;
  if (game.hitDay !== daylight.day) [game.hitDay, game.hits] = [daylight.day, 0];
  game.hits++;
  if (lives() > 0) return save();
  sound.faint();
  hud.faint(() => {
    daylight.wake();
    sea!.life.rest();
    shake = 0;
    moveTo(false);
    save();
  });
};

/** 가만히 있어도, 작살과 줍기와 요리에도 에너지를 쓴다. 다 쓰거나 밤이 깊으면 하던 동작이 끝난 뒤 저장하고 잠든다 */
const energy = () => energyOf(game, daylight.day);
const spend = (n: number) => {
  if (game.spentDay !== daylight.day) [game.spentDay, game.spent] = [daylight.day, 0];
  game.spent += n;
};
let drowsy = 0;
const restWhenTired = (dt: number) => {
  drowsy = (energy() && !daylight.late) || hud.busy || kitchen.cooking || (diving && sea!.life.reeling) ? 0 : drowsy + dt;
  if (drowsy < 0.9) return;
  drowsy = 0;
  if (codex.open) codex.toggle(false);
  if (kitchen.open) kitchen.toggle(false);
  if (market.open) market.toggle(false);
  if (shop.open) shop.toggle(false);
  if (store.open) store.toggle(false);
  save();
  sound.lull();
  hud.sleep(daylight.night > 0.5, energy() ? '밤이 깊었습니다.' : '에너지를 모두 사용하였습니다.', () => {
    daylight.wake();
    if (diving) sea!.life.rest();
    shake = 0;
    moveTo(false);
    save();
  });
};

const travel = (dive: boolean) => {
  if (hud.busy || reading() || indoors || dive === diving) return;
  hud.ask(null);
  sound.plunge();
  const enter = () => moveTo(dive);
  hud.curtain.start(dive, () => {
    if (!dive) return enter();
    return (sea ? newSea(sea) : openSea()).then(enter, (error) => console.error('바닷속을 준비하지 못했습니다', error)); // 실패하면 섬에 남는다
  });
};

/** 맵과 리조트 로비를 오간다 */
const visit = (enter: boolean) => {
  if (diving || hud.busy || reading() || enter === indoors) return;
  hud.ask(null);
  hud.endTalk();
  panel.toggle(false);
  sound.door(enter);
  hud.veil.start(enter ? openLobby : () => moveTo(false));
};
const openLobby = async () => {
  try {
    await new Promise((done) => setTimeout(done, 60)); // 도는 고리가 먼저 그려지게 한다
    const first = !lobby;
    lobby ??= await createLobby(renderer);
    lobby.resize(stage.w, stage.h, renderer.getPixelRatio());
    lobby.home(true);
    lobby.light(daylight.night, daylight.dusk);
    lobby.update(0);
    if (first) await renderer.compileAsync(lobby.scene, lobby.camera);
    indoors = true;
    island.controls.enabled = false;
  } catch (error) { console.error('로비를 준비하지 못했습니다', error); } // 실패하면 섬에 남는다
};

/** 나갈 때마다 바다가 새로 정해진다 */
const newSea = async ({ seabed, life }: NonNullable<typeof sea>) => {
  reef.reset();
  drawLuck(daylight.day);
  await seabed.renew(Math.floor(Math.random() * 1e9), reef.camera.position);
  await life.renew(reef.camera.position, daylight.label === '밤');
  if (guide.active) life.greet(reef.camera.position, reef.controls.target); // 처음에는 정어리 떼와 조개가 가까이 있다
};

/** 바닷속은 산호와 물빛의 고운 색이 바래지 않는 방식으로 그린다 */
const tuned = <A>(draw: () => A): A => {
  const before = renderer.toneMapping;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const done = draw();
  renderer.toneMapping = before;
  return done;
};
/** 화면을 멈추지 않고 바닷속을 조금씩 만든다 */
let warmUp: (() => boolean) | null = null;
const openSea = async () => {
  const since = performance.now();
  const seabed = await createSeabed(renderer);
  const life = await createLife(seabed.scene, {
    caught: (s) => {
      game.owned[s.id] = (game.owned[s.id] ?? 0) + 1;
      if (!game.seen.has(s.id)) { game.seen.add(s.id); game.fresh = true; codex.select(s.id); }
      if (s.habit === 'bed') spend(EFFORT.pick);
      if (hasFood()) guide.did('food'); else guide.met(s.name, MENUS.some((m) => isBare(m) && m.needs.some((o) => o.s === s)));
      hud.pop();
      sound.chime(streak++);
      save();
    },
    shot: () => { spend(EFFORT.shot); sound.shot(); },
    hit: (last) => sound.thud(last),
    warned: () => sound.growl(),
    yelped: (size) => sound.yelp(size),
    bitten: (power) => {
      sound.bump();
      hud.daze(power * 1.3);
      shake = power;
      if (power === 1) hurt(); // 쏘이거나 집힌 것은 목숨을 깎지 않는다
    },
  });
  seabed.scene.environment = surroundings(renderer, 'sea');
  await newSea({ seabed, life });
  seabed.setShadow(QUALITY[settings.quality].shadow);
  seabed.setRange(QUALITY[settings.quality].range);
  seabed.update(0, daylight.night, daylight.dusk, reef.camera, reef.controls.target);
  await tuned(() => renderer.compileAsync(seabed.scene, reef.camera));
  // 가림막 뒤에서 몇 개씩 미리 그려, 들어간 순간 멈칫하지 않게 한다
  const parts: { o: THREE.Object3D; visible: boolean; culled: boolean }[] = [];
  seabed.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
    parts.push({ o, visible: o.visible, culled: o.frustumCulled });
    o.visible = o.frustumCulled = false;
  });
  let next = 0;
  await new Promise<void>((done) => {
    warmUp = () => {
      const batch = parts.slice(next, (next += 8));
      for (const { o } of batch) o.visible = true;
      tuned(() => renderer.render(seabed.scene, reef.camera));
      for (const { o } of batch) o.visible = false;
      if (next < parts.length) return false;
      done();
      return true;
    };
  });
  for (const { o, visible, culled } of parts) { o.visible = visible; o.frustumCulled = culled; }
  await new Promise((done) => setTimeout(done, Math.max(0, 2500 - (performance.now() - since)))); // 바다 이야기를 읽을 틈
  sea = { seabed, life };
};

/** 지금 만들 수 있는 요리의 재료가 있는지 */
const hasFood = () => MENUS.some((m) => isOpen(m, game) && canCook(m, game));

const save = () => { game.time = daylight.now; saveGame(game); };
window.addEventListener('pagehide', () => { if (!title.open) save(); }); // 시작 화면에서 끄면 기록을 만들지 않는다
const album = createAlbum(renderer);
const codex = createCodex(album, game.owned, game.seen, game.dishes, game.goods, game.cuts, game.books);
const settle = createSettle(album, sound);
/** 하루를 정산하고 다음 날 아침이 된다. brisk면 짧게 */
const endDay = (report: Report, brisk = false) => settle.start({ ...report, date: daylight.date, sales: game.earnedDay === daylight.day ? game.earned : 0, money: game.money }, () => {
  kitchen.leave();
  daylight.wake();
  moveTo(false);
  save();
}, brisk);
/** '다음 날' 단추: 바로 검은 화면이 되고 정산한 뒤 아침이 된다 */
const nextDay = () => { if (diving || indoors || hud.busy || reading() || kitchen.cooking) return; hud.ask(null); panel.toggle(false); sound.lull(); endDay({ rows: [], tips: 0, cut: 0, missed: 0 }, true); };
/** 영업을 시작하면 그날은 정산으로 끝난다 */
const kitchen = createKitchen(renderer, album, game, sound, {
  energy, today: () => daylight.day,
  opened: () => { game.shift = daylight.day; save(); },
  cooked: () => { spend(EFFORT.cook); guide.did('cook'); save(); },
  closed: (report) => endDay(report),
});
const market = createMarket(album, game, () => daylight.day, () => { trader.greet(); sound.coins(); save(); });
const guide = createGuide(game, () => { sound.step(true); save(); });
const shop = createShop(album, game, sound, {
  today: () => daylight.day, dateOf: daylight.dateOf, first: () => game.meet === 0 || game.meet === 1,
  bought: (goods) => { if (goods) guide.did('buy'); trader.greet(); save(); },
});
const store = createStore(album, game);
album.loaded = () => { kitchen.refresh(); market.refresh(); shop.refresh(); codex.refresh(); };
codex.basket = shop.cart; // 도감에서 담은 재료까지 함께 센다
const reading = () => codex.open || kitchen.open || market.open || shop.open || store.open;
/** 가게에서 펼치면 요리 도감이 나오고, 닫으면 담아 둔 그대로 가게로 돌아온다 */
const openCodex = () => { if (indoors) return; if (kitchen.open) kitchen.toggle(false); if (kitchen.open) return; if (market.open) market.toggle(false); panel.toggle(false); if (!shop.open) game.fresh = false; codex.toggle(daylight.night > 0.5, shop.open); };

/** 주방은 메인섬의 집에 있다 */
const openKitchen = () => { if (diving || hud.busy) return; if (codex.open) openCodex(); if (market.open) market.toggle(false); if (shop.open) shop.toggle(false); if (store.open) store.toggle(false); hud.ask(null); panel.toggle(false); kitchen.toggle(daylight.night > 0.5); };

/** 요리와 해산물은 섬에서 판다 */

/** 재고관리는 로비의 매니저에게서 열고, 닫으면 로비로 돌아온다 */
const openStore = () => { if (!indoors || hud.busy || kitchen.open) return; hud.endTalk(); panel.toggle(false); store.toggle(daylight.night > 0.5); };

/** 상인을 누르면 매니저처럼 먼저 말을 건다. 재료 사기와 물고기 팔기는 거기서 고른다 */
const meetTrader = () => {
  if (diving || indoors || hud.busy || kitchen.cooking || !trader.here) return;
  if (codex.open) openCodex();
  if (shop.open) return openShop();
  if (market.open) return openStall();
  if (reading() || hud.talking) return;
  hud.ask(null);
  panel.toggle(false);
  hud.talk('merchant', { hour: daylight.label, served: false, first: game.meet === 0, fish: Object.values(game.owned).some((n) => n >= 1) });
  trader.greet();
  sound.order();
  guide.did('shop');
};
/** 상인에게 해산물 팔기 */
const openStall = () => { if (diving || indoors || hud.busy || !trader.here) return; hud.endTalk(); panel.toggle(false); market.toggle(daylight.night > 0.5); };
/** 상인의 가게 */
const openShop = () => { if (diving || indoors || hud.busy || kitchen.cooking || !trader.here) return; hud.endTalk(); if (codex.open) { openCodex(); if (shop.open) return; } if (kitchen.open) kitchen.toggle(false); if (market.open) market.toggle(false); hud.ask(null); panel.toggle(false); shop.toggle(daylight.night > 0.5); };

/** 상인은 7일마다 와서 하루 동안 머문다. 섬에 있고 화면이 비었을 때 들어온다 */
const callTrader = () => {
  const due = daylight.day % VISIT === 0;
  if (!due) return trader.leave();
  if (trader.coming || diving || indoors || hud.busy || reading()) return;
  trader.arrive(() => { game.trader = true; if (game.visit !== daylight.day) sound.berth(); game.visit = daylight.day; stockBooks(game, daylight.day); save(); });
};

/** 설정을 게임에 적용하고 저장한다 */
let level: Level | null = null;
const applySettings = () => {
  if (settings.lang !== language()) { setLanguage(settings.lang); relabel(); hud.layout(); }
  water.wave = settings.wave;
  sound.setVolume(settings.muted ? 0 : settings.volume);
  saveSettings(settings);
  if (level === settings.quality) return;
  level = settings.quality;
  const q = QUALITY[level], shadow = lights.sun.shadow;
  renderer.setPixelRatio(pixelRatio(q, stage.w, stage.h));
  water.setQuality(q);
  if (shadow.mapSize.x !== q.shadow) { shadow.mapSize.set(q.shadow, q.shadow); shadow.map?.dispose(); shadow.map = null; }
  sea?.seabed.setShadow(q.shadow);
  sea?.seabed.setRange(q.range);
  lobby?.resize(stage.w, stage.h, renderer.getPixelRatio());
  frame = 0; // 새 그림자를 곧바로 그린다
};
const panel = createPanel(settings, applySettings, () => guide.restart(), () => hud.question('exit'));
/** 게임을 저장하고 시작 화면으로 돌아간다. out이면 게임을 끈다 */
const exit = (out: boolean) => {
  sound.take();
  hud.ask(null);
  hud.endTalk();
  if (diving) sea!.life.rest();
  shake = 0;
  moveTo(false);
  save();
  title.show(out);
};
const mute = () => { settings.muted = !settings.muted; applySettings(); panel.refresh(); };
const hud = createHud({
  nextDay,
  settings: () => { hud.endTalk(); panel.toggle(); }, // 설정판과 대화 상자는 함께 뜨지 않는다
  sail: () => travel(true),
  home: () => travel(false),
  codex: openCodex,
  resort: () => visit(true),
  map: () => visit(false),
  talk: (choice) => {
    if (choice === 'cook') { hud.endTalk(); openKitchen(); }
    else if (choice === 'close') { sound.tick(); hud.endTalk(); }
    else { sound.tick(); ({ stock: openStore, buy: openShop, sell: openStall })[choice](); }
  },
  shop: meetTrader, exit, gate: venture,
}, codex, kitchen, market, shop, store, panel, guide, settle);
title.attach(panel);
const coral = createReef(), house = createHouse(), foliage = createFoliage();
scene.add(
  lights.group, createTerrain(), createRocks(), coral.group,
  house, createDock(), foliage, boat.group, fish.group, lamps.group, water.group,
);
const trader = createTrader(water.heightAt, (group) => {
  if (!group.parent) { scene.add(group); water.dry.push(...group.children.slice(1)); } // 상인은 물 위에만 있다
  return renderer.compileAsync(group, island.camera, scene); // 나타나는 순간 멈칫하지 않게 미리 준비한다
}, (x, z) => water.disturb(hit.set(x, 0, z)));
water.unreflected.push(coral.group, fish.group);
water.sunk.push(coral.group, fish.group);
water.dry.push(house, foliage);

const island = createCamera(renderer.domElement, ISLAND_VIEW);
const reef = createCamera(renderer.domElement, DIVE_VIEW);
reef.controls.enabled = false;
const view = () => (diving ? reef : island);
/** 상인과 이야기하거나 사고파는 동안 그 앞으로 다가간다 */
const man = new THREE.Vector3(...STAND).applyAxisAngle(new THREE.Vector3(0, 1, 0), TRADE.yaw);
const close = createApproach(island.camera, island.controls.target, { at: new THREE.Vector3(TRADE.x + man.x, man.y + 0.3, TRADE.z + man.z), yaw: TRADE.yaw + 1.42, polar: 1.34, far: 3.9 });

window.addEventListener('resize', () => {
  measure();
  renderer.setPixelRatio(pixelRatio(QUALITY[settings.quality], stage.w, stage.h));
  renderer.setSize(stage.w, stage.h);
  fitCanvas(renderer.domElement);
  island.resize();
  reef.resize();
  lobby?.resize(stage.w, stage.h, renderer.getPixelRatio());
  hud.layout();
});

const held = new Set<string>();
window.addEventListener('keyup', (e) => { held.delete(e.code); kitchen.key(e.code, false); });
window.addEventListener('blur', () => held.clear());
const push = new THREE.Vector2(), stroll = new THREE.Vector2();
const axis = (to: THREE.Vector2, right: string, left: string, ahead: string, back: string) => to.set(+held.has(right) - +held.has(left), +held.has(ahead) - +held.has(back));
/** WASD와 방향키 */
const steer = () => {
  const on = (...keys: string[]) => (keys.some((k) => held.has(k)) ? 1 : 0);
  return reading() || hud.asleep || hud.leaving ? push.set(0, 0) : push.set(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')).add(hud.steer);
};
window.addEventListener('wheel', (e) => {
  if (panel.contains(e.clientX, e.clientY)) e.stopPropagation();
  if (!reading()) return;
  e.stopPropagation(); // 도감을 보는 동안에는 확대 대신 책장을 넘긴다
  if (Math.abs(e.deltaY) > 20) (codex.open ? codex : market.open ? market : shop.open ? shop : store.open ? store : kitchen).turn(Math.sign(e.deltaY));
}, true);
/** Esc: 펼친 것을 닫는다. 바닷속에서는 섬으로 돌아갈지 묻고, 해저동굴에서는 바다로 돌아가고, 로비에서는 맵으로 돌아가고, 섬에서는 설정을 연다 */
const escape = () => {
  if (hud.leaving) hud.question(null);
  else if (codex.open) openCodex();
  else if (kitchen.open) openKitchen();
  else if (market.open) openStall();
  else if (shop.open) openShop();
  else if (store.open) openStore();
  else if (hud.hidden) hud.hidden = false;
  else if (hud.busy) return;
  else if (panel.open) panel.toggle(false);
  else if (hud.talking) hud.endTalk();
  else if (diving && sea?.seabed.inside) venture();
  else if (diving) hud.question('leave');
  else if (indoors) visit(false);
  else { hud.ask(null); panel.toggle(true); }
};
let unlocked = 0; // 브라우저가 Esc로 마우스를 풀어 준 때
window.addEventListener('keydown', (e) => {
  sound.wake();
  if (hud.leaving && e.code !== 'Escape') return;
  if (panel.open && /^(Arrow|Enter|Space)/.test(e.code) && panel.key(e.code)) return; // 설정판이 열려 있으면 방향키는 설정을 고른다
  if (settle.busy) { if (!e.repeat && /Space|Enter|Escape/.test(e.code)) settle.press(); return; }
  if (kitchen.cooking && e.code !== 'Escape') { // 요리하는 동안에는 스페이스와 엔터만 듣는다
    if (!e.repeat) kitchen.key(e.code, true);
    if (e.code === 'KeyM' && !e.repeat) mute();
    return;
  }
  held.add(e.code);
  if (e.repeat) return;
  if (hud.talking && !indoors && /^Key[BCTNR]$/.test(e.code)) return; // 상인과 이야기하는 동안
  if (e.code === 'KeyR') { if (indoors) lobby!.home(); else if (diving && sea?.seabed.inside) reef.stand(ENTRY.eye, ENTRY.look); else view().reset(); }
  if (e.code === 'Escape' && performance.now() - unlocked > 250) escape();
  if ((e.code === 'Space' || e.code === 'Enter') && !reading() && guide.key()) return;
  if (e.code === 'KeyO' && !hud.busy && !reading()) { hud.endTalk(); panel.toggle(); }
  if (e.code === 'KeyE' && !hud.leaving && gate()) venture(); // 입구 앞에 뜬 버튼의 키
  if (e.code === 'KeyB' && !hud.busy) openCodex();
  if (e.code === 'KeyC') openKitchen();
  if (e.code === 'KeyT') meetTrader();
  if (e.code === 'KeyN' && !e.repeat) nextDay();
  if (e.code === 'KeyM') mute();
  if (e.code === 'KeyF') toggleFullscreen();
  if (e.code === 'KeyH') hud.hidden = !hud.hidden;
});

const canvas = renderer.domElement;
const raycaster = new THREE.Raycaster();
const down = new THREE.Vector2();
let downAt = 0;
const hit = new THREE.Vector3();
const pointer = new THREE.Vector2();
const aim = (e: PointerEvent) =>
  raycaster.setFromCamera(pointer.set((e.clientX / stage.w) * 2 - 1, 1 - (e.clientY / stage.h) * 2), view().camera);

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
const home = { inverse: houseFrame.clone().invert(), box: new THREE.Box3(new THREE.Vector3(-1, -0.1, -1), new THREE.Vector3(1.1, 1.5, 1.4)) };
const berth = { inverse: new THREE.Matrix4().makeRotationY(TRADE.yaw).setPosition(TRADE.x, 0, TRADE.z).invert(), box: new THREE.Box3(new THREE.Vector3(-0.42, -0.15, -1.02), new THREE.Vector3(0.44, 0.85, 1.02)) };
const spots: Record<Spot, THREE.Vector3> = { dock: dockSpot, house: houseToWorld(0.1, 1.3, 0.3), trader: new THREE.Vector3(TRADE.x, 1.0, TRADE.z) };
/** 가리킨 것: 상인의 배, 선착장과 돛단배, 또는 집 */
const pointed = (e: PointerEvent): Spot | null => {
  aim(e);
  const on = ({ inverse, box }: typeof home) => ray.copy(raycaster.ray).applyMatrix4(inverse).intersectsBox(box);
  return trader.here && on(berth) ? 'trader' : harbor.some(on) ? 'dock' : on(home) ? 'house' : null;
};
/** 로비의 매니저를 가리켰는지 */
const greets = (x: number, y: number): boolean => {
  raycaster.setFromCamera(pointer.set((x / stage.w) * 2 - 1, 1 - (y / stage.h) * 2), lobby!.camera);
  return lobby!.manager.on(raycaster.ray);
};
/** PC의 바닷속: 커서를 감추고 마우스를 화면에 가둔다. 가둘 수 없는 곳에서는 감추기만 한다 */
const roaming = () => diving && !reading() && !panel.open && !hud.leaving;
const locked = () => document.pointerLockElement === canvas;
let barred = false; // 이 페이지에서는 마우스를 가둘 수 없다
const grab = () => {
  if (stage.touch || barred || locked() || !roaming() || !canvas.requestPointerLock) return;
  void Promise.resolve(canvas.requestPointerLock() as unknown).catch((error: Error) => { barred = error.name === 'SecurityError'; });
};
document.addEventListener('pointerlockchange', () => {
  if (locked() || !roaming() || hud.busy || !document.hasFocus()) return;
  unlocked = performance.now(); // 게임이 풀지 않았으니 Esc를 누른 것이다
  escape();
});
/** 커서가 보이지 않을 때의 마우스는 버튼을 누르지 않고 작살만 쏜다 */
const blind = (e: PointerEvent) => e.pointerType === 'mouse' && roaming() && !hud.busy;
const LOOK = 2.6; // 화면 높이만큼 움직였을 때 도는 각도(라디안)
let touches = 0; // 두 손가락 조작 뒤 떼는 손가락이 클릭이 되지 않게 한다
let multi = false;

// 방향키를 누른 손가락은 따로 다룬다. 다른 손가락은 그대로 각도를 바꾸거나 작살을 쏜다.
let thumb = -1;
window.addEventListener('pointerdown', (e) => {
  if (thumb >= 0 || !hud.onPad(e.clientX, e.clientY)) return;
  e.stopImmediatePropagation();
  sound.wake();
  thumb = e.pointerId;
  hud.dismiss();
  hud.pushPad(e.clientX, e.clientY);
}, true);
window.addEventListener('pointermove', (e) => {
  if (e.pointerId !== thumb) return;
  e.stopImmediatePropagation();
  hud.pushPad(e.clientX, e.clientY);
}, true);
for (const name of ['pointerup', 'pointercancel'] as const) window.addEventListener(name, (e) => {
  if (e.pointerId !== thumb) return;
  e.stopImmediatePropagation();
  sound.wake();
  thumb = -1;
  hud.steer.set(0, 0);
}, true);

// 화면 안 버튼은 카메라보다 먼저 입력을 받는다.
window.addEventListener('pointerdown', (e) => {
  const aiming = blind(e);
  if (e.pointerType !== 'mouse') mouse.inside = false; else if (!aiming) arrow.press(e.clientX, e.clientY);
  if (locked() || (!aiming && hud.over(e.clientX, e.clientY))) e.stopPropagation();
  if (e.button === 0 && !aiming) hud.hold(e.clientX, e.clientY);
  if (aiming) grab();
  hud.dismiss();
  touches++;
  multi = touches > 1;
  down.set(e.clientX, e.clientY);
  downAt = e.timeStamp;
}, true);
for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, () => { touches = Math.max(0, touches - 1); hud.release(); });
window.addEventListener('pointermove', (e) => { if (panel.dragging) panel.drag(e.clientX, e.clientY); kitchen.drag(e.clientX, e.clientY); }, true);

// 드래그가 아닌 짧은 클릭: 버튼 → 작살(수중맵) 또는 선착장 → 물결 순서로 확인한다.
canvas.addEventListener('pointerup', (e) => {
  sound.wake(); // 터치에서는 손을 뗄 때부터 소리를 켤 수 있다
  // 바닷속에서는 마우스로 둘러보면서 쏘므로, 짧게 눌렀다면 조금 움직였어도 클릭으로 본다
  const quick = diving && e.pointerType === 'mouse' && e.timeStamp - downAt < 250;
  if (multi || e.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (e.pointerType === 'touch' ? 10 : quick ? 60 : 5)) return;
  if (!blind(e) && hud.press(e.clientX, e.clientY)) return;
  if (indoors) { if (greets(e.clientX, e.clientY)) { panel.toggle(false); hud.talk('manager', { hour: daylight.label, served: game.shift > 0, first: false, fish: false }); lobby!.manager.greet(); sound.order(); } return; }
  if (diving) {
    if (!energy()) return; // 곧 잠든다
    if (gate()?.on && !sea!.life.pick(stage.w / 2, stage.h / 2, reef.camera)) return venture();
    raycaster.setFromCamera(pointer.set(0, 0), reef.camera); // 어디를 누르든 화면 한가운데로 쏜다
    sea!.life.strike(stage.w / 2, stage.h / 2, reef.camera, raycaster.ray);
    return;
  }
  if (hud.talking) return; // 상인과 이야기하는 동안에는 섬을 누르지 않는다
  const spot = pointed(e);
  if (spot === 'trader') return meetTrader();
  hud.ask(spot);
  if (spot) return;
  if (!touch(raycaster.ray, hit)) return;
  const at = unfold(hit, pointer);
  if (terrainHeight(at.x, at.y) > 0) return;
  water.disturb(hit);
  sound.drop();
});
// PC의 바닷속과 로비: 마우스를 움직이기만 해도 둘러본다. 버튼이나 설정판 위에서는 멈춘다
const mouse = { x: 0, y: 0, inside: false };
const looking = () => mouse.inside && roaming() && !hud.busy;
const GLANCE = 1.25; // 로비에서 화면 높이만큼 움직였을 때 도는 각도. 커서가 보이는 곳이라 바닷속보다 천천히 돌아야 매니저를 누르기 쉽다
const glancing = () => mouse.inside && indoors && !hud.busy && !hud.talking && !reading() && !panel.open && !hud.over(mouse.x, mouse.y);
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  if (locked()) { // 가둔 동안에는 움직인 양만 온다. 가끔 튀는 값은 자른다
    const far = (v: number) => THREE.MathUtils.clamp(v, -260, 260) * LOOK / stage.h;
    if (roaming() && !hud.busy) reef.look(far(e.movementX), far(e.movementY));
    return;
  }
  if (!e.movementX && !e.movementY) return; // 브라우저가 커서 모양을 바꿀 때 보내는, 움직이지 않은 신호
  const dx = mouse.inside ? e.clientX - mouse.x : 0, dy = mouse.inside ? e.clientY - mouse.y : 0;
  Object.assign(mouse, { x: e.clientX, y: e.clientY, inside: true });
  if (!e.buttons && looking()) reef.look(dx * LOOK / stage.h, dy * LOOK / stage.h);
  else if (glancing()) lobby!.look(-dx * GLANCE / stage.h, dy * GLANCE / stage.h);
}, true);
document.documentElement.addEventListener('pointerleave', () => { mouse.inside = false; });
window.addEventListener('blur', () => { mouse.inside = false; });
/** 커서가 화면 끝에 닿아 있으면 그쪽으로 계속 돈다 */
const lookOn = (dt: number) => {
  const inside = glancing();
  if (touches || locked() || !(inside || looking())) return;
  const zone = Math.min(stage.w, stage.h) * (inside ? 0.16 : 0.08);
  const pull = (at: number, size: number) => { const k = Math.max(0, 1 - at / zone) - Math.max(0, 1 - (size - 1 - at) / zone); return -Math.sign(k) * Math.min(1, Math.abs(k)) ** 1.5; };
  const x = pull(mouse.x, stage.w) * 1.6 * dt, y = pull(mouse.y, stage.h) * 1.1 * dt;
  if (inside) lobby!.look(-x, y); else reef.look(x, y);
};
// 로비: 손가락으로 끌면 고개를 돌리고, 휠이나 두 손가락으로 몇 걸음 다가간다
const fingers = new Map<number, { x: number; y: number }>();
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', (e) => { if (!indoors || hud.busy || e.pointerType === 'mouse') return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); });
window.addEventListener('pointermove', (e) => {
  const last = fingers.get(e.pointerId);
  if (!last) return;
  const before = fingers.size === 2 ? spread() : 0, dx = e.clientX - last.x, dy = e.clientY - last.y;
  [last.x, last.y] = [e.clientX, e.clientY];
  if (!indoors) return;
  if (before) lobby!.step((spread() - before) / (stage.h * 0.6)); else if (fingers.size === 1) lobby!.look(dx / stage.h, -dy / stage.h);
});
for (const name of ['pointerup', 'pointercancel'] as const) window.addEventListener(name, (e) => fingers.delete(e.pointerId));
canvas.addEventListener('wheel', (e) => { if (indoors && !hud.busy) lobby!.step(-THREE.MathUtils.clamp(e.deltaY, -240, 240) / 1200); });
let over = false, cursor = '';
/** 로비의 커서가 매니저 위에 있는지. 화면이 도는 동안에도 맞도록 매 프레임 다시 본다 */
const eyed = () => (lobby!.manager.hot = mouse.inside && !hud.over(mouse.x, mouse.y) && greets(mouse.x, mouse.y));
const arrow = createCursor();
/** 바닷속을 다니는 동안에는 커서를 감춘다. 알림창이나 도감을 펼치면 다시 보인다. */
const showCursor = (dt: number) => {
  const shape = arrow.style(dt, over, mouse.x, mouse.y); // 감춘 동안에도 물결의 시간은 흐른다
  const now = !title.open && roaming() ? 'none' : shape ?? (over ? 'pointer' : diving || indoors ? 'default' : 'grab');
  if (now !== cursor) canvas.style.cursor = cursor = now;
  if (locked() && !roaming()) document.exitPointerLock();
};
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || e.buttons) return;
  if (blind(e)) return hud.hover(-1, -1);
  hud.hover(e.clientX, e.clientY);
  const onUi = hud.over(e.clientX, e.clientY);
  over = onUi || (indoors ? eyed() : !diving && !hud.talking && !!pointed(e));
  showCursor(0);
});

let frame = 0, frames = 0, since = 0, fps = '';
const measureSpeed = (now: number) => {
  frames++;
  if (now - since < 1000) return;
  fps = `${Math.round((frames * 1000) / (now - since))} fps`;
  [frames, since] = [0, now];
};
applySettings();
if (lives() === 0 || energy() === 0 || daylight.late || game.shift === daylight.day) daylight.wake(); // 눈이 감기거나 잠들거나 영업하던 중에 껐다면 다음 날부터
let today = daylight.day, swum = 0;

const timer = new THREE.Timer();
renderer.shadowMap.autoUpdate = false; // 장면을 두 번 그려도 그림자는 프레임당 한 번만
renderer.setAnimationLoop((now) => {
  timer.update(now);
  measureSpeed(now);
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  const time = timer.getElapsed();
  if (title.busy) { // 시작 화면이 떠 있는 동안 게임은 멈춰 있다
    title.update(dt);
    if (title.open) { over = title.over; Object.assign(mouse, title.mouse); }
    if (title.hides) { showCursor(dt); title.render(renderer); arrow.render(renderer); return; }
  }
  showCursor(dt);
  lookOn(dt);
  if (indoors) { // 로비: WASD는 걷기, 방향키는 고개 돌리기
    const free = !reading() && !hud.busy && !hud.talking;
    axis(push, 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'); axis(stroll, 'KeyD', 'KeyA', 'KeyW', 'KeyS').add(hud.steer);
    if (mouse.inside && !hud.busy) over = hud.over(mouse.x, mouse.y) || eyed();
    if (free) lobby!.look(-push.x * dt * 1.6, -push.y * dt * 0.9); else stroll.set(0, 0);
  } else {
    if (!diving) island.controls.enabled = !hud.talking;
    view().update(dt, steer());
  }
  if (diving && push.lengthSq() > 0.1 && !hud.busy && (swum += dt) > 1.2) guide.did('swim');
  const paused = title.busy || hud.busy || hud.leaving || hud.talking || panel.open || codex.open || kitchen.open || shop.open || store.open; // 하루가 멈춰 있는 때
  daylight.update(paused ? 0 : dt);
  const rush = diving && daylight.label === '밤'; // 밤바다에서는 에너지가 훨씬 빨리 닳는다
  if (!paused) spend(dt * (rush ? DRAIN.night : diving ? DRAIN.sea : DRAIN.isle));
  if (rush && !paused && game.nightSea !== daylight.day) { game.nightSea = daylight.day; hud.notice('밤바다에서는 에너지가 빨리 닳아요'); save(); } // 하루에 한 번
  if (today !== daylight.day) { today = daylight.day; save(); } // 날이 바뀔 때마다 저장한다
  if (!title.busy) { callTrader(); restWhenTired(dt); }
  scene.environmentIntensity = 0.34 - 0.26 * daylight.night;
  sound.update(daylight.night, diving, indoors);
  const door = gate(), aimed = diving && (!!sea!.life.pick(stage.w / 2, stage.h / 2, reef.camera) || !!door?.on);
  hud.update(dt, {
    night: daylight.night, date: daylight.date, hour: daylight.label, fps: settings.fps ? fps : '', diving, indoors, fresh: game.fresh, lives: lives(), energy: energy(), rush, money: game.money, spots, manager: indoors ? lobby!.manager.top : null, guest: trader.here, view: indoors ? lobby!.camera : view().camera,
    cave: diving && !!sea?.seabed.inside, gate: door, beacon: diving && !sea?.seabed.inside && !door && gateNear(reef.camera.position, den.at, den.out) ? den.at : null, aimed, far: diving && !aimed && !!sea!.life.pick(stage.w / 2, stage.h / 2, reef.camera, 20), food: hasFood,
    wounded: diving ? sea!.life.wounded : [], attacker: (diving && /warn|charge/.test(sea!.life.attacker?.phase ?? '') && sea!.life.attacker?.u) || null,
  });
  renderer.shadowMap.needsUpdate = frame++ % QUALITY[settings.quality].every === 0;
  if (hud.veil.waiting) { // 다 가려져 있으니 로비를 준비하는 데 힘을 쏟는다
  } else if (hud.curtain.waiting) { // 물이 화면을 다 가렸으니 장면은 그리지 않고 준비에 힘을 쏟는다
    if (warmUp?.()) warmUp = null;
  } else if (diving && sea) {
    seaUniforms.uTime.value += dt;
    if (!reading() && !hud.resting && !hud.leaving) sea.life.update(time, hud.asleep ? dt * 0.35 : dt, reef.camera, reef.controls.target, daylight.label === '밤'); // 도감을 보는 동안 바다는 멈춘다
    sea.seabed.update(time, daylight.night, daylight.dusk, reef.camera, reef.controls.target);
    shake = Math.max(0, shake - dt * 1.6);
    const jolt = 0.22 * shake * shake;
    hit.set(Math.sin(time * 47), Math.sin(time * 61), Math.sin(time * 53)).multiplyScalar(jolt);
    reef.camera.position.add(hit);
    tuned(() => renderer.render(sea!.seabed.scene, reef.camera));
    reef.camera.position.sub(hit);
  } else if (indoors && !kitchen.cooking) {
    lobby!.talk(hud.talking);
    lobby!.light(daylight.night, daylight.dusk);
    if (lobby!.update(dt, stroll)) sound.footstep();
    lobby!.render();
  } else if (!kitchen.cooking) { // 요리하는 동안에는 주방이 화면을 채우니 섬은 그리지 않는다
    boat.update(dt);
    trader.update(dt);
    water.guest = trader.foam;
    fish.update(time);
    coral.update(island.camera);
    lamps.update(time, daylight.night);
    close.update(dt, hud.partner === 'merchant' || shop.open || market.open);
    close.show(() => {
      water.update(renderer, scene, island.camera, dt);
      renderer.render(scene, island.camera);
    });
  }
  hud.render(renderer);
  title.render(renderer);
  if (!roaming()) arrow.render(renderer);
});

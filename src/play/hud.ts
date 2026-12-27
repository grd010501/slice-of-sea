import * as THREE from 'three';
import { stage } from '../core/stage';
import type { Unit } from '../dive/life';
import { type createCodex } from './codex';
import type { createKitchen } from './kitchen';
import type { createMarket } from './market';
import type { createShop } from './shop';
import type { createStore } from './store';
import { ENERGY, coins } from './economy';
import { createRest, ring as drawRing } from './rest';
import { FACTS } from './facts';
import { createEyes } from './eyes';
import type { createSettle } from './settle';
import type { Guide, Mark } from './guide';
import { type Ask, createAsk } from './ask';
import type { createPanel } from './panel';
import { FONT, GROW, Plate } from './plate';
import { LIVES } from './save';
import { type Choice, type Moment, type Who, createTalk } from './talk';
import { createVeil } from './veil';
import { bolt, cavern, coin, moon, plain, tone, write } from './skin';
import { language, tr, wrap } from './words';

const BUTTON = 50;
const PAD = 148;

/** 바닷물이 화면을 채우고 비우며 장면을 바꾼다. */
function createCurtain() {
  const uniforms = { uLevel: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 1 }, uNight: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uLevel, uAlpha, uTime, uAspect, uNight;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9583.13); }
      void main() {
        float x = vUv.x * uAspect;
        float line = uLevel * 1.24 - 0.12 + 0.028 * sin(x * 5.0 + uTime * 5.0) + 0.018 * sin(x * 11.0 - uTime * 7.0);
        float body = smoothstep(0.004, -0.004, vUv.y - line);
        vec3 c = mix(vec3(0.05, 0.42, 0.5), vec3(0.32, 0.8, 0.82), vUv.y);
        c = mix(c, c * vec3(0.12, 0.22, 0.4), uNight);
        c += 0.35 * smoothstep(0.05, 0.0, line - vUv.y) * mix(1.0, 0.4, uNight);
        for (int k = 0; k < 2; k++) { // 솟는 공기 방울
          vec2 g = vec2(x, vUv.y - uTime * (0.55 + 0.25 * float(k))) * (9.0 + 7.0 * float(k)), i = floor(g);
          vec2 o = vec2(hash(i), hash(i + 5.1)) * 0.6 + 0.2;
          float r = 0.06 + 0.13 * hash(i + 9.7), d = length(fract(g) - o);
          c += 0.22 * step(0.55, hash(i + 2.2)) * smoothstep(r, r * 0.6, d) * smoothstep(r * 0.2, r, d);
        }
        gl_FragColor = vec4(c, body * uAlpha);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  mesh.renderOrder = 10;
  mesh.visible = false;
  let phase: 'idle' | 'cover' | 'wait' | 'reveal' = 'idle', t = 0, down = true, swap = (): Promise<void> | void => {};
  const ease = (x: number) => x * x * (3 - 2 * x);
  return {
    mesh, uniforms,
    get busy() { return phase !== 'idle'; },
    /** 물이 화면을 다 가리고 다음 장면을 준비하는 중 */
    get waiting() { return phase === 'wait'; },
    /** diving: 물이 차오르며 들어간다. 아니면 물이 빠지며 나온다. */
    start(diving: boolean, change: () => Promise<void> | void): void {
      [phase, t, down, swap] = ['cover', 0, diving, change];
    },
    update(dt: number, night: number): void {
      if (phase === 'idle') return;
      uniforms.uTime.value += dt;
      uniforms.uNight.value = night;
      t += dt;
      const k = ease(Math.min(t / 1.0, 1));
      if (phase === 'wait') return;
      const covering = phase === 'cover';
      uniforms.uLevel.value = down ? (covering ? k : 1) : (covering ? 1 : 1 - k);
      uniforms.uAlpha.value = down ? (covering ? 1 : 1 - k) : (covering ? k : 1);
      mesh.visible = true;
      if (t < 1.12) return; // 완전히 가린 화면이 한 번은 그려진 뒤 바꾼다
      if (covering) {
        const show = () => { phase = 'reveal'; t = 0; };
        const work = swap();
        if (work) { phase = 'wait'; void work.then(show); } else show();
      } else { phase = 'idle'; mesh.visible = false; }
    },
  };
}

/** 부딪히거나 쏘였을 때 화면 가장자리가 잠시 흐려진다 */
function createDaze() {
  const uniforms = { uPower: { value: 0 }, uTime: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uPower, uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float d = length(p) + 0.05 * sin(atan(p.y, p.x) * 7.0 + uTime * 5.0);
        gl_FragColor = vec4(0.02, 0.12, 0.2, smoothstep(1.35 - uPower * 0.75, 1.5, d) * uPower);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  mesh.visible = false;
  return { mesh, uniforms };
}

/** 바다로 나갈 준비를 하는 동안: 가운데 Loading과 도는 물방울, 그 아래 바다 이야기 */
function createLoader() {
  const group = new THREE.Group(), ring = new Plate(76, 76), title = new Plate(220, 44), fact = new Plate(560, 60);
  for (const { mesh } of [ring, title, fact]) { mesh.renderOrder = 12; group.add(mesh); }
  group.visible = false;
  const halo = (c: CanvasRenderingContext2D) => { c.shadowColor = 'rgba(6,62,78,0.75)'; c.shadowBlur = 9; }; // 밝은 물 위에서도 읽히게
  drawRing(ring, '#ffffff');
  title.draw((c) => {
    c.font = `600 27px ${FONT}`;
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    halo(c);
    c.fillText('Loading…', 110, 30);
  });
  let index = Math.floor(Math.random() * FACTS.length), t = 0, alpha = 0;
  const write = () => fact.draw((c) => {
    c.font = `500 17px ${FONT}`;
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    halo(c);
    const lines = wrap(tr(FACTS[index]), fact.w - 16, (t) => c.measureText(t).width);
    lines.forEach((line, i) => c.fillText(line, fact.w / 2, 22 + i * 24));
  });
  return {
    group,
    layout(w: number, h: number): void {
      ring.mesh.position.set(w / 2, h / 2 + 44, 0);
      title.mesh.position.set(w / 2, h / 2 - 22, 0);
      fact.resize(Math.min(560, w - 32), 60);
      fact.mesh.position.set(w / 2, h / 2 - 84, 0);
      write();
    },
    update(dt: number, on: boolean): void {
      if (on && !group.visible) { index = (index + 1 + Math.floor(Math.random() * (FACTS.length - 1))) % FACTS.length; t = 0; write(); }
      alpha += ((on ? 1 : 0) - alpha) * (1 - Math.exp(-dt * 8));
      group.visible = on || alpha > 0.02;
      if (!group.visible) return;
      t += dt;
      if (on && t > 5) { index = (index + 1) % FACTS.length; t = 0; write(); }
      ring.mesh.rotation.z -= dt * 4.2;
      for (const { mesh } of [ring, title, fact]) mesh.material.opacity = alpha;
    },
  };
}

export type Spot = 'dock' | 'house' | 'trader';
interface Actions { /** 해저동굴에 드나든다 */ gate: () => void; shop: () => void; nextDay: () => void; settings: () => void; sail: () => void; home: () => void; codex: () => void; resort: () => void; map: () => void; talk: (choice: Choice) => void; /** out이면 게임을 끄고, 아니면 시작 화면으로 */ exit: (out: boolean) => void }
export interface HudState {
  night: number; date: string; hour: string; fps: string; diving: boolean; /** 리조트 로비에 있는지 */ indoors: boolean; fresh: boolean; lives: number; energy: number; /** 에너지가 빨리 닳는 밤바다에 있는지 */ rush: boolean; money: number; food: () => boolean;
  /** 물어보는 버튼이 뜰 자리 */
  spots: Record<Spot, THREE.Vector3>; /** 로비의 매니저 머리 위 */ manager: THREE.Vector3 | null; /** 상인의 배가 와 있는지 */ guest: boolean; view: THREE.PerspectiveCamera; aimed: boolean; far: boolean; /** 지금 해저동굴 안인지 */ cave: boolean; /** 가까이 있는 동굴 입구(동굴에서는 바깥으로 난 구멍). on이면 가운데로 겨누어 드나들 수 있다 */ gate: { at: THREE.Vector3; on: boolean } | null; /** 멀리 있는 동굴 입구. 그 위에 작은 표지를 띄운다 */ beacon: THREE.Vector3 | null; wounded: Unit[]; attacker: Unit | null;
}

/**
 * 게임 화면 안에 그리는 표시와 버튼. HTML을 쓰지 않는다.
 * 왼쪽 위 날짜와 에너지(바닷속에서는 옆에 목숨), 오른쪽 위 돈과 설정, 왼쪽 아래 도감, 오른쪽 아래 다음 날.
 * PC의 바닷속에는 커서가 없으므로 버튼마다 누를 키를 함께 보여 준다
 */
export function createHud(actions: Actions, codex: ReturnType<typeof createCodex>, kitchen: ReturnType<typeof createKitchen>, market: ReturnType<typeof createMarket>, shop: ReturnType<typeof createShop>, store: ReturnType<typeof createStore>, panel: ReturnType<typeof createPanel>, guide: Guide, settle: ReturnType<typeof createSettle>) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const skip = new Plate(132, 52), gear = new Plate(BUTTON, BUTTON), clock = new Plate(208, 60);
  const hearts = new Plate(108, 52), eyes = createEyes();
  const wheel = new Plate(76, 76), purse = new Plate(156, 52), rest = createRest();
  const meter = new Plate(96, 24), hint = new Plate(620, 30);
  const sail = new Plate(172, 52), resort = new Plate(172, 52), map = new Plate(180, 52), out = new Plate(BUTTON, BUTTON), book = new Plate(120, 52), alert = new Plate(40, 40), sign = new Plate(92, 46);
  const leave = createAsk(), talk = createTalk(), tooFar = new Plate(170, 30);
  tooFar.draw((c) => {
    c.beginPath(); c.roundRect(21, 0, 128, 30, 15); c.fillStyle = 'rgba(12,38,54,0.5)'; c.fill();
    write(c, '더 다가가세요', 85, 20.5, 14.5, '#ffffff', 'center');
  });
  const sights = [false, true].map((on) => { // 화면 한가운데의 조준점. 작살이 닿는 생물이 걸리면 노랗게 커진다
    const plate = new Plate(44, 44);
    plate.draw((c) => {
      for (const [color, width] of [['rgba(8,40,54,0.45)', 5], [on ? '#ffd24a' : '#ffffff', 2.2]] as const) {
        c.strokeStyle = c.fillStyle = color;
        c.lineWidth = width;
        c.lineCap = 'round';
        c.beginPath(); c.arc(22, 22, 11, 0, 7); c.stroke();
        for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { c.beginPath(); c.moveTo(22 + x * 11, 22 + y * 11); c.lineTo(22 + x * 16, 22 + y * 16); c.stroke(); }
        c.beginPath(); c.arc(22, 22, width * 0.8, 0, 7); c.fill();
      }
    });
    return plate;
  });
  let lock = 0;
  const curtain = createCurtain(), daze = createDaze(), veil = createVeil(), loader = createLoader();
  const pad = new Plate(PAD, PAD), steer = new THREE.Vector2();
  let padKey = '';
  const gates = [new Plate(214, 52), new Plate(172, 52)]; // 동굴로 들어가기, 바다로 나가기
  const keys = ([[book, 'B'], [skip, 'N'], [gear, 'O'], [gates[0], 'E'], [gates[1], 'E']] as const).map(([plate, letter]) => { // 누를 키
    const cap = new Plate(28, 28);
    cap.mesh.visible = false;
    cap.draw((c) => {
      c.beginPath(); c.arc(14, 14, 12, 0, 7); c.fillStyle = '#16303c'; c.fill();
      write(c, letter, 14, 19.5, 14, '#ffffff', 'center');
    });
    return { plate, cap };
  });
  let farAlpha = 0;
  const note = new Plate(460, 38); // 잠깐 알려 주는 말
  let noteTime = 0;
  scene.add(daze.mesh, ...sights.map((s) => s.mesh), hearts.mesh, meter.mesh, hint.mesh, clock.mesh, wheel.mesh, purse.mesh, skip.mesh, gear.mesh, sail.mesh, resort.mesh, map.mesh, out.mesh, book.mesh, note.mesh, alert.mesh, sign.mesh, pad.mesh, tooFar.mesh, ...gates.map((g) => g.mesh), ...keys.map((o) => o.cap.mesh), guide.group, veil.group, talk.mesh, leave.group, panel.mesh, codex.mesh, market.mesh, shop.mesh, store.mesh, ...kitchen.meshes, curtain.mesh, loader.group, rest.group);
  const beacon = new Plate(92, 40); // 멀리 있는 동굴 입구를 알리는 표지
  beacon.mesh.visible = false;
  scene.add(beacon.mesh);
  let gateGrow = 0, beaconGrow = 0, beaconFar = -1, inCave = false;
  for (const g of gates) g.mesh.visible = false;
  const asks: { spot: Spot; plate: Plate; grow: number }[] = [{ spot: 'dock', plate: sail, grow: 0 }, { spot: 'house', plate: resort, grow: 0 }];
  const reading = () => codex.open || kitchen.open || market.open || shop.open || store.open; // 도감, 주방, 상인에게 팔기, 상인의 가게, 재고관리를 펼쳤다
  const browsing = () => shop.open && !codex.open; // 가게에서는 도감 버튼을 그대로 둔다
  sail.mesh.visible = resort.mesh.visible = map.mesh.visible = out.mesh.visible = alert.mesh.visible = sign.mesh.visible = false;
  const buttons = [
    { plate: skip, act: actions.nextDay }, { plate: gear, act: actions.settings },
    { plate: sail, act: actions.sail }, { plate: resort, act: actions.resort }, { plate: map, act: actions.map }, { plate: out, act: () => (inCave ? actions.gate() : leave.toggle('leave', lastDark)) }, ...gates.map((plate) => ({ plate, act: actions.gate })), { plate: book, act: actions.codex },
    { plate: sign, act: actions.shop },
  ];
  // 맞힌 생물의 남은 기운
  const bars = Array.from({ length: 6 }, () => {
    const make = (color: number, opacity: number) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, toneMapped: false }));
    const back = make(0x0f2a38, 0.55), front = make(0xffd27a, 1);
    scene.add(back, front);
    return { back, front };
  });
  alert.draw((c) => {
    c.beginPath(); c.arc(20, 20, 17, 0, 7); c.fillStyle = '#e8573a'; c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.roundRect(17.6, 9, 4.8, 13, 2.4); c.fill();
    c.beginPath(); c.arc(20, 27.5, 2.8, 0, 7); c.fill();
  });
  let key = '', hidden = false, hot: Plate | null = null, held: Plate | null = null, hintTime = 0, hintKey = '', fpsText = '';
  const seen = new Set<string>(); // 이번에 이미 보여 준 조작 안내
  let lastPlace = '';
  let lastDark = false, hintAlpha = 0, onHint = false, heartKey = '', lastLives = LIVES, ache = 0;
  let energy = -1, energyKey = '', tired = 0, lastEnergy = ENERGY, money = -1, moneyKey = '';
  const busy = () => curtain.busy || veil.busy || eyes.busy || rest.busy || settle.busy;
  let pop = 0, asked: Spot | null = null, clockTime = 0, power = 0;

  let k = 1, pk = 1; // 휴대폰에서는 버튼과 방향키를 줄인다

  const layout = () => {
    const w = stage.w, h = stage.h, small = stage.touch && h < 600;
    k = small ? 0.78 : 1;
    pk = small ? 0.86 : 1;
    const edge = small ? 16 : 24, low = edge + 24 * k, high = h - (small ? 12 : 18) - (clock.h / 2) * k;
    for (const plate of [skip, gear, out, map, book, purse, wheel, clock, hearts, hint, note]) plate.mesh.scale.setScalar(k);
    pad.mesh.scale.setScalar(pk);
    camera.right = w;
    camera.top = h;
    camera.updateProjectionMatrix();
    skip.mesh.position.set(w - edge - (skip.w / 2) * k, low, 0);
    clock.mesh.position.set(edge - 4 + (clock.w / 2) * k, high, 0);
    gear.mesh.position.set(w - edge - (BUTTON / 2) * k, high, 0);
    purse.mesh.position.set(w - edge - (BUTTON + 4 + purse.w / 2) * k, high, 0);
    wheel.mesh.position.set(edge - 4 + (clock.w + 2 + wheel.w / 2) * k, high, 0);
    meter.mesh.position.set(Math.max(w / 2, 700), w > 1000 ? h - 24 : h - 90, 0);
    hearts.mesh.position.set(edge - 4 + (clock.w + 4 + wheel.w + 4 + hearts.w / 2) * k, high, 0);
    hint.resize(Math.min(620, w - 40), 30);
    hint.mesh.position.set(w / 2, w > 1000 || small ? low : 96, 0);
    key = hintKey = '';
    panel.layout();
    book.mesh.position.set(edge + (book.w / 2) * k, low, 0);
    map.mesh.position.set(edge + (map.w / 2) * k, low, 0);
    out.mesh.position.set(w - edge - (BUTTON * 1.5 + 6) * k, high, 0);
    tooFar.mesh.position.set(w / 2, h / 2 + 46, 0);
    note.mesh.position.set(w / 2, high - (clock.h / 2 + 30) * k, 0);
    for (const { plate, cap } of keys) cap.mesh.position.set(plate.mesh.position.x + plate.w / 2 - 6, plate.mesh.position.y + plate.h / 2 - 4, 0);
    leave.layout(w, h);
    talk.layout(w, h);
    for (const { mesh } of [curtain, daze]) {
      mesh.position.set(w / 2, h / 2, 0);
      mesh.scale.set(w, h, 1);
    }
    curtain.uniforms.uAspect.value = w / h;
    pad.mesh.position.set(edge - 4 + (PAD / 2) * pk, low + 24 * k + 8 + (PAD / 2) * pk, 0);
    loader.layout(w, h);
    veil.layout(w, h);
    rest.layout(w, h);
    market.layout();
    shop.layout();
    store.layout();
    codex.layout();
    kitchen.layout();
  };
  layout();

  const paint = (dark: boolean, s: HudState) => {
    const t = tone(dark);
    const pill = (plate: Plate, text: string, icon?: (c: CanvasRenderingContext2D) => void, fill = t.paper, color = t.ink) => plate.draw((c) => {
      plain(c, plate.w, plate.h, plate.h / 2 - 4, fill);
      const room = plate.w - (icon ? 68 : 32);
      write(c, '', 0, 0, 16.5, color);
      write(c, text, icon ? Math.max(plate.w / 2 + 16, 52 + Math.min(room, c.measureText(text).width) / 2) : plate.w / 2, plate.h / 2 + 6, 16.5, color, 'center', room); // 긴 말은 그림과 떨어뜨린다
      if (!icon) return;
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = 1.7;
      c.lineCap = c.lineJoin = 'round';
      c.translate(33, plate.h / 2);
      icon(c);
    });
    pill(sail, '바다로 나가기', undefined, dark ? '#2f7f95' : '#1f7f8c', '#ffffff');
    pill(resort, '리조트로 가기', undefined, dark ? '#2f7f95' : '#1f7f8c', '#ffffff');
    pill(gates[0], '해저동굴로 들어가기', undefined, dark ? '#2f7f95' : '#1f7f8c', '#ffffff');
    pill(gates[1], '바다로 나가기', undefined, dark ? '#2f7f95' : '#1f7f8c', '#ffffff');
    pill(map, '맵으로 돌아가기', (c) => { // 왼쪽 화살표
      c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(7, 0); c.lineTo(-6, 0); c.moveTo(-1, -6); c.lineTo(-7, 0); c.lineTo(-1, 6); c.stroke();
    });
    sign.resize(language() === 'en' ? 122 : 92, 46);
    sign.draw((c) => { // 상인의 배 위에 뜨는 이름표
      const m = sign.w / 2;
      c.beginPath(); c.moveTo(m - 7, 36); c.lineTo(m + 7, 36); c.lineTo(m, 45); c.closePath(); c.fillStyle = dark ? '#2f7f95' : '#1f7f8c'; c.fill();
      c.beginPath(); c.roundRect(5, 3, sign.w - 10, 34, 17); c.fill();
      coin(c, 24, 20, 9.5);
      write(c, '상인', 36 + (sign.w - 48) / 2, 26, 16, '#ffffff', 'center');
    });
    out.draw((c) => { // 터치 화면에서 섬으로 돌아가는 버튼: 작은 집. 동굴에서는 바다로 돌아가는 화살표
      plain(c, BUTTON, BUTTON, BUTTON / 2 - 4, t.paper);
      c.translate(BUTTON / 2, BUTTON / 2);
      c.strokeStyle = t.ink;
      c.lineWidth = 1.9;
      c.lineCap = c.lineJoin = 'round';
      if (s.cave) { c.lineWidth = 2.2; c.beginPath(); c.moveTo(10, 0); c.lineTo(-9, 0); c.moveTo(-3, -7); c.lineTo(-10, 0); c.lineTo(-3, 7); c.stroke(); return; }
      c.beginPath(); c.moveTo(-11, 0); c.lineTo(0, -10); c.lineTo(11, 0); c.moveTo(-7.5, -2.5); c.lineTo(-7.5, 9); c.lineTo(7.5, 9); c.lineTo(7.5, -2.5); c.moveTo(-2.4, 9); c.lineTo(-2.4, 2.5); c.lineTo(2.4, 2.5); c.lineTo(2.4, 9); c.stroke();
    });
    pill(book, '도감', (c) => { // 펼친 책
      for (const x of [-1, 1]) { c.beginPath(); c.moveTo(0, -6); c.quadraticCurveTo(x * 5, -9.5, x * 11, -7); c.lineTo(x * 11, 6); c.quadraticCurveTo(x * 5, 3.5, 0, 7); c.closePath(); c.stroke(); }
      if (s.fresh) { c.beginPath(); c.arc(12, -10, 5, 0, 7); c.fillStyle = '#e8573a'; c.fill(); } // 새로 해금된 것이 있다
    });
    pill(skip, '다음 날', (c) => { // 떠오르는 해
      c.beginPath(); c.moveTo(-11, 7); c.lineTo(11, 7); c.stroke();
      c.beginPath(); c.arc(0, 7, 5.6, Math.PI, 0); c.stroke();
      for (const a of [-2.6, -2.05, -1.09, -0.54]) { c.beginPath(); c.moveTo(Math.cos(a) * 8.4, 7 + Math.sin(a) * 8.4); c.lineTo(Math.cos(a) * 11, 7 + Math.sin(a) * 11); c.stroke(); }
      c.beginPath(); c.moveTo(0, -2.5); c.lineTo(0, -11); c.moveTo(-3.6, -7.6); c.lineTo(0, -11.2); c.lineTo(3.6, -7.6); c.stroke();
    });
    gear.draw((c) => {
      plain(c, BUTTON, BUTTON, BUTTON / 2 - 4, t.paper);
      c.translate(BUTTON / 2, BUTTON / 2);
      c.strokeStyle = t.ink;
      c.lineWidth = 1.8;
      c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < 32; i++) { const a = ((i + 0.5) / 32) * Math.PI * 2, r = i % 4 < 2 ? 10.4 : 7.8; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.closePath();
      c.stroke();
      c.beginPath(); c.arc(0, 0, 3.2, 0, 7); c.stroke();
    });
    clock.draw((c) => { // 날짜 판: 몇 월 며칠인지와 지금 때
      plain(c, clock.w, clock.h, 20, t.paper);
      c.save();
      c.translate(34, clock.h / 2);
      const night = s.hour === '밤', low = s.hour === '아침' || s.hour === '저녁';
      c.strokeStyle = c.fillStyle = night ? (dark ? '#ffe9a8' : '#5a6aa8') : s.hour === '저녁' ? '#e8703a' : '#eaa52c';
      c.lineWidth = 2.2;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      if (night) moon(c, 0, 0, 10, dark ? '#ffe9a8' : '#5a6aa8');
      else if (low) { // 수평선에 걸린 해
        c.arc(0, 5, 7, Math.PI, 0); c.fill();
        for (const a of [-2.7, -2.13, -1.57, -1.01, -0.44]) { c.beginPath(); c.moveTo(Math.cos(a) * 10.5, 5 + Math.sin(a) * 10.5); c.lineTo(Math.cos(a) * 14, 5 + Math.sin(a) * 14); c.stroke(); }
        c.beginPath(); c.moveTo(-13, 9); c.lineTo(13, 9); c.stroke();
      } else {
        c.arc(0, 0, 6.5, 0, 7); c.fill();
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); c.lineTo(Math.cos(a) * 13.5, Math.sin(a) * 13.5); c.stroke(); }
      }
      c.restore();
      write(c, s.date, 58, clock.h / 2 + 7, 20, t.ink);
      write(c, s.hour, clock.w - 20, clock.h / 2 + 6, 15, t.soft, 'right');
    });
  };

  /** 에너지 바퀴: 쓸수록 고리가 줄고 초록에서 노랑, 빨강으로 바뀐다. 빨리 닳는 밤바다(fast)에서는 보랏빛이 된다 */
  const paintWheel = (dark: boolean, value: number, fast: boolean) => wheel.draw((c) => {
    const t = tone(dark), m = wheel.w / 2, part = value / ENERGY, color = fast && part > 0.2 ? '#a78bff' : part > 0.5 ? '#5cbf5a' : part > 0.2 ? '#f2b02c' : '#ea5a43';
    plain(c, wheel.w, wheel.h, m - 4, fast ? '#33265e' : t.paper);
    c.lineWidth = 7.5;
    c.lineCap = 'round';
    c.strokeStyle = dark ? 'rgba(255,255,255,0.13)' : 'rgba(70,60,50,0.12)';
    c.beginPath(); c.arc(m, m, 26.5, 0, 7); c.stroke();
    if (part > 0.004) { c.strokeStyle = color; c.beginPath(); c.arc(m, m, 26.5, -Math.PI / 2, -Math.PI / 2 + part * Math.PI * 2); c.stroke(); }
    bolt(c, m, m - 9, 8, color);
    write(c, String(Math.ceil(value)), m, m + 14.5, 16, fast ? '#f3eeff' : t.ink, 'center');
  });
  const paintPurse = (dark: boolean, value: number) => purse.draw((c) => {
    const t = tone(dark), text = coins(value);
    write(c, '', 0, 0, 18, t.ink);
    const size = 18 * Math.min(1, (purse.w - 66) / c.measureText(text).width);
    plain(c, purse.w, purse.h, purse.h / 2 - 4, t.paper);
    coin(c, 29, purse.h / 2, 12);
    write(c, text, purse.w - 22, purse.h / 2 + 6.5, size, t.ink, 'right');
  });

  /** 바닷속 조작 안내(사용자가 그려 준 모양): 움직이기 W S A D, 돌아가기 esc */
  const paintKeys = (c: CanvasRenderingContext2D, dark: boolean) => {
    const t = tone(dark), y = hint.h / 2;
    const key = (label: string, x: number, w: number) => { // 동그란 키. 긴 이름은 옆으로 늘린다
      c.beginPath(); c.roundRect(x - w / 2, y - 15, w, 30, 15);
      c.fillStyle = dark ? 'rgba(255,255,255,0.1)' : '#ffffff'; c.fill();
      c.strokeStyle = t.ink; c.lineWidth = 1.7; c.stroke();
      write(c, label, x, y + 5.5, 15.5, t.ink, 'center');
    };
    plain(c, hint.w, hint.h, hint.h / 2 - 4, t.paper);
    write(c, '움직이기', 28, y + 6, 17, t.ink);
    ['W', 'S', 'A', 'D'].forEach((label, i) => key(label, 119 + i * 35, 30));
    write(c, '돌아가기', 256, y + 6, 17, t.ink);
    key('esc', 359, 54);
  };

  /** 남은 목숨. 잃은 것은 빈 자리로 남는다 */
  const paintHearts = (dark: boolean, lives: number) => hearts.draw((c) => {
    const t = tone(dark);
    plain(c, hearts.w, hearts.h, hearts.h / 2 - 4, t.paper);
    for (let i = 0; i < LIVES; i++) {
      c.save();
      c.translate(hearts.w / 2 + (i - (LIVES - 1) / 2) * 26, hearts.h / 2);
      c.beginPath();
      c.moveTo(0, 8.5);
      c.bezierCurveTo(-13, 0, -10, -9, -4.8, -9);
      c.bezierCurveTo(-2, -9, -0.6, -7.2, 0, -5.6);
      c.bezierCurveTo(0.6, -7.2, 2, -9, 4.8, -9);
      c.bezierCurveTo(10, -9, 13, 0, 0, 8.5);
      c.closePath();
      c.fillStyle = i < lives ? '#ef6a5b' : dark ? 'rgba(255,255,255,0.14)' : 'rgba(70,60,50,0.13)';
      c.fill();
      if (i < lives) { c.beginPath(); c.ellipse(-4.4, -4.8, 2.3, 1.5, -0.6, 0, 7); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill(); }
      c.restore();
    }
  });

  /** 터치 화면의 방향키. 누르고 있는 쪽이 밝아진다 */
  const paintPad = () => pad.draw((c) => {
    c.translate(PAD / 2, PAD / 2);
    c.lineJoin = 'round';
    for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const on = steer.x * x - steer.y * y > 0.35;
      c.save();
      c.rotate(Math.atan2(x, -y));
      c.beginPath();
      c.roundRect(-23, -72, 46, 50, 14);
      c.fillStyle = on ? 'rgba(255,255,255,0.92)' : 'rgba(255,253,248,0.5)';
      c.fill();
      c.beginPath();
      c.moveTo(0, -57); c.lineTo(10, -41); c.lineTo(-10, -41);
      c.closePath();
      c.fillStyle = c.strokeStyle = on ? '#1f7f8c' : 'rgba(40,72,84,0.85)';
      c.lineWidth = 3;
      c.fill();
      c.stroke();
      c.restore();
    }
  });

  const at = (x: number, y: number) => buttons.find(({ plate: { mesh, w, h } }) => !hidden && mesh.visible
    && Math.abs(x - mesh.position.x) < (w / 2) * k + 4 && Math.abs(stage.h - y - mesh.position.y) < (h / 2) * k + 4);
  const p = new THREE.Vector3(), lifted = new THREE.Vector3();
  const overHint = (x: number, y: number) => hint.mesh.visible && Math.abs(x - hint.mesh.position.x) < (hint.w / 2) * k && Math.abs(stage.h - y - hint.mesh.position.y) < 22;
  const { clamp } = THREE.MathUtils;

  return {
    layout, curtain, veil, panel,
    /** 화면의 표시를 모두 숨긴다 */
    get hidden() { return hidden; },
    set hidden(v: boolean) { hidden = v; if (v) panel.toggle(false); },
    get busy() { return busy(); },
    /** 목숨을 다 잃고 눈을 감았다 뜨는 중 */
    get asleep() { return eyes.busy || rest.busy || settle.busy; },
    /** 에너지를 다 써서 잠드는 중 */
    get resting() { return rest.busy; },
    /** 섬으로 돌아갈지, 게임을 끝낼지 묻는 알림창 */
    get leaving() { return leave.open; },
    /** 매니저나 상인과 이야기하는 중 */
    get talking() { return talk.open; },
    get partner(): Who | null { return talk.who; },
    talk(who: Who, m: Moment): void { hintTime = 0; talk.start(who, m); },
    endTalk(): void { talk.close(); },
    question(what: Ask | null): void { leave.toggle(what, lastDark); },
    sleep(dark: boolean, why: string, change: () => void): void { panel.toggle(false); talk.close(); leave.toggle(null); asked = null; rest.start(dark, why, () => { power = 0; change(); }); },
    faint(change: () => void): void { panel.toggle(false); leave.toggle(null); eyes.close(() => { power = 0; change(); }); },
    /** 화면을 누르면 조작 안내가 바로 사라진다 */
    dismiss(): void { if (hintAlpha > 0) hintTime = 0; },
    over: (x: number, y: number) => busy() || leave.open || talk.contains(x, y) || guide.contains(x, y) || overHint(x, y) || reading() || panel.contains(x, y) || !!at(x, y),
    /** 마우스가 올라간 버튼이 살짝 커진다 */
    hover(x: number, y: number): void { if (leave.open) leave.hover(x, y); talk.hover(x, y); hot = busy() || (reading() && !browsing()) || leave.open || panel.contains(x, y) ? null : at(x, y)?.plate ?? null; panel.hover(x, y); },
    /** 누르는 순간: 버튼이 눌리고, 막대는 잡힌다 */
    hold(x: number, y: number): void {
      onHint = !busy() && !leave.open && !reading() && overHint(x, y) && !at(x, y) && !panel.contains(x, y);
      if (kitchen.open && !busy()) kitchen.hold(x, y);
      if (busy() || (reading() && !browsing()) || leave.open) return;
      if (panel.contains(x, y)) panel.grab(x, y); else if (talk.contains(x, y)) talk.hold(x, y); else held = at(x, y)?.plate ?? null;
    },
    release(): void { held = null; talk.release(); panel.release(); kitchen.release(); },
    /** 버튼을 눌렀으면 true. 장면을 바꾸거나 도감을 보는 동안에는 바다를 누를 수 없다. */
    press(x: number, y: number): boolean {
      if (settle.busy) settle.press();
      if (busy()) return true;
      if (browsing() && at(x, y)?.plate === book) { actions.codex(); return true; }
      if (reading()) { (codex.open ? codex : market.open ? market : shop.open ? shop : store.open ? store : kitchen).press(x, y); return true; }
      if (leave.open) {
        const on = leave.press(x, y);
        if (on) leave.toggle(null);
        if (on === 'home') actions.home();
        else if (on === 'exit' || on === 'menu') actions.exit(on === 'exit');
        return true;
      }
      if (panel.contains(x, y)) { panel.press(x, y); return true; }
      if (talk.contains(x, y)) { const on = talk.press(x, y); if (on) actions.talk(on); return true; }
      if (guide.contains(x, y)) { guide.press(x, y); return true; }
      if (onHint) return true; // 안내를 닫으려고 누른 것이다
      const b = at(x, y);
      b?.act();
      return !!b;
    },
    /** 방향키가 가리키는 쪽 (x 오른쪽, y 앞) */
    steer,
    /** 손가락이 방향키 위에 있으면 true */
    onPad: (x: number, y: number) => pad.mesh.visible && !reading() && !busy() && !leave.open && !panel.contains(x, y)
      && Math.abs(x - pad.mesh.position.x) < (PAD / 2) * pk + 6 && Math.abs(stage.h - y - pad.mesh.position.y) < (PAD / 2) * pk + 4,
    /** 누른 채 미끄러지면 방향이 따라 바뀐다. 대각선도 된다 */
    pushPad(x: number, y: number): void {
      const dx = x - pad.mesh.position.x, dy = stage.h - y - pad.mesh.position.y;
      if (Math.hypot(dx, dy) < 12) return void steer.set(0, 0);
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      steer.set(Math.cos(a), Math.sin(a));
    },
    /** 선착장 위에 '바다로 나가기' 버튼을 띄우거나 감춘다 */
    ask(spot: Spot | null): void { asked = spot; },
    /** 위쪽에 한마디를 잠깐 띄운다 */
    notice(text: string, lunar = true): void {
      noteTime = 5.5;
      note.resize(Math.min(stage.w - 24, 460), 38);
      note.draw((c) => {
        write(c, '', 0, 0, 15.5, '#ffffff');
        const size = 15.5 * Math.min(1, (note.w - 62) / c.measureText(text).width);
        write(c, '', 0, 0, size, '#ffffff');
        const long = c.measureText(text).width + 62, x = (note.w - long) / 2;
        c.beginPath(); c.roundRect(x, 0, long, 38, 19); c.fillStyle = 'rgba(38,28,78,0.78)'; c.fill();
        if (lunar) moon(c, x + 25, 19, 8, '#ffe9a8'); else cavern(c, x + 25, 18.5, 8, '#9ff0dc');
        write(c, text, x + 42, 24.5, size, '#ffffff');
      });
    },
    /** 도감 버튼이 살짝 튄다 */
    pop(): void { pop = 1; },
    daze(amount: number): void { power = amount; },
    update(dt: number, s: HudState): void {
      const w = stage.w, h = stage.h;
      const project = (at: THREE.Vector3) => p.copy(at).project(s.view).set((p.x + 1) / 2 * w, (p.y + 1) / 2 * h, p.z);
      const dark = s.night > 0.5, next = [dark, s.date, s.hour, s.diving, s.cave, s.fresh].join();
      if (next !== key) paint(dark, s);
      key = next;
      clockTime += dt;
      lastDark = dark;
      inCave = s.cave;
      eyes.update(dt);
      leave.update(dt);
      rest.update(dt);
      settle.update(dt);
      market.update();
      shop.update();
      store.update();
      codex.update();
      curtain.update(dt, s.night);
      veil.update(dt);
      if (reading() && talk.open) talk.close();
      talk.update(dt, dark);
      loader.update(dt, curtain.waiting);
      panel.update(dt, dark, s.diving || s.indoors);
      kitchen.update(dt);
      for (const { plate } of buttons) if (plate !== sail && plate !== resort && !gates.includes(plate)) {
        const goal = k * (plate === held ? 0.94 : plate === hot ? 1.06 : 1), now = plate.mesh.scale.x;
        plate.mesh.scale.setScalar(now + (goal - now) * (1 - Math.exp(-dt * 18)));
      }
      const clean = hidden || reading(); // 도감을 펼치면 뒤의 표시는 치운다
      out.mesh.visible = s.diving && stage.touch && !panel.open && !clean;
      gear.mesh.visible = !panel.open && !clean;
      map.mesh.visible = s.indoors && !clean && !talk.open; // 로비에는 맵으로 돌아가는 버튼만 둔다
      book.mesh.visible = (!clean && !s.indoors && !talk.open) || (browsing() && !hidden);
      shop.mesh.visible = browsing();
      clock.mesh.visible = !clean;
      skip.mesh.visible = !s.indoors && !clean && !talk.open;
      purse.mesh.visible = !s.diving && !clean;
      if (panel.open) purse.mesh.visible = false;
      wheel.mesh.visible = !clean;
      // 에너지는 스르르 줄고, 쓸 때마다 살짝 튄다. 얼마 남지 않으면 두근거린다
      if (lastEnergy - s.energy > 0.4) tired = 1; // 저절로 줄어드는 것은 튀지 않는다
      lastEnergy = s.energy;
      energy = energy < 0 ? s.energy : Math.abs(s.energy - energy) < 0.15 ? s.energy : energy + (s.energy - energy) * (1 - Math.exp(-dt * 7));
      const nextEnergy = `${dark}${s.rush}${energy.toFixed(1)}`;
      if (energyKey !== nextEnergy) { energyKey = nextEnergy; paintWheel(dark, energy, s.rush); }
      tired = Math.max(0, tired - dt * 3.5);
      wheel.mesh.scale.setScalar(k * (1 + 0.08 * Math.sin(tired * Math.PI) + (s.energy <= 20 ? 0.04 * Math.max(0, Math.sin(clockTime * 6)) : 0)));
      // 번 돈은 차르륵 올라간다
      if (money < 0 || purse.mesh.visible) money = money < 0 || Math.abs(s.money - money) < 1 ? s.money : money + (s.money - money) * (1 - Math.exp(-dt * 6));
      const nextMoney = `${dark}${Math.round(money)}`;
      if (moneyKey !== nextMoney) { moneyKey = nextMoney; paintPurse(dark, Math.round(money)); }
      for (const { plate, cap } of keys) if (!gates.includes(plate)) cap.mesh.visible = s.diving && !stage.touch && plate.mesh.visible;
      farAlpha += ((s.far && s.diving && !clean && !panel.open && !leave.open && !busy() ? 1 : 0) - farAlpha) * (1 - Math.exp(-dt * 12));
      tooFar.mesh.visible = farAlpha > 0.03;
      tooFar.mesh.material.opacity = farAlpha;
      guide.update(dt, { dark, diving: s.diving, indoors: s.indoors, hidden: clean || busy() || leave.open || talk.open, scale: k, guest: s.guest, food: s.food, where: (mark) => {
        if (mark === 'dock' || mark === 'house' || mark === 'trader') { const o = project(s.spots[mark]); return { x: p.x, y: o.y + (mark === 'trader' ? 46 * k : asked === mark ? 74 * k : 0), below: false }; }
        if (mark === 'manager') { if (s.manager) project(s.manager); const x = p.z > 1 ? (p.x > w / 2 ? -1 : w + 1) : p.x, side = x < 30 ? -1 : x > w - 30 ? 1 : 0; return { x: clamp(x, 44, w - 44), y: side ? stage.h * 0.55 : clamp(p.y, 60, stage.h - 130), below: false, side }; }
        const { mesh, h } = { wheel, hearts, book, skip, map }[mark as Exclude<Mark, Spot | 'manager'>], below = mark === 'wheel' || mark === 'hearts';
        return { x: mesh.position.x, y: mesh.position.y + ((below ? -h : h) / 2) * k, below };
      } });
      pad.mesh.visible = (s.diving || (s.indoors && !talk.open && !busy())) && stage.touch && !clean;
      if (!pad.mesh.visible) steer.set(0, 0);
      hearts.mesh.visible = s.diving && !clean;
      lock += ((s.aimed ? 1 : 0) - lock) * (1 - Math.exp(-dt * 20));
      sights.forEach(({ mesh }, i) => {
        mesh.visible = s.diving && !clean && !panel.open && !leave.open && !busy() && s.aimed === !!i;
        mesh.position.set(stage.w / 2, stage.h / 2, 0);
        mesh.scale.setScalar(1 + 0.2 * lock);
      });
      if (s.lives < lastLives) ache = 1;
      lastLives = s.lives;
      if (heartKey !== `${dark}${s.lives}`) { heartKey = `${dark}${s.lives}`; paintHearts(dark, s.lives); }
      ache = Math.max(0, ache - dt * 1.5);
      hearts.mesh.scale.setScalar(k * (1 + 0.22 * ache * Math.abs(Math.cos(ache * 9)) + (s.lives === 1 ? 0.035 * Math.max(0, Math.sin(clockTime * 6)) : 0))); // 하나 남으면 두근거린다
      meter.mesh.visible = !!s.fps && !reading();
      if (s.fps && s.fps !== fpsText) {
        fpsText = s.fps;
        meter.draw((c) => { c.beginPath(); c.roundRect(0, 0, 96, 24, 12); c.fillStyle = 'rgba(20,34,44,0.55)'; c.fill(); write(c, fpsText, 48, 16.5, 12.5, '#ffffff', 'center'); });
      }
      // 조작 안내는 잠깐만 보인다. 섬에서는 처음 한 번, 바닷속은 들어갈 때마다
      const place = s.diving ? 'sea' : s.indoors ? 'lobby' : 'isle';
      if (place !== lastPlace && !busy()) { lastPlace = place; if (place === 'sea') seen.delete(place); }
      if (guide.active) { seen.add(place); hintTime = 0; } // 튜토리얼이 대신 알려 준다
      if (!busy() && !seen.has(place)) { seen.add(place); hintTime = 11; hintKey = ''; }
      hintTime = busy() ? 0 : Math.max(0, hintTime - dt);
      hintAlpha = clamp(hintAlpha + (hintTime > 0 ? dt * 2 : -dt * 6), 0, 1);
      hint.mesh.visible = hintAlpha > 0 && !clean;
      hint.mesh.material.opacity = hintAlpha;
      if (hint.mesh.visible && hintKey !== `${place}${dark}`) {
        hintKey = `${place}${dark}`;
        const byKey = s.diving && !stage.touch;
        hint.resize(byKey ? 412 : Math.min(620, stage.w - 40), byKey ? 58 : 30);
        const text = s.diving
          ? '방향키로 이동   드래그로 가운데에 맞추고   화면을 눌러 작살'
          : s.indoors ? (stage.touch ? '방향키로 걷기   드래그로 둘러보기   매니저를 눌러 대화' : 'WASD로 걷기   마우스로 둘러보기   매니저를 눌러 대화   Esc 맵으로')
          : (stage.touch ? '한 손가락 이동   두 손가락 회전과 확대   선착장을 눌러 바다로   집을 눌러 리조트로' : '드래그 이동   오른쪽 드래그 회전   휠 확대   선착장을 눌러 바다로   집을 눌러 리조트로');
        if (byKey) hint.draw((c) => paintKeys(c, dark)); else hint.draw((c) => {
          c.font = `700 ${14 * GROW}px ${FONT}`;
          const long = Math.min(hint.w, c.measureText(text).width + 36);
          if (stage.touch && h < 600 && !s.diving) { // 휴대폰에서는 아래 버튼 사이에 놓고, 좁으면 그 위로 올린다
            const left = (s.indoors ? map.mesh.position.x + (map.w / 2) * k : book.mesh.position.x + (book.w / 2) * k) + 6, right = s.indoors ? w - 16 : skip.mesh.position.x - (skip.w / 2) * k - 6, half = (long / 2) * k, low = map.mesh.position.y;
            if (right - left >= half * 2) hint.mesh.position.set(clamp(w / 2, left + half, right - half), low, 0); else hint.mesh.position.set(w / 2, low + 44 * k, 0);
          } else if (stage.touch && h < 600) hint.mesh.position.set(w / 2, map.mesh.position.y, 0);
          c.beginPath(); c.roundRect((hint.w - long) / 2, 0, long, 30, 15);
          c.fillStyle = s.diving || dark ? 'rgba(12,38,54,0.5)' : 'rgba(253,249,241,0.82)'; c.fill();
          write(c, text, hint.w / 2, 20, 14, s.diving || dark ? '#ffffff' : tone(false).ink, 'center');
        });
      }
      noteTime = Math.max(0, noteTime - dt);
      note.mesh.visible = noteTime > 0 && !clean && !busy();
      note.mesh.material.opacity = clamp(Math.min((5.5 - noteTime) * 3, noteTime * 2), 0, 1);
      const aim = `${steer.x.toFixed(1)},${steer.y.toFixed(1)}`;
      if (pad.mesh.visible && aim !== padKey) { padKey = aim; paintPad(); }
      pop *= Math.exp(-dt * 7);
      if (pop > 0.02) book.mesh.scale.setScalar(k * (1 + 0.12 * pop));
      power = Math.max(0, power - dt * 0.75);
      daze.mesh.visible = power > 0.01;
      daze.uniforms.uPower.value = Math.min(1, power);
      daze.uniforms.uTime.value = clockTime;

      bars.forEach(({ back, front }, i) => {
        const u = s.wounded[i];
        back.visible = front.visible = !!u && project(u.pos).z < 1;
        if (!back.visible) return;
        const scale = (s.view.projectionMatrix.elements[5] * h) / 2 / s.view.position.distanceTo(u.pos);
        const long = 34 + u.s.hp * 5, y = Math.min(p.y + u.size * 0.26 * scale + 14, h - 20), k = u.hp / u.s.hp;
        back.position.set(p.x, y, 0);
        back.scale.set(long + 4, 9, 1);
        front.position.set(p.x - (long * (1 - k)) / 2, y, 0);
        front.scale.set(long * k, 5, 1);
      });
      alert.mesh.visible = !!s.attacker;
      if (s.attacker) {
        const front = project(s.attacker.pos).z < 1;
        alert.mesh.position.set(front ? clamp(p.x, 30, w - 30) : w - clamp(p.x, 30, w - 30), front ? clamp(p.y + 46, 110, h - 90) : 120, 0);
        alert.mesh.scale.setScalar(1 + 0.16 * Math.sin(clockTime * 16));
      }

      sign.mesh.visible = s.guest && !s.diving && !s.indoors && !clean && !busy() && !talk.open;
      if (sign.mesh.visible) {
        project(s.spots.trader);
        sign.mesh.position.set(clamp(p.x, 56, w - 56), clamp(p.y + 22 * k + 3 * Math.sin(clockTime * 2.2), 60, h - 40), 0);
      }

      const calm = s.diving && !clean && !panel.open && !leave.open && !reading() && !busy();
      beaconGrow += ((s.beacon && calm ? 1 : 0) - beaconGrow) * (1 - Math.exp(-dt * 8));
      beacon.mesh.visible = !!s.beacon && beaconGrow > 0.02;
      if (beacon.mesh.visible) {
        const far = Math.round(s.beacon!.distanceTo(s.view.position)), ahead = project(lifted.copy(s.beacon!).setY(s.beacon!.y + 8)).z < 1;
        if (far !== beaconFar) { beaconFar = far; beacon.draw((c) => { c.beginPath(); c.roundRect(0, 0, 92, 40, 20); c.fillStyle = 'rgba(12,58,68,0.74)'; c.fill(); cavern(c, 24, 21, 9.5, '#9ff0dc'); write(c, `${far}m`, 62, 25.5, 15, '#ffffff', 'center'); }); }
        beacon.mesh.scale.setScalar(k * 0.9 * beaconGrow);
        beacon.mesh.material.opacity = 0.92 * beaconGrow;
        beacon.mesh.position.set(ahead ? clamp(p.x, 56 * k, w - 56 * k) : p.x < w / 2 ? w - 56 * k : 56 * k, ahead ? clamp(p.y, h * 0.3, h - 120 * k) : h * 0.55, 0); // 화면 밖에 있으면 가장자리에서 쪽을 알린다
      }
      gateGrow += ((s.gate && s.diving && !clean && !panel.open && !leave.open && !busy() ? 1 : 0) - gateGrow) * (1 - Math.exp(-dt * 10));
      gates.forEach((plate, i) => { // 입구에 다가가면 저절로 뜬다. 입구가 화면 밖이면 아래쪽 가운데에 둔다
        const { mesh } = plate, { cap } = keys[3 + i];
        mesh.visible = !!s.gate && s.cave === !!i && gateGrow > 0.02;
        cap.mesh.visible = mesh.visible && !stage.touch;
        if (!mesh.visible) return;
        const seen = project(s.gate!.at).z < 1 && p.x > 0 && p.x < w, size = k * gateGrow * (plate === held ? 0.95 : plate === hot || s.gate!.on ? 1.08 : 1), low = 128 * k;
        mesh.scale.setScalar(size);
        mesh.material.opacity = cap.mesh.material.opacity = Math.min(1, gateGrow * 1.2);
        mesh.position.set(seen ? clamp(p.x, (plate.w / 2) * k + 8, w - (plate.w / 2) * k - 8) : w / 2, seen ? clamp(p.y + 64 * k, low, h - 110 * k) : low, 0);
        cap.mesh.scale.setScalar(size);
        cap.mesh.position.set(mesh.position.x + (plate.w / 2 - 8) * size, mesh.position.y + (plate.h / 2 - 4) * size, 0);
      });
      for (const ask of asks) {
        const { mesh, w: wide } = ask.plate;
        ask.grow += ((asked === ask.spot && !s.diving && !s.indoors && !hidden ? 1 : 0) - ask.grow) * (1 - Math.exp(-dt * 14));
        mesh.visible = ask.grow > 0.02 && !reading() && !s.indoors;
        if (!mesh.visible) continue;
        mesh.scale.setScalar(k * ask.grow * (ask.plate === held ? 0.95 : ask.plate === hot ? 1.05 : 1));
        mesh.material.opacity = ask.grow;
        if (!s.diving) project(s.spots[ask.spot]);
        const y = clamp(p.y + 44, 90, h - 40), half = (wide / 2) * k + 4, top = y > wheel.mesh.position.y - (wheel.h / 2 + 26) * k; // 위쪽 표시와 같은 높이면 그 사이로 비켜난다
        mesh.position.set(top ? clamp(p.x, wheel.mesh.position.x + (wheel.w / 2) * k + half, purse.mesh.position.x - (purse.w / 2) * k - half) : clamp(p.x, wide / 2 + 12, w - wide / 2 - 12), y, 0);
      }
    },
    render(renderer: THREE.WebGLRenderer): void {
      renderer.autoClear = false;
      if (!kitchen.cooking) renderer.render(scene, camera);
      kitchen.render(renderer, camera);
      eyes.render(renderer);
      settle.render(renderer, camera);
      renderer.autoClear = true;
    },
  };
}

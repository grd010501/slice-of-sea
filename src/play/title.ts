import * as THREE from 'three';
import again from '../assets/title-continue.webp';
import setup from '../assets/title-settings.webp';
import begin from '../assets/title-start.webp';
import sea from '../assets/title.webp';
import { stage } from '../core/stage';
import type { createPanel } from './panel';
import { Plate } from './plate';
import { cross, sheet, tone, write } from './skin';

/** 버튼 그림의 가로세로 비. 세 장이 모두 같아 같은 너비로 놓인다 */
const SHAPE = 2418 / 504, GROW = 1.07;
const W = 380, H = 178, YES = { x: W / 2 - 90, y: 106, w: 180, h: 50 }, NO = { x: W - 58, y: 10, w: 48, h: 48 };
type Choice = 'start' | 'continue' | 'settings';

/** 그림을 다 읽은 뒤에 넘겨주어 첫 화면이 비어 보이지 않게 한다 */
const picture = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  return { mesh, shape: image.width / image.height };
};

/**
 * 시작 화면. 사용자가 준 그림 위에 배경 없는 글자 그림 버튼 셋(START, CONTINUE, SETTINGS)을
 * 화면 왼쪽의 빈 물 위에 같은 너비로, 서로 가운데를 맞춰 놓는다(사용자 요구).
 * 떠 있는 동안에는 모든 입력을 먼저 받아 게임에 넘기지 않는다. 다른 입력보다 먼저 등록되도록 일찍 만든다.
 */
export async function createTitle(saved: boolean, on: { start: () => void; press: (x: number, y: number) => void; sound: () => void }) {
  const [back, ...signs] = await Promise.all([sea, begin, again, setup].map(picture));
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10), ask = new Plate(W, H);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x06222e, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
  const buttons = (['start', 'continue', 'settings'] as Choice[]).map((id, i) => ({ id, mesh: signs[i].mesh, x: 0, y: 0, w: 0, h: 0, size: 1, on: id !== 'continue' || saved }));
  buttons.forEach((b) => { b.mesh.renderOrder = 1; });
  shade.renderOrder = 2;
  ask.mesh.renderOrder = 3;
  scene.add(back.mesh, ...buttons.map((b) => b.mesh), shade, ask.mesh);
  let phase: 'open' | 'leave' | 'gone' = 'open', fade = 1, hot: Choice | null = null, pressed: Choice | null = null, asking = false, dim = 0, over: 'yes' | 'no' | null = null, small = 1, frames = 0;
  let panel: ReturnType<typeof createPanel> | null = null, home: THREE.Object3D | null = null;
  const mouse = { x: -1, y: -1 };

  const draw = () => {
    const t = tone(false);
    ask.draw((c) => {
      sheet(c, W, H, 22, t);
      write(c, '처음부터 시작할까요?', W / 2, 60, 21, t.ink, 'center');
      write(c, '지금까지의 기록은 모두 지워져요', W / 2, 87, 15, t.soft, 'center');
      if (over === 'no') { c.beginPath(); c.arc(W - 34, 34, 15, 0, 7); c.fillStyle = t.card.replace(/0\.08/, '0.2'); c.fill(); }
      cross(c, W - 34, 34, t.ink);
      c.beginPath(); c.roundRect(YES.x, YES.y, YES.w, YES.h, YES.h / 2);
      c.fillStyle = t.accent; c.fill();
      if (over === 'yes') { c.fillStyle = 'rgba(255,255,255,0.16)'; c.fill(); }
      write(c, '새로 시작', W / 2, YES.y + YES.h / 2 + 6, 18, t.onAccent, 'center');
    });
  };
  const answer = (x: number, y: number) => {
    const px = (x - stage.w / 2) / small + W / 2, py = (y - stage.h / 2) / small + H / 2, within = (b: typeof YES) => px >= b.x && px <= b.x + b.w && py >= b.y - 4 && py <= b.y + b.h + 4;
    return within(YES) ? 'yes' : within(NO) ? 'no' : null;
  };
  /** 누르는 자리는 그림 전체다. 커진 동안에도 자리는 그대로여서 가장자리에서 떨리지 않는다 */
  const at = (x: number, y: number) => buttons.find((b) => b.on && Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2)?.id ?? null;
  const point = (x: number, y: number) => {
    Object.assign(mouse, { x, y });
    if (asking) { const now = answer(x, y); if (now !== over) { over = now; draw(); } hot = null; return; }
    if (panel!.open) panel!.hover(x, y);
    hot = panel!.contains(x, y) ? null : at(x, y);
  };
  const leave = (fresh: boolean) => { if (fresh) on.start(); asking = false; hot = null; panel!.toggle(false); phase = 'leave'; };
  const choose = (id: Choice) => {
    on.sound();
    if (id === 'settings') return panel!.toggle();
    panel!.toggle(false);
    if (id === 'continue') return leave(false);
    if (!saved) return leave(true);
    asking = true; over = null; draw();
  };

  // 시작 화면이 떠 있는 동안의 입력
  const listen = (name: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'wheel' | 'keydown' | 'contextmenu', act: (e: any) => void) => window.addEventListener(name, (e) => {
    if (phase === 'gone') return;
    e.stopImmediatePropagation();
    if (phase === 'open') act(e);
  }, true);
  listen('pointermove', (e: PointerEvent) => { if (panel!.dragging) panel!.drag(e.clientX, e.clientY); else if (e.pointerType === 'mouse') point(e.clientX, e.clientY); });
  listen('pointerdown', (e: PointerEvent) => {
    if (e.button) return;
    on.press(e.clientX, e.clientY);
    point(e.clientX, e.clientY);
    pressed = hot;
    if (panel!.contains(e.clientX, e.clientY)) panel!.grab(e.clientX, e.clientY);
  });
  listen('pointerup', (e: PointerEvent) => {
    if (e.button) return;
    const { clientX: x, clientY: y } = e, was = pressed, held = panel!.dragging;
    pressed = null;
    panel!.release();
    if (asking) { const a = answer(x, y); if (a === 'yes') { on.sound(); leave(true); } else if (a === 'no') { on.sound(); asking = false; } }
    else if (held) return;
    else if (panel!.contains(x, y)) panel!.press(x, y);
    else if (was && was === at(x, y)) choose(was);
    else if (panel!.open) panel!.toggle(false);
    if (e.pointerType !== 'mouse') hot = null; // 손가락을 떼면 커진 채로 남지 않는다
  });
  listen('pointercancel', () => { pressed = hot = null; panel!.release(); });
  listen('wheel', () => {});
  listen('contextmenu', (e: Event) => e.preventDefault());
  listen('keydown', (e: KeyboardEvent) => {
    if (e.code === 'Escape') { if (asking) asking = false; else panel!.toggle(false); return; }
    if (asking) { over = null; return; }
    if (panel!.open) { panel!.key(e.code); return; }
    const list = buttons.filter((b) => b.on).map((b) => b.id), i = list.indexOf(hot!);
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') hot = i < 0 ? list[0] : list[(i + (e.code === 'ArrowDown' ? 1 : -1) + list.length) % list.length];
    if ((e.code === 'Enter' || e.code === 'Space') && hot && !e.repeat) choose(hot);
  });

  const place = () => {
    const { w, h } = stage, wide = Math.min(Math.max(w * 0.27, 216), h * 1.2), tall = wide / SHAPE, step = tall * 1.12, left = Math.max(w * 0.09, 24);
    camera.right = w; camera.top = h; camera.updateProjectionMatrix();
    const cover = Math.max(w / back.shape, h);
    back.mesh.scale.set(cover * back.shape, cover, 1);
    for (const m of [back.mesh, shade, ask.mesh]) m.position.set(w / 2, h / 2, 0);
    shade.scale.set(w, h, 1);
    small = Math.min(1, (w - 32) / W, (h - 32) / H);
    buttons.forEach((b, i) => Object.assign(b, { x: left + wide / 2, y: h * 0.42 + (i - 1) * step, w: wide, h: tall }));
  };
  return {
    get open() { return phase === 'open'; },
    get busy() { return phase !== 'gone'; },
    /** 시작 화면이 다 가린 동안 게임 장면을 몇 번 미리 그려, 들어갈 때 멈칫하지 않게 한다 */
    get hides() { return phase === 'open' && ++frames !== 3; },
    get over() { return !!hot || !!over; },
    mouse,
    /** 설정판은 게임의 것을 빌려 쓴다 */
    attach(p: ReturnType<typeof createPanel>): void { panel = p; home = p.mesh.parent; p.tutor = false; scene.add(p.mesh); },
    /** 바로 게임으로 들어간다 (검사용) */
    skip(): void { phase = 'leave'; fade = 0; },
    update(dt: number): void {
      if (phase === 'gone') return;
      if (phase === 'leave') fade -= dt / 0.7;
      const alpha = Math.max(0, fade);
      place();
      back.mesh.material.opacity = alpha;
      for (const b of buttons) {
        const to = b.id === hot && b.on ? (pressed === b.id ? 1.02 : GROW) : 1;
        b.size += (to - b.size) * (1 - Math.exp(-dt * 16));
        b.mesh.position.set(b.x, stage.h - b.y, 0);
        b.mesh.scale.set(b.w * b.size, b.h * b.size, 1);
        b.mesh.material.opacity = alpha * (b.on ? 1 : 0.4); // 이어 할 기록이 없으면 흐리게
      }
      dim += ((asking ? 1 : 0) - dim) * (1 - Math.exp(-dt * 16));
      shade.material.opacity = 0.4 * dim * alpha;
      ask.mesh.visible = dim > 0.02;
      ask.mesh.material.opacity = dim * alpha;
      ask.mesh.scale.setScalar(small * (0.92 + 0.08 * dim));
      if (phase === 'open') panel!.update(dt, false, false);
      if (fade > 0) return;
      phase = 'gone';
      panel!.toggle(false);
      panel!.tutor = true;
      home?.add(panel!.mesh);
      for (const { mesh } of [back, ...signs]) { mesh.material.map!.dispose(); mesh.material.dispose(); }
    },
    render(renderer: THREE.WebGLRenderer): void {
      if (phase === 'gone') return;
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = auto;
    },
  };
}

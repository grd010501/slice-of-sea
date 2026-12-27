import * as THREE from 'three';
import signs from '../assets/title-signs.json';
import sea from '../assets/title.webp';
import { stage } from '../core/stage';
import { createAsk } from './ask';
import type { createPanel } from './panel';
import { Plate } from './plate';
import { write } from './skin';

/** 버튼 그림의 크기. 네 장이 모두 같아 같은 너비로 놓인다 */
const SIGN = { w: 806, h: 168 }, SHAPE = SIGN.w / SIGN.h, GROW = 1.07;
/** 받은 분홍에 흰색을 반 섞은 색(사용자 요구) */
const PINK = 0xfed4e8;
type Choice = keyof typeof signs;

const flat = (options: THREE.MeshBasicMaterialParameters) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...options }));
/** 그림을 다 읽은 뒤에 넘겨주어 첫 화면이 비어 보이지 않게 한다 */
const picture = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return { mesh: flat({ map }), shape: image.width / image.height };
};
/** 글자 모양의 버튼. 모양은 투명도로만 써서 가장자리에 다른 색이 비치지 않는다 */
const letters = (path: string) => {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, k = 1.75;
  canvas.width = SIGN.w * k; canvas.height = SIGN.h * k;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.scale(k, k);
  c.fillStyle = '#ffffff';
  c.fill(new Path2D(path));
  const alphaMap = new THREE.CanvasTexture(canvas);
  alphaMap.anisotropy = 4;
  return flat({ color: PINK, alphaMap });
};

/**
 * 시작 화면. 사용자가 준 그림 위에 배경 없는 글자 버튼 넷(START, CONTINUE, SETTINGS, EXIT)을
 * 사용자가 빨간 상자로 표시한 왼쪽 가운데에 같은 너비로, 서로 가운데를 맞춰 놓는다.
 * 떠 있는 동안에는 모든 입력을 먼저 받아 게임에 넘기지 않는다. 다른 입력보다 먼저 등록되도록 일찍 만든다.
 */
export async function createTitle(saved: boolean, on: { start: () => void; press: (x: number, y: number) => void; sound: () => void }) {
  const back = await picture(sea), ask = createAsk(), bye = new Plate(560, 150);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
  const shade = flat({ color: 0x06222e, opacity: 0 }), night = flat({ color: 0x04141c, opacity: 0 });
  const buttons = (Object.keys(signs) as Choice[]).map((id) => ({ id, mesh: letters(signs[id]), x: 0, y: 0, w: 0, h: 0, size: 1 }));
  buttons.forEach((b) => { b.mesh.renderOrder = 1; });
  shade.renderOrder = 2; // 설정 창 뒤를 어둡게 한다
  night.renderOrder = 20;
  bye.mesh.renderOrder = 21;
  scene.add(back.mesh, ...buttons.map((b) => b.mesh), shade, ask.group, night, bye.mesh);
  bye.draw((c) => {
    write(c, '다음에 또 만나요', 280, 46, 30, '#f7efe0', 'center', 540);
    write(c, '이제 창을 닫아도 돼요', 280, 86, 18, 'rgba(247,239,224,0.8)', 'center', 540);
    write(c, '화면을 누르면 메인 메뉴로 돌아가요', 280, 128, 14, 'rgba(247,239,224,0.5)', 'center', 540);
  });
  /** bye: 게임을 껐는데 브라우저가 창을 닫아 주지 않아 인사말을 띄운 때 */
  let phase: 'open' | 'bye' | 'leave' | 'gone' = 'open', fade = 1, hot: Choice | null = null, pressed: Choice | null = null, over = false, dim = 0, dusk = 0, frames = 0;
  let panel: ReturnType<typeof createPanel> | null = null, home: THREE.Object3D | null = null;
  const mouse = { x: -1, y: -1 };

  const live = (id: Choice) => id !== 'continue' || saved;
  /** 누르는 자리는 그림 전체다. 커진 동안에도 자리는 그대로여서 가장자리에서 떨리지 않는다 */
  const at = (x: number, y: number) => buttons.find((b) => live(b.id) && Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2)?.id ?? null;
  const point = (x: number, y: number) => {
    Object.assign(mouse, { x, y });
    hot = null; over = false;
    if (ask.open) over = ask.hover(x, y);
    else if (panel!.open) { panel!.hover(x, y); over = panel!.over(x, y); }
    else hot = at(x, y);
  };
  const leave = (fresh: boolean) => { if (fresh) on.start(); saved = true; ask.toggle(null); hot = null; over = false; panel!.toggle(false); phase = 'leave'; };
  /** 창을 닫는다. 브라우저가 닫아 주지 않으면 닫아도 된다고 알린다 */
  const exit = () => {
    phase = 'bye'; hot = null; over = false;
    ask.toggle(null); panel!.toggle(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    window.close();
  };
  const choose = (id: Choice) => {
    on.sound();
    hot = null;
    if (id === 'settings') panel!.toggle(true);
    else if (id === 'exit') ask.toggle('quit', false);
    else if (id === 'start' && saved) ask.toggle('fresh', false);
    else leave(id === 'start');
  };

  // 시작 화면이 떠 있는 동안의 입력
  const listen = (name: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'wheel' | 'keydown' | 'contextmenu', act: (e: any) => void) => window.addEventListener(name, (e) => {
    if (phase === 'gone') return;
    e.stopImmediatePropagation();
    if (phase === 'open') act(e);
    else if (phase === 'bye' && dusk > 0.9 && (name === 'pointerup' || name === 'keydown')) phase = 'open';
  }, true);
  listen('pointermove', (e: PointerEvent) => { if (panel!.dragging) panel!.drag(e.clientX, e.clientY); else if (e.pointerType === 'mouse') point(e.clientX, e.clientY); });
  listen('pointerdown', (e: PointerEvent) => {
    if (e.button) return;
    on.press(e.clientX, e.clientY);
    point(e.clientX, e.clientY);
    pressed = hot;
    if (!ask.open && panel!.contains(e.clientX, e.clientY)) panel!.grab(e.clientX, e.clientY);
  });
  listen('pointerup', (e: PointerEvent) => {
    if (e.button) return;
    const { clientX: x, clientY: y } = e, was = pressed, held = panel!.dragging;
    pressed = null;
    panel!.release();
    if (ask.open) {
      const answer = ask.press(x, y);
      if (answer) on.sound();
      if (answer === 'fresh') leave(true); else if (answer === 'exit') exit(); else if (answer) ask.toggle(null);
    } else if (held) return;
    else if (panel!.open) { if (panel!.contains(x, y)) panel!.press(x, y); else panel!.toggle(false); } // 바깥을 누르면 닫힌다
    else if (was && was === at(x, y)) choose(was);
    if (e.pointerType !== 'mouse') hot = null; else if (phase === 'open') point(x, y); // 손가락을 떼면 커진 채로 남지 않는다
  });
  listen('pointercancel', () => { pressed = hot = null; panel!.release(); });
  listen('wheel', () => {});
  listen('contextmenu', (e: Event) => e.preventDefault());
  listen('keydown', (e: KeyboardEvent) => {
    if (e.code === 'Escape') { if (ask.open) ask.toggle(null); else panel!.toggle(false); return; }
    if (ask.open) return;
    if (panel!.open) { panel!.key(e.code); return; }
    const list = buttons.filter((b) => live(b.id)).map((b) => b.id), i = list.indexOf(hot!);
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') hot = i < 0 ? list[0] : list[(i + (e.code === 'ArrowDown' ? 1 : -1) + list.length) % list.length];
    if ((e.code === 'Enter' || e.code === 'Space') && hot && !e.repeat) choose(hot);
  });

  const place = () => {
    const { w, h } = stage, wide = Math.min(Math.max(h * 0.36, 160), w * 0.6), tall = wide / SHAPE;
    camera.right = w; camera.top = h; camera.updateProjectionMatrix();
    const cover = Math.max(w / back.shape, h);
    back.mesh.scale.set(cover * back.shape, cover, 1);
    for (const m of [back.mesh, shade, night, bye.mesh]) m.position.set(w / 2, h / 2, 0);
    for (const m of [shade, night]) m.scale.set(w, h, 1);
    bye.mesh.scale.setScalar(Math.min(1.3, h / 560, (w - 24) / bye.w));
    ask.layout(w, h);
    const x = Math.max(w * 0.238, wide / 2 + 16); // 사용자가 그린 빨간 상자의 가로 가운데. 높이는 그보다 조금 아래(사용자 요구)
    buttons.forEach((b, i) => Object.assign(b, { x, y: h * 0.59 + (i - (buttons.length - 1) / 2) * tall * 1.14, w: wide, h: tall }));
  };
  /** 설정 창은 게임의 것을 빌려 화면 한가운데에 크게 띄운다 */
  const borrow = () => { panel!.big = true; scene.add(panel!.mesh); };
  return {
    get open() { return phase === 'open' || phase === 'bye'; },
    get busy() { return phase !== 'gone'; },
    /** 시작 화면이 다 가린 동안 게임 장면을 몇 번 미리 그려, 들어갈 때 멈칫하지 않게 한다 */
    get hides() { return (phase === 'open' || phase === 'bye') && fade >= 1 && ++frames !== 3; },
    get over() { return !!hot || over; },
    mouse,
    attach(p: ReturnType<typeof createPanel>): void { panel = p; home = p.mesh.parent; borrow(); },
    /** 게임에서 시작 화면으로 돌아온다. out이면 게임을 끈다 */
    show(out: boolean): void { phase = 'open'; saved = true; fade = 0; pressed = hot = null; panel!.toggle(false); borrow(); if (out) exit(); },
    /** 바로 게임으로 들어간다 (검사용) */
    skip(): void { phase = 'leave'; fade = 0; },
    update(dt: number): void {
      if (phase === 'gone') return;
      fade = phase === 'leave' ? fade - dt / 0.7 : Math.min(1, fade + dt / 0.5);
      const alpha = Math.max(0, fade);
      place();
      back.mesh.material.opacity = alpha;
      for (const b of buttons) {
        const to = b.id === hot && live(b.id) ? (pressed === b.id ? 1.02 : GROW) : 1;
        b.size += (to - b.size) * (1 - Math.exp(-dt * 16));
        b.mesh.position.set(b.x, stage.h - b.y, 0);
        b.mesh.scale.set(b.w * b.size, b.h * b.size, 1);
        b.mesh.material.opacity = alpha * (live(b.id) ? 1 : 0.4); // 이어 할 기록이 없으면 흐리게
      }
      dim += ((panel!.open ? 1 : 0) - dim) * (1 - Math.exp(-dt * 16));
      shade.material.opacity = 0.45 * dim * alpha;
      dusk = THREE.MathUtils.clamp(dusk + (phase === 'bye' ? dt / 0.6 : -dt / 0.4), 0, 1);
      night.material.opacity = dusk;
      bye.mesh.material.opacity = THREE.MathUtils.smoothstep(dusk, 0.6, 1);
      night.visible = bye.mesh.visible = dusk > 0;
      ask.update(dt);
      if (phase !== 'leave') panel!.update(dt, false, false);
      if (fade > 0 || phase !== 'leave') return;
      phase = 'gone';
      panel!.toggle(false);
      panel!.big = false;
      home?.add(panel!.mesh);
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

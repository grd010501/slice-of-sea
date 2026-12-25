import * as THREE from 'three';
import arrows from '../assets/cursor.webp';
import ripples from '../assets/ripple.webp';
import { stage } from '../core/stage';
import { Plate } from './plate';

/** 두 그림 모두 열두 장을 여섯 칸씩 두 줄로 모았다. 화살표 한 칸 128, 물결 한 칸 160 */
const FRAMES = 12, ACROSS = 6, CELL = 128, WAVE = 160;
/** 화면에서의 크기. 32보다 큰 커서는 브라우저가 받아 주지 않을 때가 많다 */
const SMALL = 28, LARGE = 32, WIDE = 44;
/** 물결 칸 안에서 화살표 끝의 자리(0~1) */
const TIP = [0.412, 0.392];
/** 눌렀을 때 화살표가 움츠렸다 돌아오는 크기 */
const SQUASH = [1, 0.93, 0.87, 0.9, 0.97, 1, 1, 1, 1, 1, 1, 1];
const IDLE = 9, TAP = 24; // 1초에 넘기는 장수

const load = (src: string) => { const image = new Image(); image.src = src; return image; };

/**
 * 사용자가 준 조개 화살표 커서. 화살표는 브라우저의 진짜 커서로 써서 게임이 느려도 손을 바로 따라온다.
 * 누른 자리의 물결만 화면 안에 그린다.
 */
export function createCursor() {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), plate = new Plate(WIDE, WIDE);
  scene.add(plate.mesh);
  const arrow = load(arrows), wave = load(ripples), made = new Map<string, string>();
  let ready = false, time = 0, tap = -1, frame = -1;
  Promise.all([arrow.decode(), wave.decode()]).then(() => { ready = true; }, () => undefined); // 읽지 못하면 기본 커서를 그대로 쓴다
  const picture = (k: number, size: number, squash: number, w: number, h: number, dpr: number) => {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    c.imageSmoothingQuality = 'high';
    c.drawImage(arrow, (k % ACROSS) * CELL, Math.floor(k / ACROSS) * CELL, CELL, CELL, 0, 0, size * dpr * squash, size * dpr * squash);
    return canvas.toDataURL();
  };
  /** 한 장의 CSS cursor 값. 한 번 만든 것은 다시 쓴다 */
  const css = (k: number, size: number, squash: number, w: number, h: number) => {
    const key = [k, size, squash, w, h].join();
    let value = made.get(key);
    if (!value) {
      const one = `url(${picture(k, size, squash, w, h, 1)})`;
      value = `image-set(${one} 1x, url(${picture(k, size, squash, w, h, 2)}) 2x) 1 1, auto`;
      if (!CSS.supports('cursor', value)) value = `${one} 1 1, auto`;
      made.set(key, value);
    }
    return value;
  };
  return {
    /** 누른 자리에서 물결을 처음부터 보여 준다 */
    press(x: number, y: number): void {
      tap = 0;
      plate.mesh.position.set(x + (0.5 - TIP[0]) * WIDE, stage.h - y - (0.5 - TIP[1]) * WIDE, 0);
    },
    /** 지금 보여 줄 CSS cursor 값. over: 누를 수 있는 것 위에 있으면 살짝 커진다 */
    style(dt: number, over: boolean, x: number, y: number): string | null {
      if (!ready) return null;
      time += dt;
      if (tap >= 0 && (tap += dt * TAP) >= FRAMES) tap = -1;
      const size = over ? LARGE : SMALL;
      // 그림이 화면 오른쪽이나 아래로 넘치면 크롬이 기본 커서로 바꾼다. 넘치는 만큼 잘라 낸다
      const fit = (room: number) => Math.max(4, Math.min(size, Math.floor(room / 4) * 4));
      const w = fit(stage.w - x), h = fit(stage.h - y);
      return tap >= 0 ? css(0, size, SQUASH[Math.floor(tap)], w, h) : css(Math.floor(time * IDLE) % FRAMES, size, 1, w, h);
    },
    render(renderer: THREE.WebGLRenderer): void {
      if (!ready || tap < 0) return;
      const next = Math.floor(tap);
      if (next !== frame) {
        frame = next;
        plate.draw((c) => { c.imageSmoothingQuality = 'high'; c.drawImage(wave, (next % ACROSS) * WAVE, Math.floor(next / ACROSS) * WAVE, WAVE, WAVE, 0, 0, WIDE, WIDE); });
      }
      camera.right = stage.w;
      camera.top = stage.h;
      camera.updateProjectionMatrix();
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}

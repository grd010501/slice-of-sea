import * as THREE from 'three';
import sheet from '../assets/cursor.webp';
import { stage } from '../core/stage';
import { Plate } from './plate';

/** cursor.webp: 한 칸 224, 여섯 칸씩 네 줄. 앞의 12장은 평소, 뒤의 12장은 눌렀을 때 */
const CELL = 224, ACROSS = 6, FRAMES = 12;
/** 화면에서 한 칸의 크기와, 칸 안에서 화살표 끝의 자리(0~1) */
const SIZE = 76, TIP = [0.268, 0.25];
const IDLE = 9, TAP = 24; // 1초에 넘기는 장수

/** 사용자가 준 조개 화살표 커서. 다른 표시처럼 화면 안에 그리고, 브라우저의 커서는 감춘다 */
export function createCursor() {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), plate = new Plate(SIZE, SIZE), image = new Image();
  scene.add(plate.mesh);
  let ready = false, time = 0, tap = -1, frame = -1, grow = 1;
  image.src = sheet;
  image.decode().then(() => { ready = true; }, () => undefined); // 읽지 못하면 브라우저의 커서를 그대로 쓴다
  return {
    get ready() { return ready; },
    /** 누른 순간의 움직임을 처음부터 보여 준다 */
    press(): void { tap = 0; },
    /** over: 누를 수 있는 것 위에 있으면 살짝 커진다 */
    render(renderer: THREE.WebGLRenderer, dt: number, x: number, y: number, over: boolean): void {
      if (!ready) return;
      time += dt;
      if (tap >= 0 && (tap += dt * TAP) >= FRAMES) tap = -1;
      const next = tap >= 0 ? FRAMES + Math.floor(tap) : Math.floor(time * IDLE) % FRAMES;
      if (next !== frame) {
        frame = next;
        plate.draw((c) => { c.imageSmoothingQuality = 'high'; c.drawImage(image, (next % ACROSS) * CELL, Math.floor(next / ACROSS) * CELL, CELL, CELL, 0, 0, SIZE, SIZE); });
      }
      grow += ((over ? 1.14 : 1) - grow) * (1 - Math.exp(-dt * 20));
      plate.mesh.scale.setScalar(grow);
      plate.mesh.position.set(x + (0.5 - TIP[0]) * SIZE * grow, stage.h - y - (0.5 - TIP[1]) * SIZE * grow, 0);
      camera.right = stage.w;
      camera.top = stage.h;
      camera.updateProjectionMatrix();
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}

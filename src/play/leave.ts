import * as THREE from 'three';
import { stage } from '../core/stage';
import { Plate } from './plate';
import { framed, tone, write } from './skin';

const W = 400, H = 178, BTN = { w: 160, h: 50, y: 106 };
const SPOTS = [{ x: 32, home: true }, { x: W - 32 - BTN.w, home: false }];

/** 바닷속에서 Esc를 눌렀을 때: 섬으로 돌아갈지 묻는 알림창 */
export function createLeave() {
  const plate = new Plate(W, H), group = new THREE.Group();
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x06222e, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
  shade.renderOrder = 7;
  plate.mesh.renderOrder = 8;
  group.add(shade, plate.mesh);
  group.visible = false;
  let open = false, dark = false, show = 0, small = 1, hot = -1;
  const draw = () => {
    const t = tone(dark);
    plate.draw((c) => {
      framed(c, 1, 1, W - 2, H - 2, 26, t, 9);
      write(c, '섬으로 돌아가시겠습니까?', W / 2, 54, 22, t.ink, 'center');
      write(c, '잡은 것은 모두 가지고 돌아가요', W / 2, 82, 15, t.soft, 'center');
      SPOTS.forEach(({ x, home }, i) => {
        c.beginPath(); c.roundRect(x, BTN.y, BTN.w, BTN.h, BTN.h / 2);
        c.fillStyle = home ? t.accent : t.card.replace(/0\.08/, i === hot ? '0.26' : '0.16');
        c.fill();
        if (home && i === hot) { c.fillStyle = 'rgba(255,255,255,0.14)'; c.fill(); }
        const key = stage.touch ? '' : home ? '  Enter' : '  Esc';
        write(c, home ? `돌아가기${key}` : `더 있기${key}`, x + BTN.w / 2, BTN.y + BTN.h / 2 + 6, 17, home ? t.onAccent : t.ink, 'center');
      });
    });
  };
  const at = (x: number, y: number) => {
    const px = (x - stage.w / 2) / small + W / 2, py = (y - stage.h / 2) / small + H / 2;
    return SPOTS.findIndex((b) => px >= b.x && px <= b.x + BTN.w && py >= BTN.y - 4 && py <= BTN.y + BTN.h + 4);
  };
  return {
    group,
    get open() { return open; },
    toggle(on: boolean, night = dark): void { open = on; dark = night; hot = -1; if (on) draw(); },
    layout(w: number, h: number): void {
      small = Math.min(1, (w - 32) / W, (h - 32) / H);
      shade.position.set(w / 2, h / 2, 0);
      shade.scale.set(w, h, 1);
      plate.mesh.position.set(w / 2, h / 2, 0);
    },
    hover(x: number, y: number): boolean { const i = at(x, y); if (i !== hot) { hot = i; draw(); } return i >= 0; },
    /** 누른 단추. true 돌아가기, false 더 있기, null 단추가 아님 */
    press: (x: number, y: number): boolean | null => SPOTS[at(x, y)]?.home ?? null,
    update(dt: number): void {
      show += ((open ? 1 : 0) - show) * (1 - Math.exp(-dt * 16));
      group.visible = open || show > 0.02;
      shade.material.opacity = 0.4 * show;
      plate.mesh.material.opacity = show;
      plate.mesh.scale.setScalar(small * (0.92 + 0.08 * show));
    },
  };
}

import * as THREE from 'three';
import { stage } from '../core/stage';
import { Plate } from './plate';
import { cross, framed, tone, write } from './skin';

const W = 380, H = 178;
const HOME = { x: W / 2 - 90, y: 106, w: 180, h: 50 }, CLOSE = { x: W - 58, y: 10, w: 48, h: 48 };
const inside = (b: typeof HOME, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y - 4 && y <= b.y + b.h + 4;

/** 바닷속에서 Esc를 눌렀을 때: 섬으로 돌아갈지 묻는 알림창. 오른쪽 위 X나 Esc로 닫는다 */
export function createLeave() {
  const plate = new Plate(W, H), group = new THREE.Group();
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x06222e, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
  shade.renderOrder = 7;
  plate.mesh.renderOrder = 8;
  group.add(shade, plate.mesh);
  group.visible = false;
  let open = false, dark = false, show = 0, small = 1, hot: 'home' | 'close' | null = null;
  const draw = () => {
    const t = tone(dark);
    plate.draw((c) => {
      framed(c, 1, 1, W - 2, H - 2, 26, t, 9);
      write(c, '섬으로 돌아가시겠습니까?', W / 2, 60, 21, t.ink, 'center');
      write(c, '잡은 것은 모두 가지고 돌아가요', W / 2, 87, 15, t.soft, 'center');
      if (hot === 'close') { c.beginPath(); c.arc(W - 34, 34, 15, 0, 7); c.fillStyle = t.card.replace(/0\.08/, '0.2'); c.fill(); }
      cross(c, W - 34, 34, t.ink);
      c.beginPath(); c.roundRect(HOME.x, HOME.y, HOME.w, HOME.h, HOME.h / 2);
      c.fillStyle = t.accent; c.fill();
      if (hot === 'home') { c.fillStyle = 'rgba(255,255,255,0.16)'; c.fill(); }
      write(c, '돌아가기', W / 2, HOME.y + HOME.h / 2 + 6, 18, t.onAccent, 'center');
    });
  };
  const at = (x: number, y: number) => {
    const px = (x - stage.w / 2) / small + W / 2, py = (y - stage.h / 2) / small + H / 2;
    return inside(HOME, px, py) ? 'home' : inside(CLOSE, px, py) ? 'close' : null;
  };
  return {
    group,
    get open() { return open; },
    toggle(on: boolean, night = dark): void { open = on; dark = night; hot = null; if (on) draw(); },
    layout(w: number, h: number): void {
      small = Math.min(1, (w - 32) / W, (h - 32) / H);
      shade.position.set(w / 2, h / 2, 0);
      shade.scale.set(w, h, 1);
      plate.mesh.position.set(w / 2, h / 2, 0);
    },
    hover(x: number, y: number): boolean { const on = at(x, y); if (on !== hot) { hot = on; draw(); } return !!on; },
    /** 누른 것. 둘 다 아니면 null */
    press: at,
    update(dt: number): void {
      show += ((open ? 1 : 0) - show) * (1 - Math.exp(-dt * 16));
      group.visible = open || show > 0.02;
      shade.material.opacity = 0.4 * show;
      plate.mesh.material.opacity = show;
      plate.mesh.scale.setScalar(small * (0.92 + 0.08 * show));
    },
  };
}

import * as THREE from 'three';
import { stage } from '../core/stage';
import { Plate } from './plate';
import { cross, sheet, tone, write } from './skin';

const W = 400, H = 178, CLOSE = { x: W - 58, y: 10, w: 48, h: 48 };
/** 누른 단추. close는 오른쪽 위 X */
export type Answer = 'home' | 'exit' | 'menu' | 'fresh' | 'close';
interface Question { title: string; note: string; picks: [Exclude<Answer, 'close'>, string][] }
const QUESTIONS = {
  leave: { title: '섬으로 돌아가시겠습니까?', note: '잡은 것은 모두 가지고 돌아가요', picks: [['home', '돌아가기']] },
  fresh: { title: '처음부터 시작할까요?', note: '지금까지의 기록은 모두 지워져요', picks: [['fresh', '새로 시작']] },
  exit: { title: '게임을 종료할까요?', note: '지금까지의 기록은 저장돼요', picks: [['menu', '메인 메뉴로'], ['exit', '게임 종료']] },
  quit: { title: '게임을 종료할까요?', note: '', picks: [['exit', '게임 종료']] },
} satisfies Record<string, Question>;
export type Ask = keyof typeof QUESTIONS;

/** 묻는 알림창. 섬으로 돌아갈지, 처음부터 시작할지, 게임을 끝낼지 묻고 오른쪽 위 X나 Esc로 닫는다 */
export function createAsk() {
  const plate = new Plate(W, H), group = new THREE.Group();
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x06222e, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
  shade.renderOrder = 7;
  plate.mesh.renderOrder = 8;
  group.add(shade, plate.mesh);
  group.visible = false;
  let open = false, dark = false, show = 0, small = 1, hot: Answer | null = null, q: Question = QUESTIONS.leave;
  /** 단추 자리. 둘이면 나란히 놓고 끝의 것이 강조색이다 */
  const area = (i: number) => { const n = q.picks.length, w = n > 1 ? 164 : 180, gap = 12; return { x: W / 2 - (n * w + (n - 1) * gap) / 2 + i * (w + gap), y: 106, w, h: 50 }; };
  const draw = () => {
    const t = tone(dark);
    plate.draw((c) => {
      sheet(c, W, H, 22, t);
      write(c, q.title, W / 2, q.note ? 60 : 72, 21, t.ink, 'center', W - 128);
      if (q.note) write(c, q.note, W / 2, 87, 15, t.soft, 'center', W - 50);
      if (hot === 'close') { c.beginPath(); c.arc(W - 34, 34, 15, 0, 7); c.fillStyle = t.card.replace(/0\.08/, '0.2'); c.fill(); }
      cross(c, W - 34, 34, t.ink);
      q.picks.forEach(([id, label], i) => {
        const { x, y, w, h } = area(i), main = i === q.picks.length - 1;
        c.beginPath(); c.roundRect(x, y, w, h, h / 2);
        c.fillStyle = main ? t.accent : t.card.replace(/0\.08/, '0.16'); c.fill();
        if (hot === id) { c.fillStyle = main ? 'rgba(255,255,255,0.16)' : t.card; c.fill(); }
        write(c, label, x + w / 2, y + h / 2 + 6, 18, main ? t.onAccent : t.ink, 'center', w - 28);
      });
    });
  };
  const at = (x: number, y: number): Answer | null => {
    const px = (x - stage.w / 2) / small + W / 2, py = (y - stage.h / 2) / small + H / 2, inside = (b: typeof CLOSE) => px >= b.x && px <= b.x + b.w && py >= b.y - 4 && py <= b.y + b.h + 4;
    return inside(CLOSE) ? 'close' : q.picks.find((_, i) => inside(area(i)))?.[0] ?? null;
  };
  return {
    group,
    get open() { return open; },
    /** 물어볼 것을 주면 뜨고, null이면 닫힌다 */
    toggle(what: Ask | null, night = dark): void { open = !!what; dark = night; hot = null; if (what) { q = QUESTIONS[what]; draw(); } },
    layout(w: number, h: number): void {
      small = Math.min(1, (w - 32) / W, (h - 32) / H);
      shade.position.set(w / 2, h / 2, 0);
      shade.scale.set(w, h, 1);
      plate.mesh.position.set(w / 2, h / 2, 0);
    },
    hover(x: number, y: number): boolean { const on = at(x, y); if (on !== hot) { hot = on; draw(); } return !!on; },
    /** 누른 것. 아무것도 아니면 null */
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

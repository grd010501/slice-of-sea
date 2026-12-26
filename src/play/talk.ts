import * as THREE from 'three';
import portrait from '../assets/manager.webp';
import { stage } from '../core/stage';
import { ORDERS, VISIT } from './economy';
import { Plate } from './plate';
import { framed, tone, write } from './skin';

/** 매니저가 건네는 말. 업무 안내만 하고 감상은 넣지 않는다(사용자 요구). when이 있으면 그때만 한다 */
const LINES: { say: [string, string]; when?: (m: Moment) => boolean }[] = [
  { say: ['안녕하십니까.', '진행하실 업무를 선택해 주세요.'] },
  { say: ['조식 영업은 하루 한 번 진행합니다.', '메뉴와 수량을 정해 주세요.'] },
  { say: [`주문은 하루 최대 ${ORDERS}건까지 접수합니다.`, '남은 에너지를 먼저 확인해 주세요.'] },
  { say: ['영업이 끝나면 바로 정산합니다.', '정산 후 당일 업무는 종료됩니다.'] },
  { say: ['시간을 넘긴 주문은 취소됩니다.', '주문서의 남은 시간을 확인해 주세요.'] },
  { say: ['보유한 재료로 가능한 메뉴만 접수합니다.', '부족한 재료는 미리 확보해 주세요.'] },
  { say: ['덜 익거나 탄 요리는 감액 처리됩니다.', '불 조절에 유의해 주세요.'] },
  { say: [`상인은 ${VISIT}일마다 방문합니다.`, '양념과 부재료는 그때 구매해 주세요.'] },
  { say: ['좋은 아침입니다.', '금일 조식 준비를 시작하실 수 있습니다.'], when: (m) => m.hour === '아침' },
  { say: ['현재 점심 시간대입니다.', '금일 영업이 아직 남아 있습니다.'], when: (m) => m.hour === '점심' },
  { say: ['곧 야간으로 전환됩니다.', '금일 영업을 진행하실지 확인해 주세요.'], when: (m) => m.hour === '저녁' },
  { say: ['당일 업무는 새벽 2시에 종료됩니다.', '남은 업무를 확인해 주세요.'], when: (m) => m.hour === '밤' },
  { say: ['지난 영업의 정산이 완료되었습니다.', '금일 업무를 선택해 주세요.'], when: (m) => m.served },
];
export interface Moment { hour: string; served: boolean }
export type Choice = 'cook' | 'stock' | 'close';

const W = 600, BOX = 132, H = BOX + 12 + 54, GAP = 12;
const CHOICES: { id: Choice; label: string; x: number; w: number }[] = [
  { id: 'cook', label: '요리하기', x: 36, w: 188 }, { id: 'stock', label: '재고관리', x: 230, w: 188 }, { id: 'close', label: '닫기', x: 424, w: 140 },
];

/** 매니저를 눌렀을 때: 왼쪽에 상인의 가게처럼 크게 선 그림, 아래쪽에 매니저의 한마디와, 그 밑에 요리하기·재고관리·닫기 버튼 */
export function createTalk() {
  const plate = new Plate(W, H), card = new Plate(100, 100), face = new Image(), group = new THREE.Group();
  plate.mesh.renderOrder = card.mesh.renderOrder = 4;
  group.add(plate.mesh, card.mesh);
  group.visible = false;
  face.src = portrait;
  let open = false, dark = false, show = 0, small = 1, hot: Choice | null = null, held: Choice | null = null, say: string[] = [], typed = 0, last = -1, key = '', look = '';
  void face.decode().then(() => { look = ''; }, () => undefined);
  /** 그림: 상인의 가게처럼 머리부터 무릎까지 보인다 */
  const pose = () => {
    const t = tone(dark), { w, h } = card, iw = w - 18, ih = h - 18;
    card.draw((c) => {
      framed(c, 1, 1, w - 2, h - 2, 26, t, 8);
      c.save();
      c.beginPath(); c.roundRect(9, 9, iw, ih, 18); c.clip();
      const g = c.createLinearGradient(0, 9, 0, 9 + ih);
      g.addColorStop(0, dark ? '#a6d2ee' : '#b9e0f7'); g.addColorStop(1, dark ? '#8cc0e2' : '#9fd0ef'); // 베이비블루(사용자 결정)
      c.fillStyle = g; c.fillRect(9, 9, iw, ih);
      if (face.complete && face.naturalWidth) { const fw = iw * 0.94, fh = (fw * face.naturalHeight) / face.naturalWidth; c.imageSmoothingQuality = 'high'; c.drawImage(face, 9 + (iw - fw) / 2, 13, fw, fh); }
      c.restore();
      write(c, '', 0, 0, 17, t.ink);
      const nw = c.measureText('매니저').width + 30, y = h - 56;
      c.beginPath(); c.roundRect((w - nw) / 2, y, nw, 32, 16); c.fillStyle = t.accent; c.fill();
      write(c, '매니저', w / 2, y + 22, 17, t.onAccent, 'center');
    });
  };
  const draw = () => {
    const t = tone(dark);
    let left = Math.floor(typed);
    plate.draw((c) => {
      framed(c, 1, 1, W - 2, BOX - 2, 26, t, 8);
      say.forEach((line, i) => { write(c, line.slice(0, Math.max(0, left)), 34, 58 + i * 32, 20, t.ink); left -= line.length; });
      for (const { id, label, x: bx, w } of CHOICES) {
        const by = BOX + 12, main = id !== 'close';
        c.save();
        c.shadowColor = 'rgba(30,20,12,0.3)'; c.shadowBlur = 8;
        c.beginPath(); c.roundRect(bx + 4, by + 3, w - 8, 46, 23);
        c.fillStyle = main ? (dark ? '#2f7f95' : '#1f7f8c') : t.paper; c.fill();
        c.restore();
        if (id === hot || id === held) { c.beginPath(); c.roundRect(bx + 4, by + 3, w - 8, 46, 23); c.fillStyle = id === held ? 'rgba(0,0,0,0.14)' : main ? 'rgba(255,255,255,0.18)' : 'rgba(128,110,80,0.16)'; c.fill(); }
        write(c, label, bx + w / 2, by + 32, 18, main ? '#ffffff' : t.ink, 'center');
      }
    });
  };
  const local = (x: number, y: number) => [(x - group.position.x) / small + W / 2, (y - (stage.h - group.position.y)) / small + H / 2];
  const at = (x: number, y: number): Choice | null => { const [u, v] = local(x, y); return CHOICES.find((b) => u >= b.x && u <= b.x + b.w && v >= BOX + 6 && v <= H + 6)?.id ?? null; };
  const speak = (...lines: string[]) => { say = lines; typed = 0; };
  return {
    mesh: group,
    get open() { return open; },
    /** 말을 건다. 바로 앞에 한 말은 되풀이하지 않는다 */
    start(m: Moment): void {
      const pool = LINES.map((line, i) => ({ line, i })).filter(({ line, i }) => i !== last && (!line.when || line.when(m)));
      const { line, i } = pool[Math.floor(Math.random() * pool.length)];
      last = i;
      open = true;
      hot = held = null;
      speak(...line.say.filter((s) => s !== undefined));
    },
    speak,
    close(): void { open = false; },
    contains(x: number, y: number): boolean { const [u, v] = local(x, y); return open && ((u >= 0 && u <= W && v >= 0 && v <= BOX) || (u >= -GAP - card.w && u <= -GAP && v >= H - card.h && v <= H) || !!at(x, y)); },
    hover(x: number, y: number): void { hot = at(x, y); },
    hold(x: number, y: number): void { held = at(x, y); },
    release(): void { held = null; },
    /** 누른 버튼. 글씨가 나오는 중에 상자를 누르면 한 번에 다 보여 준다 */
    press(x: number, y: number): Choice | null { const on = at(x, y); if (!on) typed = 99; return on; },
    layout(w: number, h: number): void {
      const phone = h < 600, base = phone ? 8 : 22;
      small = Math.min(1, (h * 0.42) / H, (w - 32) / (W + GAP + 200));
      const tall = Math.round(Math.min(580, (h - base - (phone ? 66 : 92)) / small)), wide = Math.round((tall - 18) * 0.405 + 18); // 위의 날짜 판에 닿지 않는 높이
      if (tall !== card.h || wide !== card.w) { card.resize(wide, tall); look = ''; }
      card.mesh.position.set(-(W + wide) / 2 - GAP, (tall - H) / 2, 0);
      group.position.set(w / 2 + ((wide + GAP) / 2) * small, base + (H / 2) * small, 0);
    },
    update(dt: number, night: boolean): void {
      show += ((open ? 1 : 0) - show) * (1 - Math.exp(-dt * 14));
      group.visible = open || show > 0.02;
      if (!group.visible) return;
      if (open) typed = Math.min(99, typed + dt * 34);
      dark = night;
      const long = say.reduce((sum, line) => sum + line.length, 0), now = [dark, hot, held, Math.min(long, Math.floor(typed)), say[0]].join();
      if (now !== key) { key = now; draw(); }
      if (look !== String(dark)) { look = String(dark); pose(); }
      plate.mesh.material.opacity = card.mesh.material.opacity = show;
      group.scale.setScalar(small * (0.95 + 0.05 * show));
    },
  };
}

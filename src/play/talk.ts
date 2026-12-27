import * as THREE from 'three';
import manager from '../assets/manager.webp';
import merchant from '../assets/merchant.webp';
import { stage } from '../core/stage';
import { ORDERS, VISIT } from './economy';
import { Plate } from './plate';
import { cross, tone, write } from './skin';
import { language, tr } from './words';

/** 건네는 말. when이 있으면 그때만 한다 */
interface Line { say: [string, string]; when?: (m: Moment) => boolean }
/** 매니저: 업무 안내만 하고 감상은 넣지 않는다(사용자 요구) */
const DUTIES: Line[] = [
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
/** 상인: 장사 이야기만 짧고 부드럽게 한다 */
const TRADES: Line[] = [
  { say: ['어서 오세요.', '무엇을 도와드릴까요?'] },
  { say: ['양념과 부재료를 싣고 왔어요.', '필요한 만큼 골라 보세요.'] },
  { say: [`저는 ${VISIT}일마다 와요.`, '재료가 떨어지기 전에 넉넉히 사 두세요.'] },
  { say: ['올 때마다 레시피북을 한 권씩 가져와요.', '배우면 새 요리를 만들 수 있어요.'] },
  { say: ['잡아 온 해산물이 있네요.', '파시겠다면 바로 값을 치를게요.'], when: (m) => m.fish },
  { say: ['귀한 해산물일수록 값이 높아요.', '가진 것을 보여 주세요.'], when: (m) => m.fish },
  { say: ['같은 것을 하루에 많이 팔면 값이 내려가요.', '여러 가지를 섞어 파는 게 좋아요.'], when: (m) => m.fish },
  { say: ['해산물을 잡아 오시면', '여기서 바로 살게요.'], when: (m) => !m.fish },
  { say: ['저는 오늘까지만 여기 있어요.', '필요한 게 있으면 지금 말씀해 주세요.'], when: (m) => m.hour === '저녁' || m.hour === '밤' },
];
/** 처음 만난 날에만 하는 말 */
const HELLO: Line = { say: ['반가워요! 양념과 부재료를 파는 상인이에요.', '잡아 온 해산물도 살게요.'] };

/** first: 상인을 처음 만났다, fish: 팔 해산물이 있다 */
export interface Moment { hour: string; served: boolean; first: boolean; fish: boolean }
export type Choice = 'cook' | 'stock' | 'buy' | 'sell' | 'close';

/** 버튼 그림: 김이 오르는 냄비와 상자 */
type C = CanvasRenderingContext2D;
const pot = (c: C) => {
  c.moveTo(-10, -3); c.lineTo(-10, 6); c.quadraticCurveTo(-10, 10, -6, 10); c.lineTo(6, 10); c.quadraticCurveTo(10, 10, 10, 6); c.lineTo(10, -3); c.closePath();
  c.moveTo(-14, 0); c.lineTo(-10, 0); c.moveTo(10, 0); c.lineTo(14, 0);
  for (const x of [-5, 0, 5]) { c.moveTo(x, -7); c.quadraticCurveTo(x + 2.5, -9.5, x, -12); }
};
const crate = (c: C) => {
  c.moveTo(0, -11); c.lineTo(11, -5.5); c.lineTo(11, 6); c.lineTo(0, 11.5); c.lineTo(-11, 6); c.lineTo(-11, -5.5); c.closePath();
  c.moveTo(-11, -5.5); c.lineTo(0, 0); c.lineTo(11, -5.5); c.moveTo(0, 0); c.lineTo(0, 11.5);
};
const basket = (c: C) => {
  c.moveTo(-12, -2); c.lineTo(12, -2); c.lineTo(9, 10); c.lineTo(-9, 10); c.closePath();
  c.moveTo(-7, -2); c.quadraticCurveTo(-6, -12, 0, -12); c.quadraticCurveTo(6, -12, 7, -2);
  for (const x of [-4, 4]) { c.moveTo(x, 2); c.lineTo(x * 0.8, 6.5); }
};
const fish = (c: C) => {
  c.moveTo(-12, 0); c.quadraticCurveTo(-3, -10, 6, 0); c.quadraticCurveTo(-3, 10, -12, 0);
  c.moveTo(6, 0); c.lineTo(12, -6); c.lineTo(12, 6); c.closePath();
  c.moveTo(-6, -1.4); c.arc(-6.4, -1.4, 0.4, 0, 7);
};
interface Pick { id: Choice; label: string; icon: (c: C) => void }
/** 말을 거는 사람. ratio는 그림의 세로/가로, seen은 화면에 보이는 그림의 비율(매니저는 손에 든 서류까지, 상인은 가방까지), tag는 이름표의 바탕과 글씨 색 */
interface Person { name: string; portrait: string; ratio: number; seen: number; tag: [string, string]; lines: Line[]; picks: [Pick, Pick] }
const PEOPLE = {
  manager: { name: '매니저', portrait: manager, ratio: 1300 / 482, seen: 0.54, tag: ['#b9e0f7', '#24506b'], lines: DUTIES, picks: [{ id: 'cook', label: '요리하기', icon: pot }, { id: 'stock', label: '재고관리', icon: crate }] }, // 이름표는 베이비블루(사용자 결정)
  merchant: { name: '상인', portrait: merchant, ratio: 1000 / 501, seen: 0.62, tag: ['#bfe5da', '#22564b'], lines: TRADES, picks: [{ id: 'buy', label: '재료 사기', icon: basket }, { id: 'sell', label: '물고기 팔기', icon: fish }] },
} satisfies Record<string, Person>;
export type Who = keyof typeof PEOPLE;

const PAD = 14, BAR = 148, TAG = 24, PILL = 62, STEP = 72, PICK = 296;
interface Area { x: number; y: number; w: number; h: number }

/** 빠르게 두 번 눌러도 막 뜬 단추가 함께 눌리지 않게, 잠깐 누르기를 받지 않는다(초) */
const QUIET = 0.35;

/** 매니저나 상인을 눌렀을 때(사용자가 고른 구성): 왼쪽에 배경 없이 크게 선 그림, 아래에 긴 대화창, 그 위 오른쪽에 고를 버튼 둘 */
export function createTalk() {
  const shade = new Plate(8, 340), figure = new Plate(100, 100), bar = new Plate(400, BAR + PAD * 2 + TAG), picks = new Plate(PICK + PAD * 2, STEP + PILL + PAD * 2), group = new THREE.Group();
  const faces = Object.fromEntries(Object.entries(PEOPLE).map(([who, { portrait }]) => { const face = new Image(); face.src = portrait; return [who, face]; })) as Record<Who, HTMLImageElement>;
  const parts = [shade, figure, bar, picks];
  parts.forEach(({ mesh }, i) => { mesh.renderOrder = 4 + i * 0.1; group.add(mesh); });
  group.visible = false;
  shade.draw((c) => { const g = c.createLinearGradient(0, 0, 0, 340); g.addColorStop(0, 'rgba(18,12,8,0)'); g.addColorStop(1, 'rgba(18,12,8,0.5)'); c.fillStyle = g; c.fillRect(0, 0, 8, 340); });
  let fresh = 0, who: Who = 'manager', me: Person = PEOPLE.manager, open = false, dark = false, show = 0, small = 1, hot: Choice | null = null, held: Choice | null = null, say: string[] = [], typed = 0, last = -1, barKey = '', pickKey = '', posed = false;
  let left = 0, low = 0, wide = 400; // 대화창의 왼쪽, 아래, 너비
  for (const face of Object.values(faces)) void face.decode().then(() => { posed = false; }, () => undefined);
  const pose = () => figure.draw((c) => {
    const face = faces[who];
    if (!face.complete || !face.naturalWidth) return;
    const w = figure.w - PAD * 2;
    c.imageSmoothingQuality = 'high';
    c.shadowColor = 'rgba(20,14,10,0.45)'; c.shadowBlur = PAD;
    c.drawImage(face, PAD, PAD, w, w * me.ratio);
  });
  const lit = (id: Choice) => (id === held ? 'rgba(0,0,0,0.14)' : id === hot ? 'rgba(255,255,255,0.18)' : '');
  const drawPicks = () => picks.draw((c) => me.picks.forEach(({ id, label, icon }, i) => {
    const y = PAD + i * STEP, mid = y + PILL / 2;
    c.save();
    c.shadowColor = 'rgba(30,20,12,0.3)'; c.shadowBlur = 12;
    c.beginPath(); c.roundRect(PAD, y, PICK, PILL, PILL / 2); c.fillStyle = dark ? '#2f7f95' : '#1f7f8c'; c.fill();
    c.restore();
    if (lit(id)) { c.beginPath(); c.roundRect(PAD, y, PICK, PILL, PILL / 2); c.fillStyle = lit(id); c.fill(); }
    c.save();
    c.translate(PAD + 40, mid); c.scale(1.1, 1.1);
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); icon(c); c.stroke();
    c.restore();
    write(c, label, PAD + 72, mid + 7, 20, '#ffffff');
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2.6; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(PAD + PICK - 36, mid - 8); c.lineTo(PAD + PICK - 28, mid); c.lineTo(PAD + PICK - 36, mid + 8); c.stroke();
  }));
  const drawBar = () => {
    const t = tone(dark), top = PAD + TAG;
    let rest = Math.floor(typed);
    bar.draw((c) => {
      write(c, '', 0, 0, 22, t.ink);
      const size = 22 * Math.min(1, ...say.map((line) => (wide - 76) / c.measureText(line).width)); // 두 줄의 크기는 같다
      c.save();
      c.shadowColor = 'rgba(30,20,12,0.3)'; c.shadowBlur = 12;
      c.beginPath(); c.roundRect(PAD, top, wide, BAR, 26); c.fillStyle = t.paper; c.fill();
      c.restore();
      write(c, '', 0, 0, 19, t.ink);
      const tag = Math.max(116, c.measureText(me.name).width + 40);
      c.beginPath(); c.roundRect(PAD + 32, top - TAG + 2, tag, 44, 22); c.fillStyle = me.tag[0]; c.fill();
      write(c, me.name, PAD + 32 + tag / 2, top - TAG + 30, 19, me.tag[1], 'center');
      say.forEach((line, i) => { write(c, line.slice(0, Math.max(0, rest)), PAD + 38, top + 68 + i * 36, size, t.ink); rest -= line.length; });
      if (hot === 'close' || held === 'close') { c.beginPath(); c.arc(PAD + wide - 36, top + 35, 20, 0, 7); c.fillStyle = held === 'close' ? 'rgba(128,110,80,0.28)' : 'rgba(128,110,80,0.16)'; c.fill(); }
      cross(c, PAD + wide - 36, top + 35, t.ink);
    });
  };
  /** 누를 자리. 화면 왼쪽 아래에서 잰 크기를 small로 나눈 값 */
  const areas = (): Partial<Record<Choice, Area>> => {
    const x = left + wide - PICK, y = low + BAR + 26;
    return { [me.picks[0].id]: { x, y: y + STEP, w: PICK, h: PILL }, [me.picks[1].id]: { x, y, w: PICK, h: PILL }, close: { x: left + wide - 64, y: low + BAR - 63, w: 56, h: 56 } };
  };
  const inside = (a: Area, x: number, y: number, grow = 0) => { const u = x / small, v = (stage.h - y) / small; return u >= a.x - grow && u <= a.x + a.w + grow && v >= a.y - grow && v <= a.y + a.h + grow; };
  const at = (x: number, y: number): Choice | null => { const a = areas(); return (Object.keys(a) as Choice[]).find((id) => inside(a[id]!, x, y, 4)) ?? null; };
  return {
    mesh: group, areas,
    get scale() { return small; },
    get open() { return open; },
    /** 이야기하는 사람 */
    get who(): Who | null { return open ? who : null; },
    /** 말을 건다. 바로 앞에 한 말은 되풀이하지 않는다 */
    start(to: Who, m: Moment): void {
      if (to !== who) { who = to; me = PEOPLE[to]; last = -1; show = 0; barKey = pickKey = ''; this.layout(stage.w, stage.h); }
      const pool = m.first && who === 'merchant' ? [{ line: HELLO, i: -1 }] : me.lines.map((line, i) => ({ line, i })).filter(({ line, i }) => i !== last && (!line.when || line.when(m)));
      const { line, i } = pool[Math.floor(Math.random() * pool.length)];
      last = i;
      open = true;
      fresh = QUIET;
      hot = held = null;
      say = line.say.map(tr);
      typed = 0;
    },
    close(): void { open = false; },
    contains(x: number, y: number): boolean { return open && (inside({ x: left, y: low, w: wide, h: BAR }, x, y) || !!at(x, y)); },
    hover(x: number, y: number): void { hot = at(x, y); },
    hold(x: number, y: number): void { held = fresh > 0 ? null : at(x, y); },
    release(): void { held = null; },
    /** 누른 버튼. 글씨가 나오는 중에 상자를 누르면 한 번에 다 보여 준다 */
    press(x: number, y: number): Choice | null { if (fresh > 0) return null; const on = at(x, y); if (!on) typed = 999; return on; },
    layout(w: number, h: number): void {
      const phone = h < 600;
      small = phone ? h / 460 : Math.min(1.15, h / 720, w / 1040);
      const W = w / small, H = h / small, edge = phone ? 16 : 40;
      wide = Math.round(Math.min(1240, W - edge * 2)); left = (W - wide) / 2; low = phone ? 12 : 24;
      const top = H - (phone ? 58 : 80) / small, seen = Math.min(600, top - low - BAR), fw = Math.round(seen / me.seen / me.ratio), fh = Math.round(seen + 60); // 위의 날짜 판에 닿지 않는 높이
      figure.resize(fw + PAD * 2, fh + PAD); posed = false;
      bar.resize(wide + PAD * 2, BAR + PAD * 2 + TAG); barKey = '';
      figure.mesh.position.set(left + (phone ? 16 : 44) + fw / 2, low + BAR + seen - (fh - PAD) / 2, 0);
      bar.mesh.position.set(left + wide / 2, low + (BAR + TAG) / 2, 0);
      picks.mesh.position.set(left + wide - PICK / 2, low + BAR + 26 + (STEP + PILL) / 2, 0);
      shade.mesh.position.set(W / 2, 170, 0); shade.mesh.scale.set(W / 8, 1, 1);
      group.userData.rest = parts.map(({ mesh }) => mesh.position.clone());
    },
    update(dt: number, night: boolean): void {
      fresh -= dt;
      show += ((open ? 1 : 0) - show) * (1 - Math.exp(-dt * 12));
      group.visible = open || show > 0.02;
      if (!group.visible) return;
      if (open) typed = Math.min(999, typed + dt * (language() === 'en' ? 60 : 34));
      dark = night;
      const long = say.reduce((sum, line) => sum + line.length, 0), aim = (id: Choice) => `${hot === id}${held === id}`;
      const nextBar = [dark, aim('close'), Math.min(long, Math.floor(typed)), say[0]].join(), nextPick = [dark, ...me.picks.map(({ id }) => aim(id))].join();
      if (nextBar !== barKey) { barKey = nextBar; drawBar(); }
      if (nextPick !== pickKey) { pickKey = nextPick; drawPicks(); }
      if (!posed) { posed = true; pose(); }
      // 그림은 왼쪽에서, 대화창은 아래에서, 버튼은 오른쪽에서 살짝 밀려 들어온다
      const away = 1 - show, rest = group.userData.rest as THREE.Vector3[];
      parts.forEach(({ mesh }, i) => { mesh.material.opacity = show; mesh.position.copy(rest[i]); });
      figure.mesh.position.x -= 40 * away; bar.mesh.position.y -= 26 * away; picks.mesh.position.x += 30 * away;
      group.scale.setScalar(small);
    },
  };
}

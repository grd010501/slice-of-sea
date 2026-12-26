import * as THREE from 'three';
import { stage } from '../core/stage';
import { Plate } from './plate';
import { RIM, sheet, tone, write } from './skin';

/** 튜토리얼이 기다리는 행동. food는 지금 만들 수 있는 요리의 재료를 구한 것 */
export type Deed = 'swim' | 'food' | 'cook' | 'shop' | 'buy';
/** 화살표로 가리키는 것 */
export type Mark = 'dock' | 'house' | 'trader' | 'wheel' | 'hearts' | 'sell' | 'book' | 'skip' | 'map' | 'manager';
interface Card { title: string; lines: string[]; mark?: Mark }
/** at: 이 과정을 하는 곳, until: 이 행동을 하면 넘어간다. 없으면 '다음'을 누른다 */
interface Lesson { at: 'isle' | 'sea' | 'any'; until?: Deed; card: (touch: boolean, met: Met | null) => Card }
/** 잡았지만 아직 요리할 수 없는 것. more면 부재료 없이도 되지만 수가 모자란다 */
interface Met { name: string; more: boolean }

const LESSONS: Lesson[] = [
  { at: 'isle', card: () => ({ title: '어서 오세요!', lines: ['이 작은 섬이 오늘부터 우리 집이에요.', '바다에서 해산물을 잡고, 요리하고, 팔아 보아요.'] }) },
  { at: 'isle', card: (touch) => ({ title: '섬 둘러보기', lines: touch ? ['한 손가락으로 끌면 화면이 움직여요.', '두 손가락으로 돌리거나 확대해요.'] : ['드래그하면 화면이 움직여요.', '오른쪽 드래그로 돌리고, 휠로 확대해요.'] }) },
  { at: 'isle', card: () => ({ title: '오늘의 에너지', mark: 'wheel', lines: ['가만히 있어도 조금씩 줄고, 바닷속에서는 더 빨리 줄어요.', '작살을 쏘고 요리할 때도 써요. 모두 쓰면 저장하고', '잠들어 다음 날이 돼요.'] }) },
  { at: 'sea', card: (touch) => ({ title: '섬으로 돌아가는 방법', lines: touch ? ['오른쪽 위의 집 그림을 누르면', '언제든 섬으로 돌아갈 수 있어요.'] : ['Esc 키를 누르면', '언제든 섬으로 돌아갈 수 있어요.'] }) },
  { at: 'sea', until: 'swim', card: (touch) => ({ title: '헤엄치기', lines: touch ? ['화면을 끌면 고개가 돌아가요.', '왼쪽 방향키로 바라보는 쪽으로 나아가 보세요.'] : ['마우스를 움직이면 고개가 돌아가요.', '방향키나 WASD로 바라보는 쪽으로 나아가 보세요.'] }) },
  { at: 'sea', until: 'food', card: (touch, met) => (met
    ? { title: `${met.name} 획득!`, lines: met.more ? ['잘했어요! 재료가 조금 더 있으면 요리할 수 있어요.', '하나 더 잡아 보세요.'] : ['이 재료는 부재료가 있어야 요리할 수 있어요.', '바닥의 광어를 찾아보세요. 회는 바로 만들 수 있어요.'] }
    : { title: '작살로 잡기', lines: [`생물을 화면 가운데에 맞추고 ${touch ? '화면을 누르세요' : '클릭하세요'}.`, '작살은 멀리 가지 못해요. 조준점이 노래질 때까지', '다가가세요. 바닥의 조개와 해초는 손으로 주워요.'] }) },
  { at: 'any', card: () => ({ title: '덤벼드는 생물 조심', mark: 'hearts', lines: ['하루에 세 번 공격당하면 쓰러져서 다음 날 깨어나요.', '달려들 때 작살을 맞히면 물러나요.'] }) },
  { at: 'isle', until: 'cook', card: () => ({ title: '요리하기', mark: 'house', lines: ["집을 누르고 '리조트로 가기'를 눌러 보세요.", '로비에서 매니저가 기다리고 있어요.'] }) },
  { at: 'isle', card: () => ({ title: '팔기', mark: 'sell', lines: ["남은 해산물은 '팔기'에서 바로 팔 수 있어요.", '요리해서 손님에게 내면 더 비싸게 받아요.'] }) },
  { at: 'isle', card: () => ({ title: '도감', mark: 'book', lines: ['잡은 해산물과 요리가 모여 있어요.', "'요리'를 누르면 필요한 재료를 볼 수 있어요."] }) },
  { at: 'isle', card: () => ({ title: '준비 끝!', mark: 'skip', lines: ["하루를 일찍 마치고 싶으면 '다음 날'을 누르세요.", '이제 마음껏 바다를 즐겨 보세요.'] }) },
];
/** 상인이 처음 온 날. 배가 와 있는 동안에만 나온다. 사는 법은 가게에서 상인이 직접 알려 준다 */
const MEET: Lesson[] = [
  { at: 'isle', until: 'shop', card: () => ({ title: '상인이 왔어요!', mark: 'trader', lines: ['상인의 배가 선착장에 들어왔어요.', '배를 누르면 부재료를 사고 해산물을 팔 수 있어요.'] }) },
  { at: 'isle', until: 'buy', card: () => ({ title: '부재료 사기', mark: 'trader', lines: ["상인을 누르고 '재료 사기'를 골라 보세요.", "재료를 담아 '사기'를 누르면 돼요.", "필요한 재료는 왼쪽 아래 '도감'에서 볼 수 있어요."] }) },
  { at: 'isle', card: () => ({ title: '이제 더 많은 요리를!', mark: 'house', lines: ['산 재료는 주방의 찬장과 냉장고에 들어 있어요.', '한 접시를 만들 때마다 하나씩 줄어요.', '상인은 일주일마다 와요. 떨어지기 전에 사 두세요.'] }) },
];
/** 과정을 하는 곳에 있지 않을 때의 안내 */
const TO_SEA: Card = { title: '바다로 나가기', mark: 'dock', lines: ["선착장을 누르고 '바다로 나가기'를 눌러 보세요."] };
const TO_ISLE = (touch: boolean): Card => ({ title: '섬으로 돌아가기', lines: [touch ? '오른쪽 위의 집 그림을 누르고 섬으로 돌아가세요.' : 'Esc 키를 누르고 섬으로 돌아가세요.'] });

/** 로비에서 보여 주는 것: 요리를 배우는 과정뿐이다 */
const TO_MANAGER: Card = { title: '요리하기', mark: 'manager', lines: ["매니저를 누르고 '요리하기'를 눌러 보세요.", '오늘 낼 메뉴와 개수를 고르면 주문이 들어와요.', '영업이 끝나면 정산하고 다음 날이 돼요.'] };
const TO_MAP: Card = { title: '재료 구하기', mark: 'map', lines: ['요리할 재료가 아직 없어요.', '맵으로 돌아가 바다에서 재료를 구해 오세요.'] };

const W = 460;
interface Area { x: number; y: number; w: number; h: number }
export interface GuideView {
  dark: boolean; diving: boolean; indoors: boolean; hidden: boolean; scale: number;
  /** 상인의 배가 와 있는지 */
  guest: boolean;
  /** 요리할 재료를 가지고 있는지 */
  food: () => boolean;
  /** 가리킬 것의 화면 자리. below면 화살표가 아래에서 위를 가리킨다. side는 화면 밖에 있을 때 그쪽(-1 왼쪽, 1 오른쪽) */
  where: (mark: Mark) => { x: number; y: number; below: boolean; side?: number };
}

/** 처음 시작한 사람에게 직접 해 보며 알려 주는 튜토리얼. store.guide가 지금 과정이고, 끝나면 -1. store.meet은 상인을 처음 만났을 때의 과정이고, 배가 와 있으면 먼저 보여 준다 */
export function createGuide(store: { guide: number; meet: number }, moved: () => void) {
  const plate = new Plate(W, 150), arrow = new Plate(48, 48), group = new THREE.Group();
  plate.mesh.renderOrder = 3;
  arrow.mesh.renderOrder = 4;
  group.add(plate.mesh, arrow.mesh);
  arrow.draw((c) => {
    c.lineJoin = 'round';
    c.beginPath();
    for (const [x, y] of [[24, 42], [8, 24], [17, 24], [17, 7], [31, 7], [31, 24], [40, 24]]) c.lineTo(x, y);
    c.closePath();
    c.lineWidth = 7; c.strokeStyle = '#ffffff'; c.stroke();
    c.lineWidth = 2; c.strokeStyle = c.fillStyle = '#f2a51e'; c.fill(); c.stroke();
  });
  group.visible = false;
  const past = new Set<Deed>();
  let key = '', show = 0, time = 0, met: Met | null = null, small = 1, next: Area | null = null, pass: Area | null = null;
  let guest = false;
  if (store.guide >= LESSONS.length) store.guide = -1;
  if (store.meet >= MEET.length) store.meet = -1;
  /** 지금 보여 줄 튜토리얼 */
  const track = (): ['meet' | 'guide', Lesson[]] => (store.meet === MEET.length - 1 || (guest && store.meet >= 0) ? ['meet', MEET] : ['guide', LESSONS]);
  const lesson = () => { const [name, list] = track(); return list[store[name]] as Lesson | undefined; };
  const go = (to: number) => {
    const [name, list] = track();
    store[name] = to >= list.length ? -1 : to;
    met = null;
    moved();
  };
  const local = (x: number, y: number) => [(x - plate.mesh.position.x) / small + W / 2, (y - (stage.h - plate.mesh.position.y)) / small + plate.h / 2];
  const inside = (b: Area | null, x: number, y: number) => { const [u, v] = local(x, y); return !!b && u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h; };
  /** 바닷속에서는 뒤가 비치는 짙은 유리판에 흰 글씨로 적는다(사용자 요구) */
  const paint = (card: Card, dark: boolean, button: string, skip: boolean, sea: boolean) => {
    const t = sea ? { ...tone(true), ink: '#ffffff', soft: 'rgba(255,255,255,0.8)', accent: '#9be6ef' } : tone(dark), row = button || skip, H = 66 + card.lines.length * 23 + (row ? 54 : 8);
    plate.resize(W, H);
    next = pass = null;
    plate.draw((c) => {
      if (sea) { c.beginPath(); c.roundRect(RIM, RIM, W - RIM * 2, H - RIM * 2, 20); c.fillStyle = 'rgba(8,34,50,0.34)'; c.fill(); c.shadowColor = 'rgba(4,24,38,0.75)'; c.shadowBlur = 5; } else sheet(c, W, H, 20, t);
      write(c, card.title, 28, 43, 20, t.accent);
      write(c, `${store[track()[0]] + 1} / ${track()[1].length}`, W - 28, 41, 14, t.soft, 'right');
      card.lines.forEach((line, i) => write(c, line, 28, 72 + i * 23, 16, t.ink));
      if (skip) { write(c, '튜토리얼 건너뛰기', 28, H - 28, 14, t.soft); pass = { x: 14, y: H - 56, w: 160, h: 48 }; }
      if (button) {
        const w = stage.touch ? 104 : 144, x = W - 24 - w, y = H - 56;
        c.beginPath(); c.roundRect(x, y, w, 40, 20); c.fillStyle = t.accent; c.save(); c.shadowBlur = 0; c.fill(); c.restore(); c.shadowBlur = 0;
        write(c, button, x + w / 2, y + 26, 16, t.onAccent, 'center');
        next = { x: x - 6, y: y - 6, w: w + 12, h: 52 };
      }
    });
  };
  return {
    group,
    get active() { return store.guide >= 0; },
    did(deed: Deed): void {
      if (store.guide < 0 && store.meet < 0) return;
      past.add(deed);
    },
    met(name: string, more: boolean): void { met = { name, more }; },
    restart(): void { past.clear(); store.meet = 0; store.guide = 0; met = null; moved(); },
    contains: (x: number, y: number): boolean => { const [u, v] = local(x, y); return group.visible && show > 0.5 && u >= 0 && v >= 0 && u <= W && v <= plate.h; },
    over: (x: number, y: number): boolean => inside(next, x, y) || inside(pass, x, y),
    press(x: number, y: number): void { if (inside(next, x, y)) go(store[track()[0]] + 1); else if (inside(pass, x, y)) go(99); },
    /** 스페이스나 엔터로 넘긴다. 넘겼으면 true */
    key(): boolean { if (!group.visible || !next) return false; go(store[track()[0]] + 1); return true; },
    update(dt: number, v: GuideView): void {
      guest = v.guest;
      let step = lesson();
      if (step?.until && past.has(step.until)) { go(store[track()[0]] + 1); step = lesson(); }
      const on = !!step && !v.hidden && !(v.indoors && step.until !== 'cook');
      time += dt;
      show = on ? Math.min(1, show + dt * 5) : 0;
      group.visible = on;
      if (!step || !on) { key = ''; return; }
      const place = v.diving ? 'sea' : 'isle', away = step.at !== 'any' && step.at !== place, hungry = step.until === 'cook' && !v.diving && !v.food();
      const card = v.indoors ? (hungry ? TO_MAP : TO_MANAGER) : away || hungry ? (v.diving ? TO_ISLE(stage.touch) : TO_SEA) : step.card(stage.touch, met);
      const button = away || hungry || step.until ? '' : `${store.meet === MEET.length - 1 ? '알겠어요' : store.guide === LESSONS.length - 1 ? '시작하기' : '다음'}${stage.touch ? '' : '  Space'}`;
      const skip = !v.diving || stage.touch; // PC의 바닷속에는 커서가 없다
      const now = [track()[0] + store[track()[0]], card.title, card.lines[0], v.dark, button, skip, v.diving].join();
      if (now !== key) { if (key.split(',')[1] !== card.title) show = 0; key = now; paint(card, v.dark, button, skip, v.diving); }
      small = Math.min(v.scale, (stage.w - 24) / W);
      const ease = 1 - (1 - show) ** 3, edge = v.scale < 1 ? 10 : 18, half = (plate.h / 2) * small;
      // 섬에서는 위, 바닷속과 휴대폰에서는 아래에 둔다. 조준점과 집, 그 위에 뜨는 '리조트로 가기' 같은 버튼을 가리지 않는다
      const phone = v.scale < 1, low = /sell|book|skip/.test(card.mark ?? ''), lift = phone && low && !v.diving && stage.w / 2 - (W / 2) * small < 215; // 작은 휴대폰에서 아래쪽 버튼을 가리킬 때는 위로
      const under = !lift && (v.diving || v.indoors || phone || /house|dock|trader/.test(card.mark ?? '')), top = lift ? 66 : edge;
      plate.mesh.position.set(stage.w / 2, under ? edge + half - (1 - ease) * 20 : stage.h - top - half + (1 - ease) * 20, 0);
      plate.mesh.scale.setScalar(small);
      plate.mesh.material.opacity = ease;
      const mark = card.mark === 'hearts' && !v.diving ? undefined : card.mark;
      arrow.mesh.visible = !!mark;
      if (!mark) return;
      const { x, y, below, side = 0 } = v.where(mark), bob = 7 * Math.abs(Math.sin(time * 4));
      let ay = y + (below ? -30 - bob : 30 + bob) * v.scale;
      if (!under && !low && Math.abs(x - stage.w / 2) < (W / 2) * small + 24) ay = Math.min(ay, plate.mesh.position.y - half - 26 - bob); // 안내판에 겹치지 않게
      arrow.mesh.position.set(side ? x - side * bob * v.scale : x, side ? y : ay, 0);
      arrow.mesh.rotation.z = side ? (side * Math.PI) / 2 : below ? Math.PI : 0;
      arrow.mesh.scale.setScalar(v.scale);
      arrow.mesh.material.opacity = ease;
    },
  };
}
export type Guide = ReturnType<typeof createGuide>;

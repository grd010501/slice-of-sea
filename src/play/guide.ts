import * as THREE from 'three';
import { stage } from '../core/stage';
import { Plate } from './plate';
import { framed, tone, write } from './skin';

/** 튜토리얼이 기다리는 행동. food는 지금 만들 수 있는 요리의 재료를 구한 것 */
export type Deed = 'swim' | 'food' | 'cook' | 'sell';
/** 화살표로 가리키는 것 */
export type Mark = 'dock' | 'house' | 'wheel' | 'hearts' | 'sell' | 'book' | 'skip';
interface Card { title: string; lines: string[]; mark?: Mark }
/** at: 이 과정을 하는 곳, until: 이 행동을 하면 넘어간다. 없으면 '다음'을 누른다 */
interface Lesson { at: 'isle' | 'sea' | 'any'; until?: Deed; card: (touch: boolean, met: Met | null) => Card }
/** 잡았지만 아직 요리할 수 없는 것. more면 양념 없이도 되지만 수가 모자란다 */
interface Met { name: string; more: boolean }

const LESSONS: Lesson[] = [
  { at: 'isle', card: () => ({ title: '어서 오세요!', lines: ['이 작은 섬이 오늘부터 우리 집이에요.', '바다에서 해산물을 잡고, 요리하고, 팔아 보아요.'] }) },
  { at: 'isle', card: (touch) => ({ title: '섬 둘러보기', lines: touch ? ['한 손가락으로 끌면 화면이 움직여요.', '두 손가락으로 돌리거나 확대해요.'] : ['드래그하면 화면이 움직여요.', '오른쪽 드래그로 돌리고, 휠로 확대해요.'] }) },
  { at: 'isle', card: () => ({ title: '오늘의 에너지', mark: 'wheel', lines: ['가만히 있어도 조금씩 줄고, 바닷속에서는 더 빨리 줄어요.', '작살을 쏘고 요리할 때도 써요. 모두 쓰면 저장하고', '잠들어 다음 날이 돼요.'] }) },
  { at: 'sea', card: (touch) => ({ title: '섬으로 돌아가는 방법', lines: touch ? ['오른쪽 위의 집 그림을 누르면', '언제든 섬으로 돌아갈 수 있어요.'] : ['Esc 키를 누르면', '언제든 섬으로 돌아갈 수 있어요.'] }) },
  { at: 'sea', until: 'swim', card: (touch) => ({ title: '헤엄치기', lines: touch ? ['화면을 끌면 고개가 돌아가요.', '왼쪽 방향키로 바라보는 쪽으로 나아가 보세요.'] : ['마우스를 움직이면 고개가 돌아가요.', '방향키나 WASD로 바라보는 쪽으로 나아가 보세요.'] }) },
  { at: 'sea', until: 'food', card: (touch, met) => (met
    ? { title: `${met.name} 획득!`, lines: met.more ? ['잘했어요! 재료가 조금 더 있으면 요리할 수 있어요.', '하나 더 잡아 보세요.'] : ['이 재료는 양념이 있어야 요리할 수 있어요.', '정어리나 광어, 바닥의 소라를 찾아보세요.'] }
    : { title: '작살로 잡기', lines: [`생물을 화면 가운데에 맞추고 ${touch ? '화면을 누르세요' : '클릭하세요'}.`, '작살은 멀리 가지 못해요. 조준점이 노래질 때까지', '다가가세요. 바닥의 조개와 해초는 손으로 주워요.'] }) },
  { at: 'any', card: () => ({ title: '덤벼드는 생물 조심', mark: 'hearts', lines: ['하루에 세 번 공격당하면 쓰러져서 다음 날 깨어나요.', '달려들 때 작살을 맞히면 물러나요.'] }) },
  { at: 'isle', until: 'cook', card: () => ({ title: '요리하기', mark: 'house', lines: ["집을 누르고 '요리하기'를 눌러 보세요.", '상인이 오기 전에는 해산물만으로 만드는', '요리만 할 수 있어요.'] }) },
  { at: 'isle', until: 'sell', card: () => ({ title: '팔기', mark: 'sell', lines: ["만든 요리를 '팔기'에서 팔아 보세요.", '같은 것을 하루에 많이 팔면 값이 조금씩 내려가요.'] }) },
  { at: 'isle', card: () => ({ title: '도감', mark: 'book', lines: ['잡은 해산물과 만들 수 있는 메뉴가 모여 있어요.', '새로운 생물을 찾아 도감을 채워 보세요.'] }) },
  { at: 'isle', card: () => ({ title: '준비 끝!', mark: 'skip', lines: ["하루를 일찍 마치고 싶으면 '다음 날'을 누르세요.", '이제 마음껏 바다를 즐겨 보세요.'] }) },
];
/** 과정을 하는 곳에 있지 않을 때의 안내 */
const TO_SEA: Card = { title: '바다로 나가기', mark: 'dock', lines: ["선착장을 누르고 '바다로 나가기'를 눌러 보세요."] };
const TO_ISLE = (touch: boolean): Card => ({ title: '섬으로 돌아가기', lines: [touch ? '오른쪽 위의 집 그림을 누르고 섬으로 돌아가세요.' : 'Esc 키를 누르고 섬으로 돌아가세요.'] });

const W = 460;
interface Area { x: number; y: number; w: number; h: number }
export interface GuideView {
  dark: boolean; diving: boolean; hidden: boolean; scale: number;
  /** 요리할 재료를 가지고 있는지 */
  food: () => boolean;
  /** 가리킬 것의 화면 자리. below면 화살표가 아래에서 위를 가리킨다 */
  where: (mark: Mark) => { x: number; y: number; below: boolean };
}

/** 처음 시작한 사람에게 직접 해 보며 알려 주는 튜토리얼. store.guide가 지금 과정이고, 끝나면 -1 */
export function createGuide(store: { guide: number }, moved: () => void) {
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
  if (store.guide >= LESSONS.length) store.guide = -1;
  const lesson = () => LESSONS[store.guide] as Lesson | undefined;
  const go = (to: number) => {
    store.guide = to >= LESSONS.length ? -1 : to;
    met = null;
    moved();
  };
  const local = (x: number, y: number) => [(x - plate.mesh.position.x) / small + W / 2, (y - (stage.h - plate.mesh.position.y)) / small + plate.h / 2];
  const inside = (b: Area | null, x: number, y: number) => { const [u, v] = local(x, y); return !!b && u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h; };
  const paint = (card: Card, dark: boolean, button: string, skip: boolean) => {
    const t = tone(dark), row = button || skip, H = 66 + card.lines.length * 23 + (row ? 54 : 8);
    plate.resize(W, H);
    next = pass = null;
    plate.draw((c) => {
      framed(c, 1, 1, W - 2, H - 2, 24, t, 8);
      write(c, card.title, 28, 43, 20, t.accent);
      write(c, `${store.guide + 1} / ${LESSONS.length}`, W - 28, 41, 14, t.soft, 'right');
      card.lines.forEach((line, i) => write(c, line, 28, 72 + i * 23, 16, t.ink));
      if (skip) { write(c, '튜토리얼 건너뛰기', 28, H - 28, 14, t.soft); pass = { x: 14, y: H - 56, w: 160, h: 48 }; }
      if (button) {
        const w = stage.touch ? 104 : 144, x = W - 24 - w, y = H - 56;
        c.beginPath(); c.roundRect(x, y, w, 40, 20); c.fillStyle = t.accent; c.fill();
        write(c, button, x + w / 2, y + 26, 16, t.onAccent, 'center');
        next = { x: x - 6, y: y - 6, w: w + 12, h: 52 };
      }
    });
  };
  return {
    group,
    get active() { return store.guide >= 0; },
    did(deed: Deed): void {
      if (store.guide < 0) return;
      past.add(deed);
    },
    met(name: string, more: boolean): void { met = { name, more }; },
    restart(): void { past.clear(); go(0); },
    contains: (x: number, y: number): boolean => { const [u, v] = local(x, y); return group.visible && show > 0.5 && u >= 0 && v >= 0 && u <= W && v <= plate.h; },
    over: (x: number, y: number): boolean => inside(next, x, y) || inside(pass, x, y),
    press(x: number, y: number): void { if (inside(next, x, y)) go(store.guide + 1); else if (inside(pass, x, y)) go(LESSONS.length); },
    /** 스페이스나 엔터로 넘긴다. 넘겼으면 true */
    key(): boolean { if (!group.visible || !next) return false; go(store.guide + 1); return true; },
    update(dt: number, v: GuideView): void {
      let step = lesson();
      if (step?.until && past.has(step.until)) { go(store.guide + 1); step = lesson(); }
      const on = !!step && !v.hidden;
      time += dt;
      show = on ? Math.min(1, show + dt * 5) : 0;
      group.visible = on;
      if (!step || !on) { key = ''; return; }
      const place = v.diving ? 'sea' : 'isle', away = step.at !== 'any' && step.at !== place, hungry = step.until === 'cook' && !v.diving && !v.food();
      const card = away || hungry ? (v.diving ? TO_ISLE(stage.touch) : TO_SEA) : step.card(stage.touch, met);
      const button = away || hungry || step.until ? '' : `${store.guide === LESSONS.length - 1 ? '시작하기' : '다음'}${stage.touch ? '' : '  Space'}`;
      const skip = !v.diving || stage.touch; // PC의 바닷속에는 커서가 없다
      const now = [store.guide, card.title, card.lines[0], v.dark, button, skip].join();
      if (now !== key) { if (key.split(',')[1] !== card.title) show = 0; key = now; paint(card, v.dark, button, skip); }
      small = Math.min(v.scale, (stage.w - 24) / W);
      const ease = 1 - (1 - show) ** 3, edge = v.scale < 1 ? 10 : 18, half = (plate.h / 2) * small;
      // 섬에서는 위, 바닷속과 휴대폰에서는 아래에 둔다. 조준점과 집을 가리지 않는다
      const under = v.diving || v.scale < 1;
      plate.mesh.position.set(stage.w / 2, under ? edge + half - (1 - ease) * 20 : stage.h - edge - half + (1 - ease) * 20, 0);
      plate.mesh.scale.setScalar(small);
      plate.mesh.material.opacity = ease;
      const mark = card.mark === 'hearts' && !v.diving ? undefined : card.mark;
      arrow.mesh.visible = !!mark;
      if (!mark) return;
      const { x, y, below } = v.where(mark), bob = 7 * Math.abs(Math.sin(time * 4));
      arrow.mesh.position.set(x, y + (below ? -30 - bob : 30 + bob) * v.scale, 0);
      arrow.mesh.rotation.z = below ? Math.PI : 0;
      arrow.mesh.scale.setScalar(v.scale);
      arrow.mesh.material.opacity = ease;
    },
  };
}
export type Guide = ReturnType<typeof createGuide>;

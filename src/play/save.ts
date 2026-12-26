import { ENERGY, START } from './economy';

const KEY = 'slice-of-sea';

export const LIVES = 3;

export interface Game {
  time: number; // 첫날 0시부터 흐른 게임 시간
  owned: Record<string, number>;
  dishes: Record<string, number>; // 만들어 둔 요리와 접시 수
  seen: Set<string>; // 도감에 해금된 해산물
  hits: number; // hitDay에 공격당한 횟수. 날이 바뀌면 목숨이 다시 찬다
  hitDay: number;
  spent: number; // spentDay에 쓴 에너지. 날이 바뀌면 다시 찬다
  spentDay: number;
  money: number;
  sold: Record<string, number>; // soldDay에 판 개수. 많이 팔수록 값이 내린다
  soldDay: number;
  earned: number; // earnedDay에 '팔기'에서 번 돈. 하루 정산에 넣는다
  earnedDay: number;
  shift: number; // 마지막으로 영업을 시작한 날. 영업이 끝나면 하루가 끝난다
  trader: boolean; // 상인이 와서 양념을 구할 수 있는지. 그 전에는 해산물만으로 만드는 요리만 한다
  guide: number; // 튜토리얼을 어디까지 했는지. 끝났으면 -1
  fresh: boolean; // 아직 확인하지 않은 새 해금
}

export function loadGame(): Game {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { time: Number(d.time) || 7, owned: d.owned ?? {}, dishes: d.dishes ?? {}, seen: new Set<string>(d.seen ?? []), hits: Number(d.hits) || 0, hitDay: Number(d.hitDay) || 0, spent: Number(d.spent) || 0, spentDay: Number(d.spentDay) || 0, money: Number.isFinite(d.money) ? d.money : START, sold: d.sold ?? {}, soldDay: Number(d.soldDay) || 0, earned: Number(d.earned) || 0, earnedDay: Number(d.earnedDay) || 0, shift: Number(d.shift) || 0, trader: !!d.trader, guide: Number.isInteger(d.guide) ? d.guide : d.time ? -1 : 0, fresh: !!d.fresh };
  } catch { // 저장소를 쓸 수 없는 환경이면 새로 시작한다
    return { time: 7, owned: {}, dishes: {}, seen: new Set(), hits: 0, hitDay: 0, spent: 0, spentDay: 0, money: START, sold: {}, soldDay: 0, earned: 0, earnedDay: 0, shift: 0, trader: false, guide: 0, fresh: false };
  }
}

/** 오늘 남은 에너지 */
export const energyOf = (g: Game, day: number): number => (g.spentDay === day ? Math.max(0, ENERGY - g.spent) : ENERGY);

export function saveGame(g: Game): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...g, seen: [...g.seen] }));
  } catch { /* 저장할 수 없어도 게임은 이어진다 */ }
}

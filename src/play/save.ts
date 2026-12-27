import { ENERGY, START } from './economy';

const KEY = 'slice-of-sea';

export const LIVES = 3;

export interface Game {
  time: number; // 첫날 0시부터 흐른 게임 시간
  owned: Record<string, number>;
  cuts: Record<string, number>; // 잘라 쓰고 남은 해산물 (한 마리를 1로)
  goods: Record<string, number>; // 상인에게 산 양념과 부재료를 쓸 수 있는 횟수
  dishes: Record<string, number>; // 만들어 둔 요리와 접시 수
  seen: Set<string>; // 도감에 해금된 해산물
  hits: number; // hitDay에 공격당한 횟수. 날이 바뀌면 목숨이 다시 찬다
  hitDay: number;
  spent: number; // spentDay에 쓴 에너지. 날이 바뀌면 다시 찬다
  spentDay: number;
  money: number;
  sold: Record<string, number>; // soldDay에 판 개수. 많이 팔수록 값이 내린다
  soldDay: number;
  earned: number; // earnedDay에 상인에게 해산물을 팔아 번 돈. 하루 정산에 넣는다
  earnedDay: number;
  nightSea: number; // 밤바다에서 에너지가 빨리 닳는다고 마지막으로 알려 준 날
  shift: number; // 마지막으로 영업을 시작한 날. 영업이 끝나면 하루가 끝난다
  trader: boolean; // 상인이 온 적이 있는지
  visit: number; // 상인이 마지막으로 배를 댄 날
  meet: number; // 상인을 처음 만났을 때의 안내를 어디까지 했는지. 끝났으면 -1
  guide: number; // 튜토리얼을 어디까지 했는지. 끝났으면 -1
  books: Set<string>; // 산 레시피북(요리 이름). 산 요리만 만들 수 있다
  shelf: string[]; // shelfDay에 온 상인이 가져온 레시피북
  shelfDay: number;
  fresh: boolean; // 아직 확인하지 않은 새 해금
}

const newGame = (): Game => ({ time: 7, owned: {}, cuts: {}, goods: {}, dishes: {}, seen: new Set(), hits: 0, hitDay: 0, spent: 0, spentDay: 0, money: START, sold: {}, soldDay: 0, earned: 0, earnedDay: 0, nightSea: 0, shift: 0, trader: false, visit: 0, meet: 0, guide: 0, books: new Set(), shelf: [], shelfDay: 0, fresh: false });

/** 이어 할 기록이 있는지 */
export function hasGame(): boolean {
  try { return localStorage.getItem(KEY) !== null; } catch { return false; }
}

/** 처음으로 되돌린다. 다른 곳에서 같은 물건을 함께 쓰므로 속만 비운다 */
export function resetGame(g: Game): void {
  for (const box of [g.owned, g.cuts, g.goods, g.dishes, g.sold]) for (const k of Object.keys(box)) delete box[k];
  g.seen.clear();
  g.books.clear();
  const { owned, cuts, goods, dishes, sold, seen, books, ...rest } = newGame();
  Object.assign(g, rest);
}

export function loadGame(): Game {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { time: Number(d.time) || 7, owned: d.owned ?? {}, cuts: d.cuts ?? {}, goods: d.goods ?? {}, dishes: d.dishes ?? {}, seen: new Set<string>(d.seen ?? []), hits: Number(d.hits) || 0, hitDay: Number(d.hitDay) || 0, spent: Number(d.spent) || 0, spentDay: Number(d.spentDay) || 0, money: Number.isFinite(d.money) ? d.money : START, sold: d.sold ?? {}, soldDay: Number(d.soldDay) || 0, earned: Number(d.earned) || 0, earnedDay: Number(d.earnedDay) || 0, nightSea: Number(d.nightSea) || 0, shift: Number(d.shift) || 0, trader: !!d.trader, visit: Number(d.visit) || 0, meet: Number(d.meet) || 0, guide: Number.isInteger(d.guide) ? d.guide : d.time ? -1 : 0, books: new Set<string>(d.books ?? []), shelf: d.shelf ?? [], shelfDay: Number(d.shelfDay) || 0, fresh: !!d.fresh };
  } catch { // 저장소를 쓸 수 없는 환경이면 새로 시작한다
    return newGame();
  }
}

/** 오늘 남은 에너지 */
export const energyOf = (g: Game, day: number): number => (g.spentDay === day ? Math.max(0, ENERGY - g.spent) : ENERGY);

export function saveGame(g: Game): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...g, seen: [...g.seen], books: [...g.books] }));
  } catch { /* 저장할 수 없어도 게임은 이어진다 */ }
}

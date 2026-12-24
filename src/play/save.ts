const KEY = 'slice-of-sea';

export const LIVES = 5;

export interface Game {
  time: number; // 첫날 0시부터 흐른 게임 시간
  owned: Record<string, number>;
  dishes: Record<string, number>; // 만들어 둔 요리와 접시 수
  seen: Set<string>; // 도감에 해금된 해산물
  hits: number; // hitDay에 공격당한 횟수. 날이 바뀌면 목숨이 다시 찬다
  hitDay: number;
  fresh: boolean; // 아직 확인하지 않은 새 해금
}

export function loadGame(): Game {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { time: Number(d.time) || 8, owned: d.owned ?? {}, dishes: d.dishes ?? {}, seen: new Set<string>(d.seen ?? []), hits: Number(d.hits) || 0, hitDay: Number(d.hitDay) || 0, fresh: !!d.fresh };
  } catch { // 저장소를 쓸 수 없는 환경이면 새로 시작한다
    return { time: 8, owned: {}, dishes: {}, seen: new Set(), hits: 0, hitDay: 0, fresh: false };
  }
}

export function saveGame(g: Game): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...g, seen: [...g.seen] }));
  } catch { /* 저장할 수 없어도 게임은 이어진다 */ }
}

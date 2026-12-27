import { SPECIES, type Species } from '../dive/species';

/** 음식의 모양. 이름으로 정한다 */
export type Style = 'sushi' | 'raw' | 'soup' | 'rice' | 'pasta' | 'bun' | 'salad' | 'skewer' | 'fried' | 'gratin' | 'steak' | 'whole' | 'balls' | 'bottle' | 'feast';
const STYLES: [RegExp, Style][] = [
  [/코스|만찬/, 'feast'], [/해마주/, 'bottle'], [/타코야키|어묵/, 'balls'], [/초밥/, 'sushi'],
  [/파스타|칼국수|국수/, 'pasta'], [/버거|토스트|롤|베이글|타코/, 'bun'], [/그라탱/, 'gratin'], [/샐러드|쌈/, 'salad'], [/꼬치$|케밥|꼬치구이/, 'skewer'],
  [/덮밥|솥밥|볶음밥|리소토|빠에야|죽/, 'rice'], [/탕$|국$|국밥|스튜|비스크|수프|차우더|부야베스|카레|육수|뮐 프리트|감바스|물회|조림/, 'soup'],
  [/튀김|칩스|튀각/, 'fried'], [/회$|카르파초|세비체|타다키|플래터|냉채|무침|삼합|육포|갈리시아|수육/, 'raw'], [/스테이크|데리야키|훈제/, 'steak'],
];

export interface Menu {
  name: string;
  style: Style;
  main: Species;
  needs: { s: Species; n: number }[];
  makes: number; // 한 번에 나오는 접시 수
}

/** 여러 재료가 어우러지는 메뉴 */
const MIXED: Record<string, string[]> = {
  '산호초 부야베스': ['butterfly', 'mussel'], '빠에야': ['shrimp', 'squid'], '바다 모둠 튀김': ['shrimp', 'squid'], '소라게 해물탕': ['clam', 'mussel'],
  '성게 미역국': ['wakame'], '해초 샐러드': ['kelp'], '꽃게탕': ['clam'], '우럭 매운탕': ['clam'], '대구탕': ['kelp'], '돌돔 맑은탕': ['kelp'], '복어 맑은탕': ['kelp'],
  '전복죽': ['kelp'], '바지락 칼국수': ['kelp'], '해삼 물회': ['wakame'], '게살 볶음밥': ['shrimp'], '랍스터 비스크': ['shrimp'], '훈제 송어 샐러드': ['wakame'],
  '바다의 왕 연회 코스': ['lobster', 'abalone', 'oyster'], '바다 거인 만찬': ['tuna', 'snowCrab', 'scallop'],
  '능성어 부야베스': ['mussel'], '심해 등불 만찬': ['nautilus', 'pearlOyster'],
};
const SMALL = new Set(['sardine', 'clown', 'yellowTang', 'blueTang', 'butterfly', 'shrimp', 'scallop', 'oyster', 'mussel', 'clam', 'urchin', 'fireflySquid', 'caveShrimp', 'pearlOyster']);

/** 메뉴는 `species.ts`의 이름에서 나온다. 거기에 한 줄 더하면 주방에도 생긴다 */
export const MENUS: Menu[] = [];
for (const s of SPECIES) for (const name of s.menus) {
  if (MENUS.some((m) => m.name === name)) continue;
  const extra = (MIXED[name] ?? []).map((id) => ({ s: SPECIES.find((o) => o.id === id)!, n: 1 }));
  MENUS.push({
    name, main: s, style: STYLES.find(([re]) => re.test(name))?.[1] ?? 'whole',
    needs: [{ s, n: SMALL.has(s.id) ? 2 : 1 }, ...extra],
    makes: s.size > 5 ? 8 : s.size >= 2.4 ? 4 : s.size >= 1.5 ? 2 : 1, // 큰 생물 한 마리로는 여러 접시가 나온다
  });
}

/** 가진 해산물. cuts는 한 마리를 잘라 쓰고 남은 만큼(0~1)으로, 다음 접시에 이어 쓴다 */
export interface Catch { owned: Record<string, number>; cuts: Record<string, number> }
const have = (c: Catch, id: string) => (c.owned[id] ?? 0) + (c.cuts[id] ?? 0);
/** 접시 하나에 드는 만큼. 큰 생물은 한 마리의 일부다 */
export const share = (m: Menu, n: number): number => n / m.makes;
/** 다른 요리에 쓰기로 한 것(used)을 빼고 만들 수 있는 접시 수 */
export const portions = (m: Menu, c: Catch, used: (id: string) => number = () => 0): number => Math.min(...m.needs.map(({ s, n }) => Math.floor((have(c, s.id) - used(s.id)) / share(m, n) + 1e-6)));
export const canCook = (m: Menu, c: Catch): boolean => portions(m, c) > 0;
/** 한 접시를 만든다. 쓰던 것부터 쓰고 모자라면 새로 한 마리를 자른다 */
export const consume = (m: Menu, c: Catch): void => {
  for (const { s, n } of m.needs) {
    let left = (c.cuts[s.id] ?? 0) - share(m, n);
    while (left < -1e-6 && c.owned[s.id] > 0) { c.owned[s.id]--; left++; }
    if (left > 1e-6) c.cuts[s.id] = left; else delete c.cuts[s.id];
  }
};

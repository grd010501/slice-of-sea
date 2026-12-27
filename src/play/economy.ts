import { RANKS, type Species } from '../dive/species';
import type { Menu } from './menus';
import { seasoning, stepsOf } from './recipes';

/** 하루에 쓸 수 있는 에너지. 다 쓰면 저장하고 잠든다 */
export const ENERGY = 100;
/** 가만히 있어도 1초마다 줄어드는 양. 섬에서는 1분에 6, 바닷속에서는 두 배인 12, 밤바다에서는 30 */
export const DRAIN = { isle: 0.1, sea: 0.2, night: 0.5 } as const;
/** 작살 한 번, 손으로 줍기, 요리 한 접시 */
export const EFFORT = { shot: 1, pick: 0.5, cook: 2 } as const;
/** 하루에 받을 수 있는 주문. 접시 하나가 주문 하나다 */
export const ORDERS = 12;
/** 모든 과정을 잘했을 때와 기다리는 시간의 절반 안에 냈을 때의 팁. 요리 값에 곱한다 */
export const TIP = { skill: 0.3, quick: 0.1 } as const;
/** 불을 못 맞췄을 때 받는 값의 비율: 조금 벗어났을 때, 많이 벗어났을 때. 여러 번이면 곱하고 least보다는 내려가지 않는다 */
export const BURNT = { near: 0.7, far: 0.4, least: 0.25 } as const;
/** 상인은 이만큼의 날마다 온다. 7일째가 처음이다 */
export const VISIT = 7;
/** 처음 가진 돈 */
export const START = 500;

/** 해산물 한 마리의 바탕 값. 여기에 급의 값(`RANKS`)을 곱한다. 잡는 데 드는 에너지에 견주어, 어렵고 위험할수록 조금씩 더 이득이 되게 정했다 */
const CATCH: Record<string, number> = {
  sardine: 12, jack: 14, mackerel: 16, clown: 13, yellowTang: 14, blueTang: 14, butterfly: 13, trout: 34, salmon: 42, yellowtail: 44,
  seabream: 45, snapper: 40, rockbream: 72, seabass: 40, rockfish: 16, cod: 38, grouper: 95, wahoo: 80, mahi: 84, hairtail: 36, eel: 46, puffer: 48, flounder: 18, barracuda: 88, tuna: 180, swordfish: 185, marlin: 195,
  shrimp: 12, lobster: 84, blueCrab: 17, snowCrab: 48, hermit: 10, octopus: 74, squid: 32,
  scallop: 9, oyster: 8, mussel: 6, clam: 6, abalone: 16, conch: 9, urchin: 11, cucumber: 11, starfish: 5, seahorse: 14, wakame: 5, kelp: 5,
  jellyfish: 26, bigJelly: 78, stingray: 82, manta: 175, turtle: 95, dolphin: 170, blacktip: 185, hammerhead: 340, orca: 430, whaleShark: 440, whale: 500,
  stripedRockfish: 25, soldierfish: 23, fireflySquid: 27, conger: 68, mitraSquid: 60, alfonsino: 125, spinyLobster: 130, oarfish: 450, // 밤바다는 에너지가 더 들어 그만큼 비싸다
  caveShrimp: 40, blindFish: 125, flashlight: 120, pearlOyster: 65, moray: 245, nautilus: 225, coelacanth: 600, // 해저동굴은 아주 드물게 나타나서 처음 정한 값의 2.5배쯤이다
};
/** 양념과 부재료 하나의 값. 하나로 한 접시를 만든다. 상인에게 사는 값이고, 요리 값에도 들어 있다 */
export const GOODS: Record<string, number> = {
  소금: 2, 후추: 3, 설탕: 3, 고춧가루: 4, 카레가루: 8, 강황: 8, 밀가루: 3, 빵가루: 3, 참깨: 4, 간장: 4, 식초: 3, 식용유: 4, 올리브유: 7, 참기름: 7, 맛술: 5, 화이트와인: 12,
  우유: 5, 생크림: 9, 콩물: 6, 코코넛밀크: 10, 마요네즈: 5, 고추장: 5, 된장: 5, 고추냉이: 8, 버터: 8, 치즈: 12, 두부: 5,
  마늘: 4, 양파: 4, 생강: 4, 대파: 3, 고추: 4, 무: 4, 감자: 4, 토마토: 6, 레몬: 5, 버섯: 7, 허브: 6, 채소: 5, 김치: 6, 김: 4, 달걀: 5, 쌀: 5, 파스타면: 6, 국수: 5, 빵: 6, 또띠아: 5,
};
/** 상인이 한 번 올 때 가져오는 레시피북의 수 */
export const BOOKS_PER_VISIT = 1;
/** 레시피북 한 권의 값. 그 요리 한 접시 값의 약 3배다. 책 한 권에 요리 하나이고, 한 번만 산다 */
export const BOOKS: Record<string, number> = {
  '볼락 소금구이': 250, '얼게돔 튀김': 300, '매오징어 초회': 500, '붕장어 양념구이': 700, '한치 회': 500, '금눈돔 조림': 1600,
  '닭새우 버터구이': 1750, '산갈치 스테이크': 1350, '동굴새우 볶음밥': 700, '눈먼동굴고기 찜': 1250, '손전등고기 맑은탕': 1150, '진주조개 버터구이': 1100,
  '곰치 직화구이': 1600, '앵무조개 숙회': 2350, '실러캔스 찜': 5900, '오징어 튀김': 400, '홍합 국수': 250, '볼락 매운탕': 400,
  '한치 버터구이': 650, '연어 초밥': 500, '방어 덮밥': 550, '붕장어 초밥': 650, '금눈돔 솥밥': 1550, '연어 크림 파스타': 600,
  '문어 리소토': 1250, '매오징어 파스타': 650, '닭새우 로제 파스타': 1700, '새우 타코': 400, '참돔 세비체': 550, '손전등고기 코코넛 스튜': 1200,
  '닭새우 코코넛 카레': 1650, '가리비 그라탱': 400, '능성어 부야베스': 950, '진주조개 그라탱': 1400, '닭새우 비스크': 1700, '산갈치 초밥': 1200,
  '앵무조개 차우더': 2850, '실러캔스 스테이크': 5750, '심해 등불 만찬': 1950,
};

export const fishPrice = (s: Species): number => Math.round(CATCH[s.id] * RANKS[s.rank].worth);
export const goodsCost = (m: Menu): number => seasoning(m).reduce((sum, name) => sum + GOODS[name], 0);
/** 품이 드는 만큼 붙는 값: 과정 하나, 부재료 하나마다 이만큼씩 더 비싸다 */
const WORK = { step: 0.07, item: 0.04 } as const;
/** 조리 과정과 부재료의 수 */
export const effortOf = (m: Menu, plain = false): { steps: number; items: number } => ({ steps: stepsOf(m, plain).length, items: plain ? 0 : seasoning(m).length });
const made = new Map<string, number>();
/** 요리 한 접시의 값. 재료를 그냥 파는 것보다 늘 이득이고, 과정이 많고 부재료가 많이 들고 급이 높은 해산물을 쓸수록 비싸다. plain은 양념 없이 만든 값 */
export const dishPrice = (m: Menu, plain = false): number => {
  const key = `${m.name}${plain}`, known = made.get(key);
  if (known) return known;
  const fish = m.needs.reduce((sum, { s, n }) => sum + fishPrice(s) * n, 0) / m.makes, top = Math.max(...m.needs.map(({ s }) => s.rank)) as Species['rank'], { steps, items } = effortOf(m, plain);
  const price = 5 * Math.round((1.3 * (fish + (plain ? 0 : goodsCost(m))) + 9) * (1 + WORK.step * steps + WORK.item * items) * RANKS[top].dish / 5);
  made.set(key, price);
  return price;
};

/** 같은 것을 하루에 많이 팔수록 값이 조금씩 내린다. 다음 날이면 돌아온다 */
const FADE = 0.95, FLOOR = 0.5;
/** sold개를 이미 판 뒤 n개를 더 팔 때 받는 돈 */
export const quote = (price: number, sold: number, n = 1): number => {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.max(1, Math.round(price * Math.max(FLOOR, FADE ** (sold + i))));
  return sum;
};
export const coins = (n: number): string => n.toLocaleString('ko-KR');

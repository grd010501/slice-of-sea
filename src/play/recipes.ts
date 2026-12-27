import type { Menu } from './menus';
import { BOOKS } from './economy';
import { CRAFT, type Kind } from './techniques';

/** 주방 선반의 양념과 부재료. 상인에게 사야 생기고 요리할 때마다 하나씩 준다. look은 그릇이나 채소의 모양, fall은 넣을 때 떨어지는 모습 */
export type Look = 'shaker' | 'bottle' | 'jar' | 'tub' | 'jug' | 'can' | 'block' | 'bulb' | 'stalk' | 'pod' | 'round' | 'slab' | 'mushroom' | 'leaf' | 'eggs' | 'noodle' | 'bread' | 'flat';
export type Fall = 'powder' | 'liquid' | 'chunk';
export interface Item { look: Look; color: number; fall: Fall }
const i = (look: Look, color: number, fall: Fall): Item => ({ look, color, fall });
export const PANTRY: Record<string, Item> = {
  소금: i('shaker', 0xffffff, 'powder'), 후추: i('shaker', 0x4a4038, 'powder'), 설탕: i('jar', 0xfffaf0, 'powder'), 고춧가루: i('jar', 0xd23a22, 'powder'), 카레가루: i('jar', 0xd99a22, 'powder'), 강황: i('jar', 0xf0b020, 'powder'),
  밀가루: i('jar', 0xf6eddc, 'powder'), 빵가루: i('jar', 0xe4b870, 'powder'), 참깨: i('jar', 0xe8cf98, 'powder'),
  간장: i('bottle', 0x4a2414, 'liquid'), 식초: i('bottle', 0xf0e2b0, 'liquid'), 식용유: i('bottle', 0xf4c83a, 'liquid'), 올리브유: i('bottle', 0xa8a82e, 'liquid'), 참기름: i('bottle', 0xa85a1c, 'liquid'), 맛술: i('bottle', 0xf2dca0, 'liquid'), 화이트와인: i('bottle', 0xdfe08a, 'liquid'),
  우유: i('jug', 0xffffff, 'liquid'), 생크림: i('jug', 0xfff2d8, 'liquid'), 콩물: i('jug', 0xf3e6bc, 'liquid'), 코코넛밀크: i('can', 0xfafaf4, 'liquid'), 마요네즈: i('bottle', 0xfff0c0, 'liquid'),
  고추장: i('tub', 0xb8261a, 'chunk'), 된장: i('tub', 0xa8743a, 'chunk'), 고추냉이: i('tub', 0x9cc05a, 'chunk'),
  버터: i('block', 0xffdc70, 'chunk'), 치즈: i('slab', 0xffc83c, 'chunk'), 두부: i('block', 0xfdf8ea, 'chunk'),
  마늘: i('bulb', 0xfaf2e2, 'chunk'), 양파: i('bulb', 0xe8b468, 'chunk'), 생강: i('pod', 0xdcb070, 'chunk'), 대파: i('stalk', 0x7ab648, 'chunk'), 고추: i('pod', 0xe03a24, 'chunk'), 무: i('stalk', 0xfafaf0, 'chunk'), 감자: i('round', 0xd8a860, 'chunk'), 토마토: i('round', 0xe8432c, 'chunk'), 레몬: i('round', 0xf8d438, 'chunk'),
  버섯: i('mushroom', 0xb08458, 'chunk'), 허브: i('leaf', 0x5f9a3c, 'chunk'), 채소: i('leaf', 0x8fc455, 'chunk'), 김치: i('tub', 0xdc5030, 'chunk'), 김: i('flat', 0x24342c, 'chunk'),
  달걀: i('eggs', 0xf4d8b8, 'liquid'), 쌀: i('jar', 0xfdfbf4, 'powder'), 파스타면: i('noodle', 0xf2d27a, 'chunk'), 국수: i('noodle', 0xfaf2e0, 'chunk'), 빵: i('bread', 0xd9974c, 'chunk'), 또띠아: i('flat', 0xf0d890, 'chunk'),
};

/** 메뉴마다 들어가는 양념과 부재료 (실제 조리법을 간추린 것) */
const BOOK: Record<string, string> = {
  '정어리 구이': '소금 후추 올리브유 레몬', '정어리 파스타': '파스타면 올리브유 마늘 고추 빵가루', '정어리 토스트': '빵 버터 마늘 토마토 후추',
  '전갱이 튀김': '소금 후추 밀가루 달걀 빵가루 식용유', '전갱이 초밥': '쌀 식초 설탕 소금 생강 간장', '아지후라이 버거': '빵 밀가루 달걀 빵가루 식용유 마요네즈',
  '고등어 소금구이': '소금 식용유 레몬', '고등어 조림': '무 간장 고춧가루 마늘 설탕 대파', '고등어 봉초밥': '쌀 식초 설탕 소금 김',
  '바삭 통튀김': '소금 밀가루 식용유 레몬', '산호초 부야베스': '토마토 양파 마늘 화이트와인 올리브유 강황', '코코넛 생선 카레': '코코넛밀크 카레가루 양파 생강 고추', '바나나잎 구이': '강황 마늘 생강 고추 소금 레몬',
  '허브 버터구이': '버터 허브 마늘 소금 레몬', '열대어 세비체': '레몬 양파 고추 소금 허브', '미니 피시 타코': '또띠아 채소 마요네즈 레몬 소금',
  '송어 회': '고추냉이 간장 무 레몬', '송어 스테이크': '소금 후추 버터 레몬 허브', '훈제 송어 샐러드': '채소 토마토 올리브유 식초 후추',
  '연어 스테이크': '소금 후추 버터 생크림 허브', '연어 덮밥': '쌀 간장 맛술 양파 고추냉이', '훈제 연어 베이글': '빵 치즈 양파 레몬 후추',
  '방어 회': '고추냉이 간장 무', '방어 데리야키': '간장 맛술 설탕 생강 참깨', '방어 머리구이': '소금 맛술 무 레몬',
  '참돔 솥밥': '쌀 간장 맛술 생강 대파', '참돔 카르파초': '올리브유 레몬 소금 후추 허브', '소금 가마구이': '소금 달걀 허브 레몬',
  '통돔 허브구이': '허브 마늘 올리브유 소금 레몬', '붉은퉁돔 찜': '생강 대파 간장 맛술 참기름', '피시 타코': '소금 또띠아 채소 토마토 마요네즈 레몬',
  '돌돔 회': '고추냉이 간장 무', '돌돔 맑은탕': '무 두부 마늘 대파 소금', '농어 버터구이': '소금 후추 밀가루 버터 레몬', '농어 카르파초': '올리브유 레몬 소금 후추',
  '우럭 매운탕': '고추장 고춧가루 무 마늘 두부 대파', '우럭 튀김': '소금 후추 밀가루 식용유 레몬', '우럭 간장찜': '간장 맛술 설탕 생강 대파',
  '피시 앤 칩스': '소금 밀가루 달걀 감자 식용유 식초', '대구탕': '무 두부 마늘 대파 고춧가루 소금', '대구 크림 그라탱': '생크림 우유 버터 양파 치즈 후추',
  '능성어 찜': '생강 대파 고추 간장 참기름', '능성어 스테이크': '소금 후추 버터 화이트와인 허브', '삼치 구이': '소금 식용유 레몬', '삼치 데리야키': '간장 맛술 설탕 생강',
  '마히마히 스테이크': '소금 후추 버터 마늘 레몬', '하와이안 피시 버거': '빵 채소 양파 마요네즈 소금 식용유', '갈치 구이': '소금 밀가루 식용유', '갈치 조림': '무 감자 간장 고춧가루 마늘 대파',
  '장어 덮밥': '쌀 간장 맛술 설탕 생강', '장어 소금구이': '소금 참기름 생강 마늘', '복어 맑은탕': '무 대파 마늘 소금 식초', '복어 튀김': '간장 생강 밀가루 식용유',
  '광어 회': '고추냉이 간장 무', '광어 초밥': '쌀 식초 설탕 소금 고추냉이', '광어 뫼니에르': '소금 후추 밀가루 버터 레몬 허브',
  '꼬치고기 직화구이': '소금 후추 올리브유 마늘 레몬', '코코넛 피시 스튜': '코코넛밀크 토마토 양파 마늘 고추',
  '참치 뱃살 초밥': '쌀 식초 설탕 소금 고추냉이', '참치 타다키': '참깨 간장 식초 생강 대파', '참치 스테이크': '소금 후추 올리브유 간장 참깨',
  '황새치 스테이크': '소금 후추 올리브유 레몬 허브', '황새치 케밥': '양파 토마토 올리브유 마늘 레몬', '청새치 스테이크': '소금 후추 버터 마늘 레몬', '훈제 청새치': '소금 설탕 후추 허브',
  '새우 소금구이': '소금 후추 레몬', '감바스': '올리브유 마늘 고추 소금 허브', '새우튀김': '소금 밀가루 달걀 빵가루 식용유',
  '랍스터 버터구이': '버터 마늘 소금 레몬 허브', '랍스터 롤': '빵 버터 마요네즈 레몬 후추', '랍스터 비스크': '버터 양파 토마토 화이트와인 생크림',
  '꽃게탕': '된장 고춧가루 무 마늘 대파', '간장게장': '간장 마늘 생강 고추 양파 설탕', '꽃게 로제 파스타': '파스타면 올리브유 마늘 토마토 생크림 치즈',
  '대게 찜': '소금 맛술 생강', '대게 그라탱': '버터 밀가루 우유 생크림 치즈', '게살 볶음밥': '쌀 달걀 대파 식용유 간장 후추', '소라게 해물탕': '고춧가루 무 마늘 두부 대파', '갑각류 육수': '버터 양파 토마토 화이트와인 허브',
  '문어 숙회': '무 소금 식초 고추장', '갈리시아식 문어': '감자 소금 올리브유 고춧가루', '타코야키': '밀가루 달걀 대파 생강 식용유 마요네즈',
  '오징어 볶음': '고추장 고춧가루 양파 마늘 설탕 참기름', '오징어순대': '쌀 두부 대파 마늘 참기름', '먹물 리소토': '쌀 버터 양파 화이트와인 치즈',
  '가리비 버터구이': '버터 마늘 소금 후추 허브', '가리비 관자 리소토': '쌀 버터 양파 화이트와인 생크림 치즈', '생굴 플래터': '레몬 식초 양파 후추', '굴 튀김': '밀가루 달걀 빵가루 식용유 레몬', '굴국밥': '쌀 무 마늘 대파 달걀 소금',
  '홍합탕': '마늘 대파 고추 소금', '뮐 프리트': '버터 양파 화이트와인 생크림 감자 식용유', '빠에야': '쌀 강황 토마토 양파 마늘 올리브유',
  '봉골레 파스타': '파스타면 올리브유 마늘 고추 화이트와인', '바지락 칼국수': '국수 감자 마늘 대파 소금', '클램 차우더': '버터 양파 감자 우유 생크림 후추',
  '전복죽': '쌀 참기름 마늘 소금', '전복 버터구이': '버터 마늘 간장 후추', '전복 솥밥': '쌀 버섯 간장 참기름 대파', '소라 숙회': '소금 식초 고추장', '소라 구이': '버터 간장 맛술 마늘', '소라 무침': '고추장 식초 설탕 양파 참깨',
  '성게알 덮밥': '쌀 간장 참기름 고추냉이 김', '성게 크림 파스타': '파스타면 버터 마늘 생크림 치즈', '성게 미역국': '참기름 마늘 간장 소금', '해삼 물회': '고추장 식초 설탕 양파 참깨', '해삼 볶음': '식용유 마늘 생강 버섯 간장 대파',
  '불가사리 꼬치': '소금 후추 고춧가루 식용유', '바다 모둠 튀김': '소금 밀가루 달걀 식용유 레몬', '해마 보양탕': '생강 마늘 대파 맛술 소금', '해마주': '맛술 설탕 생강',
  '미역국': '참기름 마늘 간장 소금', '미역 초무침': '식초 설탕 간장 양파 참깨', '해초 샐러드': '채소 식초 간장 참기름 참깨', '다시마 육수': '무 대파 양파 버섯', '다시마 쌈': '쌀 된장 마늘 고추', '다시마 튀각': '식용유 설탕 참깨',
  '해파리냉채': '식초 설탕 마늘 소금 참깨', '해파리 샐러드': '채소 고추 식초 참기름 참깨', '해파리 콩국수': '국수 콩물 소금 참깨', '해파리 무침': '고추장 식초 설탕 마늘 참깨',
  '가오리찜': '간장 고춧가루 마늘 대파 참기름', '가오리 회무침': '고추장 식초 설탕 무 양파 참깨', '홍어 삼합': '김치 된장 마늘 고춧가루', '만타 스테이크': '소금 후추 버터 레몬 허브', '가오리 날개 튀김': '소금 후추 밀가루 식용유',
  '바다거북 수프': '버터 양파 토마토 허브 후추', '거북 스튜': '양파 감자 토마토 화이트와인 허브', '돌고래 스튜': '버터 양파 감자 토마토 후추', '돌고래 육포': '간장 맛술 설탕 후추',
  '상어 스테이크': '우유 소금 후추 버터 레몬', '상어 꼬치구이': '양파 토마토 간장 마늘 식용유', '귀상어 스테이크': '우유 소금 후추 올리브유 허브', '상어 어묵': '밀가루 달걀 소금 설탕 대파 식용유',
  '범고래 스테이크': '소금 후추 버터 마늘 화이트와인', '바다의 왕 연회 코스': '소금 버터 레몬 허브 간장 고추냉이', '고래상어 찜': '생강 대파 간장 맛술 참기름', '바다 거인 만찬': '소금 버터 레몬 간장 고추냉이 허브',
  '고래 수육': '된장 생강 마늘 대파 소금', '고래 육회': '참기름 간장 설탕 마늘 달걀 참깨',
  // 상인의 레시피북으로 배우는 39가지
  '볼락 소금구이': '소금 식용유 레몬', '얼게돔 튀김': '소금 밀가루 식용유 레몬', '매오징어 초회': '된장 식초 설탕 대파', '붕장어 양념구이': '고추장 간장 마늘 설탕 참깨',
  '한치 회': '고추냉이 간장 생강', '금눈돔 조림': '간장 맛술 설탕 생강 무', '닭새우 버터구이': '버터 마늘 소금 레몬 허브', '산갈치 스테이크': '소금 후추 버터 레몬 허브',
  '동굴새우 볶음밥': '쌀 달걀 대파 식용유 간장', '눈먼동굴고기 찜': '생강 대파 간장 맛술 참기름', '손전등고기 맑은탕': '무 두부 마늘 대파 소금', '진주조개 버터구이': '버터 마늘 간장 후추',
  '곰치 직화구이': '소금 후추 올리브유 마늘 레몬', '앵무조개 숙회': '무 소금 식초 고추장', '실러캔스 찜': '생강 대파 고추 간장 참기름', '오징어 튀김': '소금 밀가루 달걀 식용유',
  '홍합 국수': '국수 마늘 대파 고추 소금', '볼락 매운탕': '고추장 고춧가루 무 마늘 두부 대파', '한치 버터구이': '버터 마늘 간장 후추', '연어 초밥': '쌀 식초 설탕 소금 고추냉이',
  '방어 덮밥': '쌀 간장 맛술 고추냉이 김', '붕장어 초밥': '쌀 식초 설탕 소금 간장', '금눈돔 솥밥': '쌀 간장 맛술 생강 버섯', '연어 크림 파스타': '파스타면 버터 양파 생크림 치즈',
  '문어 리소토': '쌀 버터 양파 토마토 화이트와인 치즈', '매오징어 파스타': '파스타면 올리브유 마늘 고추 화이트와인', '닭새우 로제 파스타': '파스타면 올리브유 마늘 토마토 생크림 치즈', '새우 타코': '또띠아 채소 토마토 마요네즈 레몬',
  '참돔 세비체': '레몬 양파 고추 소금 허브', '손전등고기 코코넛 스튜': '코코넛밀크 토마토 양파 마늘 고추', '닭새우 코코넛 카레': '코코넛밀크 카레가루 양파 생강 고추', '가리비 그라탱': '버터 밀가루 우유 생크림 치즈',
  '능성어 부야베스': '토마토 양파 마늘 화이트와인 올리브유 강황', '진주조개 그라탱': '버터 마늘 생크림 치즈 빵가루 허브', '닭새우 비스크': '버터 양파 토마토 화이트와인 생크림', '산갈치 초밥': '쌀 식초 설탕 소금 고추냉이',
  '앵무조개 차우더': '버터 양파 감자 우유 생크림 후추', '실러캔스 스테이크': '소금 후추 버터 화이트와인 허브', '심해 등불 만찬': '소금 버터 레몬 간장 허브 화이트와인',
};
export const seasoning = (m: Menu): string[] => (BOOK[m.name] ?? '소금 후추').split(' ');

/** 부재료가 없어도 만들 수 있는 요리: 회와 스테이크뿐이다. 나머지는 부재료를 모두 갖춰야 한다 */
const PLAIN = / (회|스테이크)$/;
/** 부재료마다 남은 개수. 한 접시에 하나씩 쓴다 */
export type Stock = Record<string, number>;
export const isBare = (m: Menu): boolean => PLAIN.test(m.name);
/** 드는 부재료를 모두 가지고 있는지 */
export const stocked = (m: Menu, goods: Stock): boolean => seasoning(m).every((name) => goods[name] > 0);
/** 만드는 법을 아는지. 레시피북이 있는 요리는 책을 사야 한다 */
export const isLearned = (m: Menu, books: ReadonlySet<string>): boolean => !(m.name in BOOKS) || books.has(m.name);
/** 해산물만 있으면 만들 수 있는지. 회와 스테이크도 책부터 확인한다 */
export const isOpen = (m: Menu, { goods, books }: { goods: Stock; books: ReadonlySet<string> }): boolean => isLearned(m, books) && (isBare(m) || stocked(m, goods));

export type Vessel = 'board' | 'bowl' | 'pan' | 'pot' | 'grill' | 'steamer' | 'tray' | 'fryer';
/** 조리 과정 하나. 조작과 안내는 techniques.ts의 CRAFT에서 온다. flip은 뒤집어 굽기 */
export interface Step { kind: Kind; tab: string; say: string; on: Vessel; flip?: boolean; items: string[] }

type Draft = Omit<Step, 'items'>;
const SQUIDS = new Set(['octopus', 'squid', 'mitraSquid', 'fireflySquid']);
const GIANT = new Set(['manta', 'stingray', 'turtle', 'dolphin', 'blacktip', 'hammerhead', 'orca', 'whaleShark', 'whale']);
const SMOOTH = new Set(['eel', 'hairtail', 'puffer', 'tuna', 'swordfish', 'marlin', 'wahoo', 'flounder', 'conger', 'oarfish', 'moray']); // 비늘을 긁지 않는 물고기
const OPENED = new Set(['oyster', 'scallop', 'abalone', 'urchin', 'conch', 'pearlOyster', 'nautilus']), CRUST = new Set(['shrimp', 'lobster', 'blueCrab', 'snowCrab', 'hermit', 'spinyLobster', 'caveShrimp']);

/** 메뉴마다 거치는 과정. 재료의 생김새와 요리 이름으로 정한다. all은 드는 양념 */
function outline(m: Menu, all: string[]): Draft[] {
  const { name, style, main } = m, id = main.id, is = (re: RegExp) => re.test(name), has = (...list: string[]) => list.some((x) => all.includes(x));
  const go = (kind: Kind, on: Vessel = 'board', tab = CRAFT[kind].tab, say = CRAFT[kind].say): Draft => ({ kind, tab, say, on });
  const season = (on: Vessel, tab = '양념') => go('season', on, tab), heat = (on: Vessel, tab: string, flip = false): Draft => ({ ...go('heat', on, tab), flip });
  /** 재료에 맞는 손질. how는 마지막에 써는 방법 */
  const prep = (how: 'score' | 'slice' | 'even', bones = false): Draft[] => {
    const cut = go(how, 'board', how === 'score' ? '칼집' : '썰기');
    if (id === 'wakame' || id === 'kelp') return [go('soak', 'bowl', '불리기', '좌우로 흔들어 물에 불려요'), cut];
    if (SQUIDS.has(id)) return [go('knead', 'board', '주무르기', '원이 겹칠 때 눌러 주물러요'), cut];
    if (id === 'cucumber') return [go('scrub'), cut];
    if (/elly/.test(id)) return [go('wash'), go('soak', 'bowl', '헹구기', '좌우로 흔들어 짠맛을 빼요')];
    if (OPENED.has(id)) return [go('wash'), go('shuck', 'board', id === 'conch' ? '살 빼기' : '껍데기')];
    if (id === 'clam' || id === 'mussel') return [go('soak', 'bowl')];
    if (CRUST.has(id) || id === 'seahorse' || id === 'starfish') return [go('scrub')];
    if (how === 'even') return [go('fillet'), ...(bones && !GIANT.has(id) ? [go('bones')] : []), cut];
    if (GIANT.has(id) || SMOOTH.has(id)) return [cut];
    return [go('scale'), cut];
  };
  /** 다 익은 뒤 윤기를 내는 일. 버터는 끼얹고 장은 바른다 */
  const gloss = (on: Vessel): Draft[] => (has('버터') ? [go('baste', on, '버터 끼얹기')] : has('간장', '고추장', '된장', '강황') ? [go('sauce', on, '양념 바르기')] : []);
  const crust = CRUST.has(id), shell = OPENED.has(id) || id === 'clam' || id === 'mussel' || id === 'starfish' || id === 'seahorse' || /elly/.test(id);

  if (is(/게장/)) return [...prep('slice'), season('bowl', '간장물'), go('stir', 'bowl', '섞기'), go('baste', 'bowl', '간장 끼얹기')];
  if (is(/육포/)) return [go('pound'), go('slice'), season('bowl', '재우기'), go('knead', 'bowl', '주무르기'), heat('grill', '말리기'), go('sauce', 'grill', '양념 바르기')];
  if (is(/초회/)) return [go('wash'), heat('pot', '데치기'), season('bowl'), go('stir', 'bowl', '버무리기')];
  if (is(/소라 숙회|앵무조개 숙회/)) return [go('scrub'), heat('pot', '삶기'), go('shuck', 'board', '살 빼기'), season('bowl')];
  if (is(/수육/)) return [go('pound'), go('simmer', 'pot', '푹 삶기'), go('skim', 'pot'), go('even', 'board', '썰기'), season('bowl')];
  if (is(/숙회|갈리시아/)) return [go('knead', 'board', '주무르기', '원이 겹칠 때 눌러 주물러요'), heat('pot', '삶기'), go('even', 'board', '썰기'), season('bowl')];
  if (is(/타다키/)) return [heat('pan', '겉 굽기'), go('torch', 'pan', '토치'), go('even', 'board', '썰기'), season('bowl')];
  if (is(/오징어 볶음|해삼 볶음/)) return [...prep('slice'), season('pan'), go('toss', 'pan'), heat('pan', '센 불')];
  if (is(/육수/)) return [...prep('slice'), season('pot'), go('simmer', 'pot', '우리기'), go('skim', 'pot')];
  if (is(/물회/)) return [...prep('even'), season('bowl'), go('stir', 'bowl', '섞기')];
  switch (style) {
    case 'sushi': return [...prep('even', is(/광어/)), season('bowl', '밥 양념'), go('stir', 'bowl', '밥 섞기'), go('shape', 'board', '쥐기'), ...(is(/뱃살|고등어|붕장어|산갈치/) ? [go('torch', 'board', '토치')] : [])];
    case 'raw':
      if (is(/무침|육회/)) return [...prep('even'), season('bowl'), go('knead', 'bowl', '조물조물', '원이 겹칠 때 눌러 무쳐요')];
      if (is(/냉채|세비체/)) return [...prep('even'), season('bowl'), go('stir', 'bowl', '버무리기')];
      if (is(/카르파초/)) return [...prep('even'), go('pound', 'board', '얇게 펴기', '원이 겹칠 때 눌러 얇게 펴요'), season('bowl')];
      return [...prep('even', true), season('bowl')];
    case 'soup':
      if (is(/감바스/)) return [...prep('slice'), go('shuck', 'board', '껍질 까기'), season('pan'), go('simmer', 'pan', '기름 온도'), heat('pan', '끓이기')];
      if (is(/조림/)) return [...prep('slice'), season('pot'), go('simmer', 'pot'), go('baste', 'pot', '국물 끼얹기'), heat('pot', '졸이기')];
      if (is(/매운|해물|꽃게|부야베스/)) return [...prep('slice'), season('pot'), go('stir', 'pot', '양념 풀기'), go('skim', 'pot'), heat('pot', '끓이기')];
      if (is(/카레|스튜|비스크|수프|차우더|프리트/)) return [...prep('slice'), season('pot'), go('stir', 'pot'), go('simmer', 'pot', '뭉근히'), heat('pot', '끓이기')];
      if (is(/미역국/)) return [...prep('slice'), season('pot'), go('stir', 'pot', '볶기'), go('simmer', 'pot'), heat('pot', '끓이기')];
      return [...prep('slice'), season('pot'), go('simmer', 'pot'), go('skim', 'pot'), heat('pot', '끓이기')];
    case 'rice':
      if (is(/솥밥|덮밥/)) return [...prep('slice'), season('pot'), go('simmer', 'pot', '밥 짓기'), heat('pot', '뜸 들이기'), ...(is(/장어|연어/) ? [go('torch', 'pot', '토치')] : [])];
      if (is(/볶음밥/)) return [...prep('slice'), go('shuck', 'board', '살 바르기'), season('pan'), go('toss', 'pan'), heat('pan', '센 불')];
      if (is(/빠에야/)) return [...prep('slice'), season('pan'), go('stir', 'pan'), go('simmer', 'pan', '밥 익히기'), heat('pan', '누룽지')];
      return [...prep('slice'), season('pan'), go('stir', 'pan'), go('simmer', 'pan', '뭉근히'), heat('pan', '익히기')];
    case 'pasta':
      if (is(/국수/)) return [...prep('slice'), season('pot'), is(/칼/) ? go('skim', 'pot') : go('simmer', 'pot', '물 끓이기'), heat('pot', '면 삶기')];
      return [...prep('slice'), season('pan'), is(/로제|크림/) ? go('stir', 'pan', '소스 섞기') : go('toss', 'pan'), heat('pan', '익히기')];
    case 'bun':
      if (is(/훈제/)) return [...prep('even'), season('board'), go('shape', 'board', '쌓기')];
      return [...(crust ? [go('scrub'), go('shuck', 'board', '살 바르기')] : [go('scale')]), season('pan'), is(/타코|롤/) ? go('toss', 'pan') : heat('pan', '굽기'), is(/타코|롤/) ? heat('pan', '굽기') : go('turn', 'pan'), go('shape', 'board', '쌓기')];
    case 'salad': return [...prep(is(/훈제/) ? 'even' : 'slice'), season('bowl'), is(/쌈/) ? go('knead', 'bowl', '조물조물', '원이 겹칠 때 눌러 무쳐요') : go('stir', 'bowl', '버무리기')];
    case 'skewer': return [...prep('slice'), season('bowl'), ...(id === 'starfish' ? [] : [go('knead', 'bowl', '재우기', '원이 겹칠 때 눌러 양념을 배게 해요')]), go('shape', 'board', '꿰기'), heat('grill', '굽기'), go('turn', 'grill', '돌려 굽기')];
    case 'fried': return [...prep('score').slice(0, id === 'cod' || id === 'puffer' ? 1 : 2), season('bowl', '튀김옷'), go('dredge', 'bowl'), heat('fryer', '튀기기'), go('drain', 'fryer')];
    case 'gratin': return [...prep('slice'), ...(crust ? [go('shuck', 'board', '살 바르기')] : []), season('tray'), heat('tray', '굽기'), go('torch', 'tray', '겉 그을리기')];
    case 'steak':
      if (is(/훈제/)) return [...prep('even'), season('bowl', '절이기'), go('simmer', 'grill', '연기 피우기'), heat('grill', '훈연')];
      return [GIANT.has(id) ? go('pound') : go('fillet'), season('pan'), heat('pan', '앞면'), heat('pan', '뒷면', true), ...gloss('pan')];
    case 'balls': return [...(is(/어묵/) ? [go('pound', 'board', '살 다지기')] : [go('knead', 'board', '주무르기', '원이 겹칠 때 눌러 주물러요')]), season('bowl', '반죽'), go(is(/어묵/) ? 'knead' : 'stir', 'bowl', is(/어묵/) ? '치대기' : '섞기'), go('shape', 'board', '빚기'), heat('pan', '굽기'), go('turn', 'pan', '굴리기')];
    case 'bottle': return [go('scrub'), season('bowl'), go('stir', 'bowl', '섞기'), go('fill', 'bowl')]; // 해마가 든 술병에 술을 담는다(사용자 요구)
    case 'feast': return [go('even', 'board', '썰기'), season('pan'), heat('pan', '굽기'), go('baste', 'pan', '버터 끼얹기'), go('shape', 'board', '차리기')];
    default:
      if (is(/찜/)) return [...prep('score'), season('steamer'), go('simmer', 'steamer', '김 올리기'), heat('steamer', '찌기'), ...(has('참기름') ? [go('baste', 'steamer', '기름 끼얹기')] : [])];
      if (crust) return [...prep('score'), season('grill'), heat('grill', '굽기'), go('turn', 'grill'), ...gloss('grill')];
      if (shell) return [...prep('score'), season('grill'), heat('grill', '굽기'), ...gloss('grill')];
      return [...prep('score'), season('pan'), heat('pan', '앞면'), heat('pan', '뒷면', true), ...(is(/직화|가마/) ? [go('torch', 'pan', '직화')] : gloss('pan'))];
  }
}

/** 마지막에 뿌리거나 곁들이는 것 */
const TOPPING = new Set(['레몬', '허브', '참깨', '김', '고추냉이', '대파']);
/** 양념이 있어야 할 수 있는 과정 */
const WET = new Set<Kind>(['season', 'sauce', 'baste', 'squeeze', 'dredge']);
/** 메뉴의 과정에 양념을 나누어 담는다. 튀김 기름은 튀김 솥에, 고명은 다 익은 뒤에. plain이면 양념하는 과정이 없다 */
export function stepsOf(m: Menu, plain = false): Step[] {
  const all = plain ? [] : seasoning(m), steps: Step[] = outline(m, all).filter((s) => !plain || !WET.has(s.kind)).map((s) => ({ ...s, items: [] }));
  if (plain) return steps;
  const first = steps.find((s) => s.kind === 'season')!, last = steps[steps.length - 1];
  const oil: string[] = steps.findIndex((s) => s.on === 'fryer') >= 0 ? all.filter((x) => x === '식용유') : [];
  const rest = all.filter((x) => !oil.includes(x)), late = last.on !== 'board' && last.on !== 'bowl' && steps.some((s) => s.kind === 'heat' || s.kind === 'simmer') ? rest.filter((x) => TOPPING.has(x)) : [];
  const top = rest.length - late.length >= 1 ? late : [];
  first.items = rest.filter((x) => !top.includes(x));
  if (m.style === 'bun' && first.on === 'pan') { // 굽는 데 쓰는 것과 끼워 넣는 것
    const [fry, fill] = [first.items.filter((x) => /소금|후추|기름|식용유|올리브유|버터|마늘|밀가루|달걀|빵가루/.test(x)), first.items.filter((x) => !/소금|후추|기름|식용유|올리브유|버터|마늘|밀가루|달걀|빵가루/.test(x))];
    first.items = fry;
    steps.splice(steps.length - 1, 0, { kind: 'season', tab: '속 재료', say: '끼워 넣을 것을 하나씩 올려요', on: 'board', items: fill });
  }
  if (oil.length) steps.splice(steps.findIndex((s) => s.on === 'fryer'), 0, { kind: 'season', tab: '기름', say: '튀김 솥에 기름을 부어요', on: 'fryer', items: oil });
  if (top.length) steps.push({ kind: 'season', tab: '마무리', say: '마지막으로 올려요', on: last.on, items: top });
  if (all.includes('레몬') && !/pot|fryer|steamer/.test(last.on) && steps.length < 8) steps.push({ kind: 'squeeze', tab: CRAFT.squeeze.tab, say: CRAFT.squeeze.say, on: last.on, items: [] });
  return steps;
}

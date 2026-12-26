import type { Menu } from './menus';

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
};
export const seasoning = (m: Menu): string[] => (BOOK[m.name] ?? '소금 후추').split(' ');

/** 양념과 부재료 없이 해산물만으로 만들 수 있는 요리. 부재료가 없어도 만든다 */
const PLAIN = new Set('정어리 구이,송어 회,송어 스테이크,연어 스테이크,방어 회,방어 머리구이,붉은퉁돔 찜,돌돔 회,돌돔 맑은탕,능성어 찜,능성어 스테이크,삼치 구이,마히마히 스테이크,갈치 구이,복어 맑은탕,광어 회,꼬치고기 직화구이,참치 스테이크,황새치 스테이크,청새치 스테이크,대게 찜,갑각류 육수,문어 숙회,생굴 플래터,홍합탕,소라 숙회,소라 구이,성게 미역국,미역국,다시마 육수,불가사리 꼬치,만타 스테이크,상어 스테이크,귀상어 스테이크,범고래 스테이크,고래상어 찜,고래 수육'.split(','));
/** 부재료마다 남은 개수. 한 접시에 하나씩 쓴다 */
export type Stock = Record<string, number>;
export const isBare = (m: Menu): boolean => PLAIN.has(m.name);
/** 드는 부재료를 모두 가지고 있는지 */
export const stocked = (m: Menu, goods: Stock): boolean => seasoning(m).every((name) => goods[name] > 0);
/** 해산물만 있으면 만들 수 있는지 */
export const isOpen = (m: Menu, goods: Stock): boolean => isBare(m) || stocked(m, goods);

export type Vessel = 'board' | 'bowl' | 'pan' | 'pot' | 'grill' | 'steamer' | 'tray' | 'fryer';
/**
 * 조리 과정 하나. wash 씻기, score 칼집, slice 토막 내기, even 두께 맞춰 썰기, season 양념, heat 불 조절, stir 젓기, shape 빚거나 쌓기.
 * tab은 위쪽 순서에 쓰는 짧은 이름, say는 안내
 */
/** tools는 아랫장에서 도구를 꺼내는 첫 과정 */
export interface Step { kind: 'tools' | 'wash' | 'score' | 'slice' | 'even' | 'season' | 'heat' | 'stir' | 'shape'; tab: string; say: string; on: Vessel; flip?: boolean; items: string[] }

type Draft = Omit<Step, 'items'>;
function outline(m: Menu): Draft[] {
  const { name, style, main } = m, is = (re: RegExp) => re.test(name);
  const weed = main.id === 'wakame' || main.id === 'kelp', soft = weed || ['octopus', 'squid', 'cucumber'].includes(main.id);
  const shellfish = !soft && !['flounder', 'stingray'].includes(main.id) && ['bed', 'crawl', 'drift'].includes(main.habit);
  const wash: Draft = { kind: 'wash', tab: '손질', say: '눌러서 깨끗이 씻어요', on: 'board' };
  const cut = (kind: 'score' | 'slice' | 'even'): Draft => (shellfish ? wash : { kind, on: 'board', tab: kind === 'score' ? '칼집' : '손질', say: kind === 'score' ? '눌러서 칼집을 내요' : kind === 'slice' ? '눌러서 토막 내요' : '노란 자리에 올 때 눌러 고르게 썰어요' });
  const season = (on: Vessel, tab = '양념'): Draft => ({ kind: 'season', tab, say: '레시피대로 넣어요', on });
  const heat = (on: Vessel, tab: string, flip = false): Draft => ({ kind: 'heat', tab, say: '노란 자리에 올 때 눌러요', on, flip });
  const stir = (on: Vessel, tab = '젓기'): Draft => ({ kind: 'stir', tab, say: '동그랗게 돌려 주세요', on });
  const shape = (tab: string, on: Vessel = 'board'): Draft => ({ kind: 'shape', tab, say: '눌러서 하나씩 만들어요', on });

  if (is(/게장/)) return [wash, season('bowl', '간장물'), stir('bowl', '끼얹기')];
  if (is(/육포/)) return [cut('slice'), season('bowl', '재우기'), heat('grill', '말리기')];
  if (is(/숙회|수육|갈리시아/)) return [heat('pot', '삶기'), cut('even'), season('bowl')];
  if (is(/타다키/)) return [heat('pan', '겉 굽기'), cut('even'), season('bowl')];
  if (is(/오징어 볶음|해삼 볶음/)) return [cut('slice'), season('pan'), stir('pan', '볶기'), heat('pan', '센 불')];
  if (is(/육수/)) return [cut('slice'), season('pot'), heat('pot', '우리기')];
  if (is(/물회/)) return [cut('even'), season('bowl'), stir('bowl', '섞기')];
  switch (style) {
    case 'sushi': return [cut('even'), season('bowl', '밥 양념'), stir('bowl', '밥 섞기'), shape('쥐기')];
    case 'raw': return is(/무침|냉채|세비체|육회/) ? [cut('even'), season('bowl'), stir('bowl', '무치기')] : [cut('even'), season('bowl')];
    case 'soup': return is(/감바스/) ? [wash, season('pan'), heat('pan', '끓이기')] : [cut('slice'), season('pot'), stir('pot'), heat('pot', is(/조림/) ? '졸이기' : '끓이기')];
    case 'rice': return is(/덮밥|솥밥/) ? [cut('slice'), season('pot'), heat('pot', '밥 짓기')] : [cut('slice'), season('pan'), stir('pan', is(/볶음밥/) ? '볶기' : '젓기'), heat('pan', '익히기')];
    case 'pasta': return is(/국수/) ? [cut('slice'), season('pot'), heat('pot', '면 삶기')] : [cut('slice'), season('pan'), stir('pan', '볶기'), heat('pan', '익히기')];
    case 'bun': return is(/훈제/) ? [cut('even'), season('board'), shape('쌓기')] : [season('pan'), heat('pan', '굽기'), shape('쌓기')];
    case 'salad': return [cut('slice'), season('bowl'), stir('bowl', '버무리기')];
    case 'skewer': return [cut('slice'), season('bowl'), shape('꿰기'), heat('grill', '굽기', true)];
    case 'fried': return [cut('score'), season('bowl', '튀김옷'), heat('fryer', '튀기기')];
    case 'gratin': return [cut('slice'), season('tray'), heat('tray', '굽기')];
    case 'steak': return is(/훈제/) ? [cut('even'), season('bowl', '절이기'), heat('grill', '훈연')] : [season('pan'), heat('pan', '앞면'), heat('pan', '뒷면', true)];
    case 'balls': return [season('bowl', '반죽'), stir('bowl', '섞기'), shape('빚기'), heat('pan', '굽기')];
    case 'bottle': return [wash, season('bowl', '담그기'), stir('bowl', '섞기')];
    case 'feast': return [cut('even'), season('pan'), heat('pan', '굽기'), shape('차리기')];
    default: return is(/찜/) ? [cut('score'), season('steamer'), heat('steamer', '찌기')] : [cut('score'), season(shellfish ? 'grill' : 'pan'), heat(shellfish ? 'grill' : 'pan', shellfish ? '굽기' : '앞면'), ...(shellfish ? [] : [heat('pan', '뒷면', true)])];
  }
}

/** 마지막에 뿌리거나 곁들이는 것 */
const TOPPING = new Set(['레몬', '허브', '참깨', '김', '고추냉이', '대파']);
/** 메뉴의 과정에 양념을 나누어 담는다. 튀김 기름은 튀김 솥에, 고명은 다 익은 뒤에. plain이면 양념하는 과정이 없다 */
export function stepsOf(m: Menu, plain = false): Step[] {
  if (plain) {
    const bare = outline(m).filter((s) => s.kind !== 'season').map((s): Step => ({ ...s, items: [] }));
    return bare.length === 1 && bare[0].kind !== 'wash' ? [{ kind: 'wash', tab: '씻기', say: '눌러서 깨끗이 씻어요', on: 'board', items: [] }, ...bare] : bare;
  }
  const steps: Step[] = outline(m).map((s) => ({ ...s, items: [] })), all = seasoning(m), first = steps.find((s) => s.kind === 'season')!, last = steps[steps.length - 1];
  const oil: string[] = steps.findIndex((s) => s.on === 'fryer') >= 0 ? all.filter((x) => x === '식용유') : [];
  const rest = all.filter((x) => !oil.includes(x)), late = last.kind === 'heat' ? rest.filter((x) => TOPPING.has(x)) : [];
  const top = rest.length - late.length >= 1 ? late : [];
  first.items = rest.filter((x) => !top.includes(x));
  if (m.style === 'bun' && first.on === 'pan') { // 굽는 데 쓰는 것과 끼워 넣는 것
    const [fry, fill] = [first.items.filter((x) => /소금|후추|기름|식용유|올리브유|버터|마늘|밀가루|달걀|빵가루/.test(x)), first.items.filter((x) => !/소금|후추|기름|식용유|올리브유|버터|마늘|밀가루|달걀|빵가루/.test(x))];
    first.items = fry;
    steps.splice(steps.length - 1, 0, { kind: 'season', tab: '속 재료', say: '끼워 넣을 것을 꺼내요', on: 'board', items: fill });
  }
  if (oil.length) steps.splice(steps.findIndex((s) => s.on === 'fryer'), 0, { kind: 'season', tab: '기름', say: '튀김 솥에 기름을 부어요', on: 'fryer', items: oil });
  if (top.length) steps.push({ kind: 'season', tab: '마무리', say: '마지막으로 올려요', on: last.on, items: top });
  return steps;
}

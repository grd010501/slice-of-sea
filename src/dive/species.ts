import { scanOf, seaScan } from '../core/seafood';
import type * as THREE from 'three';
import * as A from './animals';
import { turtle } from './turtle';
import type { Zone } from './land';
import { type FishName, giants, makeFish } from './fishes';

/**
 * school 무리, swim 혼자 헤엄, drift 떠다님, giant 큰 동물, crawl 바닥을 기어 다님 → 작살로 잡는다.
 * bed 바닥에 붙어 있음 → 손으로 줍는다.
 */
export type Habit = 'school' | 'swim' | 'drift' | 'giant' | 'crawl' | 'bed';
/** fight 맞으면 덤빈다, hunt 가까이 가면 먼저 덤빈다 */
export type Temper = 'calm' | 'fight' | 'hunt';

/** 해산물의 급. chance는 바다에 나타날 확률, worth는 잡은 값에, dish는 요리 값에 곱한다 */
export type Rank = 1 | 2 | 3 | 4;
export const RANKS: Record<Rank, { name: string; chance: number; /** 해저동굴 안에서 나타날 확률. 동굴이 드무니 안에서는 넉넉하다 */ cave: number; worth: number; dish: number; color: [string, string] }> = {
  1: { name: '일반', chance: 1, cave: 1, worth: 1, dish: 1, color: ['#8a7a66', '#b9b3a8'] },
  2: { name: '고급', chance: 0.5, cave: 0.8, worth: 1.15, dish: 1.08, color: ['#2f7fb5', '#7fbdf0'] },
  3: { name: '희귀', chance: 0.2, cave: 0.5, worth: 1.45, dish: 1.2, color: ['#7b52b8', '#c3a2f2'] },
  4: { name: '전설', chance: 0.06, cave: 0.25, worth: 1.9, dish: 1.5, color: ['#b87410', '#ffcf5e'] },
};
/** 여기에 없는 것은 모두 일반이다 */
const RANKED: [Rank, string][] = [
  [2, 'trout salmon yellowtail seabream snapper seabass cod hairtail eel puffer squid snowCrab abalone seahorse stingray fireflySquid conger mitraSquid blindFish flashlight pearlOyster'],
  [3, 'rockbream grouper wahoo mahi barracuda lobster octopus bigJelly turtle dolphin tuna manta blacktip alfonsino spinyLobster moray nautilus'],
  [4, 'swordfish marlin hammerhead orca whaleShark whale oarfish coelacanth'],
];
const rankOf = (id: string): Rank => RANKED.find(([, ids]) => ids.split(' ').includes(id))?.[0] ?? 1;

export interface Species {
  id: string;
  name: string;
  size: number;
  habit: Habit;
  zones: Zone[];
  groups: number; // 무리(또는 마리) 수
  each: number; // 한 무리의 마릿수
  level: 1 | 2 | 3 | 4 | 5; // 난이도
  rank: Rank; // 급. 높을수록 드물고 비싸다
  hp: number; // 작살을 맞아야 하는 횟수
  speed: number;
  dodge: number; // 작살을 피할 확률
  temper: Temper;
  height: number; // 바닥에서 헤엄치는 높이
  clear?: boolean; // 비치는 몸
  strokes?: boolean; // 바다거북: 지느러미를 젓고 미끄러지기를 되풀이한다(turtle.ts의 재질과 움직임)
  when?: 'night'; // 밤에만 나온다
  glow?: boolean; // 밤이면 푸르게 빛난다
  lamp?: 'blink' | 'pearl'; // 스스로 빛나는 부분이 깜빡이거나 숨 쉬듯 밝아진다
  menus: string[]; // 비어 있으면 팔 수만 있다
  make: () => THREE.BufferGeometry[];
}

type Extra = Partial<Pick<Species, 'hp' | 'speed' | 'dodge' | 'temper' | 'height' | 'clear' | 'strokes' | 'when' | 'glow' | 'lamp'>>;
/** 난이도마다 [작살을 맞아야 하는 횟수, 피할 확률]. 처음 하는 사람에게 쉽지 않아야 한다(사용자 요구) */
const LEVEL = { 1: [2, 0], 2: [4, 0.05], 3: [6, 0.12], 4: [8, 0.14], 5: [12, 0.16] } as const;
const add = (id: string, name: string, make: Species['make'], habit: Habit, size: number, [groups, each]: [number, number], zones: Zone[], level: Species['level'], menus: string, extra: Extra = {}): Species => ({
  // 넓은 바다에 드문드문: 자리는 두 배로 넓지만 마릿수는 조금만 늘린다
  id, name, make, habit, size, groups: habit === 'giant' ? groups : Math.round(groups * (each > 1 ? 1.35 : 1.2)), each: each > 4 ? Math.round(each * 0.85) : each, zones, level, rank: rankOf(id), menus: menus ? menus.split(', ') : [],
  hp: LEVEL[level][0], dodge: LEVEL[level][1], speed: { school: 0.9, swim: 0.75, drift: 0.14, giant: 1.1, crawl: 0.16, bed: 0 }[habit], temper: 'calm', height: habit === 'giant' ? 4.5 : 1.8, ...extra,
});
const fish = (id: FishName) => () => [makeFish(id)];
const RED = { shell: 0xd8502a, leg: 0xe8733e, belly: 0xffe0c0 };

export const SPECIES: Species[] = [
  // ── 무리 지어 다니는 물고기
  add('sardine', '정어리', fish('sardine'), 'school', 0.48, [4, 24], ['reef', 'sand', 'kelp', 'deep'], 1, '정어리 구이, 정어리 파스타, 정어리 토스트', { speed: 1.1 }),
  add('jack', '전갱이', fish('jack'), 'school', 0.68, [3, 14], ['reef', 'kelp', 'sand'], 1, '전갱이 튀김, 전갱이 초밥, 아지후라이 버거'),
  add('mackerel', '고등어', fish('mackerel'), 'school', 0.85, [3, 14], ['sand', 'deep', 'kelp'], 1, '고등어 소금구이, 고등어 조림, 고등어 봉초밥', { speed: 1.15 }),
  add('clown', '흰동가리', fish('clown'), 'school', 0.42, [4, 8], ['reef', 'garden', 'reef', 'garden'], 1, '바삭 통튀김, 산호초 부야베스', { height: 0.9, speed: 0.6 }),
  add('yellowTang', '옐로탱', fish('yellowTang'), 'school', 0.6, [3, 10], ['reef', 'garden', 'reef'], 1, '코코넛 생선 카레, 바나나잎 구이', { height: 1.3 }),
  add('blueTang', '블루탱', fish('blueTang'), 'school', 0.62, [3, 10], ['garden', 'reef', 'garden'], 1, '허브 버터구이, 열대어 세비체', { height: 1.5 }),
  add('butterfly', '나비고기', fish('butterfly'), 'school', 0.52, [3, 8], ['garden', 'reef', 'garden'], 1, '미니 피시 타코, 산호초 부야베스', { height: 1.1, speed: 0.65 }),
  add('trout', '송어', fish('trout'), 'school', 0.95, [2, 9], ['kelp', 'sand'], 2, '송어 회, 송어 스테이크, 훈제 송어 샐러드'),
  add('salmon', '연어', fish('salmon'), 'school', 1.15, [2, 9], ['deep', 'kelp'], 2, '연어 스테이크, 연어 덮밥, 훈제 연어 베이글, 연어 초밥, 연어 크림 파스타'),
  add('yellowtail', '방어', fish('yellowtail'), 'school', 1.35, [2, 8], ['deep', 'sand'], 2, '방어 회, 방어 데리야키, 방어 머리구이, 방어 덮밥', { speed: 1.2 }),
  // ── 혼자 다니는 물고기
  add('seabream', '참돔', fish('seabream'), 'swim', 1.1, [7, 1], ['reef', 'garden', 'sand'], 2, '참돔 솥밥, 참돔 카르파초, 소금 가마구이, 참돔 세비체'),
  add('snapper', '붉은퉁돔', fish('snapper'), 'swim', 1.05, [8, 1], ['reef', 'garden'], 2, '통돔 허브구이, 붉은퉁돔 찜, 피시 타코'),
  add('rockbream', '돌돔', fish('rockbream'), 'swim', 0.95, [6, 1], ['reef', 'kelp'], 3, '돌돔 회, 돌돔 맑은탕'),
  add('seabass', '농어', fish('seabass'), 'swim', 1.2, [7, 1], ['kelp', 'sand'], 2, '농어 버터구이, 농어 카르파초'),
  add('rockfish', '우럭', fish('rockfish'), 'swim', 0.85, [8, 1], ['reef', 'deep', 'kelp'], 1, '우럭 매운탕, 우럭 튀김, 우럭 간장찜', { height: 0.6, speed: 0.4 }),
  add('cod', '대구', fish('cod'), 'swim', 1.25, [7, 1], ['deep', 'sand'], 2, '피시 앤 칩스, 대구탕, 대구 크림 그라탱', { height: 1 }),
  add('grouper', '능성어', fish('grouper'), 'swim', 1.6, [4, 1], ['reef', 'deep', 'garden'], 3, '능성어 찜, 능성어 스테이크, 능성어 부야베스', { height: 0.9, speed: 0.45 }),
  add('wahoo', '삼치', fish('wahoo'), 'swim', 1.5, [6, 1], ['sand', 'deep'], 3, '삼치 구이, 삼치 데리야키', { speed: 1.5, height: 2.4 }),
  add('mahi', '만새기', fish('mahi'), 'swim', 1.6, [5, 1], ['sand', 'deep', 'reef'], 3, '마히마히 스테이크, 하와이안 피시 버거', { speed: 1.4, height: 2.6 }),
  add('hairtail', '갈치', fish('hairtail'), 'swim', 1.7, [7, 1], ['deep', 'kelp'], 2, '갈치 구이, 갈치 조림', { height: 2 }),
  add('eel', '장어', fish('eel'), 'swim', 1.35, [6, 1], ['reef', 'kelp', 'garden'], 2, '장어 덮밥, 장어 소금구이', { height: 0.35, speed: 0.5 }),
  add('puffer', '복어', fish('puffer'), 'swim', 0.75, [6, 1], ['reef', 'garden', 'sand'], 2, '복어 맑은탕, 복어 튀김', { height: 1, speed: 0.4 }),
  add('flounder', '광어', fish('flounder'), 'crawl', 0.95, [8, 1], ['sand', 'deep'], 1, '광어 회, 광어 초밥, 광어 뫼니에르'),
  add('barracuda', '꼬치고기', fish('barracuda'), 'swim', 1.7, [5, 1], ['deep', 'sand', 'reef'], 3, '꼬치고기 직화구이, 코코넛 피시 스튜', { temper: 'fight', speed: 1.3, height: 2.6 }),
  add('tuna', '참치', fish('tuna'), 'swim', 2.4, [5, 1], ['deep', 'sand'], 4, '참치 뱃살 초밥, 참치 타다키, 참치 스테이크', { speed: 2, height: 3 }),
  add('swordfish', '황새치', fish('swordfish'), 'swim', 2.7, [3, 1], ['deep'], 4, '황새치 스테이크, 황새치 케밥', { temper: 'fight', speed: 1.6, height: 3 }),
  add('marlin', '청새치', fish('marlin'), 'swim', 2.9, [3, 1], ['deep', 'sand'], 4, '청새치 스테이크, 훈제 청새치', { temper: 'fight', speed: 1.8, height: 3.2 }),
  // ── 갑각류와 연체동물
  add('shrimp', '흰다리새우', () => [A.shrimp()], 'crawl', 0.5, [18, 1], ['reef', 'kelp', 'garden', 'sand'], 1, '새우 소금구이, 감바스, 새우튀김, 새우 타코'),
  add('lobster', '바닷가재', () => [A.lobster()], 'crawl', 0.9, [7, 1], ['reef', 'deep'], 3, '랍스터 버터구이, 랍스터 롤, 랍스터 비스크', { temper: 'fight' }),
  add('blueCrab', '꽃게', () => [A.crab({ shell: 0x4f7a9c, leg: 0x6f9ad0, belly: 0xf0f0e4, reach: 0.95, claw: 1, spots: true }), A.crab({ shell: 0x8a3fa0, leg: 0xa860b8, belly: 0xf0d8f0, reach: 0.95, claw: 1.1 })], 'crawl', 0.62, [12, 1], ['sand', 'kelp'], 1, '꽃게탕, 간장게장, 꽃게 로제 파스타'),
  add('snowCrab', '대게', () => [A.crab({ ...RED, reach: 1.45, claw: 0.75 })], 'crawl', 0.85, [7, 1], ['deep'], 2, '대게 찜, 대게 그라탱, 게살 볶음밥'),
  add('hermit', '소라게', () => [A.hermit()], 'crawl', 0.55, [9, 1], ['sand', 'reef'], 1, '소라게 해물탕, 갑각류 육수'),
  add('octopus', '문어', () => [A.octopus(0xd85a8a, 0xffc8d8), A.octopus(0x2f8aa8, 0xa8e4ec)], 'crawl', 0.95, [7, 1], ['reef', 'garden', 'deep'], 3, '문어 숙회, 갈리시아식 문어, 타코야키, 문어 리소토', { dodge: 0.2 }),
  add('squid', '오징어', () => [A.squid()], 'school', 0.85, [3, 6], ['deep', 'sand', 'kelp'], 2, '오징어 볶음, 오징어순대, 먹물 리소토, 오징어 튀김', { height: 2.2 }),
  // ── 손으로 줍는 조개와 바닥 생물
  add('scallop', '가리비', () => [A.bivalve('scallop')], 'bed', 0.62, [16, 1], ['sand', 'reef'], 1, '가리비 버터구이, 가리비 관자 리소토, 가리비 그라탱'),
  add('oyster', '굴', () => [A.bivalve('oyster')], 'bed', 0.6, [14, 1], ['reef', 'garden'], 1, '생굴 플래터, 굴 튀김, 굴국밥'),
  add('mussel', '홍합', () => [A.bivalve('mussel')], 'bed', 0.52, [16, 1], ['reef', 'deep', 'kelp'], 1, '홍합탕, 뮐 프리트, 빠에야, 홍합 국수'),
  add('clam', '바지락', () => [A.bivalve('clam')], 'bed', 0.48, [18, 1], ['sand'], 1, '봉골레 파스타, 바지락 칼국수, 클램 차우더'),
  add('abalone', '전복', () => [A.abalone()], 'bed', 0.58, [10, 1], ['kelp', 'reef'], 1, '전복죽, 전복 버터구이, 전복 솥밥'),
  add('conch', '소라', () => [A.conch()], 'bed', 0.62, [12, 1], ['sand', 'garden'], 1, '소라 숙회, 소라 구이, 소라 무침'),
  add('urchin', '성게', () => [A.urchin()], 'bed', 0.62, [16, 1], ['reef', 'kelp', 'garden'], 1, '성게알 덮밥, 성게 크림 파스타, 성게 미역국'),
  add('cucumber', '해삼', () => [A.cucumber()], 'bed', 0.75, [11, 1], ['sand', 'deep'], 1, '해삼 물회, 해삼 볶음'),
  add('starfish', '불가사리', () => [A.starfish(0x3f7fd0, 0xb8a0e8), A.starfish(0xe8683a, 0xffc070)], 'bed', 0.68, [14, 1], ['reef', 'sand', 'garden'], 1, '불가사리 꼬치, 바다 모둠 튀김'),
  add('seahorse', '해마', () => [A.seahorse(0xe88a2e, 0xffd080), A.seahorse(0x2f9a70, 0xc8f080), A.seahorse(0xe05a88, 0xffe0a0)], 'drift', 0.7, [10, 1], ['kelp', 'garden'], 1, '해마 보양탕, 해마주', { height: 0.5 }),
  add('wakame', '미역', () => [A.weed('wakame')], 'bed', 1.0, [16, 1], ['kelp', 'reef'], 1, '미역국, 미역 초무침, 해초 샐러드'),
  add('kelp', '다시마', () => [A.weed('kelp')], 'bed', 1.05, [12, 1], ['kelp', 'deep'], 1, '다시마 육수, 다시마 쌈, 다시마 튀각'),
  // ── 떠다니거나 나는 듯 헤엄치는 생물
  add('jellyfish', '해파리', () => [A.jellyfish(0x6a8ae0, 0xd8508a, 0x8ab8f0, false)], 'drift', 1.1, [9, 1], ['deep', 'garden', 'sand'], 1, '해파리냉채, 해파리 샐러드', { height: 3, clear: true, temper: 'fight', hp: 3 }),
  add('bigJelly', '보라해파리', () => [A.jellyfish(0xa03a90, 0x6a2a9a, 0x9a6ad8, true)], 'drift', 2.0, [4, 1], ['deep'], 3, '해파리 콩국수, 해파리 무침', { height: 3.4, clear: true, temper: 'fight' }),
  add('stingray', '가오리', () => [A.ray({ span: 0.42, nose: 0.36, back: 0x9a7a52, spot: 0xd8b880, belly: 0xf8f0e0, tail: 0.65 })], 'swim', 1.6, [6, 1], ['sand', 'deep'], 3, '가오리찜, 가오리 회무침, 홍어 삼합', { temper: 'fight', height: 0.5, speed: 0.7 }),
  add('manta', '만타가오리', () => [A.ray({ span: 0.72, nose: 0.3, back: 0x1c2c48, spot: 0x4f7090, belly: 0xf4f8fa, horns: true, tail: 0.5 })], 'giant', 3.4, [2, 1], ['sand', 'garden'], 4, '만타 스테이크, 가오리 날개 튀김', { speed: 0.9, height: 3.6 }),
  add('turtle', '바다거북', () => [turtle(0x7a4a2a, 0x3d2c20), turtle(0x5c5630, 0x2e2e22)], 'giant', 1.9, [4, 1], ['reef', 'garden', 'sand'], 3, '바다거북 수프, 거북 스튜', { speed: 0.6, height: 2.6, strokes: true }),
  add('dolphin', '돌고래', () => [giants.dolphin()], 'giant', 3, [2, 3], ['sand', 'deep'], 4, '돌고래 스튜, 돌고래 육포', { speed: 2.2 }),
  add('blacktip', '흑기흉상어', () => [giants.blacktip()], 'giant', 3.1, [3, 1], ['reef', 'deep', 'sand'], 4, '상어 스테이크, 상어 꼬치구이', { temper: 'hunt', speed: 1.5, height: 3 }),
  add('hammerhead', '귀상어', () => [giants.hammerhead()], 'giant', 4, [2, 1], ['deep', 'sand'], 5, '귀상어 스테이크, 상어 어묵', { temper: 'hunt', speed: 1.5, height: 3.6 }),
  add('orca', '범고래', () => [giants.orca()], 'giant', 5.6, [1, 1], ['deep'], 5, '범고래 스테이크, 바다의 왕 연회 코스', { temper: 'hunt', speed: 1.7, height: 3.4, hp: 14 }),
  add('whaleShark', '고래상어', () => [giants.whaleShark()], 'giant', 8, [1, 1], ['sand'], 5, '고래상어 찜, 바다 거인 만찬', { speed: 0.8, height: 3.8, hp: 14 }),
  add('whale', '혹등고래', () => [giants.whale()], 'giant', 10, [1, 1], ['deep'], 5, '고래 수육, 고래 육회', { speed: 0.8, height: 3.7, hp: 16 }),
  // ── 밤에만 나오는 생물
  add('stripedRockfish', '볼락', fish('stripedRockfish'), 'school', 0.75, [2, 8], ['reef', 'kelp'], 1, '볼락 소금구이, 볼락 매운탕', { when: 'night' }),
  add('soldierfish', '얼게돔', fish('soldierfish'), 'school', 0.6, [3, 9], ['reef', 'garden'], 1, '얼게돔 튀김', { when: 'night', height: 1.2 }),
  add('fireflySquid', '매오징어', () => [A.squid({ skin: 0xa8584c, dot: 0x7a3038, edge: 0xc87868, iris: 0xf4e0b0, mantle: 0.12, fin: [0.2, 0.15], arm: 0.32, feeler: 0.5, fine: false, lamps: 0x2a9cff })], 'school', 0.4, [3, 18], ['deep', 'sand'], 1, '매오징어 초회, 매오징어 파스타', { when: 'night', height: 3, glow: true }),
  add('conger', '붕장어', fish('conger'), 'swim', 1.45, [6, 1], ['sand', 'kelp'], 2, '붕장어 양념구이, 붕장어 초밥', { when: 'night', height: 0.35, speed: 0.6 }),
  add('mitraSquid', '한치', () => [A.squid({ skin: 0xfbe4dc, dot: 0xd87a6a, edge: 0xffd0c4, iris: 0x7ac8d8, mantle: 0.092, fin: [0.36, 0.2], arm: 0.2, feeler: 0.42 })], 'school', 0.9, [2, 6], ['sand', 'deep'], 2, '한치 회, 한치 버터구이', { when: 'night', height: 2.6, speed: 1.2 }),
  add('alfonsino', '금눈돔', fish('alfonsino'), 'swim', 1.15, [5, 1], ['deep'], 3, '금눈돔 조림, 금눈돔 솥밥', { when: 'night', height: 2.4 }),
  add('spinyLobster', '닭새우', () => [A.spinyLobster()], 'crawl', 0.95, [6, 1], ['reef', 'garden'], 3, '닭새우 버터구이, 닭새우 로제 파스타, 닭새우 코코넛 카레, 닭새우 비스크', { when: 'night', temper: 'fight' }),
  add('oarfish', '산갈치', () => [giants.oarfish()], 'giant', 5.4, [1, 1], ['deep'], 5, '산갈치 스테이크, 산갈치 초밥, 심해 등불 만찬', { when: 'night', speed: 0.9, height: 5 }),
  // ── 해저동굴에만 사는 생물. 바깥 바다에는 나오지 않는다
  add('caveShrimp', '동굴새우', () => [A.shrimp({ body: 0xffc8c0, band: 0xfffaf4, limb: 0xffd8d0, eye: 0x5a3440 })], 'crawl', 0.45, [14, 1], ['cave'], 1, '동굴새우 볶음밥'),
  add('blindFish', '눈먼동굴고기', fish('blindFish'), 'school', 0.7, [2, 7], ['cave'], 2, '눈먼동굴고기 찜', { speed: 0.7 }),
  add('flashlight', '손전등고기', fish('flashlight'), 'school', 0.6, [3, 10], ['cave'], 2, '손전등고기 맑은탕, 손전등고기 코코넛 스튜', { lamp: 'blink' }),
  add('pearlOyster', '진주조개', () => [A.pearlOyster()], 'bed', 0.7, [8, 1], ['cave'], 1, '진주조개 버터구이, 진주조개 그라탱', { lamp: 'pearl' }),
  add('moray', '곰치', fish('moray'), 'swim', 1.9, [4, 1], ['cave'], 3, '곰치 직화구이', { temper: 'fight', height: 0.4 }),
  add('nautilus', '앵무조개', () => [A.nautilus()], 'drift', 0.9, [5, 1], ['cave'], 3, '앵무조개 숙회, 앵무조개 차우더', { height: 2 }),
  add('coelacanth', '실러캔스', fish('coelacanth'), 'swim', 2.2, [2, 1], ['cave'], 4, '실러캔스 찜, 실러캔스 스테이크', { speed: 0.4, height: 1.4 }),
];
export const TOTAL = SPECIES.length;
/** 해저동굴에만 사는지 */
export const inCave = (s: Species): boolean => s.zones.includes('cave');

const cache = new Map<string, THREE.BufferGeometry[]>();
/** 모양은 한 번만 만들어 바닷속과 도감에서 함께 쓴다 */
export function shapesOf(s: Species): THREE.BufferGeometry[] {
  let g = cache.get(s.id);
  if (!g) {
    g = s.make();
    const scan = scanOf(s.id);
    if (scan) g = [seaScan(scan, g[0])];
    cache.set(s.id, g);
  }
  return g;
}

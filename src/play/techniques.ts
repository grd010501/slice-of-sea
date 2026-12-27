/**
 * 조작하는 방법. fetch 찾아 꺼내기, tap 연달아 누르기, even 움직이는 표시 맞추기, heat 익은 때 맞추기, stir 돌리기, shape 하나씩 만들기,
 * rub 좌우로 문지르기, trace 선 따라가기, charge 꾹 눌렀다 떼기, beat 박자 맞추기, pick 나타난 자리 누르기, paint 골고루 칠하기, keep 불꽃을 알맞게 유지하기
 */
export type Play = 'fetch' | 'tap' | 'even' | 'heat' | 'stir' | 'shape' | 'rub' | 'trace' | 'charge' | 'beat' | 'pick' | 'paint' | 'keep';
export type Kind = 'tools' | 'season' | 'wash' | 'score' | 'slice' | 'even' | 'heat' | 'stir' | 'shape'
  | 'scale' | 'scrub' | 'soak' | 'dredge' | 'drain' | 'fillet' | 'shuck' | 'squeeze' | 'pound' | 'knead' | 'toss' | 'bones' | 'skim' | 'turn' | 'sauce' | 'baste' | 'torch' | 'simmer' | 'fill';
/** tab은 위쪽 순서의 짧은 이름, say는 안내, verb는 둥근 단추, need는 채워야 하는 횟수, pace는 보통 걸리는 시간(초)과 꺼낼 것 하나마다 더 걸리는 시간 */
export interface Craft { play: Play; tab: string; say: string; verb: string; need: number; pace: [number, number] }
const c = (play: Play, tab: string, say: string, verb: string, need: number, base: number, each = 0): Craft => ({ play, tab, say, verb, need, pace: [base, each] });

/** 조리 과정 28가지. 새 과정은 여기에 한 줄, 모습은 cooktop.ts, 어느 요리에 쓰는지는 recipes.ts에 더한다 */
export const CRAFT: Record<Kind, Craft> = {
  tools: c('fetch', '준비', '도구와 재료를 모두 꺼내요', '', 1, 4, 2.2),
  season: c('tap', '양념', '눌러서 하나씩 넣어요', '넣기', 1, 1.5, 1.4),
  wash: c('tap', '씻기', '눌러서 깨끗이 씻어요', '씻기', 3, 2.8),
  score: c('tap', '칼집', '눌러서 칼집을 내요', '칼집 내기', 4, 3),
  slice: c('tap', '썰기', '눌러서 토막 내요', '썰기', 5, 3.2),
  even: c('even', '썰기', '노란 자리에 올 때 눌러 고르게 썰어요', '지금 썰기', 4, 7.5),
  heat: c('heat', '굽기', '노란 자리에 올 때 눌러요', '지금!', 1, 3.4),
  stir: c('stir', '젓기', '동그랗게 돌려 주세요', '젓기', 1, 4.8),
  shape: c('shape', '만들기', '눌러서 하나씩 만들어요', '만들기', 4, 2.8),
  scale: c('rub', '비늘', '좌우로 문질러 비늘을 긁어요', '긁기', 7, 3.2),
  scrub: c('rub', '솔질', '좌우로 문질러 솔로 닦아요', '닦기', 7, 3.2),
  soak: c('rub', '해감', '좌우로 흔들어 모래를 빼요', '흔들기', 7, 3.2),
  dredge: c('rub', '묻히기', '좌우로 굴려 튀김옷을 고루 묻혀요', '굴리기', 6, 3),
  drain: c('rub', '기름 털기', '좌우로 흔들어 기름을 털어요', '털기', 6, 3),
  fillet: c('trace', '포 뜨기', '누른 채 점선을 따라 칼을 움직여요', '포 뜨기', 1, 4.2),
  shuck: c('charge', '껍데기', '꾹 눌렀다가 노란 자리에서 떼요', '꾹 누르기', 3, 5),
  squeeze: c('charge', '레몬즙', '꾹 눌렀다가 노란 자리에서 떼요', '꾹 짜기', 2, 3.6),
  pound: c('beat', '두드리기', '원이 겹칠 때 눌러 두드려요', '두드리기', 4, 4.8),
  knead: c('beat', '치대기', '원이 겹칠 때 눌러 치대요', '치대기', 4, 4.8),
  toss: c('beat', '팬 흔들기', '원이 겹칠 때 눌러 팬을 튕겨요', '튕기기', 4, 4.8),
  bones: c('pick', '가시', '가시를 하나씩 눌러 뽑아요', '뽑기', 5, 4),
  skim: c('pick', '거품', '떠오른 거품을 눌러 걷어 내요', '걷기', 6, 4.4),
  turn: c('pick', '뒤집기', '노란 원이 다 찬 것부터 눌러요', '뒤집기', 4, 5),
  sauce: c('paint', '바르기', '누른 채 움직여 양념을 고루 발라요', '바르기', 6, 3.8),
  baste: c('paint', '끼얹기', '누른 채 움직여 골고루 끼얹어요', '끼얹기', 6, 3.8),
  torch: c('paint', '토치', '누른 채 움직여 겉을 그을려요', '그을리기', 6, 3.8),
  fill: c('charge', '술 담기', '꾹 눌러 따르다가 노란 자리에서 떼요', '꾹 따르기', 3, 5),
  simmer: c('keep', '불 조절', '누르면 불이 세져요. 노란 자리에 머물게 해요', '불 올리기', 1, 5),
};

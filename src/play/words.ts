import cook from '../words/cook.txt?raw';
import food from '../words/food.txt?raw';
import ui from '../words/ui.txt?raw';

/**
 * 화면의 말. 게임은 한국어로 돌아가고, 글씨를 그리는 순간에만 고른 언어로 옮긴다(plate.ts).
 * 말은 `src/words/*.txt`에 `한국어|영어|일본어`로 적는다. 숫자는 `#`, 날짜는 `@`, 다른 말이 들어갈 자리는 `~`.
 */
export type Lang = 'ko' | 'en' | 'ja';
/** 언어 이름은 늘 그 나라 말로 적는다 */
export const LANGS: [Lang, string][] = [['ko', '한국어'], ['en', 'English'], ['ja', '日本語']];

const table = new Map<string, [string, string]>();
for (const line of [food, cook, ui].join('\n').split('\n')) {
  const [ko, en, ja] = line.split('|');
  if (ja) table.set(ko, [en, ja.trimEnd()]);
}
/** '~ 열기'처럼 앞뒤만 정해진 말 */
const loose = [...table].filter(([ko]) => ko.includes('~')).map(([ko, to]) => ({ ends: ko.split('~') as [string, string], to }));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HANGUL = /[가-힣]/, DATE = /(\d+)월 (\d+)일/g, NUMBER = /\d+(?:[,.]\d+)*/g;

let lang: Lang = 'ko', memory = new Map<string, string>();
export const language = (): Lang => lang;
export const setLanguage = (to: Lang): void => { if (to !== lang) { lang = to; memory = new Map(); } };

const find = (text: string, i: number): string | null => {
  const exact = table.get(text);
  if (exact) return exact[i];
  const dates: string[] = [], numbers: string[] = [];
  const bare = text.replace(DATE, (_, m, d) => { dates.push(i ? `${m}月${d}日` : `${MONTHS[m - 1]} ${d}`); return '@'; });
  if (bare === '@') return dates[0];
  const shape = table.get(bare.replace(NUMBER, (n) => { numbers.push(n); return '#'; }));
  if (shape) return shape[i].replace(/[#@]/g, (k) => (k === '#' ? numbers : dates).shift() ?? '');
  const gap = / {2,}/.exec(text); // 두 칸 넘게 띄운 것은 따로 쓴 말이다
  if (gap) { const [a, b] = [part(text.slice(0, gap.index), i), part(text.slice(gap.index + gap[0].length), i)]; return a !== null && b !== null ? a + gap[0] + b : null; }
  for (const { ends: [a, b], to } of loose) {
    if (text.length <= a.length + b.length || !text.startsWith(a) || !text.endsWith(b)) continue;
    const inner = part(text.slice(a.length, text.length - b.length), i);
    if (inner !== null) return to[i].replace('~', inner);
  }
  for (let k = text.indexOf(' '); k > 0; k = text.indexOf(' ', k + 1)) { // '정어리 2마리'
    const a = part(text.slice(0, k), i), b = a === null ? null : part(text.slice(k + 1), i);
    if (b !== null) return `${a} ${b}`;
  }
  return null;
};
const part = (text: string, i: number) => (HANGUL.test(text) ? find(text, i) : text);

/** 한국어를 고른 언어로. 옮길 말이 없으면 그대로 둔다 */
export function tr(text: string): string {
  if (lang === 'ko' || !HANGUL.test(text)) return text;
  let to = memory.get(text);
  if (to === undefined) memory.set(text, (to = find(text, lang === 'en' ? 0 : 1) ?? text));
  return to;
}

/** 줄을 나눠도 되는 조각. 일본어는 띄어쓰기가 없어 글자 종류가 바뀌는 곳에서 나누고, 히라가나와 문장 부호는 앞말에 붙인다. 이어진 가타카나는 아래 뒷말 앞에서만 나눈다 */
const TAIL = /(?<=[ァ-ヶー]{2})(?=ステーキ|サラダ|スープ|パスタ|シチュー|ロール|ビスク|チャーハン|フライ|バーガー|カレー|グラタン|タコス|ミルク|クラゲ|フィッシュ|トラウト|メニュー)/;
const pieces = (text: string) => (lang !== 'ja' ? text.split(' ') : (text.match(/[「(]*(?:[A-Za-z0-9]+[一-龠々]*|[ァ-ヶー]+|[一-龠々]+|[ぁ-ん]+|[^「(])[ぁ-ん]*[^ぁ-んァ-ヶ一-龠々A-Za-z0-9「(]*/g) ?? [text]).flatMap((part) => part.split(TAIL)));
const glue = () => (lang === 'ja' ? '' : ' ');

/** 폭에 맞춰 줄을 나눈다 */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const gap = glue(), lines = [''];
  for (const word of pieces(text)) {
    const longer = lines[lines.length - 1] ? lines[lines.length - 1] + gap + word : word;
    if (measure(longer) > width && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** 두 줄의 길이가 가장 비슷하게 나눈다. 나눌 곳이 없으면 한 줄 */
export function halve(text: string, measure: (s: string) => number): string[] {
  const parts = pieces(text), gap = glue();
  let best = [text], least = measure(text);
  for (let i = 1; i < parts.length; i++) {
    const pair = [parts.slice(0, i).join(gap), parts.slice(i).join(gap)], wide = Math.max(...pair.map(measure));
    if (wide < least) { least = wide; best = pair; }
  }
  return best;
}

import { FONT, GROW } from './plate';
import { halve, language, tr } from './words';

/** 화면 안 판과 버튼의 모양: 테두리 없는 조개빛 종이. 밤에는 남색 종이 */
export interface Tone { ink: string; soft: string; paper: string; card: string; accent: string; onAccent: string; edge: string }
export const tone = (dark: boolean): Tone => (dark
  ? { ink: '#eef0ff', soft: 'rgba(222,228,255,0.68)', paper: '#2b3558', card: 'rgba(255,255,255,0.08)', accent: '#7fd0dc', onAccent: '#16203c', edge: 'rgba(10,8,20,0.45)' }
  : { ink: '#463c34', soft: 'rgba(70,60,52,0.7)', paper: '#fdf9f1', card: 'rgba(110,90,60,0.08)', accent: '#1f7f8c', onAccent: '#ffffff', edge: 'rgba(74,48,26,0.35)' });

type C = CanvasRenderingContext2D;
const round = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

/** 창과 팝업의 판. 테두리 없이 옅은 그림자만 드리운다. 판 가장자리에 RIM만큼 비워 둔다 */
export const RIM = 6;
export function sheet(c: C, w: number, h: number, r: number, t: Tone): void {
  c.save();
  c.shadowColor = 'rgba(30,24,20,0.26)';
  c.shadowBlur = 11;
  round(c, RIM, RIM, w - RIM * 2, h - RIM * 2, r);
  c.fillStyle = t.paper;
  c.fill();
  c.restore();
}

/** 테두리 없는 버튼과 표시 판. 옅은 그림자만 드리운다. 판 가장자리에 4만큼 비워 둔다 */
export function plain(c: C, w: number, h: number, r: number, fill: string): void {
  c.save();
  c.shadowColor = 'rgba(30,24,20,0.22)';
  c.shadowBlur = 8;
  round(c, 4, 4, w - 8, h - 8, r);
  c.fillStyle = fill;
  c.fill();
  c.restore();
}

/** 부챗살 조개 무늬 */
export function shell(c: C, x: number, y: number, r: number, color: string): void {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.lineWidth = Math.max(1, r * 0.13);
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(0, r * 0.8);
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI + 0.34 + (i / 5) * (Math.PI - 0.68), b = a - (Math.PI - 0.68) / 10;
    if (i) c.quadraticCurveTo(Math.cos(b) * r * 1.2, Math.sin(b) * r * 1.2, Math.cos(a) * r, Math.sin(a) * r);
    else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  for (let i = 1; i < 5; i++) { const a = -Math.PI + 0.34 + (i / 5) * (Math.PI - 0.68); c.moveTo(0, r * 0.7); c.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); }
  c.stroke();
  c.restore();
}

/** room을 주면 옮긴 말이 길어도 그 폭 안에 들어가게 줄인다 */
export function write(c: C, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', room = 0): void {
  c.font = `700 ${size * GROW}px ${FONT}`;
  if (room) c.font = `700 ${size * GROW * Math.min(1, room / c.measureText(text).width)}px ${FONT}`;
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(text, x, y);
}

/** 그림 아래의 이름. 폭을 넘으면 줄이고, 옮긴 말이 많이 길면 두 줄로 위로 쌓는다. y는 마지막 줄의 자리 */
export function caption(c: C, text: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign = 'left'): void {
  write(c, '', 0, 0, size, color);
  const measure = (t: string) => c.measureText(t).width, part = width / measure(text);
  if (language() === 'ko' || part >= 0.84) return write(c, text, x, y, size * Math.min(1, part), color, align);
  const lines = halve(tr(text), measure), small = size * Math.min(0.86, ...lines.map((t) => width / measure(t)));
  lines.forEach((t, i) => write(c, t, x, y + (lines.length > 1 ? 2 : 0) - (lines.length - 1 - i) * small * 1.16, small, color, align));
}

/** 조개를 새긴 동전 */
export function coin(c: C, x: number, y: number, r: number): void {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#d9921c'; c.fill();
  c.beginPath(); c.arc(x, y, r * 0.86, 0, 7); c.fillStyle = '#ffcf4a'; c.fill();
  shell(c, x, y + r * 0.04, r * 0.56, '#b8730f');
}

/** 초승달. 밤 표시 */
export function moon(c: C, x: number, y: number, r: number, color: string): void {
  c.beginPath(); c.arc(x, y, r, 0.5, 4.4); c.quadraticCurveTo(x - r * 0.1, y + r * 0.3, x + r * 0.88, y + r * 0.48);
  c.fillStyle = color; c.fill();
}

/** 동굴 입구: 둥근 아치 */
export function cavern(c: C, x: number, y: number, r: number, color: string): void {
  c.beginPath(); c.moveTo(x - r, y + r * 0.8); c.lineTo(x - r, y); c.arc(x, y, r, Math.PI, 0); c.lineTo(x + r, y + r * 0.8); c.lineTo(x + r * 0.46, y + r * 0.8); c.lineTo(x + r * 0.46, y + r * 0.12); c.arc(x, y + r * 0.12, r * 0.46, 0, Math.PI, true); c.lineTo(x - r * 0.46, y + r * 0.8); c.closePath();
  c.fillStyle = color; c.fill();
}

/** 에너지 번개. r은 키의 절반 */
export function bolt(c: C, x: number, y: number, r: number, color: string): void {
  c.beginPath();
  for (const [u, v] of [[0.16, -1], [-0.58, 0.16], [-0.06, 0.16], [-0.18, 1], [0.58, -0.2], [0.06, -0.2]]) c.lineTo(x + u * r, y + v * r);
  c.closePath();
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = r * 0.16;
  c.lineJoin = 'round';
  c.fill();
  c.stroke();
}

/** 자물쇠. 아직 만들 수 없는 요리 */
export function lock(c: C, x: number, y: number, r: number, color: string): void {
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = r * 0.3;
  c.beginPath(); c.arc(x, y - r * 0.25, r * 0.48, Math.PI, 0); c.stroke();
  round(c, x - r * 0.8, y - r * 0.2, r * 1.6, r * 1.2, r * 0.3);
  c.fill();
}

/** 닫기 표시 */
export function cross(c: C, x: number, y: number, color: string): void {
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - 6, y - 6); c.lineTo(x + 6, y + 6);
  c.moveTo(x + 6, y - 6); c.lineTo(x - 6, y + 6);
  c.stroke();
}

/** 쪽 번호와 양옆 화살표. 누를 자리를 돌려준다 */
export function pager(c: C, mid: number, y: number, page: number, pages: number, t: Tone): { d: number; x: number; y: number; w: number; h: number }[] {
  write(c, `${page + 1} / ${pages}`, mid, y, 14, t.soft, 'center');
  return [-1, 1].map((d) => {
    c.strokeStyle = page + d >= 0 && page + d < pages ? t.ink : 'rgba(128,128,140,0.35)';
    c.lineWidth = 2.6;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(mid + d * 49, y - 12); c.lineTo(mid + d * 56, y - 5); c.lineTo(mid + d * 49, y + 2); c.stroke();
    return { d, x: mid + d * 52 - 28, y: y - 28, w: 56, h: 46 };
  });
}

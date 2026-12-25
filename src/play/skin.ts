import { FONT, GROW } from './plate';

/** 화면 안 판과 버튼의 모양: 나무 테두리에 조개빛 종이. 밤에는 짙은 나무와 남색 종이 */
export interface Tone { ink: string; soft: string; paper: string; card: string; accent: string; onAccent: string; wood: [string, string]; grain: string; edge: string }
export const tone = (dark: boolean): Tone => (dark
  ? { ink: '#eef0ff', soft: 'rgba(222,228,255,0.68)', paper: '#2b3558', card: 'rgba(255,255,255,0.08)', accent: '#7fd0dc', onAccent: '#16203c', wood: ['#7a5c46', '#533c2f'], grain: 'rgba(30,18,12,0.3)', edge: 'rgba(10,8,20,0.45)' }
  : { ink: '#463c34', soft: 'rgba(70,60,52,0.7)', paper: '#fdf9f1', card: 'rgba(110,90,60,0.08)', accent: '#1f7f8c', onAccent: '#ffffff', wood: ['#d2a877', '#ac7d50'], grain: 'rgba(98,60,28,0.22)', edge: 'rgba(74,48,26,0.35)' });

type C = CanvasRenderingContext2D;
const round = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

/** 나무 테두리를 두른 판. rim은 테두리 두께 */
export function framed(c: C, x: number, y: number, w: number, h: number, r: number, t: Tone, rim: number, fill = t.paper): void {
  c.save();
  round(c, x, y, w, h, r);
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, t.wood[0]);
  g.addColorStop(1, t.wood[1]);
  c.fillStyle = g;
  c.fill();
  c.clip();
  c.strokeStyle = t.grain;
  c.lineWidth = 0.9;
  for (let i = 0; i * 3.4 < h; i++) { // 나뭇결
    const v = y + i * 3.4;
    c.beginPath();
    c.moveTo(x, v);
    for (let u = 0; u <= w; u += 14) c.lineTo(x + u, v + 1.1 * Math.sin(u * 0.045 + i * 1.7) + 0.6 * Math.sin(u * 0.11 + i));
    c.stroke();
  }
  c.restore();
  round(c, x + 0.5, y + 0.5, w - 1, h - 1, r);
  c.strokeStyle = t.edge;
  c.lineWidth = 1;
  c.stroke();
  round(c, x + rim, y + rim, w - rim * 2, h - rim * 2, Math.max(2, r - rim));
  c.fillStyle = fill;
  c.fill();
  c.stroke();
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

export function write(c: C, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left'): void {
  c.font = `700 ${size * GROW}px ${FONT}`;
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(text, x, y);
}

/** 조개를 새긴 동전 */
export function coin(c: C, x: number, y: number, r: number): void {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#d9921c'; c.fill();
  c.beginPath(); c.arc(x, y, r * 0.86, 0, 7); c.fillStyle = '#ffcf4a'; c.fill();
  shell(c, x, y + r * 0.04, r * 0.56, '#b8730f');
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

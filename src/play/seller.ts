import portrait from '../assets/merchant.webp';
import { type Tone, write } from './skin';

/** 가게와 물고기 팔기 창의 왼쪽: 상인의 그림과 말풍선. ready는 그림을 다 읽었을 때 */
export function createSeller(ready: () => void) {
  const face = new Image();
  face.src = portrait;
  void face.decode().then(ready, () => undefined);
  return (c: CanvasRenderingContext2D, look: Tone, dark: boolean, tall: boolean, [x, y, w, h]: [number, number, number, number], say: string[]): void => {
    const bh = tall ? 84 : 58, name = tall ? 34 : 26, size = tall ? 17 : 13.5;
    const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
    c.save();
    c.beginPath(); c.roundRect(x, y, w, h, 18); c.clip();
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, dark ? '#3a5574' : '#cfe8e6'); g.addColorStop(1, dark ? '#2a3a5c' : '#f3e6cf');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    if (face.complete && face.naturalWidth) {
      const fw = w * (tall ? 1.06 : 1.2), fh = (fw * face.naturalHeight) / face.naturalWidth;
      c.imageSmoothingQuality = 'high';
      c.drawImage(face, x + (w - fw) / 2, y + (tall ? 10 : 6), fw, fh);
    }
    c.restore();
    const by = y + h - bh - 9;
    box(x + 9, by, w - 18, bh, 15, dark ? 'rgba(34,43,74,0.95)' : 'rgba(255,252,245,0.95)');
    write(c, '', 0, 0, size, look.ink);
    const nw = c.measureText('상인').width + 26;
    box(x + 19, by - name / 2, nw, name - 4, (name - 4) / 2, look.accent);
    write(c, '상인', x + 19 + nw / 2, by + (tall ? 3.5 : 2.5), size, look.onAccent, 'center');
    say.forEach((line, i) => {
      const type = tall ? 15.5 : 12.5;
      write(c, '', 0, 0, type, look.ink);
      write(c, line, x + 22, by + (tall ? 41 : 28) + i * (tall ? 24 : 18), type * Math.min(1, (w - 44) / c.measureText(line).width), look.ink);
    });
  };
}

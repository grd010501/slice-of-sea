import * as THREE from 'three';
import { stage } from '../core/stage';
import { SPECIES, type Species, TOTAL } from '../dive/species';
import { coins, fishPrice } from './economy';
import type { Album } from './photo';
import { FONT, GROW, Plate } from './plate';
import { MENUS } from './menus';
import { type Stock, isOpen } from './recipes';
import { cross, framed, lock, pager, shell, tone } from './skin';

const UNIT = (s: Species) => (s.id === 'wakame' || s.id === 'kelp' ? '묶음' : s.habit === 'bed' ? '개' : '마리');

/** 도감: 얻은 해산물의 이름, 만들 수 있는 메뉴, 보유 개수. goods는 가진 부재료, cuts는 잘라 쓰고 남은 것 */
export function createCodex(album: Album, owned: Record<string, number>, seen: Set<string>, dishes: Record<string, number>, goods: Stock, cuts: Record<string, number>) {
  const plate = new Plate(100, 100);
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, page = 0, pages = 1, chosen = 0, dark = false;
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];

  const draw = () => {
    const W = plate.w, H = plate.h, wide = W > 640, tall = wide && H > 520; // 휴대폰 가로 화면은 넓지만 낮다
    const look = tone(dark), { ink, soft, card, accent } = look;
    const side = wide ? (tall ? 316 : 290) : W - 40, below = wide ? 0 : 236;
    const gx = 20, gy = H < 520 ? 58 : 68, gw = wide ? W - side - 60 : W - 40, gh = H - gy - below - (H < 520 ? 44 : 54);
    const cols = Math.max(3, Math.floor(gw / 96)), rows = Math.max(1, Math.floor(gh / 104)), cw = gw / cols, ch = gh / rows, per = cols * rows;
    pages = Math.ceil(TOTAL / per);
    page = Math.min(page, pages - 1);
    zones = [];
    plate.draw((c) => {
      const text = (t: string, x: number, y: number, size: number, color = ink, align: CanvasTextAlign = 'left', weight = 600) => {
        c.font = `${weight} ${size * GROW}px ${FONT}`;
        c.textAlign = align;
        c.fillStyle = color;
        c.fillText(t, x, y);
      };
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      framed(c, 1, 1, W - 2, H - 2, 26, look, 9);
      shell(c, 38, 36, 11, accent);
      text('도감', 60, 44, 24);
      text(`${seen.size} / ${TOTAL}종`, 122, 43, 15, soft);
      cross(c, W - 40, 36, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 52, act: () => { open = false; } });

      for (let k = 0; k < per; k++) {
        const i = page * per + k, s = SPECIES[i];
        if (!s) break;
        const x = gx + (k % cols) * cw + 3, y = gy + Math.floor(k / cols) * ch + 3, w = cw - 6, h = ch - 6, known = seen.has(s.id), size = Math.min(w - 8, h - 26);
        box(x, y, w, h, 14, card);
        if (i === chosen) { c.strokeStyle = accent; c.lineWidth = 2; c.stroke(); }
        album.creature(c, i, x + (w - size) / 2, y + 3, size, known);
        text(known ? s.name : '???', x + w / 2, y + h - 9, 13, known ? ink : soft, 'center');
        if (known) {
          const n = String(owned[s.id] ?? 0), bw = 14 + n.length * 7;
          box(x + w - bw - 5, y + 5, bw, 19, 9.5, accent);
          text(n, x + w - 5 - bw / 2, y + 18.5, 12, look.onAccent, 'center');
        }
        zones.push({ x, y, w, h, act: () => { chosen = i; } });
      }
      if (pages > 1) for (const { d, ...zone } of pager(c, gx + gw / 2, gy + gh + 28, page, pages, look)) zones.push({ ...zone, act: () => { page = THREE.MathUtils.clamp(page + d, 0, pages - 1); } });

      // 고른 해산물의 자세한 내용
      const s = SPECIES[chosen], known = seen.has(s.id);
      const dx = wide ? W - side - 20 : 20, dy = wide ? gy + 3 : H - below - 2, dh = wide ? H - gy - 23 : below - 16;
      box(dx, dy, side, dh, 18, card);
      const art = tall ? 200 : wide ? 92 : 112, tx = tall ? dx + side / 2 : dx + art + 26, align = tall ? 'center' : 'left';
      album.creature(c, chosen, tall ? dx + (side - art) / 2 : dx + 10, dy + (tall ? 8 : 6), art, known);
      let y = tall ? dy + art + 36 : dy + 38;
      text(known ? s.name : '???', tx, y, 23, ink, align);
      text(`난이도 ${'★'.repeat(s.level)}${'☆'.repeat(5 - s.level)}`, tx, (y += 26), tall ? 14 : 13, soft, align);
      text(known ? `보유 ${owned[s.id] ?? 0}${UNIT(s)}${cuts[s.id] ? '와 남은 조각' : ''}   한 ${UNIT(s)} ${coins(fishPrice(s))}코인` : '아직 잡지 못했어요', tx, (y += 26), 16, known ? accent : soft, align);
      if (known) {
        y = tall ? y + 42 : dy + art + 26;
        text('만들 수 있는 메뉴', dx + 20, y, 14, soft);
        s.menus.forEach((m, i) => { // 만들어 둔 요리는 접시 수와 함께. 부재료가 없어 만들 수 없는 것은 자물쇠와 함께
          const x = dx + 20 + (wide ? 0 : (i % 2) * (side / 2 - 8)), v = y + 28 + (wide ? i * (tall ? 27 : 24) : Math.floor(i / 2) * 25), shut = !isOpen(MENUS.find((o) => o.name === m)!, goods);
          if (shut) lock(c, x + 7, v - 5, 7, soft);
          text(dishes[m] ? `${m}  ${dishes[m]}접시` : m, x + (shut ? 21 : 0), v, tall ? 17 : 15, dishes[m] ? accent : shut ? soft : ink);
        });
      } else if (s.temper !== 'calm' && tall) text('건드리면 덤벼들 수 있어요', tx, y + 28, 14, soft, 'center');
    });
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    toggle(night: boolean): void {
      open = !open;
      dark = night;
      if (open) { this.layout(); }
      plate.mesh.visible = open;
    },
    layout(): void {
      const w = stage.w, h = stage.h;
      plate.resize(Math.min(1080, w - 20), Math.min(680, h - 24));
      plate.mesh.position.set(Math.round(w / 2), Math.round(h / 2), 0);
      if (open) draw();
    },
    press(x: number, y: number): void {
      const px = x - plate.mesh.position.x + plate.w / 2, py = y - (stage.h - plate.mesh.position.y) + plate.h / 2;
      if (px < 0 || py < 0 || px > plate.w || py > plate.h) open = false; // 바깥을 누르면 닫는다
      else zones.find((z) => px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h)?.act();
      plate.mesh.visible = open;
      if (open) draw();
    },
    turn(d: number): void {
      page = THREE.MathUtils.clamp(page + d, 0, pages - 1);
      draw();
    },
    /** 새로 잡은 것을 펼쳤을 때 바로 보이게 한다 */
    select(id: string): void { chosen = SPECIES.findIndex((s) => s.id === id); },
  };
}

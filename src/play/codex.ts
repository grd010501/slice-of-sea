import * as THREE from 'three';
import { stage } from '../core/stage';
import { RANKS, SPECIES, type Species, TOTAL, inCave } from '../dive/species';
import { coins, dishPrice, effortOf, fishPrice } from './economy';
import type { Album } from './photo';
import { FONT, GROW, Plate } from './plate';
import { MENUS, canCook } from './menus';
import { type Stock, isBare, isLearned, isOpen, seasoning } from './recipes';
import { caption, cavern, cross, lock, moon, pager, sheet, shell, tone, write } from './skin';
import { language } from './words';

export const UNIT = (s: Species) => (s.id === 'wakame' || s.id === 'kelp' ? '묶음' : s.habit === 'bed' ? '개' : '마리');

/** 도감. 해산물: 얻은 것의 이름, 만들 수 있는 메뉴, 보유 개수. 요리: 필요한 해산물과 부재료, 가진 개수. goods는 가진 부재료, cuts는 잘라 쓰고 남은 것, books는 산 레시피북. 아직 잡지 못한 해산물과 책이 없는 요리는 그림자만 보여 준다 */
export function createCodex(album: Album, owned: Record<string, number>, seen: Set<string>, dishes: Record<string, number>, goods: Stock, cuts: Record<string, number>, books: ReadonlySet<string>) {
  const plate = new Plate(100, 100);
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, page = 0, pages = 1, chosen = 0, dark = false, stale = false, seek = false; // seek: 고른 것이 있는 쪽으로 넘긴다
  let mode: 'fish' | 'dish' = 'fish', dish = 0, order = MENUS.map((_, i) => i);
  let basket: ReadonlyMap<string, number> = new Map(); // 상인의 가게에서 담아 둔 것
  const pageOf = { fish: 0, dish: 0 };
  const turnTo = (to: 'fish' | 'dish') => { pageOf[mode] = page; mode = to; page = pageOf[to]; };
  /** 해산물이 있는 요리부터 보여 준다. 펼칠 때만 다시 정한다 */
  const sort = () => { const ready = MENUS.map((m) => isLearned(m, books) && canCook(m, { owned, cuts })); order = MENUS.map((_, i) => i).sort((a, b) => +ready[b] - +ready[a] || +isLearned(MENUS[b], books) - +isLearned(MENUS[a], books) || a - b); };
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];

  const draw = () => {
    const W = plate.w, H = plate.h, wide = W > 640, tall = wide && H > 520; // 휴대폰 가로 화면은 넓지만 낮다
    const look = tone(dark), { ink, soft, card, accent } = look, night = dark ? '#a9b6ff' : '#5a6aa8', grotto = dark ? '#7fdcc8' : '#2f8a7c';
    const side = wide ? (tall ? 316 : 290) : W - 40, below = wide ? 0 : 236;
    const gx = 20, gy = H < 520 ? 58 : 68, gw = wide ? W - side - 60 : W - 40, gh = H - gy - below - (H < 520 ? 44 : 54);
    const count = mode === 'fish' ? TOTAL : MENUS.length, cols = Math.max(3, Math.floor(gw / (mode === 'dish' && !tall ? 88 : 96))), rows = Math.max(1, Math.floor(gh / (mode === 'dish' && !tall ? 84 : 104))), cw = gw / cols, ch = gh / rows, per = cols * rows;
    pages = Math.ceil(count / per);
    if (seek) page = Math.floor((mode === 'fish' ? chosen : order.indexOf(dish)) / per);
    seek = false;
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
      const fit = (t: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign = 'left') => { write(c, '', x, y, size, color, align); write(c, t, x, y, size * Math.min(1, width / c.measureText(t).width), color, align); };
      sheet(c, W, H, 22, look);
      shell(c, 38, 36, 12.5, accent, look.paper);
      text('도감', 60, 44, 24);
      let x = Math.max(118, 74 + c.measureText('도감').width);
      for (const [to, label] of [['fish', '해산물'], ['dish', '요리']] as const) {
        write(c, '', 0, 0, 15, ink);
        const w = c.measureText(label).width + 30, on = mode === to;
        box(x, 20, w, 32, 16, on ? accent : card);
        text(label, x + w / 2, 41.5, 15, on ? look.onAccent : ink, 'center');
        zones.push({ x: x - 2, y: 12, w: w + 4, h: 46, act: () => turnTo(to) });
        x += w + 6;
      }
      text(mode === 'fish' ? `${seen.size} / ${TOTAL}종` : `${MENUS.filter((m) => isLearned(m, books)).length} / ${MENUS.length}가지`, x + 10, 42, 15, soft);
      cross(c, W - 40, 36, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 52, act: () => { open = false; } });

      /** 고른 요리: 필요한 해산물과 부재료, 그리고 가진 개수 */
      const recipe = (dx: number, dy: number) => {
        const m = MENUS[dish], art = tall ? 158 : 74, tx = tall ? dx + side / 2 : dx + art + 20, align = tall ? 'center' : 'left', across = tall ? 1 : 2, shut = !isLearned(m, books), high = tall ? 29 : 23, cell = (side - 24 - (across - 1) * 6) / across;
        album.dish(c, dish, tall ? dx + (side - art) / 2 : dx + 10, dy + 7, art, 1, !shut);
        let y = dy + (tall ? art + 32 : 34);
        fit(shut ? '???' : m.name, tx, y, tall ? 21 : 18, tall ? side - 30 : side - art - 32, ink, align);
        y += tall ? 25 : 24;
        const { steps, items } = effortOf(m);
        if (!shut) fit(`한 접시 ${coins(dishPrice(m))}코인   과정 ${steps}  부재료 ${items}`, tx, y, tall ? 15 : 13.5, tall ? side - 24 : side - art - 32, soft, align);
        if (shut) { // 책을 사야 만들 수 있다
          const room = (tall ? side - 24 : side - art - 32) - 22, size = tall ? 14.5 : 13;
          write(c, '', 0, 0, size, accent);
          const say = '상인의 레시피북이 필요해요', w = Math.min(room, c.measureText(say).width), from = tall ? tx - (w + 20) / 2 : tx;
          lock(c, from + 7, y - 5, tall ? 7 : 6.5, accent);
          fit(say, from + 20, y, size, room, accent);
          return;
        }
        y = dy + (tall ? art + 68 : art + 16);
        const part = (title: string, note: string, list: { name: string; icon: (x: number, y: number, size: number) => void; have: string; ok: boolean }[]) => {
          y += tall ? 14 : 12;
          write(c, title, dx + 14, y, tall ? 14 : 12.5, soft);
          write(c, note, dx + side - 14, y, tall ? 13 : 11.5, soft, 'right');
          y += tall ? 7 : 5;
          list.forEach((o, i) => {
            const x = dx + 12 + (i % across) * (cell + 6), v = y + Math.floor(i / across) * high, h = high - 3, type = tall ? 14.5 : 12;
            box(x, v, cell, h, 9, look.paper);
            o.icon(x + 4, v + 1, h - 2);
            write(c, o.have, x + cell - 8, v + h / 2 + 5, type, o.ok ? accent : soft, 'right');
            fit(o.name, x + h + (tall ? 8 : 5), v + h / 2 + 5, type, cell - h - (tall ? 24 : 18) - c.measureText(o.have).width, ink);
          });
          y += Math.ceil(list.length / across) * high;
        };
        part('해산물', m.makes > 1 ? `한 번에 ${m.makes}접시` : '한 접시에', m.needs.map(({ s, n }) => ({ name: seen.has(s.id) ? `${s.name} ${n}${UNIT(s)}` : '???', icon: (x, v, size) => album.creature(c, SPECIES.indexOf(s), x, v, size, seen.has(s.id)), have: tall || language() === 'ko' ? `보유 ${owned[s.id] ?? 0}` : String(owned[s.id] ?? 0), ok: (owned[s.id] ?? 0) + (cuts[s.id] ?? 0) >= n / m.makes - 1e-6 })));
        part('양념과 부재료', isBare(m) ? '없어도 만들 수 있어요' : '한 접시에 하나씩', seasoning(m).map((name) => {
          const own = goods[name] ?? 0, more = basket.get(name) ?? 0;
          return { name, icon: (x, v, size) => album.item(c, name, x, v, size), have: !more ? `${own}개` : own ? `${own}개 +${more}` : `담음 ${more}`, ok: own + more > 0 };
        }));
      };

      if (mode === 'dish') for (let k = 0; k < per; k++) {
        const i = order[page * per + k], m = MENUS[i];
        if (!m) break;
        const x = gx + (k % cols) * cw + 3, y = gy + Math.floor(k / cols) * ch + 3, w = cw - 6, h = ch - 6, size = Math.min(w - 8, h - 24), shut = !isLearned(m, books), ready = !shut && canCook(m, { owned, cuts });
        box(x, y, w, h, 14, card);
        if (i === dish) { c.strokeStyle = accent; c.lineWidth = 2; c.stroke(); }
        album.dish(c, i, x + (w - size) / 2, y + 3, size, ready || shut ? 1 : 0.62, !shut);
        if (shut) lock(c, x + 15, y + 15, 6.5, soft);
        caption(c, shut ? '???' : m.name, x + w / 2, y + h - 9, 13, w - 10, ready ? ink : soft, 'center');
        zones.push({ x, y, w, h, act: () => { dish = i; } });
      } else for (let k = 0; k < per; k++) {
        const i = page * per + k, s = SPECIES[i];
        if (!s) break;
        const x = gx + (k % cols) * cw + 3, y = gy + Math.floor(k / cols) * ch + 3, w = cw - 6, h = ch - 6, known = seen.has(s.id), size = Math.min(w - 8, h - 26);
        box(x, y, w, h, 14, card);
        if (i === chosen) { c.strokeStyle = accent; c.lineWidth = 2; c.stroke(); }
        album.creature(c, i, x + (w - size) / 2, y + 3, size, known);
        if (known) if (s.when) moon(c, x + 15, y + 15, 6.5, night); else if (inCave(s)) cavern(c, x + 15, y + 15, 6.5, grotto);
        caption(c, known ? s.name : '???', x + w / 2, y + h - 9, 13, w - 6, known ? ink : soft, 'center');
        if (known) {
          const n = String(owned[s.id] ?? 0), bw = 14 + n.length * 7;
          box(x + w - bw - 5, y + 5, bw, 19, 9.5, accent);
          text(n, x + w - 5 - bw / 2, y + 18.5, 12, look.onAccent, 'center');
        }
        zones.push({ x, y, w, h, act: () => { chosen = i; } });
      }
      if (pages > 1) for (const { d, ...zone } of pager(c, gx + gw / 2, gy + gh + 28, page, pages, look)) zones.push({ ...zone, act: () => { page = THREE.MathUtils.clamp(page + d, 0, pages - 1); } });

      const dx = wide ? W - side - 20 : 20, dy = wide ? gy + 3 : H - below - 2, dh = wide ? H - gy - 23 : below - 16;
      box(dx, dy, side, dh, 18, card);
      if (mode === 'dish') return recipe(dx, dy);
      // 고른 해산물의 자세한 내용
      const s = SPECIES[chosen], known = seen.has(s.id), mark = s.when ? '밤' : inCave(s) ? '동굴' : ''; // 밤바다나 해저동굴에만 있는 것
      const art = tall ? 200 : wide ? 92 : 112, tx = tall ? dx + side / 2 : dx + art + 26, align = tall ? 'center' : 'left';
      album.creature(c, chosen, tall ? dx + (side - art) / 2 : dx + 10, dy + (tall ? 8 : 6), art, known);
      let y = tall ? dy + art + 36 : dy + 38;
      fit(known ? s.name : '???', tx, y, 23, tall ? side - 24 : side - art - 36, ink, align);
      if (!known) return fit('아직 잡지 못했어요', tx, y + 28, 16, tall ? side - 24 : side - art - 36, soft, align);
      const rank = RANKS[s.rank], tag = rank.name, stars = `난이도 ${'★'.repeat(s.level)}${'☆'.repeat(5 - s.level)}`, roomy = tall ? 14 : 13;
      write(c, '', 0, 0, roomy, ink);
      const size = roomy * Math.min(1, ((tall ? side - 20 : side - art - 34) - 26 - (mark ? 22 : 0)) / (c.measureText(tag).width + c.measureText(stars).width + (mark ? c.measureText(mark).width : 0))); // 급은 색 이름표로
      write(c, '', 0, 0, size, ink);
      const tw = c.measureText(tag).width + 16, nw = mark ? c.measureText(mark).width + 22 : 0, from = align === 'center' ? tx - (tw + nw + 10 + c.measureText(stars).width) / 2 : tx;
      y += 26;
      box(from, y - size - 2, tw, size + 8, (size + 8) / 2, rank.color[+dark]);
      write(c, tag, from + tw / 2, y, size, dark ? '#16203c' : '#ffffff', 'center');
      if (nw) { box(from + tw + 6, y - size - 2, nw - 6, size + 8, (size + 8) / 2, s.when ? night : grotto); write(c, mark, from + tw + 6 + (nw - 6) / 2, y, size, dark ? '#16203c' : '#ffffff', 'center'); }
      write(c, stars, from + tw + nw + 10, y, size, soft);
      fit(`보유 ${owned[s.id] ?? 0}${UNIT(s)}${cuts[s.id] ? '와 남은 조각' : ''}   한 ${UNIT(s)} ${coins(fishPrice(s))}코인`, tx, (y += 26), 16, tall ? side - 24 : side - art - 36, accent, align);
      y = tall ? y + 42 : dy + art + 26;
      text('만들 수 있는 메뉴', dx + 20, y, 14, soft);
      if (!s.menus.length) { fit('아직 아는 요리가 없어요', dx + 20, y + 28, tall ? 17 : 15, side - 34, ink); fit('상인에게 팔 수 있어요', dx + 20, y + 54, tall ? 15 : 14, side - 34, soft); }
      s.menus.forEach((m, i) => { // 만들어 둔 요리는 접시 수와 함께. 부재료가 없어 만들 수 없는 것은 자물쇠와 함께
        const x = dx + 20 + (wide ? 0 : (i % 2) * (side / 2 - 8)), v = y + 28 + (wide ? i * (tall ? 27 : 24) : Math.floor(i / 2) * 25), menu = MENUS.find((o) => o.name === m)!, shut = !isOpen(menu, { goods, books }), name = isLearned(menu, books) ? m : '???';
        if (shut) lock(c, x + 7, v - 5, 7, soft);
        zones.push({ x: x - 6, y: v - 19, w: wide ? side - 28 : side / 2 - 10, h: 25, act: () => { dish = MENUS.findIndex((o) => o.name === m); turnTo('dish'); seek = true; } });
        fit(dishes[m] ? `${name}  ${dishes[m]}접시` : name, x + (shut ? 21 : 0), v, tall ? 17 : 15, (wide ? side - 34 : side / 2 - 26) - (shut ? 21 : 0), dishes[m] ? accent : shut ? soft : ink);
      });
    });
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    set basket(v: ReadonlyMap<string, number>) { basket = v; },
    /** food: 요리 도감부터 펼친다 */
    toggle(night: boolean, food = false): void {
      open = !open;
      dark = night;
      if (open) {
        sort();
        if (food) turnTo('dish');
        if (!isLearned(MENUS[dish], books) || !canCook(MENUS[dish], { owned, cuts })) { dish = order[0]; pageOf.dish = 0; if (mode === 'dish') page = 0; }
        this.layout();
      }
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
    /** 메뉴 사진이 새로 읽혔다 */
    refresh(): void { stale = true; },
    update(): void { if (stale && open && mode === 'dish') draw(); stale = false; },
    /** 새로 잡은 것을 펼쳤을 때 바로 보이게 한다 */
    select(id: string): void { turnTo('fish'); chosen = SPECIES.findIndex((s) => s.id === id); seek = true; },
  };
}

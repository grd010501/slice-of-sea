import * as THREE from 'three';
import { stage } from '../core/stage';
import { TITLES, drawBook, isBook, learnedAll, loadBook } from './books';
import { SPECIES } from '../dive/species';
import { BOOKS, GOODS, VISIT, coins, dishPrice } from './economy';
import { MENUS } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { seasoning } from './recipes';
import type { Game } from './save';
import { createSeller } from './seller';
import { caption, coin, cross, pager, sheet, tone, write } from './skin';
import { language } from './words';
import type { Sound } from './sound';

const TABS: [string, string][] = [
  ['양념', '소금 후추 설탕 고춧가루 카레가루 강황 참깨 밀가루 빵가루'], ['기름과 장', '간장 식초 식용유 올리브유 참기름 맛술 화이트와인 고추장 된장 고추냉이 마요네즈'],
  ['채소', '마늘 양파 생강 대파 고추 무 감자 토마토 레몬 버섯 허브 채소'], ['곡물', '쌀 파스타면 국수 빵 또띠아 김 김치'], ['유제품', '우유 생크림 콩물 코코넛밀크 버터 치즈 두부 달걀'], ['레시피북', ''],
];
const SHELF = TABS.length - 1;
/** 재료 하나나 책 한 권의 값. 책은 요리 이름으로 담는다 */
const cost = (name: string): number => GOODS[name] ?? BOOKS[name];
const clamp = THREE.MathUtils.clamp;

interface Visit { today: () => number; dateOf: (day: number) => string; /** 처음 만나 사는 법을 알려 주는 중 */ first: () => boolean; /** goods: 재료를 샀는지. 책만 사면 false */ bought: (goods: boolean) => void }

/** 상인의 가게: 왼쪽에 상인, 가운데에 양념과 부재료, 오른쪽에 담은 것과 값. 하나를 사면 한 접시에 쓴다. 레시피북은 한 번만 사고, 상인이 올 때마다 다른 책을 가져온다 */
export function createShop(album: Album, game: Game, sound: Sound, visit: Visit) {
  const plate = new Plate(100, 100), seller = createSeller(() => { stale = true; });
  loadBook(() => { stale = true; });
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, dark = false, stale = false, tab = 0, page = 0, pages = 1, thanks: '' | 'goods' | 'book' = '';
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];
  const cart = new Map<string, number>();

  const total = () => [...cart].reduce((sum, [name, n]) => sum + cost(name) * n, 0);
  const change = (name: string, d: number) => {
    const n = (cart.get(name) ?? 0) + d;
    if (d > 0 && total() + cost(name) * d > game.money) return sound.step(false);
    if (n > 0) cart.set(name, n); else cart.delete(name);
    thanks = '';
    sound.tick();
  };
  const buy = () => {
    if (!cart.size || total() > game.money) return;
    game.money -= total();
    let goods = false, learned = false;
    for (const [name, n] of cart) if (isBook(name)) { game.books.add(name); learned = true; } else { game.goods[name] = (game.goods[name] ?? 0) + n; goods = true; }
    cart.clear();
    thanks = learned ? 'book' : 'goods';
    sound.coins();
    visit.bought(goods);
  };
  const speech = (): string[] => {
    if (thanks === 'book') return ['고마워요! 이제 새 요리를', '만들 수 있을 거예요.'];
    if (thanks) return ['고마워요! 산 재료는', '주방에 넣어 둘게요.'];
    if (visit.first()) return ['반가워요! 필요한 재료의 +를', "누르고 '사기'를 눌러 보세요."];
    if (tab === SHELF && !learnedAll(game)) return game.shelf.some((name) => !game.books.has(name)) ? ['오늘은 이 책을 가져왔어요.', '다음에는 다른 책일지도 몰라요.'] : ['다음에 올 때', '다른 책을 가져올게요.'];
    return ['천천히 둘러보세요.', `다음에는 ${visit.dateOf(visit.today() + VISIT)}에 올게요.`];
  };

  const draw = () => {
    const W = plate.w, H = plate.h, tall = W > 940 && H > 520;
    const look = tone(dark), { ink, soft, card, accent } = look, gold = dark ? '#ffd873' : '#a8690e', pale = dark ? 'rgba(127,208,220,0.22)' : 'rgba(31,127,140,0.16)', dim = dark ? 'rgba(255,255,255,0.1)' : 'rgba(110,90,60,0.14)';
    const left = tall ? 262 : Math.min(176, W * 0.215), side = tall ? 246 : Math.min(180, W * 0.22), top = tall ? 70 : 50, end = H - (tall ? 20 : 16);
    const gx = 20 + left + 12, gw = W - left - side - 64, gy = top + (tall ? 42 : 31), list = tab === SHELF ? [] : TABS[tab][1].split(' ');
    const cols = Math.max(3, Math.floor(gw / (tall ? 122 : 92))), rows = Math.max(1, Math.floor((end - gy - (tall ? 34 : 24)) / (tall ? 178 : 150))), per = cols * rows;
    pages = Math.max(1, Math.ceil(list.length / per));
    page = Math.min(page, pages - 1);
    const gh = end - gy - (pages > 1 ? (tall ? 34 : 24) : 0), cw = gw / cols, ch = Math.min(gh / rows, tall ? 250 : 200);
    zones = [];
    plate.draw((c) => {
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      const fit = (t: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign = 'left') => { write(c, '', x, y, size, color, align); write(c, t, x, y, size * Math.min(1, width / c.measureText(t).width), color, align); };
      const money = (n: number, x: number, y: number, size: number, color: string) => { const text = coins(n); write(c, text, x, y, size, color, 'right'); const w = c.measureText(text).width; coin(c, x - w - size * 0.72, y - size * 0.35, size * 0.5); return w + size * 1.3; };
      const knob = (x: number, y: number, r: number, plus: boolean, live: boolean, act: () => void) => {
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = live ? (plus ? accent : pale) : dim; c.fill();
        c.strokeStyle = live ? (plus ? look.onAccent : accent) : soft; c.lineWidth = 2.4; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - r * 0.42, y); c.lineTo(x + r * 0.42, y); if (plus) { c.moveTo(x, y - r * 0.42); c.lineTo(x, y + r * 0.42); } c.stroke();
        if (live) zones.unshift({ x: x - r - 5, y: y - r - 5, w: r * 2 + 10, h: r * 2 + 10, act });
      };
      sheet(c, W, H, 22, look);

      seller(c, look, dark, tall, [20, 20, left, end - 40], speech());

      // 가운데: 재료
      write(c, '상인의 가게', gx + 2, tall ? 50 : 40, tall ? 24 : 19, ink);
      cross(c, W - 38, tall ? 38 : 32, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 48, act: () => { open = false; } });
      money(game.money, W - 72, tall ? 45 : 38, tall ? 19 : 16, ink);
      let tx = gx;
      const pad = tall ? 26 : 16, big = tall ? 15 : 12.5, th = tall ? 32 : 26;
      write(c, '', 0, 0, big, ink);
      const words = TABS.reduce((sum, [t]) => sum + c.measureText(t).width, 0), rest = gw - TABS.length * (pad + 6) + 6, size = big * Math.min(1, rest / words), spare = Math.max(0, rest - words); // 옮긴 말이 길면 글씨를 줄인다
      TABS.forEach(([label], i) => {
        write(c, '', 0, 0, size, ink);
        const w = c.measureText(label).width + pad + Math.min(16, spare / TABS.length), on = i === tab;
        box(tx, top, w, th, th / 2, on ? accent : card);
        write(c, label, tx + w / 2, top + th / 2 + size * 0.36, size, on ? look.onAccent : ink, 'center');
        if (i === SHELF && !on && game.shelf.some((name) => !game.books.has(name))) { c.beginPath(); c.arc(tx + w - 5, top + 4, 4.5, 0, 7); c.fillStyle = '#ff7f6e'; c.fill(); } // 아직 사지 않은 책이 있다
        zones.push({ x: tx, y: top - 5, w, h: th + 10, act: () => { tab = i; page = 0; thanks = ''; sound.tick(); } });
        tx += w + 6;
      });
      const bill = total();
      list.slice(page * per, page * per + per).forEach((item, k) => {
        const x = gx + (k % cols) * cw + (k % cols ? 3 : 0), y = gy + Math.floor(k / cols) * ch + 3, w = cw - (k % cols ? 6 : 3), h = ch - 6, n = cart.get(item) ?? 0, own = game.goods[item] ?? 0, price = GOODS[item], can = (d: number) => bill + price * d <= game.money;
        const foot = tall ? 108 : 84, art = Math.min(w - 10, h - foot);
        box(x, y, w, h, 14, card);
        if (n) { c.strokeStyle = accent; c.lineWidth = 2.5; c.stroke(); }
        c.globalAlpha = n || can(1) ? 1 : 0.45;
        album.item(c, item, x + (w - art) / 2, y + 4, art);
        c.globalAlpha = 1;
        if (own) { const t = `${coins(own)}개`; write(c, '', 0, 0, 11.5, ink); const bw = c.measureText(t).width + 13; box(x + w - bw - 5, y + 5, bw, 20, 10, look.paper); write(c, t, x + w - 5 - bw / 2, y + 19, 11.5, accent, 'center'); }
        const ny = y + h - foot + (tall ? 18 : 13), ns = tall ? 15 : 12.5, wide = money(price, x + w - 8, ny, tall ? 13.5 : 11.5, gold);
        caption(c, item, x + 8, ny, ns, w - wide - 21, ink);
        const r = tall ? 17 : 14, more = tall ? 25 : 22, by = y + h - more - (tall ? 8 : 6), cy = by - r - (tall ? 7 : 5), half = (w - 21) / 2;
        knob(x + 8 + r, cy, r, false, n > 0, () => change(item, -1));
        knob(x + w - 8 - r, cy, r, true, can(1), () => change(item, 1));
        fit(coins(n), x + w / 2, cy + (tall ? 7 : 6), tall ? 20 : 17, w - r * 4 - 19, n ? accent : soft, 'center');
        [10, 100].forEach((d, i) => { // 한꺼번에 담기
          const bx = x + 8 + i * (half + 5), live = can(d);
          box(bx, by, half, more, more / 2, live ? pale : dim);
          write(c, `+${d}`, bx + half / 2, by + more / 2 + (tall ? 5 : 4.5), tall ? 14 : 12.5, live ? accent : soft, 'center');
          zones.push({ x: bx - 2, y: by - 3, w: half + 4, h: more + 8, act: () => change(item, d) });
        });
      });
      if (tab === SHELF) {
        const all = learnedAll(game), shelf = all ? [] : game.shelf, each = (end - gy) / Math.max(1, shelf.length);
        if (!shelf.length) {
          fit(all ? '모든 요리를 배웠어요' : '다음에 올 때 새 책을 가져올게요', gx + gw / 2, gy + (end - gy) / 2 - 4, tall ? 22 : 17, gw - 20, ink, 'center');
          if (all) fit(`레시피북 ${TITLES.length}권을 모두 모았어요`, gx + gw / 2, gy + (end - gy) / 2 + (tall ? 28 : 21), tall ? 16 : 13, gw - 20, soft, 'center');
        }
        shelf.forEach((dish, k) => {
          const y = gy + 3 + k * each, h = each - 6, w = gw - 3, m = MENUS.find((o) => o.name === dish)!, price = BOOKS[dish], owned = game.books.has(dish), put = cart.has(dish), can = put || bill + price <= game.money;
          const book = Math.min(h - (tall ? 48 : 22), (w * (tall ? 0.45 : 0.36)) / 0.76, tall ? 340 : 190), pad = tall ? 26 : 13, rx = gx + pad * 2 + book * 0.76, rw = gx + w - pad - rx, button = tall ? 50 : 36, block = Math.min(h, tall ? 372 : 250), t = y + (h - block) / 2, low = t + block - button - (tall ? 26 : 9);
          box(gx, y, w, h, 16, card);
          if (put) { c.strokeStyle = accent; c.lineWidth = 2.5; c.stroke(); }
          drawBook(c, dish, gx + pad, y + (h - book) / 2, book);
          const top = t + (tall ? 54 : 26);
          fit(dish, rx, top, tall ? 24 : 16, rw, ink);
          fit('레시피북', rx, top + (tall ? 25 : 18), tall ? 16 : 12.5, rw, accent);
          fit(`한 접시 ${coins(dishPrice(m))}코인`, rx, top + (tall ? 56 : 38), tall ? 15.5 : 12.5, rw, soft);
          // 드는 재료: 해산물 다음에 부재료
          const icons = [...m.needs.map(({ s }) => (x: number, v: number, z: number) => album.creature(c, SPECIES.indexOf(s), x, v, z, game.seen.has(s.id))), ...seasoning(m).map((name) => (x: number, v: number, z: number) => album.item(c, name, x, v, z))];
          const from = top + (tall ? 72 : 46), room = low - from - (tall ? 46 : 8), line = Math.ceil(icons.length / (room > (rw / icons.length) * 1.7 ? 2 : 1)), cell = Math.min(rw / line, tall ? 56 : 36, room / Math.ceil(icons.length / line));
          icons.forEach((icon, i) => { const x = rx + (i % line) * cell, v = from + Math.floor(i / line) * cell; box(x + 1.5, v + 1.5, cell - 3, cell - 3, cell * 0.24, look.paper); icon(x + 3.5, v + 3.5, cell - 7); });
          if (tall) fit('한 번 배우면 계속 만들 수 있어요', rx, low - 17, 14.5, rw, soft);
          const live = !owned && can, bw = Math.min(rw, tall ? 260 : 200);
          box(rx, low, bw, button, button / 2, live ? (put ? pale : accent) : dim);
          const type = tall ? 17 : 13.5, mid = low + button / 2 + type * 0.36, color = live ? (put ? accent : look.onAccent) : soft;
          if (owned || put) write(c, owned ? '배웠어요' : '빼기', rx + bw / 2, mid, type, color, 'center', bw - 24);
          else { const wide = money(price, rx + bw - (tall ? 20 : 13), mid, type, color); fit(can ? '담기' : '돈이 모자라요', rx + (tall ? 20 : 13), mid, type, bw - wide - (tall ? 44 : 28), color); }
          if (live) zones.push({ x: rx - 3, y: low - 4, w: bw + 6, h: button + 8, act: () => change(dish, put ? -1 : 1) });
        });
      }
      if (pages > 1) for (const { d, ...zone } of pager(c, gx + gw / 2, end - 3, page, pages, look)) zones.push({ ...zone, act: () => { page = clamp(page + d, 0, pages - 1); } });

      // 오른쪽: 담은 것과 값
      const dx = W - side - 20, dy = top, dh = end - top, button = tall ? 52 : 40, bottom = dy + dh - button - (tall ? 12 : 8), line = tall ? 26 : 20, sums = bottom - line - (tall ? 14 : 9), packs = cart.size;
      box(dx, dy, side, dh, 18, card);
      write(c, '담은 것', dx + 14, dy + (tall ? 30 : 21), tall ? 17 : 14, ink);
      if (packs) write(c, `${coins([...cart.values()].reduce((sum, n) => sum + n, 0))}개`, dx + side - 14, dy + (tall ? 30 : 21), tall ? 15 : 12.5, soft, 'right');
      const from = dy + (tall ? 44 : 29), step = tall ? 42 : 27, room = Math.max(1, Math.floor((sums - from - 4) / step)), all = [...cart].reverse(), shown = all.length > room ? room - 1 : room;
      all.slice(0, shown).forEach(([name, n], k) => { // 방금 담은 것이 위에 온다
        const y = from + k * step, h = step - 5, mid = y + h / 2, type = tall ? 14.5 : 12;
        box(dx + 9, y, side - 18, h, 10, pale);
        if (isBook(name)) drawBook(c, name, dx + 12 + (h - (h - 6) * 0.76) / 2 - 1, y + 3, h - 6); else album.item(c, name, dx + 12, y + 1, h - 2);
        const wide = tall || language() === 'ko' ? money(cost(name) * n, dx + side - h - 9, mid + 5, type - 1, gold) : 0, room = side - h * 2 - wide - 30; // 좁은 화면의 옮긴 말은 이름이 읽히도록 금액을 아래 합계에만 쓴다
        const count = isBook(name) ? '' : String(n); // 책은 한 권뿐이라 이름을 크게 쓴다
        write(c, count, dx + side - h - 14 - wide, mid + 5, type, accent, 'right');
        fit(name, dx + 15 + h, mid + 5, type, room - (count ? c.measureText(count).width + 4 : 0), ink);
        cross(c, dx + side - 9 - h / 2, mid, soft);
        zones.unshift({ x: dx + side - 11 - h, y: y - 2, w: h + 4, h: step - 1, act: () => { cart.delete(name); sound.tick(); } });
      });
      if (all.length > shown) write(c, `그 밖에 ${all.length - shown}가지`, dx + side / 2, from + shown * step + step / 2 + 2, tall ? 14 : 12, soft, 'center');
      if (!packs) ['필요한 재료는 왼쪽 아래', "'도감'에서 볼 수 있어요."].forEach((t, i) => fit(t, dx + side / 2, (from + sums) / 2 + (i - 0.5) * (tall ? 24 : 18) + 5, tall ? 14.5 : 12, side - 24, soft, 'center'));
      c.fillStyle = dim; c.fillRect(dx + 14, sums, side - 28, 1.5);
      const type = tall ? 17 : 14;
      write(c, '합계', dx + 16, sums + line, type, soft);
      money(bill, dx + side - 16, sums + line, type, gold);
      box(dx + 12, bottom, side - 24, button, button / 2, packs ? accent : dim);
      write(c, packs ? '사기' : '재료를 담아 주세요', dx + side / 2, bottom + button / 2 + 6, tall ? 18 : 14, packs ? look.onAccent : soft, 'center', side - 48);
      if (packs) zones.push({ x: dx + 12, y: bottom, w: side - 24, h: button, act: buy });
    });
  };

  return {
    mesh: plate.mesh,
    /** 지금 담아 둔 것 */
    cart: cart as ReadonlyMap<string, number>,
    /** 담은 것을 모두 뺀다 */
    drop(): void { cart.clear(); },
    get open() { return open; },
    toggle(night: boolean): void {
      open = !open;
      dark = night;
      plate.mesh.visible = open;
      if (!open) return;
      cart.clear();
      thanks = '';
      this.layout();
    },
    layout(): void {
      const small = stage.touch && stage.h < 600, gap = small ? 8 : 12, foot = small ? 60 : 82, h = Math.min(680, stage.h - gap - foot); // 아래에 도감 버튼 자리를 남긴다
      plate.resize(Math.min(1120, stage.w - 20), h);
      plate.mesh.position.set(Math.round(stage.w / 2), Math.round(Math.max(stage.h / 2, foot + h / 2)), 0);
      if (open) draw();
    },
    press(x: number, y: number): void {
      const px = x - plate.mesh.position.x + plate.w / 2, py = y - (stage.h - plate.mesh.position.y) + plate.h / 2;
      if (px < 0 || py < 0 || px > plate.w || py > plate.h) open = false; // 바깥을 누르면 닫는다
      else zones.find((z) => px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h)?.act();
      plate.mesh.visible = open;
      if (open) draw();
    },
    turn(d: number): void { page = clamp(page + d, 0, pages - 1); draw(); },
    /** 메뉴 사진이 새로 읽혔다 */
    refresh(): void { stale = true; },
    update(): void { if (stale && open) draw(); stale = false; },
  };
}

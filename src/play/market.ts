import * as THREE from 'three';
import { stage } from '../core/stage';
import { SPECIES } from '../dive/species';
import { coins, dishPrice, fishPrice, quote } from './economy';
import { MENUS } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { isBare } from './recipes';
import type { Game } from './save';
import { createSeller } from './seller';
import { coin, cross, pager, sheet, tone, write } from './skin';

type Kind = 'dish' | 'fish';
interface Goods { kind: Kind; i: number; name: string; price: number }
const clamp = THREE.MathUtils.clamp;

/** 팔기: 만들어 둔 요리와 잡아 온 해산물을 돈으로 바꾼다. 상인에게 팔 때(stall)는 왼쪽에 상인이 있고 해산물만 나온다. 값은 같다. today는 오늘이 며칠째인지, sold는 판 뒤에 부른다 */
export function createMarket(album: Album, game: Game, today: () => number, sold: () => void) {
  const plate = new Plate(100, 100), seller = createSeller(() => { stale = true; });
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, dark = false, stale = false, stall = false, paid = 0, tab: Kind = 'dish', page = 0, pages = 1, list: Goods[] = [], chosen: Goods | null = null;
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];

  const stock = (g: Goods) => (g.kind === 'dish' ? game.dishes[g.name] : game.owned[SPECIES[g.i].id]) ?? 0;
  const already = (g: Goods) => (game.soldDay === today() ? game.sold[g.name] ?? 0 : 0);
  const worth = (g: Goods, n: number) => quote(g.price, already(g), n);
  const goods = (kind: Kind): Goods[] => (kind === 'dish'
    ? MENUS.map((m, i) => ({ kind, i, name: m.name, price: dishPrice(m, !game.trader && isBare(m)) }))
    : SPECIES.map((s, i) => ({ kind, i, name: s.name, price: fishPrice(s) }))).filter((g) => stock(g) > 0);
  const total = (kind: Kind) => goods(kind).reduce((n, g) => n + stock(g), 0);
  /** 목록은 펼치거나 탭을 누를 때만 다시 정한다. 팔 때마다 자리가 바뀌면 누르기 어렵다 */
  const sort = (kind: Kind) => {
    tab = kind;
    page = 0;
    list = goods(kind).sort((a, b) => b.price - a.price);
    chosen = list[0] ?? null;
  };
  const sell = (g: Goods, n: number) => {
    n = Math.min(n, stock(g));
    if (n < 1) return;
    if (game.soldDay !== today()) [game.soldDay, game.sold] = [today(), {}];
    if (game.earnedDay !== today()) [game.earnedDay, game.earned] = [today(), 0];
    paid = worth(g, n);
    game.money += paid;
    game.earned += paid;
    game.sold[g.name] = already(g) + n;
    if (g.kind === 'dish') game.dishes[g.name] -= n; else game.owned[SPECIES[g.i].id] -= n;
  };

  const speech = (): string[] => {
    if (paid) return ['고마워요!', `${coins(paid)}코인 드릴게요.`];
    return list.length ? ['무엇을 파시겠어요?', '바로 값을 치를게요.'] : ['팔 물건이 없네요.', '바다에서 잡아 오세요.'];
  };

  const draw = () => {
    const W = plate.w, H = plate.h, wide = W > (stall ? 480 : 640), tall = W > 640 && H > 520, slim = stall && !tall;
    const left = !stall ? 0 : tall ? 246 : Math.min(150, W * 0.2), lead = left ? left + 12 : 0; // 왼쪽 상인의 자리
    const look = tone(dark), { ink, soft, card, accent } = look, gold = dark ? '#ffd873' : '#a8690e';
    const side = !wide ? W - 40 : slim ? Math.min(230, W * 0.34) : tall ? (stall ? 272 : 316) : 290, below = wide ? 0 : 236;
    const gx = 20 + lead, gy = H < 520 ? 58 : 68, gw = wide ? W - side - 60 - lead : W - 40, gh = H - gy - below - (H < 520 ? 44 : 54);
    const cols = slim ? Math.max(2, Math.floor(gw / 84)) : Math.max(3, Math.floor(gw / 122)), rows = Math.max(1, Math.floor(gh / (slim ? 104 : 128))), cw = gw / cols, ch = gh / rows, per = cols * rows;
    pages = Math.max(1, Math.ceil(list.length / per));
    page = Math.min(page, pages - 1);
    zones = [];
    plate.draw((c) => {
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      const fit = (t: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign) => {
        write(c, '', x, y, size, color, align);
        write(c, t, x, y, size * Math.min(1, width / c.measureText(t).width), color, align);
      };
      /** 동전 그림과 금액을 한 덩어리로 가운데(또는 왼쪽)에 쓴다 */
      const money = (n: number, x: number, y: number, size: number, color: string, center: boolean, lead = '') => {
        write(c, '', 0, 0, size, color);
        const text = coins(n), r = size * 0.5, front = lead ? c.measureText(lead).width + size * 0.5 : 0, w = front + r * 2 + 6 + c.measureText(text).width, from = center ? x - w / 2 : x;
        if (lead) write(c, lead, from, y, size, color);
        coin(c, from + front + r, y - size * 0.36, r);
        write(c, text, from + front + r * 2 + 6, y, size, color);
      };
      const picture = (g: Goods, x: number, y: number, size: number, alpha: number) => {
        if (g.kind === 'dish') return album.dish(c, g.i, x, y, size, alpha);
        c.globalAlpha = alpha;
        album.creature(c, g.i, x, y, size, true);
        c.globalAlpha = 1;
      };
      sheet(c, W, H, 22, look);
      if (stall) seller(c, look, dark, tall, [20, 20, left, H - 40], speech());
      write(c, stall ? '물고기 팔기' : '팔기', 28 + (lead ? lead - 6 : 0), 44, slim ? 19 : 24, ink);
      cross(c, W - 40, 36, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 52, act: () => { open = false; } });
      let tx = 88;
      if (!stall) for (const [label, kind] of [[`요리 ${total('dish')}`, 'dish'], [`해산물 ${total('fish')}`, 'fish']] as const) {
        if (kind === 'dish' && tab !== 'dish' && !total('dish')) continue; // 요리는 손님에게 바로 내므로 예전에 만들어 둔 것이 있을 때만 보인다
        write(c, '', 0, 0, 14.5, ink);
        const w = c.measureText(label).width + 30, on = tab === kind;
        box(tx, 21, w, 32, 16, on ? accent : card);
        write(c, label, tx + w / 2, 42, 14.5, on ? look.onAccent : ink, 'center');
        zones.push({ x: tx, y: 14, w, h: 46, act: () => sort(kind) });
        tx += w + 8;
      }
      write(c, '', 0, 0, 19, ink);
      money(game.money, W - 74 - c.measureText(coins(game.money)).width - 25, 43, 19, ink, false); // 가진 돈

      list.slice(page * per, page * per + per).forEach((g, k) => {
        const x = gx + (k % cols) * cw + 3, y = gy + Math.floor(k / cols) * ch + 3, w = cw - 6, h = ch - 6, size = Math.min(w - 8, h - 46), n = stock(g);
        box(x, y, w, h, 14, card);
        if (g === chosen) { c.strokeStyle = accent; c.lineWidth = 2; c.stroke(); }
        picture(g, x + (w - size) / 2, y + 3, size, n ? 1 : 0.35);
        fit(g.name, x + w / 2, y + h - 27, 13.5, w - 12, n ? ink : soft, 'center');
        if (n) money(worth(g, 1), x + w / 2, y + h - 9, 13, gold, true); else write(c, '다 팔았어요', x + w / 2, y + h - 9, 12.5, soft, 'center');
        if (n) {
          const label = String(n), bw = 15 + label.length * 7;
          box(x + w - bw - 5, y + 5, bw, 20, 10, accent);
          write(c, label, x + w - 5 - bw / 2, y + 19.5, 12, look.onAccent, 'center');
        }
        zones.push({ x, y, w, h, act: () => { chosen = g; } });
      });
      if (!list.length) {
        fit(tab === 'dish' ? '팔 수 있는 요리가 없어요' : '팔 수 있는 해산물이 없어요', gx + gw / 2, gy + gh / 2 - 6, 18, gw - 8, ink, 'center');
        if (!slim) write(c, tab === 'dish' ? '집에서 요리를 만들어 보세요' : '바다에서 잡아 오세요', gx + gw / 2, gy + gh / 2 + 22, 15, soft, 'center');
      }
      if (pages > 1) for (const { d, ...zone } of pager(c, gx + gw / 2, gy + gh + 28, page, pages, look)) zones.push({ ...zone, act: () => { page = clamp(page + d, 0, pages - 1); } });

      // 고른 것: 그림, 값, 팔기
      const dx = wide ? W - side - 20 : 20, dy = wide ? gy + 3 : H - below - 2, dh = wide ? H - gy - 23 : below - 16, art = tall ? 200 : slim ? 70 : 92;
      box(dx, dy, side, dh, 18, card);
      const g = chosen, button = tall ? 52 : 42, bottom = dy + dh - button - 12;
      if (!g) return (stall ? ['바다에서 잡은 것을', '바로 팔 수 있어요'] : ['요리는 재료를 그냥 팔 때보다', '더 비싸게 팔 수 있어요']).forEach((t, i) => fit(t, dx + side / 2, dy + dh / 2 - 12 + i * 24, 15, side - 20, soft, 'center'));
      const n = stock(g), unit = g.kind === 'dish' ? '접시' : '개', now = worth(g, 1);
      picture(g, tall ? dx + (side - art) / 2 : dx + 12, dy + (tall ? 10 : 8), art, n ? 1 : 0.35);
      const nx = tall ? dx + side / 2 : dx + art + 24, align = tall ? 'center' : 'left', room = tall ? side - 30 : side - art - 36;
      let y = tall ? dy + art + 38 : dy + 36;
      fit(g.name, nx, y, slim ? 18 : 22, room, ink, align);
      write(c, n ? `${n}${unit} 있어요` : '다 팔았어요', nx, (y += 25), 14.5, soft, align);
      money(now, nx, (y += tall ? 38 : 27), tall ? 24 : 19, gold, tall);
      if (tall || dh > 240) {
        const low = now < g.price, note = low ? ['오늘 많이 팔아서 값이 내렸어요', '내일이면 돌아와요'] : ['같은 것을 하루에 많이 팔면', '값이 조금씩 내려요'];
        const ny = tall ? y + 40 : dy + art + (slim ? 58 : 34);
        note.forEach((t, i) => fit(t, dx + side / 2, ny + i * 21, 14, side - 16, low ? '#d8583c' : soft, 'center'));
      }
      const many = n > 1, half = many && !slim ? (side - 36) / 2 : side - 28, up = many && slim ? button + 8 : 0, deal = (k: number) => () => { sell(g, k); sold(); };
      box(dx + 14, bottom - up, half, button, button / 2, !n ? (dark ? 'rgba(255,255,255,0.1)' : 'rgba(110,90,60,0.14)') : many ? (dark ? 'rgba(127,208,220,0.22)' : 'rgba(31,127,140,0.16)') : accent);
      write(c, n ? '하나 팔기' : '다 팔았어요', dx + 14 + half / 2, bottom - up + button / 2 + 6, tall ? 17 : 15, !n ? soft : many ? accent : look.onAccent, 'center');
      if (n) zones.push({ x: dx + 14, y: bottom - up, w: half, h: button, act: deal(1) });
      if (many) {
        const mx = up ? dx + 14 : dx + 22 + half;
        box(mx, bottom, half, button, button / 2, accent);
        money(worth(g, n), mx + half / 2, bottom + button / 2 + 6, tall ? 16 : 14.5, look.onAccent, true, '모두');
        zones.push({ x: mx, y: bottom, w: half, h: button, act: deal(n) });
      }
      // 요리는 종류가 많아지므로 한꺼번에 팔 수 있다
      const rest = goods('dish');
      if (tab === 'dish' && rest.length > 1) {
        const high = tall ? 44 : 38, yy = bottom - high - 8;
        box(dx + 14, yy, side - 28, high, high / 2, dark ? 'rgba(127,208,220,0.22)' : 'rgba(31,127,140,0.16)');
        money(rest.reduce((sum, o) => sum + worth(o, stock(o)), 0), dx + side / 2, yy + high / 2 + 6, tall ? 16 : 14.5, accent, true, '모든 요리 팔기');
        zones.push({ x: dx + 14, y: yy, w: side - 28, h: high, act: () => { for (const o of rest) sell(o, stock(o)); sold(); } });
      }
    });
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    /** 상인에게 파는 중 */
    get stall() { return open && stall; },
    toggle(night: boolean, trader = false): void {
      open = !open;
      dark = night;
      plate.mesh.visible = open;
      if (!open) return;
      stall = trader;
      paid = 0;
      sort(!stall && total('dish') ? 'dish' : 'fish');
      this.layout();
    },
    layout(): void {
      plate.resize(Math.min(stall ? 1120 : 1080, stage.w - 20), Math.min(680, stage.h - 24));
      plate.mesh.position.set(Math.round(stage.w / 2), Math.round(stage.h / 2), 0);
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

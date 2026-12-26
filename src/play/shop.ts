import * as THREE from 'three';
import portrait from '../assets/merchant.webp';
import { stage } from '../core/stage';
import { VISIT, coins, packOf, packPrice } from './economy';
import { type Menu, MENUS, canCook } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { isBare, seasoning } from './recipes';
import type { Game } from './save';
import { coin, cross, framed, pager, tone, write } from './skin';
import type { Sound } from './sound';

const TABS: [string, string][] = [
  ['양념', '소금 후추 설탕 고춧가루 카레가루 강황 참깨 밀가루 빵가루'], ['기름과 장', '간장 식초 식용유 올리브유 참기름 맛술 화이트와인 고추장 된장 고추냉이 마요네즈'],
  ['채소', '마늘 양파 생강 대파 고추 무 감자 토마토 레몬 버섯 허브 채소'], ['곡물', '쌀 파스타면 국수 빵 또띠아 김 김치'], ['유제품', '우유 생크림 콩물 코코넛밀크 버터 치즈 두부 달걀'],
];
const clamp = THREE.MathUtils.clamp;

interface Visit { today: () => number; dateOf: (day: number) => string; /** 처음 만나 사는 법을 알려 주는 중 */ first: () => boolean; bought: () => void }

/** 상인의 가게: 왼쪽에 상인, 가운데에 양념과 부재료, 오른쪽에 그 재료가 드는 요리와 값. 묶음을 담아 한꺼번에 산다 */
export function createShop(album: Album, game: Game, sound: Sound, visit: Visit) {
  const plate = new Plate(100, 100), face = new Image();
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, dark = false, stale = false, tab = 0, page = 0, pages = 1, chosen = '소금', thanks = false;
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];
  const cart = new Map<string, number>();
  face.src = portrait;
  void face.decode().then(() => { stale = true; }, () => undefined);

  const total = () => [...cart].reduce((sum, [name, n]) => sum + packPrice(name) * n, 0);
  const change = (name: string, d: number) => {
    chosen = name;
    const n = (cart.get(name) ?? 0) + d;
    if (d > 0 && total() + packPrice(name) > game.money) return sound.step(false);
    if (n > 0) cart.set(name, n); else cart.delete(name);
    thanks = false;
    sound.tick();
  };
  /** 이 요리에 모자란 것을 하나씩 담는다 */
  const fill = (m: Menu) => {
    const miss = seasoning(m).filter((name) => !game.goods[name] && !cart.has(name));
    if (!miss.length) return sound.tick();
    if (total() + miss.reduce((sum, name) => sum + packPrice(name), 0) > game.money) return sound.step(false);
    for (const name of miss) cart.set(name, 1);
    thanks = false;
    sound.take();
  };
  const buy = () => {
    if (!cart.size || total() > game.money) return;
    game.money -= total();
    for (const [name, n] of cart) game.goods[name] = (game.goods[name] ?? 0) + packOf(name) * n;
    cart.clear();
    thanks = true;
    sound.coins();
    visit.bought();
  };
  const speech = (): string[] => {
    if (thanks) return ['고마워요! 산 재료는', '주방에 넣어 둘게요.'];
    if (visit.first()) return ['반가워요! 필요한 재료의 +를', "누르고 '사기'를 눌러 보세요."];
    return ['천천히 둘러보세요.', `다음에는 ${visit.dateOf(visit.today() + VISIT)}에 올게요.`];
  };

  const draw = () => {
    const W = plate.w, H = plate.h, tall = W > 940 && H > 520;
    const look = tone(dark), { ink, soft, card, accent } = look, gold = dark ? '#ffd873' : '#a8690e', pale = dark ? 'rgba(127,208,220,0.22)' : 'rgba(31,127,140,0.16)', dim = dark ? 'rgba(255,255,255,0.1)' : 'rgba(110,90,60,0.14)';
    const left = tall ? 262 : Math.min(176, W * 0.215), side = tall ? 246 : Math.min(186, W * 0.225), top = tall ? 70 : 54, end = H - 20;
    const gx = 20 + left + 12, gw = W - left - side - 64, gy = top + (tall ? 46 : 36), list = TABS[tab][1].split(' ');
    const cols = Math.max(3, Math.floor(gw / (tall ? 122 : 92))), rows = Math.max(1, Math.floor((end - gy) / (tall ? 156 : 112))), per = cols * rows;
    pages = Math.max(1, Math.ceil(list.length / per));
    page = Math.min(page, pages - 1);
    const gh = end - gy - (pages > 1 ? (tall ? 34 : 26) : 0), cw = gw / cols, ch = Math.min(gh / rows, tall ? 190 : 150);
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
      framed(c, 1, 1, W - 2, H - 2, 26, look, 9);

      // 왼쪽: 상인
      const px = 20, py = 20, ph = end - 20, say = speech(), bh = tall ? 84 : 58, name = tall ? 34 : 26;
      c.save();
      c.beginPath(); c.roundRect(px, py, left, ph, 18); c.clip();
      const g = c.createLinearGradient(0, py, 0, py + ph);
      g.addColorStop(0, dark ? '#3a5574' : '#cfe8e6'); g.addColorStop(1, dark ? '#2a3a5c' : '#f3e6cf');
      c.fillStyle = g; c.fillRect(px, py, left, ph);
      if (face.complete && face.naturalWidth) {
        const w = left * (tall ? 1.06 : 1.2), h = (w * face.naturalHeight) / face.naturalWidth;
        c.imageSmoothingQuality = 'high';
        c.drawImage(face, px + (left - w) / 2, py + (tall ? 10 : 6), w, h);
      }
      c.restore();
      const by = py + ph - bh - 9;
      box(px + 9, by, left - 18, bh, 15, dark ? 'rgba(34,43,74,0.95)' : 'rgba(255,252,245,0.95)');
      write(c, '', 0, 0, tall ? 17 : 13.5, ink);
      const nw = c.measureText('상인').width + 26;
      box(px + 9 + 10, by - name / 2, nw, name - 4, (name - 4) / 2, accent);
      write(c, '상인', px + 19 + nw / 2, by + (tall ? 3.5 : 2.5), tall ? 17 : 13.5, look.onAccent, 'center');
      say.forEach((line, i) => fit(line, px + 22, by + (tall ? 41 : 28) + i * (tall ? 24 : 18), tall ? 15.5 : 12.5, left - 44, ink));

      // 가운데: 재료
      write(c, '상인의 가게', gx + 2, tall ? 50 : 40, tall ? 24 : 19, ink);
      cross(c, W - 38, tall ? 38 : 32, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 48, act: () => { open = false; } });
      money(game.money, W - 72, tall ? 45 : 38, tall ? 19 : 16, ink);
      let tx = gx;
      const pad = tall ? 26 : 16, size = tall ? 15 : 12.5, th = tall ? 32 : 26, spare = (() => { write(c, '', 0, 0, size, ink); return Math.max(0, gw - TABS.reduce((sum, [t]) => sum + c.measureText(t).width + pad + 6, -6)); })();
      TABS.forEach(([label], i) => {
        write(c, '', 0, 0, size, ink);
        const w = c.measureText(label).width + pad + Math.min(16, spare / TABS.length), on = i === tab;
        box(tx, top, w, th, th / 2, on ? accent : card);
        write(c, label, tx + w / 2, top + th / 2 + size * 0.36, size, on ? look.onAccent : ink, 'center');
        zones.push({ x: tx, y: top - 5, w, h: th + 10, act: () => { tab = i; page = 0; sound.tick(); } });
        tx += w + 6;
      });
      const bill = total();
      list.slice(page * per, page * per + per).forEach((item, k) => {
        const x = gx + (k % cols) * cw + (k % cols ? 3 : 0), y = gy + Math.floor(k / cols) * ch + 3, w = cw - (k % cols ? 6 : 3), h = ch - 6, n = cart.get(item) ?? 0, own = game.goods[item] ?? 0, price = packPrice(item), can = bill + price <= game.money;
        const foot = tall ? 78 : 56, art = Math.min(w - 10, h - foot);
        box(x, y, w, h, 14, card);
        if (item === chosen || n) { c.strokeStyle = n ? accent : dark ? 'rgba(127,208,220,0.45)' : 'rgba(31,127,140,0.4)'; c.lineWidth = n ? 2.5 : 1.6; c.stroke(); }
        c.globalAlpha = n || can ? 1 : 0.45;
        album.item(c, item, x + (w - art) / 2, y + 4, art);
        c.globalAlpha = 1;
        if (own) { const t = `${own}번`; write(c, '', 0, 0, 11.5, ink); const bw = c.measureText(t).width + 13; box(x + w - bw - 5, y + 5, bw, 20, 10, look.paper); write(c, t, x + w - 5 - bw / 2, y + 19, 11.5, accent, 'center'); }
        const ny = y + h - foot + (tall ? 18 : 13), ns = tall ? 15 : 12.5, wide = money(price, x + w - 8, ny, tall ? 13.5 : 11.5, gold);
        fit(item, x + 8, ny, ns, w - wide - 21, ink);
        const r = tall ? 17 : 13, cy = y + h - r - (tall ? 10 : 7);
        knob(x + 8 + r, cy, r, false, n > 0, () => change(item, -1));
        knob(x + w - 8 - r, cy, r, true, can, () => change(item, 1));
        if (n) write(c, String(n), x + w / 2, cy + (tall ? 7 : 6), tall ? 20 : 16, accent, 'center'); else fit(`${packOf(item)}번분`, x + w / 2, cy + 5, tall ? 13 : 11, w - r * 4 - (tall ? 22 : 17), soft, 'center');
        zones.push({ x, y, w, h, act: () => { chosen = item; if (can) change(item, 1); } });
      });
      if (pages > 1) for (const { d, ...zone } of pager(c, gx + gw / 2, end - 3, page, pages, look)) zones.push({ ...zone, act: () => { page = clamp(page + d, 0, pages - 1); } });

      // 오른쪽: 고른 재료가 드는 요리와 값
      const dx = W - side - 20, dy = top, dh = end - top, button = tall ? 52 : 40, bottom = dy + dh - button - (tall ? 12 : 8), line = tall ? 26 : 19, sums = bottom - line * 2 - (tall ? 14 : 8);
      box(dx, dy, side, dh, 18, card);
      const uses = MENUS.map((m, i) => ({ m, i, ready: canCook(m, game) })).filter(({ m }) => seasoning(m).includes(chosen)).sort((a, b) => +b.ready - +a.ready || +isBare(b.m) - +isBare(a.m));
      const pic = tall ? 58 : 36;
      album.item(c, chosen, dx + 10, dy + 8, pic);
      fit(chosen, dx + pic + 18, dy + (tall ? 34 : 24), tall ? 19 : 15, side - pic - 30, ink);
      fit(game.goods[chosen] ? `${game.goods[chosen]}번 쓸 수 있어요` : '아직 없어요', dx + pic + 18, dy + (tall ? 57 : 40), tall ? 13.5 : 11.5, side - pic - 30, game.goods[chosen] ? accent : soft);
      const from = dy + pic + (tall ? 34 : 24), step = tall ? 43 : 29, room = Math.max(0, Math.floor((sums - from - (tall ? 38 : 22)) / step));
      fit('누르면 모자란 재료를 담아요', dx + 14, from, tall ? 13 : 11, side - 28, soft);
      uses.slice(0, room).forEach(({ m, i, ready }, k) => {
        const y = from + 8 + k * step, h = step - 5, need = seasoning(m), got = need.filter((name) => game.goods[name] || cart.has(name)).length, s = h - 2;
        box(dx + 10, y, side - 20, h, 10, got === need.length ? pale : dim);
        album.dish(c, i, dx + 13, y + 1, s);
        const t = `${got} / ${need.length}`;
        write(c, t, dx + side - 18, y + h / 2 + 4.5, tall ? 13 : 11, got === need.length ? accent : soft, 'right');
        fit(m.name, dx + 19 + s, y + h / 2 + 5, tall ? 14.5 : 12, side - s - 50 - (tall ? 32 : 24), ready ? ink : soft);
        zones.push({ x: dx + 10, y, w: side - 20, h, act: () => fill(m) });
      });
      if (tall && room) fit(uses.some((o) => o.ready) ? '진한 글씨는 지금 해산물이 있는 요리' : '해산물은 바다에서 구해요', dx + side / 2, sums - 12, 12.5, side - 24, soft, 'center');
      c.fillStyle = dim; c.fillRect(dx + 14, sums, side - 28, 1.5);
      const type = tall ? 16 : 13, packs = [...cart.values()].reduce((sum, n) => sum + n, 0);
      write(c, '담은 것', dx + 16, sums + line - 1, type, soft);
      write(c, `${packs}묶음`, dx + side - 16, sums + line - 1, type, ink, 'right');
      write(c, '합계', dx + 16, sums + line * 2 - 1, type, soft);
      money(bill, dx + side - 16, sums + line * 2 - 1, type, gold);
      box(dx + 12, bottom, side - 24, button, button / 2, packs ? accent : dim);
      write(c, packs ? '사기' : '재료를 담아 주세요', dx + side / 2, bottom + button / 2 + 6, tall ? 18 : 14, packs ? look.onAccent : soft, 'center');
      if (packs) zones.push({ x: dx + 12, y: bottom, w: side - 24, h: button, act: buy });
    });
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    toggle(night: boolean): void {
      open = !open;
      dark = night;
      plate.mesh.visible = open;
      if (!open) return;
      cart.clear();
      thanks = false;
      this.layout();
    },
    layout(): void {
      plate.resize(Math.min(1120, stage.w - 20), Math.min(680, stage.h - 24));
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

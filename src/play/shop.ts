import * as THREE from 'three';
import portrait from '../assets/merchant.webp';
import { stage } from '../core/stage';
import { GOODS, VISIT, coins } from './economy';
import type { Album } from './photo';
import { Plate } from './plate';
import type { Game } from './save';
import { coin, cross, framed, pager, tone, write } from './skin';
import type { Sound } from './sound';

const TABS: [string, string][] = [
  ['양념', '소금 후추 설탕 고춧가루 카레가루 강황 참깨 밀가루 빵가루'], ['기름과 장', '간장 식초 식용유 올리브유 참기름 맛술 화이트와인 고추장 된장 고추냉이 마요네즈'],
  ['채소', '마늘 양파 생강 대파 고추 무 감자 토마토 레몬 버섯 허브 채소'], ['곡물', '쌀 파스타면 국수 빵 또띠아 김 김치'], ['유제품', '우유 생크림 콩물 코코넛밀크 버터 치즈 두부 달걀'],
];
const clamp = THREE.MathUtils.clamp;

interface Visit { today: () => number; dateOf: (day: number) => string; /** 처음 만나 사는 법을 알려 주는 중 */ first: () => boolean; bought: () => void }

/** 상인의 가게: 왼쪽에 상인, 가운데에 양념과 부재료, 오른쪽에 담은 것과 값. 하나를 사면 한 접시에 쓴다 */
export function createShop(album: Album, game: Game, sound: Sound, visit: Visit) {
  const plate = new Plate(100, 100), face = new Image();
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, dark = false, stale = false, tab = 0, page = 0, pages = 1, thanks = false;
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];
  const cart = new Map<string, number>();
  face.src = portrait;
  void face.decode().then(() => { stale = true; }, () => undefined);

  const total = () => [...cart].reduce((sum, [name, n]) => sum + GOODS[name] * n, 0);
  const change = (name: string, d: number) => {
    const n = (cart.get(name) ?? 0) + d;
    if (d > 0 && total() + GOODS[name] * d > game.money) return sound.step(false);
    if (n > 0) cart.set(name, n); else cart.delete(name);
    thanks = false;
    sound.tick();
  };
  const buy = () => {
    if (!cart.size || total() > game.money) return;
    game.money -= total();
    for (const [name, n] of cart) game.goods[name] = (game.goods[name] ?? 0) + n;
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
    const left = tall ? 262 : Math.min(176, W * 0.215), side = tall ? 246 : Math.min(180, W * 0.22), top = tall ? 70 : 50, end = H - (tall ? 20 : 16);
    const gx = 20 + left + 12, gw = W - left - side - 64, gy = top + (tall ? 42 : 31), list = TABS[tab][1].split(' ');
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
        const x = gx + (k % cols) * cw + (k % cols ? 3 : 0), y = gy + Math.floor(k / cols) * ch + 3, w = cw - (k % cols ? 6 : 3), h = ch - 6, n = cart.get(item) ?? 0, own = game.goods[item] ?? 0, price = GOODS[item], can = (d: number) => bill + price * d <= game.money;
        const foot = tall ? 108 : 84, art = Math.min(w - 10, h - foot);
        box(x, y, w, h, 14, card);
        if (n) { c.strokeStyle = accent; c.lineWidth = 2.5; c.stroke(); }
        c.globalAlpha = n || can(1) ? 1 : 0.45;
        album.item(c, item, x + (w - art) / 2, y + 4, art);
        c.globalAlpha = 1;
        if (own) { const t = `${coins(own)}개`; write(c, '', 0, 0, 11.5, ink); const bw = c.measureText(t).width + 13; box(x + w - bw - 5, y + 5, bw, 20, 10, look.paper); write(c, t, x + w - 5 - bw / 2, y + 19, 11.5, accent, 'center'); }
        const ny = y + h - foot + (tall ? 18 : 13), ns = tall ? 15 : 12.5, wide = money(price, x + w - 8, ny, tall ? 13.5 : 11.5, gold);
        fit(item, x + 8, ny, ns, w - wide - 21, ink);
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
        album.item(c, name, dx + 12, y + 1, h - 2);
        const wide = money(GOODS[name] * n, dx + side - h - 9, mid + 5, type - 1, gold), room = side - h * 2 - wide - 30;
        write(c, String(n), dx + side - h - 14 - wide, mid + 5, type, accent, 'right');
        fit(name, dx + 15 + h, mid + 5, type, room - c.measureText(String(n)).width - 4, ink);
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
      write(c, packs ? '사기' : '재료를 담아 주세요', dx + side / 2, bottom + button / 2 + 6, tall ? 18 : 14, packs ? look.onAccent : soft, 'center');
      if (packs) zones.push({ x: dx + 12, y: bottom, w: side - 24, h: button, act: buy });
    });
  };

  return {
    mesh: plate.mesh,
    /** 지금 담아 둔 것 */
    cart: cart as ReadonlyMap<string, number>,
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

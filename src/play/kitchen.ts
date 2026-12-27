import * as THREE from 'three';
import { stage } from '../core/stage';
import { SPECIES } from '../dive/species';
import { createCooking } from './cooking';
import { EFFORT, ORDERS, coins, dishPrice, quote } from './economy';
import { type Menu, MENUS, canCook, consume, portions, share } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { isBare, isLearned, isOpen, seasoning, stocked } from './recipes';
import type { Game } from './save';
import { type Dish, type Report, createService, minutes, shiftTime } from './service';
import { caption, bolt, coin, cross, pager, sheet, tone, write } from './skin';
import { language } from './words';
import type { Sound } from './sound';

const clamp = THREE.MathUtils.clamp;

interface Day {
  /** 남은 에너지와 오늘이 며칠째인지 */
  energy: () => number; today: () => number;
  /** 영업을 시작했을 때, 요리 하나를 냈을 때, 영업이 끝났을 때 */
  opened: () => void; cooked: () => void; closed: (report: Report) => void;
}

/** 주방: 가진 재료로 오늘 낼 메뉴와 개수를 고르고 영업을 시작하면 손님의 주문이 하나씩 들어온다 */
export function createKitchen(renderer: THREE.WebGLRenderer, album: Album, game: Game, sound: Sound, day: Day) {
  const plate = new Plate(100, 100);
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, page = 0, pages = 1, dark = false, list: number[] = [], stale = false, ending = 0;
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];
  const plan = new Map<number, number>(); // 오늘 낼 메뉴와 개수

  const picked = () => [...plan.values()].reduce((sum, n) => sum + n, 0);
  /** 받을 수 있는 주문. 에너지가 모자라면 그만큼만 */
  const most = () => Math.min(ORDERS, Math.ceil(day.energy() / EFFORT.cook));
  /** 고른 접시마다 부재료를 나눈다. 부재료가 꼭 있어야 하는 요리에 먼저 주고, 모자라면 양념 없이 만든다. left는 남는 부재료 */
  const deal = () => {
    const left = { ...game.goods }, dishes = new Map<number, Dish[]>();
    for (const bare of [false, true]) for (const [i, n] of plan) {
      const menu = MENUS[i];
      if (isBare(menu) !== bare) continue;
      dishes.set(i, Array.from({ length: n }, () => {
        const plain = bare && !stocked(menu, left);
        if (!plain) for (const name of seasoning(menu)) left[name]--;
        return { menu, plain };
      }));
    }
    return { left, dishes };
  };
  let split = deal();
  const used = (id: string) => [...plan].reduce((sum, [j, k]) => sum + MENUS[j].needs.reduce((a, o) => a + (o.s.id === id ? share(MENUS[j], o.n) * k : 0), 0), 0);
  /** 다른 메뉴에 쓰기로 한 것을 뺀 재료로 더 만들 수 있는 접시 수 */
  const spare = (i: number) => {
    const m = MENUS[i], fish = portions(m, game, used);
    if (isBare(m)) return fish;
    const mine = { ...game.goods }; // 양념 없이도 되는 요리는 부재료를 양보한다
    for (const [j, n] of plan) if (!isBare(MENUS[j])) for (const name of seasoning(MENUS[j])) mine[name] -= n;
    return Math.min(fish, ...seasoning(m).map((name) => mine[name] ?? 0));
  };
  const room = (i: number) => Math.max(0, Math.min(spare(i), most() - picked()));
  const change = (i: number, d: number) => {
    if (d > 0 && !room(i)) return;
    const n = (plan.get(i) ?? 0) + d;
    if (n > 0) plan.set(i, n); else plan.delete(i);
    split = deal();
    sound.tick();
  };
  const sold = (name: string) => (game.soldDay === day.today() ? game.sold[name] ?? 0 : 0);
  const pay = (dishes: Dish[]) => dishes.reduce((sum, { menu, plain }, k) => sum + quote(dishPrice(menu, plain), sold(menu.name) + k), 0);
  /** 하나 더 고르면 양념 없이 만들게 되는지 */
  const plainNext = (m: Menu) => isBare(m) && !stocked(m, split.left);
  const orders = () => [...split.dishes.values()].flat();

  const service = createService(album, sound);
  // 재료는 다 만들었을 때 줄어든다. 도중에 그만두면 그대로 남는다
  const session = createCooking(renderer, album, sound, service, game.goods, ({ menu: m, plain }) => {
    const bill = service.last;
    consume(m, game);
    if (!plain) for (const name of seasoning(m)) game.goods[name] = Math.max(0, (game.goods[name] ?? 0) - 1);
    if (game.soldDay !== day.today()) [game.soldDay, game.sold] = [day.today(), {}];
    game.sold[m.name] = sold(m.name) + 1;
    game.money += bill.pay + bill.tip;
    day.cooked();
  }, () => finish());
  const start = () => {
    const menus = orders();
    if (!menus.length) return;
    service.start(menus, dark, sold);
    session.open(menus[0], dark);
    ending = 0;
    day.opened();
    sound.door(true);
  };
  /** 영업을 끝내고 정산으로 넘어간다. 화면이 어두워질 때까지 주방은 그대로 둔다 */
  const finish = () => { if (ending < 0) return; ending = -1; day.closed(service.close()); };
  let swallow = false; // 과정에서 누른 손가락을 떼는 것이 목록을 누르지 않게 한다

  const draw = () => {
    plate.mesh.visible = open && !session.active; // 영업하는 동안에는 3D 주방이 화면을 채운다
    if (session.active) return session.refresh();
    const W = plate.w, H = plate.h, tall = W > 640 && H > 520;
    const look = tone(dark), { ink, soft, card, accent } = look, gold = dark ? '#ffd873' : '#a8690e', pale = dark ? 'rgba(127,208,220,0.22)' : 'rgba(31,127,140,0.16)', dim = dark ? 'rgba(255,255,255,0.1)' : 'rgba(110,90,60,0.14)';
    const side = tall ? 316 : Math.min(260, W * 0.36);
    const gx = 20, gy = H < 520 ? 56 : 76, gw = W - side - 60, cols = Math.max(2, Math.floor(gw / (tall ? 158 : 124)));
    const fits = (foot: number) => Math.max(1, Math.floor((H - gy - foot) / (tall ? 172 : 122))), many = tall || list.length > cols * fits(20); // 쪽을 넘겨야 하면 그 자리를 비워 둔다
    const gh = H - gy - (many ? 48 : 20), rows = fits(many ? 48 : 20), cw = gw / cols, ch = gh / rows, per = cols * rows;
    pages = Math.max(1, Math.ceil(list.length / per));
    page = Math.min(page, pages - 1);
    zones = [];
    plate.draw((c) => {
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      /** 폭을 넘는 이름은 글씨를 줄인다 */
      const fit = (t: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign = 'left') => {
        write(c, '', x, y, size, color, align);
        write(c, t, x, y, size * Math.min(1, width / c.measureText(t).width), color, align);
      };
      /** 동전과 금액. x는 오른쪽 끝 */
      const money = (n: number, x: number, y: number, size: number, color: string) => { const text = coins(n); write(c, text, x, y, size, color, 'right'); const w = c.measureText(text).width; coin(c, x - w - size * 0.72, y - size * 0.35, size * 0.5); return w + size * 1.3; };
      /** 더하고 빼는 둥근 단추 */
      const knob = (x: number, y: number, r: number, plus: boolean, live: boolean, act: () => void) => {
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = live ? (plus ? accent : pale) : dim; c.fill();
        c.strokeStyle = live ? (plus ? look.onAccent : accent) : soft; c.lineWidth = 2.6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - r * 0.42, y); c.lineTo(x + r * 0.42, y); if (plus) { c.moveTo(x, y - r * 0.42); c.lineTo(x, y + r * 0.42); } c.stroke();
        if (live) zones.unshift({ x: x - r - 5, y: y - r - 5, w: r * 2 + 10, h: r * 2 + 10, act }); // 카드보다 먼저 눌린다
      };
      sheet(c, W, H, 22, look);
      write(c, '오늘의 메뉴', 28, tall ? 47 : 40, tall ? 25 : 21, ink);
      const after = 28 + c.measureText('오늘의 메뉴').width + 16;
      cross(c, W - 40, tall ? 38 : 33, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 52, act: () => { open = false; } });
      const power = `${Math.ceil(day.energy())}   한 번에 ${EFFORT.cook}`; // 남은 에너지
      write(c, power, W - 74, tall ? 44 : 38, 14.5, soft, 'right');
      const until = W - 74 - c.measureText(power).width - 13;
      bolt(c, until, tall ? 39 : 33, 9, '#f2a51e');
      fit('낼 요리와 개수를 골라 주세요', after, tall ? 46 : 39, 15, until - after - 24, soft);

      list.slice(page * per, page * per + per).forEach((i, k) => {
        const m = MENUS[i], x = gx + (k % cols) * cw + 4, y = gy + Math.floor(k / cols) * ch + 4, w = cw - 8, h = ch - 8, n = plan.get(i) ?? 0, more = room(i), foot = tall ? 78 : 56, size = Math.min(w - 12, h - foot);
        box(x, y, w, h, 16, card);
        if (n) { c.strokeStyle = accent; c.lineWidth = 2.5; c.stroke(); }
        album.dish(c, i, x + (w - size) / 2, y + 4, size, n || more ? 1 : 0.4);
        const icon = Math.min(tall ? 28 : 21, (h - foot - (language() === 'ko' ? 10 : tall ? 28 : 22)) / m.needs.length + 3); // 이름과 겹치지 않게
        m.needs.forEach(({ s }, j) => album.creature(c, SPECIES.indexOf(s), x + 5, y + 5 + j * (icon - 3), icon, true)); // 드는 재료
        const bare = n ? split.dishes.get(i)!.some((d) => d.plain) : plainNext(m); // 부재료가 모자라 양념 없이 만드는 것
        if (bare && game.trader) { const t = n && !split.dishes.get(i)!.every((d) => d.plain) ? '일부 양념 없이' : '양념 없이'; write(c, '', 0, 0, 12, ink); const bw = c.measureText(t).width + 14; box(x + w - bw - 6, y + 6, bw, 21, 10.5, look.paper); write(c, t, x + w - 6 - bw / 2, y + 20.5, 12, accent, 'center'); }
        const name = y + h - foot + (tall ? 19 : 14), size2 = tall ? 14.5 : 12;
        caption(c, m.name, x + 9, name, tall ? 16 : 13, w - 22 - size2 * 3.6, n || more ? ink : soft);
        money(quote(dishPrice(m, bare), sold(m.name)), x + w - 9, name, size2, gold);
        const r = tall ? 18 : 14, by = y + h - r - (tall ? 10 : 7);
        knob(x + 9 + r, by, r, false, n > 0, () => change(i, -1));
        knob(x + w - 9 - r, by, r, true, more > 0, () => change(i, 1));
        if (n) write(c, String(n), x + w / 2, by + (tall ? 8 : 6.5), tall ? 22 : 18, accent, 'center');
        else fit(more ? `최대 ${more}개` : spare(i) ? '주문 마감' : '재료 없음', x + w / 2, by + 5, tall ? 13.5 : 11.5, w - r * 4 - 26, soft, 'center');
        if (more) zones.push({ x, y, w, h, act: () => change(i, 1) });
      });
      if (!list.length) {
        fit('아직 만들 수 있는 요리가 없어요', gx + gw / 2, gy + gh / 2 - 6, 18, gw, ink, 'center');
        const unread = MENUS.some((m) => !isLearned(m, game.books) && canCook(m, game)); // 책이 있으면 쓸 수 있는 해산물을 가지고 있다
        fit(unread ? '상인의 레시피북을 사면 새 요리를 만들 수 있어요' : game.trader ? '해산물과 부재료를 모두 갖춰야 만들 수 있어요' : '부재료가 없으면 회와 스테이크만 만들 수 있어요', gx + gw / 2, gy + gh / 2 + 22, 15, gw, soft, 'center');
      }
      if (pages > 1) for (const { d, ...zone } of pager(c, gx + gw / 2, H - 27, page, pages, look)) zones.push({ ...zone, act: () => { page = clamp(page + d, 0, pages - 1); } });

      // 오늘의 메뉴판
      const dx = W - side - 20, dy = gy + 4, dh = H - gy - 23, count = picked(), button = tall ? 54 : 42, bottom = dy + dh - button - (tall ? 12 : 9), line = tall ? 27 : 20, sums = bottom - line * 3 - (tall ? 12 : 4);
      box(dx, dy, side, dh, 18, card);
      const rows = [...plan], step = Math.min(tall ? 44 : 30, (sums - dy - 14) / Math.max(rows.length, 1));
      if (!rows.length) {
        fit('아직 고른 메뉴가 없어요', dx + side / 2, dy + (sums - dy) / 2 - 2, tall ? 17 : 15, side - 24, ink, 'center');
        fit('재료가 겹치면 남은 만큼만 고를 수 있어요', dx + side / 2, dy + (sums - dy) / 2 + 22, tall ? 14 : 12.5, side - 24, soft, 'center');
      }
      rows.forEach(([i, n], k) => {
        const y = dy + 8 + k * step, size = Math.min(step - 1, 40), mid = y + step / 2 + 5, type = Math.min(tall ? 16 : 14, step * 0.62);
        album.dish(c, i, dx + 12, y + (step - size) / 2, size);
        const wide = money(pay(split.dishes.get(i)!), dx + side - 16, mid, type * 0.92, gold);
        write(c, `${n}개`, dx + side - 24 - wide, mid, type, accent, 'right');
        fit(MENUS[i].name, dx + 18 + size, mid, type, side - size - wide - 66 - type, ink);
      });
      c.fillStyle = dim; c.fillRect(dx + 16, sums, side - 32, 1.5);
      const total = rows.reduce((sum, [i]) => sum + pay(split.dishes.get(i)!), 0), type = tall ? 16 : 13.5;
      ([['주문', `${count} / ${most()}`], ['영업 시간', count ? minutes(shiftTime(orders())) : '0:00'], ['예상 수입', total]] as const).forEach(([name, value], k) => {
        const y = sums + line * (k + 1) - (tall ? 3 : 4);
        write(c, name, dx + 18, y, type, soft);
        if (typeof value === 'number') money(value, dx + side - 18, y, type, gold); else write(c, value, dx + side - 18, y, type, ink, 'right');
      });
      box(dx + 14, bottom, side - 28, button, button / 2, count ? accent : dim);
      write(c, count ? '영업 시작' : '메뉴를 골라 주세요', dx + side / 2, bottom + button / 2 + 6, tall ? 19 : 16, count ? look.onAccent : soft, 'center');
      if (count) zones.push({ x: dx + 14, y: bottom, w: side - 28, h: button, act: start });
    });
  };

  return {
    meshes: [plate.mesh],
    get open() { return open; },
    /** 영업하는 중. 화면에는 3D 주방만 보인다 */
    get cooking() { return session.active; },
    toggle(night: boolean): void {
      if (session.active) { if (!session.back()) session.quit(); return; } // 들여다보던 찬장에서 물러나거나, 하던 요리를 그만둔다
      open = !open;
      dark = night;
      plate.mesh.visible = open;
      if (!open) return;
      plan.clear();
      split = deal();
      page = 0;
      const worth = (i: number) => dishPrice(MENUS[i], plainNext(MENUS[i]));
      list = MENUS.map((_, i) => i).filter((i) => isOpen(MENUS[i], game) && canCook(MENUS[i], game)).sort((a, b) => worth(b) - worth(a));
      this.layout();
    },
    /** 화면이 어두워진 사이에 주방을 치운다 */
    leave(): void { service.stop(); session.close(); ending = 0; open = plate.mesh.visible = false; },
    layout(): void {
      plate.resize(Math.min(1080, stage.w - 20), Math.min(680, stage.h - 24));
      plate.mesh.position.set(Math.round(stage.w / 2), Math.round(stage.h / 2), 0);
      if (open) draw();
    },
    /** 과정을 하는 동안에는 누르는 순간에 반응한다 */
    hold(x: number, y: number): void {
      swallow = session.active;
      if (swallow && ending >= 0) session.hold(x, y);
    },
    drag(x: number, y: number): void { if (session.active) session.drag(x, y); },
    release(): void { session.release(); },
    key(code: string, down: boolean): boolean { return session.active && ending >= 0 && session.key(code, down); },
    press(x: number, y: number): void {
      if (swallow) return;
      const px = x - plate.mesh.position.x + plate.w / 2, py = y - (stage.h - plate.mesh.position.y) + plate.h / 2;
      if (px < 0 || py < 0 || px > plate.w || py > plate.h) open = false; // 바깥을 누르면 닫는다
      else zones.find((z) => px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h)?.act();
      plate.mesh.visible = open && !session.active;
      if (open && !session.active) draw();
    },
    /** 메뉴 사진이 새로 읽혔다 */
    refresh(): void { if (open && !session.active) stale = true; },
    turn(d: number): void {
      if (session.active) return;
      page = clamp(page + d, 0, pages - 1);
      draw();
    },
    update(dt: number): void {
      plate.mesh.visible = open && !session.active;
      if (service.on && ending >= 0) {
        if (service.update(dt)) session.stop('손님이 기다리다 떠났어요');
        if (service.late && session.making) session.stop('영업 시간이 끝났어요');
        if (service.over && !session.making && (ending += dt) > 1.3) finish();
      }
      session.update(dt);
      if (stale) { stale = false; if (open) draw(); }
    },
    /** 영업하는 동안에는 3D 주방을 화면 가득 그린다 */
    render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void { if (open) session.render(renderer, camera); },
  };
}

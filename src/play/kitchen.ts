import * as THREE from 'three';
import { stage } from '../core/stage';
import { SPECIES } from '../dive/species';
import { createCooking } from './cooking';
import { EFFORT, coins, dishPrice } from './economy';
import { type Menu, MENUS, canCook } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { isOpen, seasoning } from './recipes';
import { bolt, cross, framed, lock, pager, tone, write } from './skin';
import type { Sound } from './sound';

const COOK = 1.9; // 바로 만들 때 걸리는 시간(초)
const clamp = THREE.MathUtils.clamp;

interface Store { owned: Record<string, number>; seen: Set<string>; dishes: Record<string, number>; trader: boolean }

/** 주방: 잡아 온 해산물로 도감의 메뉴를 만든다. energy는 남은 에너지, cooked는 요리 하나를 마쳤을 때 */
export function createKitchen(renderer: THREE.WebGLRenderer, album: Album, store: Store, sound: Sound, energy: () => number, cooked: () => void) {
  const plate = new Plate(100, 100), pan = new Plate(200, 200); // pan: 조리하는 모습만 따로 그려 가볍게 움직인다
  plate.mesh.visible = pan.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  pan.mesh.renderOrder = 6;
  let open = false, page = 0, pages = 1, chosen = 0, dark = false, all = false, list: number[] = [];
  let stale = false; // 사진이 새로 읽혀 다시 그려야 한다
  let cooking = -1; // cooking: 조리를 시작한 뒤 흐른 시간
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];

  const known = (i: number) => store.seen.has(MENUS[i].main.id);
  const able = (m: Menu) => isOpen(m, store.trader) && canCook(m, store.owned);
  const ready = () => MENUS.map((_, i) => i).filter((i) => able(MENUS[i]));
  /** 목록은 펼치거나 탭을 누를 때만 다시 정한다. 만들 때마다 자리가 바뀌면 누르기 어렵다 */
  const sort = (everything: boolean) => {
    const now = ready();
    all = everything;
    page = 0;
    const met = MENUS.map((_, i) => i).filter((i) => known(i) && !now.includes(i)), free = (i: number) => isOpen(MENUS[i], store.trader);
    list = all ? [...now, ...met.filter(free), ...met.filter((i) => !free(i)), ...MENUS.map((_, i) => i).filter((i) => !known(i) && !now.includes(i))] : now;
    if (list.length && !list.includes(chosen)) chosen = list[0];
  };
  /** 재료를 쓰고 접시 수를 바로 적는다 */
  const put = (m: Menu, plates: number) => {
    for (const { s, n } of m.needs) store.owned[s.id] -= n;
    store.dishes[m.name] = (store.dishes[m.name] ?? 0) + plates;
    cooked();
  };
  /** 한 번 만들어 본 요리는 과정을 건너뛸 수 있다 */
  const quick = () => {
    const m = MENUS[chosen];
    if (cooking >= 0 || !able(m)) return;
    put(m, m.makes);
    cooking = 0;
    sound.sizzle(COOK);
  };
  // 재료는 다 만들었을 때 줄어든다. 도중에 그만두면 그대로 남는다
  const session = createCooking(renderer, album, sound, (m, perfect) => put(m, m.makes + (perfect ? 1 : 0)));
  let swallow = false; // 과정에서 누른 손가락을 떼는 것이 목록을 누르지 않게 한다

  const draw = () => {
    plate.mesh.visible = open && !session.active; // 요리하는 동안에는 3D 주방이 화면을 채운다
    if (session.active) return session.refresh();
    const W = plate.w, H = plate.h, wide = W > 640, tall = wide && H > 520;
    const look = tone(dark), { ink, soft, card, accent } = look;
    const side = wide ? (tall ? 316 : 290) : W - 40, below = wide ? 0 : 250;
    const gx = 20, gy = H < 520 ? 58 : 68, gw = wide ? W - side - 60 : W - 40, gh = H - gy - below - (H < 520 ? 44 : 54);
    const cols = Math.max(3, Math.floor(gw / 122)), rows = Math.max(1, Math.floor(gh / 122)), cw = gw / cols, ch = gh / rows, per = cols * rows;
    pages = Math.max(1, Math.ceil(list.length / per));
    page = Math.min(page, pages - 1);
    const shown = list.slice(page * per, page * per + per);
    zones = [];
    plate.draw((c) => {
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      /** 폭을 넘는 이름은 글씨를 줄인다 */
      const fit = (t: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign) => {
        write(c, '', x, y, size, color, align);
        write(c, t, x, y, size * Math.min(1, width / c.measureText(t).width), color, align);
      };
      framed(c, 1, 1, W - 2, H - 2, 26, look, 9);
      write(c, '주방', 28, 44, 24, ink);
      cross(c, W - 40, 36, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 52, act: () => { open = false; } });
      const now = ready();
      let tx = 88;
      for (const [label, everything] of [[`만들 수 있는 요리 ${now.length}`, false], [`전체 ${MENUS.length}`, true]] as const) {
        write(c, '', 0, 0, 14.5, ink);
        const w = c.measureText(label).width + 28, on = all === everything;
        box(tx, 21, w, 32, 16, on ? accent : card);
        write(c, label, tx + w / 2, 42, 14.5, on ? look.onAccent : ink, 'center');
        zones.push({ x: tx, y: 14, w, h: 46, act: () => sort(everything) });
        tx += w + 8;
      }

      if (W > 640) { // 남은 에너지
        const text = `${Math.ceil(energy())}   요리 한 번에 ${EFFORT.cook}`;
        write(c, text, W - 74, 42, 14.5, soft, 'right');
        bolt(c, W - 74 - c.measureText(text).width - 13, 37, 9, '#f2a51e');
      }
      shown.forEach((i, k) => {
        const m = MENUS[i], x = gx + (k % cols) * cw + 3, y = gy + Math.floor(k / cols) * ch + 3, w = cw - 6, h = ch - 6, size = Math.min(w - 8, h - 28), can = able(m), n = store.dishes[m.name] ?? 0;
        box(x, y, w, h, 14, card);
        if (i === chosen) { c.strokeStyle = accent; c.lineWidth = 2; c.stroke(); }
        if (known(i)) album.dish(c, i, x + (w - size) / 2, y + 3, size, can ? 1 : 0.4);
        else album.creature(c, SPECIES.indexOf(m.main), x + (w - size) / 2, y + 3, size, false);
        fit(known(i) ? m.name : '???', x + w / 2, y + h - 10, 13.5, w - 12, can ? ink : soft, 'center');
        if (known(i) && !isOpen(m, store.trader)) lock(c, x + 16, y + 18, 8, soft);
        if (n) {
          const label = String(n), bw = 15 + label.length * 7;
          box(x + w - bw - 5, y + 5, bw, 20, 10, accent);
          write(c, label, x + w - 5 - bw / 2, y + 19.5, 12, look.onAccent, 'center');
        }
        zones.push({ x, y, w, h, act: () => { chosen = i; } });
      });
      if (!list.length) {
        write(c, '아직 만들 수 있는 요리가 없어요', gx + gw / 2, gy + gh / 2 - 6, 18, ink, 'center');
        write(c, store.trader ? '바다에서 재료를 잡아 오세요' : '상인이 오기 전에는 해산물만으로 만드는 요리만 할 수 있어요', gx + gw / 2, gy + gh / 2 + 22, 15, soft, 'center');
      }
      if (pages > 1) for (const { d, ...zone } of pager(c, gx + gw / 2, gy + gh + 28, page, pages, look)) zones.push({ ...zone, act: () => { page = clamp(page + d, 0, pages - 1); } });

      // 고른 요리: 그림, 재료, 만들기
      const m = MENUS[chosen], seen = known(chosen), free = isOpen(m, store.trader), can = able(m), made = store.dishes[m.name] ?? 0;
      const dx = wide ? W - side - 20 : 20, dy = wide ? gy + 3 : H - below - 2, dh = wide ? H - gy - 23 : below - 16, art = tall ? 164 : 84;
      box(dx, dy, side, dh, 18, card);
      const ax = tall ? dx + (side - art) / 2 : dx + 12, ay = dy + (tall ? 8 : 6);
      pan.resize(art, art);
      pan.mesh.position.set(plate.mesh.position.x - W / 2 + ax + art / 2, plate.mesh.position.y + H / 2 - ay - art / 2, 0);
      if (cooking < 0) { if (seen) album.dish(c, chosen, ax, ay, art, can || made ? 1 : 0.4); else album.creature(c, SPECIES.indexOf(m.main), ax, ay, art, false); }
      const nx = tall ? dx + side / 2 : dx + art + 24, align = tall ? 'center' : 'left', room = tall ? side - 30 : side - art - 36;
      let y = tall ? dy + art + 32 : dy + 38;
      fit(seen ? m.name : '???', nx, y, 22, room, ink, align);
      fit(seen ? `${made ? `만들어 둔 요리 ${made}접시` : m.makes > 1 ? `한 번에 ${m.makes}접시` : '처음 만드는 요리'}   한 접시 ${coins(dishPrice(m, !store.trader && free))}코인` : '재료를 먼저 찾아야 해요', nx, (y += 25), 14, room, made ? accent : soft, align);

      const button = tall ? 52 : 42, bottom = dy + dh - button - 12, top = tall ? y + 14 : dy + art + 6, lines = m.needs.length;
      // 양념과 부재료
      const spices = seen && (store.trader || !free) ? seasoning(m) : [], across = tall ? 3 : spices.length, cell = (side - 20) / Math.max(4, across), high = tall ? 74 : 50, deep = spices.length ? Math.ceil(spices.length / across) * high + (tall ? 24 : 0) : 0, sy = bottom - deep - 6;
      if (tall && spices.length) write(c, '양념과 부재료', dx + 18, sy + 14, 14, soft);
      spices.forEach((name, k) => {
        const w = tall ? (side - 20) / 3 : cell, size = high - 20, x = dx + 10 + (k % across) * w + w / 2, yy = sy + (tall ? 22 : 0) + Math.floor(k / across) * high;
        album.item(c, name, x - size / 2, yy, size);
        fit(name, x, yy + high - 8, tall ? 13 : 11.5, w - 4, ink, 'center');
      });
      const pair = lines > 2 || (!tall && lines > 1), step = Math.min(tall ? 48 : 40, (sy - top - 4) / (pair ? Math.ceil(lines / 2) : lines));
      m.needs.forEach(({ s, n }, k) => {
        const have = store.owned[s.id] ?? 0, ok = have >= n, met = store.seen.has(s.id), size = Math.min(step - 2, 46), half = side / 2 - 8;
        const x = dx + 14 + (pair ? (k % 2) * half : 0), yy = top + (pair ? Math.floor(k / 2) : k) * step, end = pair ? x + half - 10 : dx + side - 20;
        album.creature(c, SPECIES.indexOf(s), x, yy, size, met);
        fit(met ? s.name : '???', x + size + 8, yy + size / 2 + 5, tall ? 16 : 14, end - x - size - (pair ? 44 : 60), ink, 'left');
        write(c, `${have} / ${n}`, end, yy + size / 2 + 5, tall ? 16 : 14, ok ? accent : '#d8583c', 'right');
      });
      const busy = cooking >= 0, live = can && !busy, twice = live && made > 0, half = twice ? (side - 36) / 2 : side - 28;
      box(dx + 14, bottom, half, button, button / 2, live ? accent : dark ? 'rgba(255,255,255,0.1)' : 'rgba(110,90,60,0.14)');
      write(c, busy ? '만드는 중' : can ? '요리하기' : seen && !free ? '상인이 오면 만들 수 있어요' : '재료가 모자라요', dx + 14 + half / 2, bottom + button / 2 + 6, tall ? 18 : 16, live ? look.onAccent : soft, 'center');
      if (live) zones.push({ x: dx + 14, y: bottom, w: half, h: button, act: () => { session.begin(m, dark, !store.trader); draw(); } });
      if (twice) {
        box(dx + 22 + half, bottom, half, button, button / 2, dark ? 'rgba(127,208,220,0.22)' : 'rgba(31,127,140,0.16)');
        write(c, '바로 만들기', dx + 22 + half * 1.5, bottom + button / 2 + 6, tall ? 17 : 15, accent, 'center');
        zones.push({ x: dx + 22 + half, y: bottom, w: half, h: button, act: quick });
      }
    });
  };

  /** 불 위의 냄비와 김, 다 되면 튀어나오는 요리 */
  const animate = (t: number) => pan.draw((c) => {
    const S = pan.w / 200, done = t - COOK;
    c.scale(S, S);
    if (done < 0) {
      const shake = Math.sin(t * 38) * 1.4, lift = Math.abs(Math.sin(t * 9)) * 5;
      for (let i = 0; i < 5; i++) { // 불꽃
        const h = 17 + 7 * Math.sin(t * 17 + i * 2.1), x = 64 + i * 18;
        for (const [k, color] of [[1, '#f0803a'], [0.55, '#ffd35a']] as const) { c.beginPath(); c.moveTo(x - 8 * k, 176); c.quadraticCurveTo(x - 9 * k, 176 - h * 0.5 * k, x, 176 - h * k); c.quadraticCurveTo(x + 9 * k, 176 - h * 0.5 * k, x + 8 * k, 176); c.fillStyle = color; c.fill(); }
      }
      c.save();
      c.translate(shake, 0);
      const metal = dark ? '#8a93b4' : '#5f6f78';
      c.fillStyle = metal;
      c.beginPath(); c.roundRect(46, 96, 108, 58, [6, 6, 26, 26]); c.fill();
      for (const x of [30, 154]) { c.beginPath(); c.roundRect(x, 106, 16, 10, 5); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,0.22)';
      c.beginPath(); c.roundRect(56, 104, 10, 38, 5); c.fill();
      c.translate(0, -lift);
      c.fillStyle = dark ? '#a4adcb' : '#74858e';
      c.beginPath(); c.moveTo(44, 94); c.quadraticCurveTo(100, 66, 156, 94); c.closePath(); c.fill();
      c.beginPath(); c.arc(100, 76, 7, 0, 7); c.fillStyle = '#d8583c'; c.fill();
      c.restore();
      c.lineWidth = 7;
      c.lineCap = 'round';
      for (let i = 0; i < 4; i++) { // 김
        const k = (t * 0.8 + i * 0.25) % 1, x = 70 + i * 20, y = 70 - k * 56;
        c.strokeStyle = dark ? `rgba(230,236,255,${0.4 * Math.sin(k * Math.PI)})` : `rgba(150,140,128,${0.42 * Math.sin(k * Math.PI)})`;
        c.beginPath(); c.moveTo(x, y + 12); c.bezierCurveTo(x + 9, y + 4, x - 9, y - 4, x, y - 12); c.stroke();
      }
    } else {
      const k = Math.min(1, done / 0.45), size = 200 * (1 + 0.16 * Math.sin(k * Math.PI)) * Math.min(1, 0.5 + k);
      album.dish(c, chosen, 100 - size / 2, 100 - size / 2, size);
      for (let i = 0; i < 9; i++) { // 반짝임
        const a = i * 0.7, r = 40 + 62 * k, s = 5 * (1 - done / 0.8);
        if (s <= 0) break;
        const x = 100 + Math.cos(a) * r, y = 100 + Math.sin(a) * r * 0.86;
        c.beginPath();
        for (let j = 0; j < 8; j++) { const b = j * Math.PI / 4, q = j % 2 ? s * 0.35 : s * 1.5; c.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); }
        c.closePath();
        c.fillStyle = '#f6bc3c';
        c.fill();
      }
    }
  });

  return {
    meshes: [plate.mesh, pan.mesh],
    get open() { return open; },
    /** 조리하는 모습을 보여 주는 중 */
    get busy() { return session.active || cooking >= 0; },
    /** 직접 요리하는 중 */
    get cooking() { return session.active; },
    toggle(night: boolean): void {
      if (session.active) { if (!session.back()) session.quit(); return draw(); } // 들여다보던 찬장에서 물러나거나, 과정을 그만두고 목록으로
      if (cooking >= 0) return;
      open = !open;
      dark = night;
      plate.mesh.visible = open;
      if (!open) return;
      sort(!ready().length && Object.keys(store.dishes).length > 0);
      this.layout();
    },
    layout(): void {
      plate.resize(Math.min(1080, stage.w - 20), Math.min(680, stage.h - 24));
      plate.mesh.position.set(Math.round(stage.w / 2), Math.round(stage.h / 2), 0);
      if (open) draw();
    },
    /** 과정을 하는 동안에는 누르는 순간에 반응한다 */
    hold(x: number, y: number): void {
      swallow = session.active;
      if (!swallow) return;
      session.hold(x, y);
      if (!session.active) draw();
    },
    drag(x: number, y: number): void { if (session.active) session.drag(x, y); },
    release(): void { session.release(); },
    key(code: string, down: boolean): boolean {
      if (!session.active) return false;
      const used = session.key(code, down);
      if (!session.active) draw();
      return used;
    },
    press(x: number, y: number): void {
      if (cooking >= 0 || swallow) return;
      const px = x - plate.mesh.position.x + plate.w / 2, py = y - (stage.h - plate.mesh.position.y) + plate.h / 2;
      if (px < 0 || py < 0 || px > plate.w || py > plate.h) open = false; // 바깥을 누르면 닫는다
      else zones.find((z) => px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h)?.act();
      plate.mesh.visible = open && !session.active;
      if (open && !session.active) draw();
    },
    /** 메뉴 사진이 새로 읽혔다 */
    refresh(): void { if (open && !session.active && cooking < 0) stale = true; },
    turn(d: number): void {
      if (cooking >= 0 || session.active) return;
      page = clamp(page + d, 0, pages - 1);
      draw();
    },
    update(dt: number): void {
      pan.mesh.visible = open && cooking >= 0;
      plate.mesh.visible = open && !session.active;
      session.update(dt);
      if (stale) { stale = false; if (open) draw(); }
      if (cooking < 0) return;
      const before = cooking;
      cooking += dt;
      if (before < COOK && cooking >= COOK) sound.dish(false);
      if (cooking > COOK + 0.8) { cooking = -1; pan.mesh.visible = false; if (open) draw(); } else animate(cooking);
    },
    /** 요리하는 동안에는 3D 주방을 화면 가득 그린다 */
    render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void { if (open) session.render(renderer, camera); },
  };
}

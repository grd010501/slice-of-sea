import * as THREE from 'three';
import { stage } from '../core/stage';
import { BURNT, TIP, coins, dishPrice, quote } from './economy';
import type { Menu } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { stepsOf } from './recipes';
import { CRAFT } from './techniques';
import { coin, tone, write } from './skin';
import { language, tr, halve } from './words';
import type { Sound } from './sound';

/** 만들기로 한 한 접시. plain은 양념 없이 */
export interface Dish { menu: Menu; plain: boolean }

const PLATING = 3.5; // 완성된 모습을 보는 시간
/** 요리 하나를 만드는 데 보통 걸리는 시간(초) */
export const cookTime = (m: Menu, plain: boolean): number => {
  const steps = stepsOf(m, plain), tools = new Set(steps.map((s) => s.on)).size;
  return PLATING + CRAFT.tools.pace[0] + CRAFT.tools.pace[1] * (tools + steps.reduce((n, s) => n + s.items.length, 0)) + steps.reduce((sum, { kind, items }) => sum + CRAFT[kind].pace[0] + CRAFT[kind].pace[1] * items.length, 0);
};
/** 영업 전체의 제한 시간(초). 보통 속도보다 절반쯤 넉넉하다 */
export const shiftTime = (plan: Dish[]): number => 10 * Math.ceil((25 + plan.reduce((sum, { menu, plain }) => sum + cookTime(menu, plain) * 1.5 + 3, 0)) / 10);
export const minutes = (seconds: number): string => `${Math.floor(Math.ceil(seconds) / 60)}:${String(Math.ceil(seconds) % 60).padStart(2, '0')}`;

const QUEUE = 3; // 한꺼번에 걸리는 주문서
/** 다음 주문까지의 시간: 요리 시간에 곱하는 비율과 폭, 가장 짧고 긴 시간(초) */
const GAP = { part: 0.3, spread: 0.25, least: 6, most: 22 } as const;

export interface Order extends Dish {
  price: number;
  time: number; // 만드는 데 보통 걸리는 시간
  limit: number; left: number; // 손님이 기다려 주는 시간과 남은 시간
  state: 'wait' | 'cook' | 'done' | 'gone';
  t: number; // 이 상태가 된 뒤 흐른 시간
}
/** cut은 덜 익거나 너무 익혀서 깎인 돈 */
export interface Pay { pay: number; tip: number; cut: number }
export interface Report { rows: { name: string; plates: number; pay: number }[]; tips: number; cut: number; missed: number }

/** 영업: 고른 접시마다 주문서 하나가 사이를 두고 하나씩 들어와 왼쪽에 걸린다. 주문마다, 그리고 영업 전체에 제한 시간이 있다 */
export function createService(album: Album, sound: Sound) {
  const group = new THREE.Group(), watch = new Plate(176, 50);
  watch.mesh.renderOrder = 2;
  group.add(watch.mesh);
  const spare: Plate[] = [], slips = new Map<Order, { plate: Plate; key: string; y: number }>();
  let on = false, dark = false, coming: Order[] = [], hung: Order[] = [], total = 0, left = 0, gap = 0, count = 0, time = 0, key = '', last: Pay = { pay: 0, tip: 0, cut: 0 }, report: Report = { rows: [], tips: 0, cut: 0, missed: 0 };
  const low = () => stage.h < 520, wide = () => (low() ? 122 : 176), tall = () => (low() ? 84 : 116), head = () => (low() ? 42 : 50);
  const waiting = () => hung.filter((o) => o.state === 'wait' || o.state === 'cook');
  const turn = (o: Order, state: Order['state']) => { o.state = state; o.t = 0; };

  const arrive = () => {
    const o = coming.shift()!, ahead = waiting().reduce((sum, p) => sum + p.time, 0);
    o.left = o.limit = 5 * Math.ceil((16 + o.time * 1.6 + ahead * 1.1) / 5); // 앞에 밀린 요리만큼 더 기다려 준다
    hung.push(o);
    gap = THREE.MathUtils.clamp(o.time * (GAP.part + Math.random() * GAP.spread), GAP.least, GAP.most); // 이 요리를 다 만들기 전에 다음 주문이 들어온다
    sound.order();
  };

  const paint = (o: Order, plate: Plate) => plate.draw((c) => {
    const w = plate.w, h = plate.h, s = low(), look = tone(dark), cook = o.state === 'cook', part = o.left / o.limit, hurry = part < 0.25, r = s ? 9 : 12;
    const ink = '#463c34', soft = 'rgba(70,60,52,0.68)';
    c.save();
    c.shadowColor = 'rgba(30,24,20,0.3)'; c.shadowBlur = 7; c.shadowOffsetY = 2;
    c.beginPath(); // 아래를 톱니로 뜯은 주문서
    c.moveTo(4 + r, 5); c.arcTo(w - 4, 5, w - 4, 5 + r, r); c.lineTo(w - 4, h - 9);
    const n = Math.round((w - 8) / 9);
    for (let i = 1; i <= n * 2; i++) c.lineTo(w - 4 - ((w - 8) * i) / (n * 2), i % 2 ? h - 5 : h - 9);
    c.lineTo(4, 5 + r); c.arcTo(4, 5, 4 + r, 5, r); c.closePath();
    c.fillStyle = o.state === 'gone' ? '#e4ddd0' : cook ? '#e9f6f4' : '#fffaf0'; c.fill();
    c.restore();
    if (cook) { c.strokeStyle = look.accent; c.lineWidth = 2.5; c.stroke(); }
    const fit = (text: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign = 'left') => { write(c, '', 0, 0, size, color); write(c, text, x, y, size * Math.min(1, width / c.measureText(text).width), color, align); };
    const i = s ? 38 : 56, x = s ? 10 : 14, y = s ? 10 : 14, tx = x + i + (s ? 5 : 9), room = w - tx - (s ? 9 : 13);
    const photo = album.photo(o.menu.name);
    c.globalAlpha = o.state === 'gone' ? 0.45 : 1;
    if (photo) { c.imageSmoothingQuality = 'high'; c.drawImage(photo, x - 2, y - 2, i + 4, i + 4); }
    const name = tr(o.menu.name), words = name.split(' '), half = Math.ceil(words.length / 2), size = s ? 12.5 : 16.5;
    write(c, '', 0, 0, size, ink);
    const long = (t: string) => c.measureText(t).width;
    const lines = language() !== 'ko' ? (long(name) > room ? halve(name, long) : [name]) : words.length > 1 && name.length > 5 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [name];
    lines.forEach((line, k) => fit(line, tx, y + (s ? 13 : 18) + k * (s ? 14 : 19), size, room, ink));
    const py = y + (s ? 13 : 18) + lines.length * (s ? 14 : 20);
    if (o.plain) fit('양념 없이', tx, py, s ? 11 : 13.5, room, soft);
    c.globalAlpha = 1;
    if (o.state === 'done' || o.state === 'gone') return fit(o.state === 'done' ? '맛있게 드셨어요' : '손님이 떠났어요', w / 2, h - (s ? 16 : 23), s ? 12.5 : 15.5, w - 24, o.state === 'done' ? '#2c8a57' : '#b34a34', 'center');
    const by = h - (s ? 25 : 36), bw = w - x * 2, color = hurry ? '#e2543c' : part < 0.5 ? '#eba52c' : '#4faa62';
    c.beginPath(); c.roundRect(x, by, bw, s ? 5 : 7, 4); c.fillStyle = 'rgba(110,90,60,0.17)'; c.fill();
    if (part > 0.02) { c.beginPath(); c.roundRect(x, by, bw * part, s ? 5 : 7, 4); c.fillStyle = color; c.fill(); }
    write(c, minutes(o.left), x, h - (s ? 10 : 14), s ? 11 : 13.5, hurry ? '#cf4129' : soft);
    const price = coins(o.price), cy = h - (s ? 10 : 14), cs = s ? 11 : 13.5;
    write(c, cook ? '요리 중' : price, w - x, cy, cs, cook ? '#1f7f8c' : '#a8690e', 'right');
    if (!cook) coin(c, w - x - c.measureText(price).width - cs * 0.62, cy - cs * 0.35, cs * 0.48);
  });

  const paintWatch = () => watch.draw((c) => {
    const w = watch.w, h = watch.h, s = low(), look = tone(dark), hurry = left < 30, r = h * 0.29, x = h / 2 + 1, color = hurry ? '#e2543c' : look.accent;
    c.beginPath(); c.roundRect(0, 0, w, h, h / 2); c.fillStyle = dark ? 'rgba(34,43,74,0.95)' : 'rgba(253,249,241,0.96)'; c.fill();
    c.beginPath(); c.arc(x, h / 2, r, 0, 7); c.fillStyle = dark ? 'rgba(255,255,255,0.13)' : 'rgba(110,90,60,0.16)'; c.fill();
    c.beginPath(); c.moveTo(x, h / 2); c.arc(x, h / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, left / total)); c.closePath(); c.fillStyle = color; c.fill();
    write(c, minutes(Math.max(0, left)), x + r + (s ? 6 : 10), h / 2 + (s ? 6 : 7), s ? 17 : 21, hurry ? color : look.ink);
    write(c, `${count - coming.length - waiting().length} / ${count}`, w - (s ? 12 : 17), h / 2 + (s ? 5 : 6), s ? 12 : 15, look.soft, 'right');
  });

  return {
    group,
    get on() { return on; },
    /** 왼쪽에 차지하는 폭 */
    get side() { return on ? wide() + (low() ? 12 : 20) : 0; },
    /** 가장 먼저 들어온 기다리는 주문 */
    get first() { return hung.find((o) => o.state === 'wait') ?? null; },
    get cooking() { return hung.find((o) => o.state === 'cook') ?? null; },
    /** 더 할 일이 없다 */
    get over() { return left <= 0 || (!coming.length && !waiting().length); },
    /** 방금 낸 요리로 받은 돈 */
    get last() { return last; },
    get late() { return left <= 0; },
    /** plan: 오늘 낼 요리를 개수만큼, sold: 오늘 이미 판 개수 */
    start(plan: Dish[], night: boolean, sold: (name: string) => number): void {
      const order = [...plan], many = new Map<string, number>();
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      this.stop();
      [on, dark, count, time, key] = [true, night, plan.length, 0, ''];
      total = left = shiftTime(plan);
      coming = order.map(({ menu, plain }) => {
        const before = many.get(menu.name) ?? sold(menu.name);
        many.set(menu.name, before + 1);
        return { menu, plain, price: quote(dishPrice(menu, plain), before), time: cookTime(menu, plain), limit: 1, left: 1, state: 'wait', t: 0 };
      });
      for (const { menu } of coming) album.photo(menu.name);
      report = { rows: [], tips: 0, cut: 0, missed: 0 };
      gap = 0.8;
      group.visible = true;
    },
    stop(): void {
      on = group.visible = false;
      for (const { plate } of slips.values()) { plate.mesh.visible = false; spare.push(plate); }
      slips.clear();
      coming = []; hung = [];
    },
    /** 누른 주문서 */
    at(x: number, y: number): Order | null {
      if (on) for (const [o, { plate }] of slips) if ((o.state === 'wait' || o.state === 'cook') && Math.abs(x - plate.mesh.position.x) < plate.w / 2 && Math.abs(stage.h - y - plate.mesh.position.y) < plate.h / 2) return o;
      return null;
    },
    cook(o: Order): void { turn(o, 'cook'); },
    /** 만들던 요리를 그만두면 주문서는 다시 기다린다 */
    drop(): void { const o = this.cooking; if (o) turn(o, 'wait'); },
    /** 요리를 낸다. 솜씨가 좋거나 빨리 내면 팁을 받고, 덜 익거나 너무 익으면 값이 rate만큼 깎인다 */
    serve(perfect: boolean, rate: number): Pay {
      const o = this.cooking;
      if (!o) return (last = { pay: 0, tip: 0, cut: 0 });
      const quick = o.left > o.limit * 0.5, pay = Math.round(o.price * Math.max(BURNT.least, rate)), cut = o.price - pay, tip = Math.round(pay * ((perfect ? TIP.skill : 0) + (quick ? TIP.quick : 0)));
      turn(o, 'done');
      const row = report.rows.find((r) => r.name === o.menu.name);
      if (row) { row.plates++; row.pay += o.price; } else report.rows.push({ name: o.menu.name, plates: 1, pay: o.price });
      report.tips += tip;
      report.cut += cut;
      return (last = { pay, tip, cut });
    },
    /** 영업을 끝낸다. 남은 주문은 놓친 것으로 센다 */
    close(): Report {
      const waits = waiting();
      report.missed += waits.length + coming.length;
      for (const o of waits) turn(o, 'gone');
      coming = [];
      return report;
    },
    /** 기다리다 떠난 손님이 요리 중이던 주문이면 true */
    update(dt: number): boolean {
      if (!on) return false;
      time += dt;
      let lost = false;
      if (left > 0) {
        left = Math.max(0, left - dt);
        gap -= dt;
        if (!waiting().length) gap = Math.min(gap, 0.6 + Math.random() * 0.8); // 손이 비면 오래 기다리게 하지 않는다
        if (coming.length && gap <= 0 && waiting().length < QUEUE) arrive();
        for (const o of waiting()) {
          o.left -= dt;
          if (o.left > 0) continue;
          lost ||= o.state === 'cook';
          turn(o, 'gone');
          report.missed++;
          sound.step(false);
        }
      }
      // 주문서를 차례로 건다
      const w = wide(), h = tall(), next = `${dark}${w}${Math.ceil(left)}${waiting().length}${coming.length}`;
      if (next !== key) { key = next; watch.resize(w, head()); paintWatch(); }
      watch.mesh.position.set(8 + w / 2, stage.h - 8 - head() / 2, 0);
      watch.mesh.scale.setScalar(left < 30 && left > 0 ? 1 + 0.03 * Math.max(0, Math.sin(time * 6)) : 1);
      hung = hung.filter((o) => {
        o.t += dt;
        const old = (o.state === 'done' || o.state === 'gone') && o.t > 1.5, slip = slips.get(o);
        if (old && slip) { slip.plate.mesh.visible = false; spare.push(slip.plate); slips.delete(o); }
        return !old;
      });
      hung.forEach((o, i) => {
        const goal = 8 + head() + 8 + i * (h + (low() ? 2 : 6)) + h / 2;
        let slip = slips.get(o);
        if (!slip) {
          const plate = spare.pop() ?? new Plate(w, h);
          group.add(plate.mesh);
          plate.mesh.renderOrder = 2;
          plate.mesh.visible = true;
          slips.set(o, (slip = { plate, key: '', y: goal }));
        }
        slip.plate.resize(w, h);
        const face = `${w}${o.state}${Math.ceil(o.left)}${!!album.photo(o.menu.name)}`;
        if (face !== slip.key) { slip.key = face; paint(o, slip.plate); }
        slip.y += (goal - slip.y) * (1 - Math.exp(-dt * 10));
        const come = o.state === 'wait' || o.state === 'cook' ? Math.min(1, (o.limit - o.left) / 0.45) : 1, off = o.state === 'done' || o.state === 'gone' ? Math.max(0, (o.t - 1.1) / 0.4) ** 2 : 0, back = 1 - (1 - come) ** 3;
        const hurry = o.left < o.limit * 0.25 && come === 1 && !off;
        slip.plate.mesh.position.set(8 + w / 2 - (1 - back + off) * (w + 20), stage.h - slip.y, 0);
        slip.plate.mesh.rotation.z = 0.16 * (1 - back) + (hurry ? 0.018 * Math.sin(time * 16) : 0);
        slip.plate.mesh.material.opacity = 1 - Math.min(1, off);
      });
      return lost;
    },
  };
}
export type Service = ReturnType<typeof createService>;

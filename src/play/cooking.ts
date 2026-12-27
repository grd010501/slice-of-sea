import * as THREE from 'three';
import { stage } from '../core/stage';
import { createCooktop, isTool, toolsOf } from './cooktop';
import { type Target, isRack } from './larder';
import type { Menu } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { BURNT, coins } from './economy';
import { PANTRY, type Step, type Stock, stepsOf } from './recipes';
import type { PlaceId } from './room';
import { cross, tone, write } from './skin';
import type { Dish, Order, Service } from './service';
import { createSkill } from './skill';
import type { Sound } from './sound';
import { CRAFT } from './techniques';

const { clamp, lerp } = THREE.MathUtils;
/** 불 조절 막대에서 알맞은 구간 */
const RIPE = [0.66, 0.84] as const;
/** 이 바깥이면 많이 덜 익거나 탄 것이다 */
const EDGE = [0.54, 0.92] as const;
/** 고르게 썰기에서 노란 자리의 절반 폭 */
const EVEN = 0.15;
const TURNS = 4; // 저어야 하는 바퀴 수
type C = CanvasRenderingContext2D;
/** 화면에 놓인 판과 그 위의 누를 자리 */
interface Zone { x: number; y: number; w: number; h: number; act: () => void }

/** 직접 요리하기: 주방에서 도구와 재료를 꺼내고 손질하고 익힌다. 틀려도 실패하지 않고, 잘하면 팁을 받는다. 주문(desk)을 기다리는 동안에도 주방을 비춘다. goods는 가진 부재료, done은 요리를 마쳤을 때, shut은 영업을 일찍 마칠 때 */
export function createCooking(renderer: THREE.WebGLRenderer, album: Album, sound: Sound, desk: Service, goods: Stock, done: (dish: Dish) => void, shut: () => void) {
  const scene = new THREE.Scene(), bar = new Plate(100, 56), note = new Plate(180, 100), gauge = new Plate(360, 88), knob = new Plate(132, 132), back = new Plate(150, 52), tag = new Plate(220, 48), card = new Plate(380, 150), words = new Plate(300, 64);
  scene.add(bar.mesh, note.mesh, gauge.mesh, knob.mesh, back.mesh, card.mesh, tag.mesh, words.mesh, desk.group);
  let top: ReturnType<typeof createCooktop> | null = null; // 처음 요리할 때 만든다
  let menu: Menu | null = null, steps: Step[] = [], at = 0, dark = false, served = false, perfect = false;
  let count = 0, need = 1, t = 0, rest = 0, wrong = 0, marks: number[] = [], added = new Set<string>();
  let turned = 0, last: number | null = null, held = false, spinning = false, hiss = 0, scrape = 0, talk = 0, stun = 0, dirty = false;
  // 꺼내는 과정: wait초 뒤에 next를 한다. asked는 양념을 넣을 때 눌러 둔 횟수
  let wait = 0, next: (() => void) | null = null, asked = 0, pressed = false, idle = 0, named = '', landed = 0, mouse: { x: number; y: number } | null = null;
  /** 불을 못 맞출 때마다 값에 곱하는 비율과 까닭 */
  let rate = 1, raw = false, burnt = false;
  let bare = false, bill = { pay: 0, tip: 0, cut: 0 }, after = 0, sure = 0, ready = false; // sure: 일찍 마칠지 되묻는 동안 남은 시간
  let zones: Zone[] = [];
  const step = () => steps[at], picking = () => !served && !rest && !next && step().kind === 'tools' && added.size < need;
  const later = (seconds: number, act: () => void) => { wait = seconds; next = act; };
  const say = (text: string, good = true) => {
    talk = 1.1;
    words.draw((c) => {
      write(c, '', 0, 0, 24, '#fff');
      const size = 24 * Math.min(1, 250 / c.measureText(text).width);
      write(c, '', 0, 0, size, '#fff');
      const w = c.measureText(text).width + 44;
      c.beginPath(); c.roundRect(150 - w / 2, 8, w, 48, 24);
      c.fillStyle = good ? '#1f7f8c' : '#8a7460';
      c.fill();
      write(c, text, 150, 32 + size * 0.38, size, '#ffffff', 'center');
    });
  };

  const skill = createSkill(sound, { say, finish: (score, text) => finish(score, text), top: () => top!, dark: () => dark });
  scene.add(skill.group);
  const prepare = () => { if (!top) { top = createCooktop(renderer); top.larder.has = (name) => goods[name] > 0; } };
  const enter = (i: number) => {
    at = i;
    count = asked = t = stun = wrong = turned = rest = wait = idle = landed = 0;
    last = next = null;
    held = spinning = pressed = false;
    added = new Set();
    const s = step();
    need = s.kind === 'tools' || s.kind === 'season' ? s.items.length : s.kind === 'shape' && menu!.style === 'balls' ? 6 : CRAFT[s.kind].need;
    top!.step(s);
    if (skill.begin(s)) need = skill.settle();
    top!.look(s.kind === 'tools' ? 'room' : 'work');
    dirty = true;
  };
  /** 과정 하나를 마친다. score는 0~1 */
  const finish = (score: number, text: string) => {
    if (rest) return;
    marks.push(score);
    if (skill.count) count = need;
    rest = step().kind === 'fill' ? 1.6 : 0.85; // 술병은 마개가 닫히는 것까지 본다
    say(text, score >= 0.7);
    sound.step(score >= 0.7);
    dirty = true;
  };
  const serve = () => {
    served = true;
    skill.clear();
    perfect = marks.every((m) => m >= 0.7);
    talk = 0;
    top!.serve(album.photo(menu!.name));
    sound.poof();
    sound.dish(perfect);
    bill = desk.serve(perfect, rate);
    after = 0;
    done({ menu: menu!, plain: bare });
    dirty = true;
  };
  const sweep = () => 0.5 + 0.5 * Math.sin(t * 2.5 - 1.3); // 고르게 썰기의 움직이는 표시

  /** 둥근 단추, 그림, 스페이스 키 */
  const act = () => {
    if (rest || served) return;
    if (skill.on) return skill.press(0, 0, true);
    const s = step();
    if (s.kind === 'season') asked = Math.min(asked + 1, need - count);
    if (s.kind === 'wash') { top!.rinse(); sound.rinse(); if (++count >= need) finish(1, '깨끗해요'); }
    if (s.kind === 'score' || s.kind === 'slice') { top!.cut(++count); sound.chop(); if (count >= need) finish(1, '좋아요'); }
    if (s.kind === 'even') {
      if (stun) return;
      if (Math.abs(sweep() - 0.5) > EVEN) { wrong++; stun = 0.35; say('노란 자리에서 눌러요', false); sound.bump(); return; } // 벗어나면 잘리지 않는다
      top!.cut(++count);
      sound.chop();
      if (count < need) say('딱 좋아요');
      else finish(Math.max(0, 1 - wrong / need), wrong <= 1 ? '고르게 썰었어요' : '다 썰었어요');
    }
    if (s.kind === 'heat') {
      const good = t >= RIPE[0] && t <= RIPE[1], far = t < EDGE[0] || t > EDGE[1], less = t < RIPE[0], part = good ? 1 : far ? BURNT.far : BURNT.near;
      rate *= part;
      if (!good) { if (less) raw = true; else burnt = true; }
      finish(good ? 1 : far ? 0.3 : 0.6, good ? '딱 알맞아요' : `${far ? (less ? '덜 익었어요' : '타 버렸어요') : less ? '조금 덜 익었어요' : '조금 더 익었어요'}. 값이 ${Math.round((1 - part) * 100)}% 깎여요`);
    }
    if (s.kind === 'shape') { top!.shape(count++); sound.chop(); if (count >= need) finish(1, '예쁘게 됐어요'); }
    dirty = true;
  };
  const over = (x: number, y: number) => zones.some((o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h);
  const point = (target: Target | null) => { if (top!.larder.point(target)) sound.tick(); };
  const go = (to: 'room' | PlaceId) => { if (top!.gaze === to) return; sound.door(to !== 'room'); point(null); top!.look(to); idle = 0; dirty = true; };
  /** 재료나 도구를 집는다 */
  const add = (name: string) => {
    if (!picking() || added.has(name)) return;
    const s = step(), tool = isTool(name);
    idle = 0;
    dirty = true;
    if (!s.items.includes(name)) { if (!isRack(top!.larder.goods.get(name)!.place.id)) wrong++; top!.larder.refuse(name); say(isRack(top!.larder.goods.get(name)!.place.id) ? '이번에는 안 써요' : '이건 안 들어가요', false); return; }
    point(null);
    sound.take();
    const arrive = () => { landed++; sound.bump(); };
    const foods = s.items.filter((x) => !isTool(x));
    if (tool) top!.fetch(name, arrive); else top!.bring(name, foods.indexOf(name), foods.length, arrive);
    added.add(name);
    const left = s.items.filter((x) => !added.has(x)), here = top!.gaze;
    if (!left.length) { top!.look('work'); dirty = true; } // 다 모았다. 조리하는 자리로 가고, 마지막 것이 놓이면 바로 요리를 시작한다
    else if (here !== 'room' && here !== 'work' && !left.some((x) => top!.larder.goods.get(x)?.place.id === here)) later(0.35, () => go('room'));
  };
  const choose = (target: Target | null) => {
    if (!target) { if (top!.gaze !== 'room') go('room'); } else if ('place' in target) go(target.place.id); else add(target.item.name);
  };

  // ── 화면의 판
  type Rect = { x: number; y: number; w: number; h: number };
  const pad = (c: C, x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
  const fit = (c: C, text: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign = 'left') => { write(c, '', 0, 0, size, color); write(c, text, x, y, size * Math.min(1, width / c.measureText(text).width), color, align); };
  const put = (p: Plate, x: number, y: number) => { p.mesh.position.set(Math.round(x + p.w / 2), Math.round(stage.h - y - p.h / 2), 0); p.mesh.visible = true; return { x, y, w: p.w, h: p.h }; };
  const press = (r: Rect, f: () => void) => zones.push({ ...r, act: f });
  /** 주문을 기다리는 빈 주방 */
  const idleRoom = (m: Menu, smooth: boolean) => {
    top!.begin(m, dark, stepsOf(m, bare), bare, smooth);
    top!.look('room');
    dirty = true;
  };
  const quit = () => {
    if (!menu) { // 주문을 기다리는 중: 한 번 더 누르면 영업을 마친다
      if (sure) shut(); else sure = 3;
      dirty = true;
      return;
    }
    const m = menu;
    menu = null;
    skill.clear();
    served = held = pressed = spinning = false;
    next = null;
    sure = talk = 0;
    point(null);
    tag.mesh.visible = false;
    desk.drop();
    if (desk.on) idleRoom(m, true); else { top!.look('room'); top!.clear(); }
  };
  const begin = (m: Menu, smooth: boolean) => {
    menu = m;
    rate = 1;
    raw = burnt = false;
    steps = stepsOf(m, bare);
    const where = Object.keys(top!.places), order = (x: string) => where.indexOf(top!.larder.goods.get(x)!.place.id), use = [...toolsOf(steps), ...steps.flatMap((s) => s.items)].sort((a, b) => +isTool(b) - +isTool(a) || order(b) - order(a));
    steps.unshift({ kind: 'tools', tab: CRAFT.tools.tab, say: CRAFT.tools.say, on: 'board', items: use }); // 도구와 재료를 한 번에 꺼내고 나면 끝까지 요리만 한다
    marks = [];
    served = perfect = false;
    talk = sure = 0;
    top!.begin(m, dark, steps.slice(1), bare, smooth);
    album.photo(m.name); // 완성할 때 바로 띄우도록 미리 읽는다
    enter(0);
    layout();
  };
  /** 주문서를 골라 요리를 시작한다 */
  const take = (o: Order) => {
    if (menu) { if (o.state === 'wait' && !served) say('지금 요리를 마치고 시작해요', false); return; }
    desk.cook(o);
    sound.take();
    bare = o.plain;
    begin(o.menu, true);
  };
  const layout = () => {
    dirty = false;
    zones = [];
    const { w: W, h: H } = stage, low = H < 520, look = tone(dark), { ink, soft, accent } = look, paper = dark ? 'rgba(34,43,74,0.93)' : 'rgba(253,249,241,0.94)', high = low ? 42 : 50, side = desk.side, mid = (side + W) / 2;
    bar.resize(W - 16 - side, high);
    if (!menu) { // 주문을 기다리는 중
      for (const p of [note, gauge, knob, back, card, tag]) p.mesh.visible = false;
      const ready = !!desk.first, bw = low ? 104 : 132, label = sure ? '정말 마칠까요?' : '영업 마치기';
      bar.draw((c) => {
        pad(c, 0, 0, bar.w, high, high / 2, paper);
        fit(c, ready ? `주문서를 누르면 요리를 시작해요${stage.touch ? '' : '  (스페이스 키)'}` : desk.over ? (desk.late ? '영업 시간이 끝났어요' : '오늘 주문을 모두 마쳤어요') : '손님의 주문을 기다리고 있어요', 22, high / 2 + 7, low ? 16 : 19, bar.w - bw - 50, ready ? accent : ink);
        pad(c, bar.w - bw - 7, 7, bw, high - 14, high / 2 - 7, sure ? '#d8583c' : dark ? 'rgba(255,255,255,0.12)' : 'rgba(110,90,60,0.13)');
        fit(c, label, bar.w - 7 - bw / 2, high / 2 + 5.5, low ? 13.5 : 15.5, bw - 16, sure ? '#ffffff' : ink, 'center');
      });
      const b = put(bar, 8 + side, 8);
      press({ x: b.x + b.w - bw - 12, y: b.y - 4, w: bw + 14, h: high + 8 }, quit);
      words.mesh.position.set(Math.round(mid), Math.round(H - b.y - high - 44), 0);
      top!.frame(side, b.y + high + 4, W - side, H - b.y - high - 4);
      return;
    }
    const s = step(), m = menu, gather = !served && s.kind === 'tools', working = !served && !gather;
    for (const p of [note, gauge, knob, back, card]) p.mesh.visible = false;
    // 요리 이름과 과정 순서
    bar.draw((c) => {
      const bw = bar.w, name = Math.min(210, W * 0.2), tabs = [...steps.map((o) => o.tab), '완성'], from = name + 30, room = Math.min(118, (bw - 58 - from) / tabs.length), now = served ? steps.length : at, y = high / 2;
      pad(c, 0, 0, bw, high, high / 2, paper);
      fit(c, m.name, 20, y + 7, low ? 18 : 21, name, ink);
      const tight = room < 56, wide = 96, dot = Math.min(26, (bw - 58 - from - wide) / (tabs.length - 1)); // 좁으면 지금 과정만 글씨로, 나머지는 점으로
      tabs.forEach((label, i) => {
        const here = i === now, x = tight ? from + i * dot + (i > now ? wide - dot : 0) : from + i * room, w = tight ? (here ? wide : dot) - 5 : room - 6;
        if (tight && !here) { c.beginPath(); c.arc(x + w / 2, y, Math.min(6, w / 2), 0, 7); c.fillStyle = i < now ? accent : dark ? 'rgba(255,255,255,0.22)' : 'rgba(110,90,60,0.24)'; c.fill(); return; }
        pad(c, x, y - 14, w, 28, 14, i === now ? accent : i < now ? (dark ? 'rgba(127,208,220,0.25)' : 'rgba(31,127,140,0.18)') : dark ? 'rgba(255,255,255,0.09)' : 'rgba(110,90,60,0.1)');
        fit(c, label, x + w / 2, y + 5, 14, w - 10, i === now ? look.onAccent : i < now ? accent : soft, 'center');
      });
      cross(c, bw - 27, y, ink);
    });
    const b = put(bar, 8 + side, 8);
    press({ x: b.x + b.w - 54, y: b.y - 4, w: 56, h: high + 8 }, quit);
    words.mesh.position.set(Math.round(gather ? mid : W / 2), Math.round(H - b.y - high - 44), 0);
    let right = 12, bottom = 12;
    if (served) {
      card.draw((c) => {
        pad(c, 0, 0, 380, 150, 26, paper);
        write(c, '완성!', 24, 42, 26, ink);
        const after = Math.max(104, 36 + c.measureText('완성!').width);
        fit(c, m.name, after, 42, 18, 354 - after, soft);
        write(c, `${coins(bill.pay)}코인을 받았어요`, 24, 70, 16, accent, 'left', 186);
        const from = 36 + Math.min(186, c.measureText(`${coins(bill.pay)}코인을 받았어요`).width);
        const why = raw && burnt ? '제대로 익지 않아서' : raw ? '덜 익어서' : '너무 익어서', tip = bill.tip ? `${perfect ? '솜씨가 좋아서' : '빨리 나와서'} 팁 ${coins(bill.tip)}코인` : '';
        if (bill.cut) fit(c, `${why} ${coins(bill.cut)}코인 깎였어요`, from, 70, 14.5, 356 - from, dark ? '#ff9d86' : '#cf4129');
        else if (tip) fit(c, tip, from, 70, 14.5, 356 - from, soft);
        pad(c, 20, 88, 340, 46, 23, accent);
        write(c, '확인', 190, 118, 20, look.onAccent, 'center');
      });
      card.mesh.scale.setScalar(low ? 0.8 : 1);
      const k = low ? 0.8 : 1, r = { x: Math.max(side + 4, W / 2 - 190 * k), y: H - 150 * k - 10, w: 380 * k, h: 150 * k };
      card.mesh.position.set(r.x + r.w / 2, H - r.y - r.h / 2, 0);
      card.mesh.visible = true;
      press(r, quit);
      bottom = r.h + 16;
    } else if (gather) {
      // 레시피 쪽지: 꺼낼 것과 있는 곳
      const row = Math.min(46, (H - high - (low ? 78 : 150)) / Math.max(s.items.length, 4)), nw = low ? 158 : 190;
      note.resize(nw, Math.round(row * s.items.length + 50));
      note.draw((c) => {
        pad(c, 0, 0, nw, note.h, 18, paper);
        fit(c, '꺼낼 것', 16, 29, 17, nw - 70, ink);
        write(c, `${added.size} / ${need}`, nw - 16, 29, 15, accent, 'right');
        s.items.forEach((item, i) => {
          const y = 40 + i * row, got = added.has(item), size = Math.min(row - 4, 38), x = 12, tools = isTool(item);
          c.globalAlpha = got ? 0.45 : 1;
          if (tools) { c.beginPath(); c.arc(x + 14, y + row / 2, 9, 0, 7); c.strokeStyle = soft; c.lineWidth = 2; c.stroke(); } else album.item(c, item, x, y + (row - size) / 2, size);
          const tx = x + (tools ? 32 : size + 8), place = top!.larder.goods.get(item)?.place.label ?? '';
          fit(c, item, tx, y + row / 2 + (row > 34 ? 0 : 5), Math.min(16, row * 0.62), nw - tx - 30, ink);
          if (row > 34) fit(c, place, tx, y + row / 2 + 15, 11.5, nw - tx - 38, soft);
          c.globalAlpha = 1;
          if (got) { const cx = tools ? x + 14 : nw - 24, cy = y + row / 2; c.beginPath(); c.moveTo(cx - 7, cy); c.lineTo(cx - 2, cy + 5); c.lineTo(cx + 8, cy - 7); c.strokeStyle = accent; c.lineWidth = 4; c.lineCap = c.lineJoin = 'round'; c.stroke(); }
        });
      });
      put(note, W - nw - 10, b.y + high + 10);
      right = top!.gaze === 'work' ? 12 : nw + 16;
      if (top!.gaze !== 'room' && top!.gaze !== 'work') {
        const k = low ? 0.78 : 1; // 작은 화면에서는 물건을 가리지 않게 왼쪽 위에 작게 둔다
        back.resize(150 * k, 52 * k);
        back.draw((c) => { c.scale(k, k); pad(c, 0, 0, 150, 52, 26, paper); c.strokeStyle = ink; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(31, 18); c.lineTo(23, 26); c.lineTo(31, 34); c.moveTo(24, 26); c.lineTo(41, 26); c.stroke(); write(c, '주방 전체', 53, 32, 16.5, ink); });
        press(put(back, 12 + side, low ? b.y + high + 8 : H - 62), () => go('room'));
      }
    } else if (working) {
      const kw = low ? 108 : 132;
      knob.resize(kw, kw);
      knob.draw((c) => {
        const r = kw / 2;
        c.save(); c.shadowColor = 'rgba(30,24,20,0.3)'; c.shadowBlur = 8; c.beginPath(); c.arc(r, r, r - 5, 0, 7); c.fillStyle = accent; c.fill(); c.restore();
        c.beginPath(); c.arc(r, r, r - 12, 0, 7); c.strokeStyle = dark ? 'rgba(20,30,60,0.25)' : 'rgba(255,255,255,0.4)'; c.lineWidth = 2; c.stroke();
        fit(c, /knead|turn/.test(s.kind) ? s.tab : CRAFT[s.kind].verb, r, r + (stage.touch ? 8 : 3), low ? 20 : 23, kw - 34, look.onAccent, 'center');
        if (!stage.touch) write(c, '스페이스 키', r, r + 24, 12, look.onAccent, 'center');
      });
      press(put(knob, W - kw - 14, H - kw - 14), act);
      put(gauge, Math.max(side + 4, Math.min(W / 2 - 180, W - kw - 14 - 366)), H - 88 - 12);
      bottom = low ? 88 : 104;
    }
    if (gather && top!.gaze !== 'work') top!.frame(side + 8, b.y + high + 4, W - side - right - 8, H - b.y - high - 4 - bottom);
    else { const wide = Math.max(W - 2 * side, W * 0.7); top!.frame((W - wide) / 2, b.y + high + 4, wide, H - b.y - high - 4 - bottom); } // 요리하는 모습은 화면 한가운데에
  };
  /** 가리킨 물건이나 문의 이름 */
  const label = () => {
    const hot = top!.larder.hot, text = !hot ? '' : 'item' in hot ? `${hot.item.name}${goods[hot.item.name] && !isRack(hot.item.place.id) ? `  ${goods[hot.item.name]}개` : ''}` : `${hot.place.label} ${hot.place.doors.length ? '열기' : '보기'}`;
    tag.mesh.visible = !!text && !served;
    if (!hot || !text) { named = ''; return; }
    if (text !== named) {
      named = text;
      tag.draw((c) => { write(c, '', 0, 0, 18, '#fff'); const w = Math.min(212, c.measureText(text).width + 36); pad(c, 110 - w / 2, 4, w, 38, 19, dark ? 'rgba(34,43,74,0.96)' : 'rgba(70,60,52,0.94)'); c.beginPath(); c.moveTo(103, 41); c.lineTo(117, 41); c.lineTo(110, 48); c.fill(); fit(c, text, 110, 30, 18, 190, '#fff6e2', 'center'); });
    }
    const box = 'item' in hot ? hot.item.box : hot.place.hit, p = top!.project(new THREE.Vector3((box.min.x + box.max.x) / 2, 'item' in hot ? box.max.y + (hot.item.manner === 'bowl' || hot.item.name === '국수' ? 0.55 : 0.3) : hot.place.id === 'tray' ? box.max.y : lerp(box.min.y, box.max.y, 0.6), box.max.z));
    tag.mesh.position.set(Math.round(clamp(p.x, 100, stage.w - 100)), Math.round(stage.h - Math.max(86, p.y - 22)), 0);
  };

  return {
    /** 요리하거나 주문을 기다리는 중 */
    get active() { return !!menu || desk.on; },
    /** 완성한 요리를 보여 주는 중이거나 요리하는 중 */
    get making() { return !!menu; },
    /** 영업을 시작한다. first는 주방을 차려 둘 아무 메뉴 */
    open(first: Dish, night: boolean): void {
      prepare();
      [dark, bare, menu, sure, talk] = [night, first.plain, null, 0, 0];
      idleRoom(first.menu, false);
    },
    /** 손님이 떠났거나 영업 시간이 끝나 하던 요리를 멈춘다 */
    stop(why: string): void { if (menu && !served) quit(); say(why, false); },
    close(): void { menu = null; skill.clear(); top?.look('room'); top?.clear(); },
    begin(m: Menu, night: boolean, plain: boolean): void {
      prepare();
      [dark, bare] = [night, plain];
      begin(m, false);
    },
    quit,
    /** 들여다보던 곳에서 물러난다. 이미 주방 전체를 보고 있으면 false */
    back(): boolean { if (!menu || !picking() || top!.gaze === 'room' || top!.gaze === 'work') return false; go('room'); return true; },
    refresh(): void { dirty = true; },
    /** 누르는 순간 바로 반응한다. 손가락은 뗄 때 고른다 */
    hold(x: number, y: number): void {
      const z = zones.find((o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h);
      held = true;
      last = null;
      const order = desk.at(x, y);
      if (order) return take(order);
      if (z && z.act !== act) return z.act();
      if (served || !menu) return;
      if (picking()) {
        const target = top!.find(x, y), hot = top!.larder.hot, same = !!target && !!hot && ('item' in target ? 'item' in hot && hot.item === target.item : 'place' in hot && hot.place === target.place);
        if (same && !stage.touch) return choose(target); // 마우스는 이미 가리키고 있던 것이다
        point(target);
        pressed = true;
        return;
      }
      if (skill.on) return skill.press(x, y, !!z);
      if (step().kind === 'stir') { spinning = !!z; return; } // 단추를 누르고 있으면 저절로 젓는다
      if (step().kind !== 'tools') act();
    },
    drag(x: number, y: number): void {
      if (!menu || served) return;
      mouse = stage.touch ? null : { x, y };
      if (picking()) { point(over(x, y) ? null : top!.find(x, y)); return; }
      if (top!.larder.hot) point(null);
      if (skill.on) return skill.drag(x, y);
      if (!held || step().kind !== 'stir' || spinning || rest) return;
      const p = top!.project(top!.center), a = Math.atan2(y - p.y, x - p.x);
      if (last !== null) turned += clamp(Math.atan2(Math.sin(a - last), Math.cos(a - last)), -0.8, 0.8);
      last = a;
    },
    release(): void {
      held = spinning = false;
      skill.release();
      last = null;
      if (!pressed || !menu) return;
      pressed = false;
      if (picking()) choose(top!.larder.hot);
      if (stage.touch) point(null);
    },
    key(code: string, down: boolean): boolean {
      if (code !== 'Space' && code !== 'Enter') return false;
      if (!menu) { if (down && desk.first) take(desk.first); } else if (served) { if (down) quit(); } else if (skill.on) { if (down) skill.press(0, 0, true); else skill.release(); } else if (step().kind === 'stir') spinning = down; else { if (step().kind === 'season') spinning = down; if (down) act(); }
      return true;
    },
    update(dt: number): void {
      if (!menu && !desk.on) return;
      const s = step(), first = !!desk.first;
      if (first !== ready) { ready = first; dirty ||= !menu; }
      if (sure) { sure = Math.max(0, sure - dt); if (!sure) dirty = true; }
      talk = Math.max(0, talk - dt);
      stun = Math.max(0, stun - dt);
      words.mesh.visible = talk > 0;
      words.mesh.material.opacity = Math.min(1, talk * 4);
      words.mesh.scale.setScalar(1 + 0.25 * Math.max(0, talk - 0.95) / 0.15);
      if (menu && served && desk.on && (after += dt) > 3.6) quit(); // 저절로 다음 주문으로 넘어간다
      if (menu && !served) {
        if (next && !rest) { wait -= dt; if (wait <= 0) { const f = next; next = null; f(); } }
        if (rest) {
          rest = Math.max(0, rest - dt);
          if (!rest) { if (at + 1 < steps.length) enter(at + 1); else serve(); }
        } else if (s.kind === 'heat') {
          t += dt * (0.32 + 0.16 * t); // 끝까지 약 2.5초
          if (t >= 1) { t = 1; act(); }
        } else t += dt;
        if (s.kind === 'tools' && !rest && added.size >= need && landed >= need) { count = need; finish(wrong ? Math.max(0, 1 - wrong * 0.2) : 1, '준비됐어요'); rest = 0.3; }
        if (s.kind === 'season' && !rest && !top!.pouring) { // 누를 때마다, 또는 누르고 있으면 차례로 넣는다
          if (count >= need) finish(1, '레시피대로예요');
          else if (asked || spinning || held) { const name = s.items[count++]; asked = Math.max(0, asked - 1); top!.pour(name); sound.pour(PANTRY[name].fall); dirty = true; }
        }
        if (picking()) { // 오래 헤매면 꺼낼 것이 든 문이 달그락거린다
          idle += dt;
          if (mouse && !pressed && idle > 0.5) point(over(mouse.x, mouse.y) ? null : top!.find(mouse.x, mouse.y)); // 화면이 움직이면 가만히 둔 마우스가 가리키는 것도 바뀐다
          const lost = top!.gaze === 'room' && idle > 4, want = s.items.find((x) => !added.has(x)), hot = top!.larder.hot;
          for (const [name, g] of top!.larder.goods) if (name === want && !(hot && 'place' in hot && hot.place === g.place)) g.place.ajar = lost && (idle % 1.8) < 0.3 ? 0.8 : 0;
        }
        if (s.kind === 'stir' && !rest) {
          if (spinning) turned += dt * 6.5;
          count = Math.min(1, Math.abs(turned) / (TURNS * Math.PI * 2));
          top!.stir(turned);
          if (Math.abs(turned) - scrape > 3) { scrape = Math.abs(turned); sound.stir(); }
          if (count >= 1) { scrape = 0; finish(1, '잘 섞였어요'); }
        }
        if (step() === s) skill.update(dt);
        const now = step(), hot = ['pan', 'pot', 'fryer', 'steamer', 'tray', 'grill'].includes(now.on), cooks = (o: Step) => o.kind === 'heat' || o.kind === 'simmer', heats = steps.filter(cooks).length, before = steps.slice(0, at).filter(cooks).length;
        const level = now.kind === 'heat' && !(rest && t < 0.02) ? 1 : now.kind === 'simmer' ? 0.25 + 0.7 * skill.state.k : /stir|toss|turn|baste|skim/.test(now.kind) && hot ? 0.45 : 0;
        top!.fire(served ? 0 : level, now.kind === 'heat' ? (before + t) / heats : now.kind === 'simmer' ? (before + skill.count) / heats : 0);
        hiss -= dt;
        if (level && hiss <= 0) { hiss = 0.85; sound.sizzle(1); }
      }
      if (dirty) layout();
      if (gauge.mesh.visible) gauge.draw((c) => this.meter(c));
      top!.update(dt);
      if (menu) label();
    },
    /** 아래쪽의 안내와 막대 */
    meter(c: C): void {
      const s = step(), x = 22, w = 316, y = 52, h = 16;
      c.beginPath(); c.roundRect(0, 0, 360, 88, 24); c.fillStyle = dark ? 'rgba(30,38,66,0.92)' : 'rgba(253,249,241,0.94)'; c.fill();
      const many = need > 1, shown = skill.on ? skill.count : count;
      fit(c, s.say, 22, 32, 16, many || s.kind === 'simmer' ? 250 : 316, tone(dark).ink);
      if (many) write(c, `${Math.min(need, shown)} / ${need}`, 338, 32, 16, tone(dark).accent, 'right');
      const base = dark ? 'rgba(255,255,255,0.16)' : 'rgba(110,90,60,0.18)', accent = tone(dark).accent;
      const bar = (a: number, b: number, fill: string | CanvasGradient) => { c.beginPath(); c.roundRect(x + a * w, y, (b - a) * w, h, 8); c.fillStyle = fill; c.fill(); };
      const needle = (k: number) => { c.beginPath(); c.roundRect(x + k * w - 4, y - 9, 8, h + 18, 4); c.fillStyle = dark ? '#ffffff' : '#463c34'; c.fill(); };
      if (skill.on) skill.meter(c, x, y, w, h);
      else if (s.kind === 'heat') {
        const g = c.createLinearGradient(x, 0, x + w, 0);
        for (const [k, color] of [[0, '#f3c9b4'], [0.55, '#eba765'], [0.75, '#d98b35'], [0.9, '#8c5228'], [1, '#4d3020']] as const) g.addColorStop(k, color);
        bar(0, 1, g);
        bar(RIPE[0], RIPE[1], '#ffd23e');
        needle(clamp(t, 0, 1));
      } else if (s.kind === 'even') {
        bar(0, 1, base);
        bar(0.5 - EVEN, 0.5 + EVEN, '#ffd23e');
        needle(sweep());
      } else if (s.kind === 'stir') { bar(0, 1, base); if (count > 0.04) bar(0, count, accent); } else for (let i = 0; i < need; i++) bar((i + 0.03) / need, (i + 0.97) / need, i < count ? accent : base);
    },
    render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
      if (!menu && !desk.on) return;
      top!.render(renderer);
      renderer.render(scene, camera);
    },
  };
}

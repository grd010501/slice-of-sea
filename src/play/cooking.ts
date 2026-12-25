import * as THREE from 'three';
import { stage } from '../core/stage';
import { createCooktop } from './cooktop';
import type { Menu } from './menus';
import type { Album } from './photo';
import { Plate } from './plate';
import { PANTRY, type Step, stepsOf } from './recipes';
import { cross, framed, tone, write } from './skin';
import type { Sound } from './sound';

const { clamp } = THREE.MathUtils;
/** 불 조절 막대에서 알맞은 구간 */
const RIPE = [0.66, 0.84] as const;
const TAPS: Partial<Record<Step['kind'], number>> = { wash: 3, score: 4, slice: 5, even: 4 };
const TURNS = 4; // 저어야 하는 바퀴 수
const VERB: Record<Step['kind'], string> = { wash: '씻기', score: '칼집 내기', slice: '썰기', even: '지금 썰기', season: '', heat: '지금!', stir: '젓기', shape: '만들기' };
type C = CanvasRenderingContext2D;
interface Zone { x: number; y: number; w: number; h: number; act: () => void }

/** 직접 요리하기: 과정의 진행과 조작, 화면. 틀려도 실패하지 않고, 잘하면 한 접시 더 나온다 */
export function createCooking(renderer: THREE.WebGLRenderer, album: Album, sound: Sound, done: (m: Menu, perfect: boolean) => void) {
  const scene = new THREE.Scene(), gauge = new Plate(360, 58), words = new Plate(300, 64);
  scene.add(gauge.mesh, words.mesh);
  let top: ReturnType<typeof createCooktop> | null = null; // 처음 요리할 때 만든다
  let menu: Menu | null = null, steps: Step[] = [], at = 0, dark = false, served = false, perfect = false;
  let count = 0, need = 1, t = 0, rest = 0, wrong = 0, marks: number[] = [], shelf: string[] = [], added = new Set<string>(), wobble = '';
  let turned = 0, last: number | null = null, held = false, spinning = false, hiss = 0, scrape = 0, talk = 0, dirty = false;
  let zones: Zone[] = [], area = { x: 0, y: 0, w: 1, h: 1 }, box = { x: 0, y: 0, w: 1, h: 1 };
  const step = () => steps[at];
  const say = (text: string, good = true) => {
    talk = 1.1;
    words.draw((c) => {
      write(c, '', 0, 0, 24, '#fff');
      const w = Math.min(290, c.measureText(text).width + 48);
      c.beginPath(); c.roundRect(150 - w / 2, 8, w, 48, 24);
      c.fillStyle = good ? '#1f7f8c' : '#8a7460';
      c.fill();
      write(c, text, 150, 41, 24, '#ffffff', 'center');
    });
  };

  const enter = (i: number) => {
    at = i;
    count = t = wrong = turned = rest = 0;
    last = null;
    held = spinning = false;
    added = new Set();
    wobble = '';
    const s = step();
    need = s.kind === 'season' ? s.items.length : s.kind === 'shape' ? (menu!.style === 'balls' ? 6 : 4) : s.kind === 'stir' || s.kind === 'heat' ? 1 : TAPS[s.kind]!;
    if (s.kind === 'season') { // 쓸 양념 사이에 다른 양념을 섞어 선반을 채운다
      const others = Object.keys(PANTRY).filter((x) => !s.items.includes(x)).sort(() => Math.random() - 0.5);
      shelf = [...s.items, ...others.slice(0, s.items.length < 3 ? 4 - s.items.length : 8 - s.items.length)].sort(() => Math.random() - 0.5);
    }
    top!.step(s);
    dirty = true;
  };
  /** 과정 하나를 마친다. score는 0~1 */
  const finish = (score: number, text: string) => {
    if (rest) return;
    marks.push(score);
    rest = 0.85;
    say(text, score >= 0.7);
    sound.step(score >= 0.7);
    dirty = true;
  };
  const serve = () => {
    served = true;
    perfect = marks.every((m) => m >= 0.7);
    talk = 0;
    top!.serve(album.photo(menu!.name));
    sound.poof();
    sound.dish(perfect);
    done(menu!, perfect);
    dirty = true;
  };
  const sweep = () => 0.5 + 0.5 * Math.sin(t * 2.5 - 1.3); // 고르게 썰기의 움직이는 표시

  /** 가운데 단추, 그림, 스페이스 키 */
  const act = () => {
    if (rest || served) return;
    const s = step();
    if (s.kind === 'wash') { top!.rinse(); sound.rinse(); if (++count >= need) finish(1, '깨끗해요'); }
    if (s.kind === 'score' || s.kind === 'slice') { top!.cut(++count); sound.chop(); if (count >= need) finish(1, '좋아요'); }
    if (s.kind === 'even') {
      const miss = Math.abs(sweep() - 0.5) * 2;
      wrong += miss < 0.3 ? 0 : miss < 0.6 ? 0.5 : 1;
      top!.cut(++count);
      sound.chop();
      if (count < need) say(miss < 0.3 ? '딱 좋아요' : '조금 두꺼워요', miss < 0.3);
      else finish(1 - wrong / need, wrong <= 1 ? '고르게 썰었어요' : '다 썰었어요');
    }
    if (s.kind === 'heat') {
      const good = t >= RIPE[0] && t <= RIPE[1];
      finish(good ? 1 : Math.abs(t - 0.75) < 0.2 ? 0.6 : 0.3, good ? '딱 알맞아요' : t < RIPE[0] ? '조금 덜 익었어요' : '조금 더 익었어요');
    }
    if (s.kind === 'shape') { top!.shape(count++); sound.chop(); if (count >= need) finish(1, '예쁘게 됐어요'); }
    dirty = true;
  };
  const add = (name: string) => {
    if (rest || added.has(name) || top!.pouring) return;
    if (!step().items.includes(name)) { wrong++; wobble = name; say('이건 안 들어가요', false); dirty = true; return; }
    wobble = '';
    added.add(name);
    count = added.size;
    top!.pour(name);
    sound.pour(PANTRY[name].fall);
    dirty = true;
  };

  /** 과정 이름을 두 줄까지 나눠 쓴다 */
  const lines = (c: C, text: string, size: number, width: number): string[] => {
    write(c, '', 0, 0, size, '#000');
    const out = [''];
    for (const word of text.split(' ')) { const next = `${out[out.length - 1]} ${word}`.trim(); if (c.measureText(next).width > width) out.push(word); else out[out.length - 1] = next; }
    return out;
  };

  return {
    get active() { return !!menu; },
    begin(m: Menu, night: boolean, plain: boolean): void {
      top ??= createCooktop(renderer);
      menu = m;
      dark = night;
      steps = stepsOf(m, plain);
      marks = [];
      served = perfect = false;
      talk = 0;
      top.begin(m, plain);
      album.photo(m.name); // 완성할 때 바로 띄우도록 미리 읽는다
      enter(0);
    },
    quit(): void { menu = null; top?.clear(); },
    get dirty() { return dirty; },
    /** 판 위의 그림. 주방 판이 불러 준다 */
    paint(c: C, W: number, H: number, mid: { x: number; y: number }): void {
      dirty = false;
      const look = tone(dark), { ink, soft, card, accent } = look, wide = W > 640, low = H < 520, side = wide ? (low ? 268 : 300) : W - 40, s = step(), m = menu!;
      const pad = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      const fit = (text: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign = 'left') => { write(c, '', 0, 0, size, color); write(c, text, x, y, size * Math.min(1, width / c.measureText(text).width), color, align); };
      zones = [];
      framed(c, 1, 1, W - 2, H - 2, 26, look, 9);
      cross(c, W - 40, 36, ink);
      zones.push({ x: W - 60, y: 8, w: 52, h: 52, act: () => { this.quit(); } });
      const name = Math.min(230, W * 0.24);
      fit(m.name, 28, 44, 22, name, ink);
      // 과정 순서
      const tabs = [...steps.map((o) => o.tab), '완성'], from = 28 + name + 16, room = (W - 76 - from) / tabs.length, now = served ? steps.length : at;
      tabs.forEach((label, i) => {
        const x = from + i * room, w = room - 6;
        pad(x, 21, w, 30, 15, i === now ? accent : i < now ? (dark ? 'rgba(127,208,220,0.25)' : 'rgba(31,127,140,0.18)') : card);
        fit(label, x + w / 2, 41, 14, w - 12, i === now ? look.onAccent : i < now ? accent : soft, 'center');
      });
      // 조리대 자리
      const gy = 62, under = wide ? 0 : 236;
      area = { x: 20, y: gy, w: wide ? W - side - 52 : W - 40, h: H - gy - under - 20 };
      pad(area.x, area.y, area.w, area.h, 18, dark ? '#3a4670' : '#e4eef0');
      box = { x: mid.x - W / 2, y: mid.y - H / 2, w: W, h: H };
      gauge.mesh.position.set(box.x + area.x + area.w / 2, stage.h - (box.y + area.y + area.h - 42), 0);
      words.mesh.position.set(box.x + area.x + area.w / 2, stage.h - (box.y + area.y + 44), 0);

      const px = wide ? W - side - 20 : 20, py = wide ? gy : H - under - 8, ph = wide ? H - gy - 20 : under - 12;
      pad(px, py, side, ph, 18, card);
      const button = (label: string, y: number, h: number, press: () => void) => { pad(px + 16, y, side - 32, h, h / 2, accent); write(c, label, px + side / 2, y + h / 2 + 7, 20, look.onAccent, 'center'); zones.push({ x: px + 16, y, w: side - 32, h, act: press }); };
      if (served) {
        const n = m.makes + (perfect ? 1 : 0), y = py + (low ? 44 : ph * 0.3);
        write(c, '완성!', px + side / 2, y, 28, ink, 'center');
        fit(m.name, px + side / 2, y + 36, 18, side - 40, ink, 'center');
        write(c, `${n}접시를 만들었어요`, px + side / 2, y + 66, 16, accent, 'center');
        if (perfect) lines(c, '솜씨가 좋아서 한 접시 더 나왔어요', 14.5, side - 40).forEach((l, i) => write(c, l, px + side / 2, y + 94 + i * 21, 14.5, soft, 'center'));
        button('확인', py + ph - 64, 50, () => this.quit());
        return;
      }
      let y = py + (low ? 32 : 40);
      write(c, s.tab, px + 18, y, 21, ink);
      if (s.kind !== 'season') {
        for (const l of lines(c, s.say, 15.5, side - 40)) write(c, l, px + 18, (y += 24), 15.5, soft);
        if (need > 1) write(c, `${count} / ${need}`, px + side - 18, py + (low ? 32 : 40), 18, accent, 'right');
        const r = Math.min(side * 0.3, (py + ph - y - 34) / 2), cx = px + side / 2, cy = (y + py + ph + 6) / 2;
        c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fillStyle = accent; c.fill();
        c.beginPath(); c.arc(cx, cy, r - 7, 0, 7); c.strokeStyle = dark ? 'rgba(20,30,60,0.25)' : 'rgba(255,255,255,0.4)'; c.lineWidth = 2; c.stroke();
        write(c, VERB[s.kind], cx, cy + 9, 24, look.onAccent, 'center');
        if (!stage.touch) write(c, '스페이스 키', cx, cy + 34, 13, look.onAccent, 'center');
        zones.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, act }, { ...area, act });
        return;
      }
      // 양념: 레시피와 선반
      write(c, s.say, px + side - 18, y, 13.5, soft, 'right');
      write(c, '', 0, 0, 15.5, ink);
      let tx = px + 18;
      y += 27;
      for (const item of s.items) {
        const w = c.measureText(item).width;
        if (tx + w > px + side - 14) { tx = px + 18; y += 23; }
        write(c, item, tx, y, 15.5, added.has(item) ? accent : ink);
        if (added.has(item)) { c.beginPath(); c.moveTo(tx, y - 5); c.lineTo(tx + w, y - 5); c.strokeStyle = accent; c.lineWidth = 2; c.stroke(); }
        tx += w + 13;
      }
      const sy = y + 12, sh = py + ph - sy - 12, cols = low || !wide ? 4 : 2, rows = Math.ceil(shelf.length / cols), cw = (side - 24) / cols, ch = Math.min(sh / rows, 132);
      shelf.forEach((item, i) => {
        const x = px + 12 + (i % cols) * cw + 3, yy = sy + Math.floor(i / cols) * ch + 3, w = cw - 6, h = ch - 6, size = Math.min(w - 4, h - 22), used = added.has(item);
        pad(x, yy, w, h, 12, item === wobble ? 'rgba(216,88,60,0.22)' : dark ? 'rgba(255,255,255,0.09)' : '#fffdf8');
        c.globalAlpha = used ? 0.35 : 1;
        album.item(c, item, x + (w - size) / 2, yy + 2, size);
        fit(item, x + w / 2, yy + h - 7, 14, w - 6, ink, 'center');
        c.globalAlpha = 1;
        if (used) { c.beginPath(); c.moveTo(x + w / 2 - 11, yy + h / 2 - 8); c.lineTo(x + w / 2 - 3, yy + h / 2); c.lineTo(x + w / 2 + 12, yy + h / 2 - 17); c.strokeStyle = accent; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; c.stroke(); }
        zones.push({ x, y: yy, w, h, act: () => add(item) });
      });
    },
    /** 누르는 순간 바로 반응한다 */
    hold(x: number, y: number): void {
      const px = x - box.x, py = y - box.y, z = zones.find((o) => px >= o.x && px <= o.x + o.w && py >= o.y && py <= o.y + o.h);
      held = true;
      last = null;
      if (!served && step().kind === 'stir' && z && z.act === act) { spinning = px > area.x + area.w; return; } // 단추를 누르고 있으면 저절로 젓는다
      z?.act();
    },
    drag(x: number, y: number): void {
      if (!held || !menu || served || step().kind !== 'stir' || spinning || rest) return;
      const a = Math.atan2(y - box.y - area.y - area.h * 0.5, x - box.x - area.x - area.w / 2);
      if (last !== null) turned += clamp(Math.atan2(Math.sin(a - last), Math.cos(a - last)), -0.8, 0.8);
      last = a;
    },
    release(): void { held = spinning = false; last = null; },
    key(code: string, down: boolean): boolean {
      if (code !== 'Space' && code !== 'Enter') return false;
      if (served) { if (down) this.quit(); } else if (step().kind === 'stir') spinning = down; else if (down) act();
      return true;
    },
    update(dt: number): void {
      if (!menu) return;
      const s = step();
      talk = Math.max(0, talk - dt);
      words.mesh.visible = talk > 0;
      words.mesh.material.opacity = Math.min(1, talk * 4);
      words.mesh.scale.setScalar(1 + 0.25 * Math.max(0, talk - 0.95) / 0.15);
      gauge.mesh.visible = !served && s.kind !== 'season';
      if (!served) {
        if (rest) {
          rest = Math.max(0, rest - dt);
          if (!rest) { if (at + 1 < steps.length) enter(at + 1); else serve(); }
        } else if (s.kind === 'heat') {
          t += dt * (0.32 + 0.16 * t); // 끝까지 약 2.5초
          if (t >= 1) { t = 1; act(); }
        } else t += dt;
        if (!served && s.kind === 'season' && !rest && count >= need && !top!.pouring) finish(Math.max(0, 1 - wrong * 0.2), wrong ? '다 넣었어요' : '레시피대로예요');
        if (s.kind === 'stir' && !rest) {
          if (spinning) turned += dt * 6.5;
          count = Math.min(1, Math.abs(turned) / (TURNS * Math.PI * 2));
          top!.stir(turned);
          if (Math.abs(turned) - scrape > 3) { scrape = Math.abs(turned); sound.stir(); }
          if (count >= 1) { scrape = 0; finish(1, '잘 섞였어요'); }
        }
        const hot = ['pan', 'pot', 'fryer', 'steamer', 'tray', 'grill'].includes(s.on), heats = steps.filter((o) => o.kind === 'heat').length, before = steps.slice(0, at).filter((o) => o.kind === 'heat').length;
        const level = s.kind === 'heat' && !(rest && t < 0.02) ? 1 : s.kind === 'stir' && hot ? 0.45 : 0;
        top!.fire(level, s.kind === 'heat' ? (before + t) / heats : 0);
        hiss -= dt;
        if (level && hiss <= 0) { hiss = 0.85; sound.sizzle(1); }
        if (gauge.mesh.visible) gauge.draw((c) => this.meter(c));
      }
      top!.update(dt);
    },
    /** 조리대 아래의 막대 */
    meter(c: C): void {
      const s = step(), x = 22, w = 316, y = 22, h = 16;
      c.beginPath(); c.roundRect(0, 0, 360, 58, 24); c.fillStyle = dark ? 'rgba(30,38,66,0.9)' : 'rgba(253,249,241,0.94)'; c.fill();
      const base = dark ? 'rgba(255,255,255,0.16)' : 'rgba(110,90,60,0.18)', accent = tone(dark).accent;
      const bar = (a: number, b: number, fill: string | CanvasGradient) => { c.beginPath(); c.roundRect(x + a * w, y, (b - a) * w, h, 8); c.fillStyle = fill; c.fill(); };
      const needle = (k: number) => { c.beginPath(); c.roundRect(x + k * w - 4, y - 9, 8, h + 18, 4); c.fillStyle = dark ? '#ffffff' : '#463c34'; c.fill(); };
      if (s.kind === 'heat') {
        const g = c.createLinearGradient(x, 0, x + w, 0);
        for (const [k, color] of [[0, '#f3c9b4'], [0.55, '#eba765'], [0.75, '#d98b35'], [0.9, '#8c5228'], [1, '#4d3020']] as const) g.addColorStop(k, color);
        bar(0, 1, g);
        bar(RIPE[0], RIPE[1], '#ffd23e');
        needle(clamp(t, 0, 1));
      } else if (s.kind === 'even') {
        bar(0, 1, base);
        bar(0.35, 0.65, '#ffd23e');
        needle(sweep());
      } else if (s.kind === 'stir') { bar(0, 1, base); if (count > 0.04) bar(0, count, accent); } else for (let i = 0; i < need; i++) bar((i + 0.03) / need, (i + 0.97) / need, i < count ? accent : base);
    },
    render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
      if (!menu) return;
      top!.render(renderer, box.x + area.x, stage.h - (box.y + area.y + area.h), area.w, area.h);
      renderer.render(scene, camera);
    },
  };
}

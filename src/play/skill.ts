import * as THREE from 'three';
import { stage } from '../core/stage';
import type { createCooktop } from './cooktop';
import { Plate } from './plate';
import type { Step } from './recipes';
import { tone, write } from './skin';
import type { Sound } from './sound';
import { CRAFT, type Play } from './techniques';

const { clamp, lerp } = THREE.MathUtils;
type C = CanvasRenderingContext2D;
type Top = ReturnType<typeof createCooktop>;
/** 이 파일이 맡는 조작. 나머지(꺼내기, 누르기, 불, 젓기, 만들기)는 cooking.ts에 있다 */
const MINE = new Set<Play>(['rub', 'trace', 'charge', 'beat', 'pick', 'paint', 'keep']);
/** 꾹 눌렀다 떼는 알맞은 자리 */
const GRIP = [0.6, 0.86] as const;
/** 박자: 한 번 도는 시간(초), 원이 겹치는 때, 앞뒤로 봐주는 폭 */
const BEAT = { round: 1.05, hit: 0.76, slack: 0.15 } as const;
const GLOW = 0.15; // 불 조절에서 노란 자리의 절반 폭
const STEADY = 3.2; // 노란 자리에 머물러야 하는 시간(초)
const GOLD = '#ffd23e';
/** 마쳤을 때의 말 */
const PRAISE: Record<string, string> = { scale: '비늘을 말끔히 긁었어요', scrub: '반짝반짝해요', soak: '깨끗해졌어요', dredge: '골고루 묻었어요', drain: '바삭해요', fillet: '포를 떴어요', shuck: '살을 발라냈어요', squeeze: '향긋해요', pound: '부드러워졌어요', knead: '잘 배었어요', toss: '골고루 볶았어요', bones: '가시를 다 뽑았어요', skim: '국물이 맑아졌어요', turn: '노릇하게 뒤집었어요', sauce: '윤기가 돌아요', baste: '촉촉해졌어요', torch: '겉이 노릇해요', simmer: '불이 딱 좋았어요', fill: '술병이 가득 찼어요' };

interface Host { say: (text: string, good?: boolean) => void; finish: (score: number, text: string) => void; top: () => Top; dark: () => boolean }

/** 손맛이 다른 조리 과정들. 단추나 스페이스 키만으로도 모두 할 수 있고, 틀려도 실패하지 않는다 */
export function createSkill(sound: Sound, host: Host) {
  const group = new THREE.Group(), line = new Plate(520, 190), rings = Array.from({ length: 6 }, () => new Plate(92, 92)), aim = new Plate(150, 150), wave = new Plate(150, 150), faces = new Map<Plate, string>();
  for (const p of [line, aim, wave, ...rings]) { p.mesh.visible = false; group.add(p.mesh); }
  wave.mesh.renderOrder = 1;
  let step: Step | null = null, play: Play = 'tap', need = 1, count = 0, t = 0, wrong = 0, done = false;
  let held = false, auto = false, at = { x: 0, y: 0 }, moved = 0, side = 0, k = 0, off = false, cycle = -1, good = 0, idle = 0;
  let marks: { at: THREE.Vector3; ready: number; gone: boolean; fill: number }[] = [];
  const top = () => host.top();
  const end = (score: number) => { if (done) return; done = true; held = false; top().hold(false); top().settle(); host.finish(clamp(score, 0, 1), wrong > need * 0.5 && score < 0.7 ? '다 했어요' : PRAISE[step!.kind]); };
  const hit = () => { count++; top().strike(count); sound.craft(step!.kind); };
  /** 점선의 z 자리 */
  const curve = (u: number) => 0.09 * Math.sin(u * 5);
  const near = () => { // 원 안에서 가장 가까운 것
    let best = -1, far = Math.max(46, unit() * 0.3);
    marks.forEach((m, i) => { if (m.gone) return; const p = top().spot(m.at), d = Math.hypot(p.x - at.x, p.y - at.y); if (d < far) { far = d; best = i; } });
    return best;
  };
  /** 재료 위의 1만큼이 화면에서 몇 화소인지 */
  const unit = () => { const a = top().spot(u0), b = top().spot(u1); return Math.hypot(b.x - a.x, b.y - a.y); };
  const v = new THREE.Vector3(), w = new THREE.Vector3(), u0 = new THREE.Vector3(0, 0.3, 0), u1 = new THREE.Vector3(1, 0.3, 0);
  const take = (i: number) => {
    const m = marks[i];
    if (!m) return;
    if (t < m.ready) { wrong++; host.say('아직이에요. 노란 원이 다 차면 눌러요', false); sound.bump(); return; }
    m.gone = true;
    top().pluck(i);
    count++;
    sound.craft(step!.kind);
    if (count >= need) end(1 - wrong * 0.15);
  };
  const place = (p: Plate, at: THREE.Vector3, size = 1) => { const o = top().spot(at); p.mesh.position.set(o.x, stage.h - o.y, 0); p.mesh.scale.setScalar(size); p.mesh.visible = true; };
  /** 모습이 달라질 때만 다시 그린다 */
  const face = (p: Plate, key: string, paint: (c: C) => void) => { if (faces.get(p) !== key) { faces.set(p, key); p.draw(paint); } };
  const ring = (c: C, x: number, y: number, r: number, width: number, color: string, part = 1) => { c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part); c.strokeStyle = 'rgba(40,30,24,0.4)'; c.lineWidth = width + 3; c.lineCap = 'round'; c.stroke(); c.strokeStyle = color; c.lineWidth = width; c.stroke(); };

  return {
    group,
    get on() { return !!step && !done; },
    get count() { return count; },
    /** 확인용 */
    get state() { return { play, count, need, t, k, ready: marks.map((m) => (m.gone ? -1 : m.ready - t)), at: marks.map((m) => m.at), beat: (t / BEAT.round) % 1, zone: 0.56 + 0.17 * Math.sin(t * 1.1) }; },
    /** 이 과정을 맡으면 채워야 하는 횟수, 아니면 0 */
    begin(s: Step): number {
      this.clear();
      play = CRAFT[s.kind].play;
      if (!MINE.has(play)) return 0;
      step = s;
      need = CRAFT[s.kind].need;
      count = t = wrong = moved = k = good = idle = side = 0;
      cycle = -1;
      done = held = auto = off = false;
      marks = [];
      if (play === 'keep') k = 0.2;
      if (play === 'paint') marks = [-0.6, 0, 0.6].flatMap((x, i) => [-0.32, 0.32].map((z) => ({ at: new THREE.Vector3(x, 0, i % 2 ? -z : z), ready: 0, gone: false, fill: 0 })));
      return need;
    },
    /** 자리들은 재료가 놓인 뒤에 정한다 */
    settle(): number {
      if (play === 'pick' && step && !marks.length) {
        marks = top().targets(need).map((at, i) => ({ at, ready: step!.kind === 'turn' ? 0.9 + ((i * 2) % 5) * 0.62 : 0, gone: false, fill: 0 }));
        need = marks.length;
      }
      return need;
    },
    clear(): void { step = null; held = false; faces.clear(); for (const p of [line, aim, wave, ...rings]) p.mesh.visible = false; },
    /** button은 둥근 단추나 스페이스 키 */
    press(x: number, y: number, button: boolean): void {
      if (!step || done) return;
      held = true;
      auto = button;
      idle = 0;
      at = { x, y };
      if (play === 'beat') {
        const now = Math.floor(t / BEAT.round), p = (t / BEAT.round) % 1;
        if (cycle === now) return; // 한 박자에 한 번만
        cycle = now;
        if (Math.abs(p - BEAT.hit) > BEAT.slack) { wrong++; host.say(p < BEAT.hit ? '조금 빨라요' : '조금 늦었어요', false); sound.bump(); return; }
        hit();
        top().grow(count / need);
        if (count >= need) end(1 - wrong / need);
      }
      if (play === 'pick') take(button ? marks.reduce((b, m, i) => (!m.gone && (b < 0 || m.ready < marks[b].ready) ? i : b), -1) : near());
    },
    drag(x: number, y: number): void {
      if (!step || done) return;
      if (held && !auto && play === 'rub') { moved += Math.hypot(x - at.x, y - at.y); side = clamp(side + (x - at.x) / Math.max(120, unit() * 0.85), -1, 1); idle = 0; }
      at = { x, y };
    },
    release(): void {
      if (!held) return;
      held = false;
      if (!step || done || play !== 'charge') return;
      const good = k >= GRIP[0] && k <= GRIP[1];
      if (good) { hit(); if (count >= need) end(1 - wrong / need); } else if (k > 0.1) { wrong += k > GRIP[1] ? 1 : 0.5; host.say(k > GRIP[1] ? '힘이 너무 들어갔어요' : '조금 더 꾹 눌러요', false); sound.bump(); }
      k = 0;
    },
    update(dt: number): void {
      if (!step) return;
      const o = top();
      if (!done) t += dt;
      idle += dt;
      if (!done && play === 'rub') {
        const stroke = clamp(stage.w * 0.1, 66, 120);
        if (held && auto) { side = Math.sin(t * 10); moved += dt * stroke * 2.7; }
        if (!held || idle > 0.3) side *= Math.exp(-dt * 4);
        if (moved >= stroke * (count + 1)) { hit(); if (count >= need) end(1); }
        o.grow(Math.min(1, moved / stroke / need));
      }
      o.rub(play === 'rub' ? side : 0);
      if (!done && play === 'trace') {
        const p = held && !auto ? o.locate(at.x, at.y) : null, u = p ? (p.x + 0.95) / 1.9 : 0;
        let go = 0;
        if (held && auto) go = dt * 0.45;
        else if (p) {
          const lost = Math.abs(p.z - curve(k)) > (stage.touch ? 0.42 : 0.33);
          if (lost && !off && u > k - 0.1 && k > 0.02) { wrong++; host.say('점선을 따라가요', false); }
          off = lost;
          if (!lost && u > k && u < k + 0.3) go = Math.min(u - k, dt * 1.1);
        }
        o.hold(go > 0);
        if (Math.floor((k + go) * 9) > Math.floor(k * 9)) sound.craft('fillet');
        k += go;
        o.grow(k);
        if (k >= 0.985) end(1 - wrong * 0.2);
      }
      if (!done && play === 'charge') {
        if (held) { k += dt / 1.15; if (k >= 1) { k = 0; held = false; wrong++; host.say('미끄러졌어요. 다시 해 봐요', false); sound.bump(); } }
        o.push(k);
      } else if (play === 'charge') o.push(0);
      if (!done && play === 'paint') {
        if (held && auto) { const next = marks.find((m) => m.fill < 1); if (next) o.follow(next.at.x + 0.1 * Math.sin(t * 9), next.at.z); for (const m of marks) if (m === next) m.fill += dt / 0.42; }
        else if (held) { const p = o.locate(at.x, at.y); p.x = clamp(p.x, -1, 1); p.z = clamp(p.z, -0.8, 0.8); o.follow(p.x, p.z); for (const m of marks) if (Math.hypot(m.at.x - p.x, m.at.z - p.z) < 0.4) m.fill += dt / 0.36; }
        o.hold(held);
        const full = marks.filter((m) => m.fill >= 1).length;
        if (held && Math.floor(t / 0.24) !== cycle) { cycle = Math.floor(t / 0.24); sound.craft(step.kind); }
        if (full > count) { count = full; sound.tick(); }
        o.grow(marks.reduce((sum, m) => sum + Math.min(1, m.fill), 0) / need);
        if (count >= need) end(1);
      }
      if (!done && play === 'keep') {
        k = clamp(k + dt * (held ? 0.72 : -0.5), 0, 1);
        const inside = Math.abs(k - (0.56 + 0.17 * Math.sin(t * 1.1))) < GLOW;
        if (inside) good += dt; else if (t > 1.6) wrong += dt;
        count = Math.min(1, good / STEADY);
        if (inside && Math.floor(t / 0.3) !== cycle) { cycle = Math.floor(t / 0.3); sound.craft('simmer'); }
        if (count >= 1) end(wrong < STEADY * 0.8 ? 1 : 0.6);
      }
      this.draw();
    },
    /** 재료 위에 겹쳐 보이는 표시 */
    draw(): void {
      const o = top(), y = o.plane;
      for (const p of [line, aim, wave, ...rings]) p.mesh.visible = false;
      if (!step || done) return;
      if (play === 'trace') {
        const a = o.spot(v.set(-0.95, y, 0)), b = o.spot(w.set(0.95, y, 0)), wide = b.x - a.x;
        line.resize(Math.round(clamp(wide + 90, 200, 1100)), 150);
        const dots = Array.from({ length: 25 }, (_, i) => { const p = o.spot(v.set(-0.95 + (1.9 * i) / 24, y, curve(i / 24))); return [p.x - a.x + 45, p.y - a.y + 75]; }), now = o.spot(v.set(-0.95 + 1.9 * k, y, curve(k)));
        face(line, `${line.w}${Math.round(k * 80)}${Math.round(a.x)}${Math.round(wide)}`, (c) => {
          dots.forEach(([x, y], i) => { const past = i / 24 <= k; c.beginPath(); c.arc(x, y, past ? 4 : 5.5, 0, 7); c.fillStyle = past ? 'rgba(31,127,140,0.85)' : '#ffffff'; c.strokeStyle = 'rgba(40,30,24,0.55)'; c.lineWidth = 2; c.stroke(); c.fill(); });
        });
        line.mesh.position.set(a.x - 45 + line.w / 2, stage.h - (a.y - 75 + line.h / 2), 0);
        line.mesh.visible = true;
        face(aim, 'grip', (c) => { ring(c, 75, 75, 30, 5, GOLD); });
        aim.mesh.position.set(now.x, stage.h - now.y, 0);
        aim.mesh.scale.setScalar(held ? 0.8 : 1 + 0.1 * Math.sin(t * 6));
        aim.mesh.visible = true;
      }
      if (play === 'beat') {
        const p = (t / BEAT.round) % 1, hot = Math.abs(p - BEAT.hit) <= BEAT.slack, spot = v.set(0, y, 0), size = clamp(unit() / 150, 0.62, 1.15);
        face(aim, `beat${hot}`, (c) => { c.beginPath(); c.arc(75, 75, 38, 0, 7); c.fillStyle = hot ? 'rgba(255,210,62,0.42)' : 'rgba(255,255,255,0.22)'; c.fill(); ring(c, 75, 75, 38, 6, hot ? GOLD : '#ffffff'); });
        place(aim, spot, size);
        face(wave, 'wave', (c) => ring(c, 75, 75, 66, 5, '#ffffff'));
        place(wave, spot, size * (p < BEAT.hit ? lerp(1.75, 38 / 66, p / BEAT.hit) : lerp(38 / 66, 0.3, (p - BEAT.hit) / (1 - BEAT.hit))));
        wave.mesh.material.opacity = p < BEAT.hit ? Math.min(1, p * 5) : 1 - (p - BEAT.hit) / (1 - BEAT.hit);
      }
      if (play === 'pick' || play === 'paint') marks.forEach((m, i) => {
        const plate = rings[i], paint = play === 'paint', part = paint ? Math.min(1, m.fill) : clamp(1 - (m.ready - t) / 1.6, 0, 1);
        if (m.gone || (paint && part >= 1) || (!paint && t < m.ready - 1.6)) return;
        const turn = step!.kind === 'turn', ready = !paint && part >= 1, q = Math.round(part * 24) / 24;
        face(plate, `${play}${q}`, (c) => {
          c.beginPath(); c.arc(46, 46, 26, 0, 7); c.fillStyle = ready && turn ? 'rgba(255,210,62,0.35)' : 'rgba(255,255,255,0.13)'; c.fill();
          ring(c, 46, 46, 28, 4, 'rgba(255,255,255,0.75)');
          if (q > 0 && (paint || turn)) ring(c, 46, 46, 28, 6, GOLD, q);
        });
        place(plate, paint ? v.copy(m.at).setY(y) : v.copy(m.at).setY(m.at.y + (step!.kind === 'bones' ? 0.12 : 0.03)), clamp(unit() / 165, 0.62, 1.1) * (ready ? 1 + 0.06 * Math.sin(t * 7 + i) : 1));
      });
    },
    /** 아래쪽 막대. x, y, w, h는 막대의 자리 */
    meter(c: C, x: number, y: number, w: number, h: number): void {
      const { accent } = tone(host.dark()), base = host.dark() ? 'rgba(255,255,255,0.16)' : 'rgba(110,90,60,0.18)', needleColor = host.dark() ? '#ffffff' : '#463c34';
      const bar = (a: number, b: number, fill: string, top = y, high = h) => { if (b - a < 0.01) return; c.beginPath(); c.roundRect(x + a * w, top, (b - a) * w, high, high / 2); c.fillStyle = fill; c.fill(); };
      const needle = (at: number) => { c.beginPath(); c.roundRect(x + clamp(at, 0, 1) * w - 4, y - 9, 8, h + 18, 4); c.fillStyle = needleColor; c.fill(); };
      if (play === 'charge') { bar(0, 1, base); bar(GRIP[0], GRIP[1], GOLD); needle(k); }
      else if (play === 'keep') { const zone = 0.56 + 0.17 * Math.sin(t * 1.1); bar(0, 1, base); bar(zone - GLOW, zone + GLOW, GOLD); needle(k); write(c, `${Math.round(count * 100)}%`, x + w, y - 20, 16, accent, 'right'); }
      else if (play === 'trace') { bar(0, 1, base); bar(0, Math.max(0.05, k), accent); }
      else if (play === 'rub' || play === 'paint') { const part = play === 'rub' ? moved / clamp(stage.w * 0.1, 66, 120) / need : marks.reduce((s, m) => s + Math.min(1, m.fill), 0) / need; bar(0, 1, base); if (part > 0.05) bar(0, Math.min(1, part), accent); }
      else for (let i = 0; i < need; i++) bar((i + 0.03) / need, (i + 0.97) / need, i < count ? accent : base);
    },
  };
}

import { stage } from '../core/stage';
import { Plate } from './plate';
import type { Level, Settings } from './settings';
import { cross, sheet, shell, tone, write } from './skin';
import { LANGS } from './words';

const HEAD = 58, PAD = 26;
const LEVELS: [Level, string][] = [['low', '낮음'], ['medium', '보통'], ['high', '높음']];

type Row = { label: string } & (
  | { kind: 'slider'; get: () => number; set: (v: number) => void }
  | { kind: 'level' } | { kind: 'lang' }
  | { kind: 'switch'; get: () => boolean; flip: () => void }
  | { kind: 'action'; run: () => void }
);

export function toggleFullscreen(): void {
  if (document.fullscreenElement) { void document.exitFullscreen(); return; }
  document.documentElement.requestFullscreen?.()
    // Esc가 전체 화면을 끄지 않고 게임에 전해지게 한다 (길게 누르면 꺼진다)
    .then(() => (navigator as { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard?.lock?.(['Escape'])?.catch(() => undefined))
    .then(() => (screen.orientation as { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => { /* 기기가 허락하지 않으면 그대로 둔다 */ });
}

/** 설정판. 게임에서는 오른쪽 위에, 시작 화면에서는 화면 한가운데에 크게 뜬다(사용자 요구). 마우스, 손가락, 키보드로 모두 다룬다. */
export function createPanel(settings: Settings, changed: () => void, tutorial: () => void, exit: () => void) {
  const plate = new Plate(340, 300);
  let W = 340, H = 300, from = 100, zoom = 1; // 크기와 고르는 칸이 시작하는 자리. 그릴 때 zoom만큼 키운다
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 6;
  let open = false, big = false, slide = 0, dark = false, diving = false, row = 44, focus = -1, dragging = -1, hot = -1;

  const wave: Row = { label: '파도', kind: 'slider', get: () => settings.wave, set: (v) => { settings.wave = v; } };
  const language: Row = { label: '언어', kind: 'lang' };
  const common: Row[] = [
    { label: '소리', kind: 'slider', get: () => (settings.muted ? 0 : settings.volume), set: (v) => { settings.volume = v; settings.muted = v === 0; } },
    { label: '그래픽', kind: 'level' },
    { label: '프레임 표시', kind: 'switch', get: () => settings.fps, flip: () => { settings.fps = !settings.fps; } },
    ...(document.fullscreenEnabled ? [{ label: '전체 화면', kind: 'switch', get: () => !!document.fullscreenElement, flip: toggleFullscreen } as Row] : []),
  ];
  const again: Row = { label: '튜토리얼 다시 보기', kind: 'action', run: tutorial }, quit: Row = { label: '게임 종료', kind: 'action', run: exit };
  // 바닷속에서는 섬의 물 설정이 보이지 않으므로 빼 둔다
  const rows = () => (big ? [language, wave, ...common] : diving ? [...common, language, quit] : [wave, ...common, language, again, quit]);
  /** 하나를 고르는 줄의 보기와 지금 값 */
  const options = (r: Row): { list: readonly (readonly [string, string])[]; now: string } | null => (r.kind === 'level' ? { list: LEVELS, now: settings.quality } : r.kind === 'lang' ? { list: LANGS, now: settings.lang } : null);

  const track = () => [from + 14, W - PAD - 10];
  const segment = (i: number, n: number) => { const w = (W - PAD - from) / n; return [from + i * w, w]; };

  const draw = () => {
    const t = tone(dark), list = rows();
    plate.draw((c) => {
      c.scale(zoom, zoom);
      sheet(c, W, H, 18, t);
      shell(c, PAD + 9, 34, 11.5, t.accent, t.paper);
      write(c, '설정', PAD + 28, 40, 20, t.ink);
      cross(c, W - 34, 33, t.ink);
      list.forEach((r, i) => {
        const y = HEAD + i * row + row / 2;
        if (i === focus || i === hot) { c.beginPath(); c.roundRect(14, y - row / 2 + 2, W - 28, row - 4, 11); c.fillStyle = t.card; c.fill(); }
        if (i === focus) { c.strokeStyle = t.accent; c.lineWidth = 1.5; c.stroke(); }
        write(c, r.label, PAD, y + 5, 15, t.ink, 'left', r.kind === 'action' || r.kind === 'switch' ? W - PAD * 2 - 52 : from - PAD - 4);
        if (r.kind === 'action') { // 오른쪽 화살표
          c.strokeStyle = t.accent; c.lineWidth = 2.6; c.lineCap = c.lineJoin = 'round';
          c.beginPath(); c.moveTo(W - PAD - 14, y - 6); c.lineTo(W - PAD - 7, y); c.lineTo(W - PAD - 14, y + 6); c.stroke();
        } else if (r.kind === 'slider') {
          const [a, b] = track(), v = r.get(), x = a + (b - a) * v;
          c.lineCap = 'round';
          c.lineWidth = 6;
          for (const [to, ink] of [[b, t.card.replace(/0\.08/, '0.2')], [x, t.accent]] as const) { c.strokeStyle = ink; c.beginPath(); c.moveTo(a, y); c.lineTo(to, y); c.stroke(); }
          c.beginPath(); c.arc(x, y, 11, 0, 7); c.fillStyle = t.paper; c.fill();
          c.strokeStyle = t.accent; c.lineWidth = 2; c.stroke();
          shell(c, x, y, 7.5, t.accent, t.paper);
        } else if (r.kind === 'switch') {
          const on = r.get(), x = W - PAD - 44;
          c.beginPath(); c.roundRect(x, y - 12, 44, 24, 12); c.fillStyle = on ? t.accent : t.card.replace(/0\.08/, '0.24'); c.fill();
          c.beginPath(); c.arc(x + (on ? 32 : 12), y, 9, 0, 7); c.fillStyle = on ? t.onAccent : t.paper; c.fill();
        } else {
          const { list: items, now } = options(r)!;
          items.forEach(([id, name], k) => {
            const [x, w] = segment(k, items.length), on = id === now;
            const tall = Math.min(30, row - 5);
            c.beginPath(); c.roundRect(x + 2, y - tall / 2, w - 4, tall, 10);
            c.fillStyle = on ? t.accent : t.card; c.fill();
            write(c, name, x + w / 2, y + 5, 13.5, on ? t.onAccent : t.ink, 'center', w - 12);
          });
        }
      });
    });
  };
  document.addEventListener('fullscreenchange', () => { if (open) draw(); });

  const place = () => {
    if (big) plate.mesh.position.set(Math.round(stage.w / 2), Math.round(stage.h / 2), 0);
    else plate.mesh.position.set(Math.round(stage.w - 18 - W / 2 + (1 - slide) * 40), Math.round(stage.h - 18 - plate.h / 2), 0);
    plate.mesh.scale.setScalar(big ? 0.93 + 0.07 * slide : 1);
  };
  const layout = () => {
    const n = rows().length;
    [W, from] = big ? [460, 148] : [340, 100];
    row = big ? 50 : Math.max(29, Math.min(46, Math.floor((stage.h - 36 - HEAD - 20) / n)));
    H = HEAD + n * row + 20;
    zoom = big ? Math.min(1.7, (stage.h < 600 ? stage.h - 20 : stage.h * 0.82) / H, (stage.w - 24) / W) : 1;
    plate.resize(Math.round(W * zoom), Math.round(H * zoom));
    place();
    if (open) draw();
  };
  const commit = () => { changed(); draw(); };
  const local = (x: number, y: number) => [(x - plate.mesh.position.x) / zoom + W / 2, (y - (stage.h - plate.mesh.position.y)) / zoom + H / 2];
  const rowAt = (py: number) => { const i = Math.floor((py - HEAD) / row); return i >= 0 && i < rows().length ? i : -1; };
  const within = (px: number, py: number) => px >= 0 && py >= 0 && px <= W && py <= H;
  const slideTo = (px: number) => {
    const r = rows()[dragging];
    if (r?.kind !== 'slider') return;
    r.set(Math.round(Math.min(1, Math.max(0, (px - track()[0]) / (track()[1] - track()[0]))) * 50) / 50);
    commit();
  };
  const pick = (r: Row, k: number) => {
    if (r.kind === 'level') settings.quality = LEVELS[k][0];
    if (r.kind === 'lang') settings.lang = LANGS[k][0];
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    /** 시작 화면: 한가운데에 크게 띄우고 튜토리얼과 종료 줄을 뺀다 */
    set big(v: boolean) { big = v; slide = 0; layout(); },
    get dragging() { return dragging >= 0; },
    layout,
    toggle(on = !open): void {
      open = on;
      focus = hot = dragging = -1;
      if (open) layout();
    },
    contains(x: number, y: number): boolean { const [px, py] = local(x, y); return open && within(px, py); },
    /** 막대를 잡으면 손을 뗄 때까지 따라간다 */
    grab(x: number, y: number): void {
      const [px, py] = local(x, y), i = rowAt(py);
      if (!open || !within(px, py) || px < track()[0] - 16 || rows()[i]?.kind !== 'slider') return;
      dragging = i;
      focus = -1;
      slideTo(px);
    },
    drag(x: number, y: number): void { slideTo(local(x, y)[0]); },
    release(): void { dragging = -1; },
    press(x: number, y: number): void {
      const [px, py] = local(x, y);
      if (py < HEAD) { if (px > W - 62) this.toggle(false); return; }
      const r = rows()[rowAt(py)];
      if (!r || r.kind === 'slider') return;
      focus = -1;
      if (r.kind === 'action') { this.toggle(false); r.run(); return; }
      if (r.kind === 'switch') r.flip();
      else { const n = options(r)!.list.length, k = Math.floor((px - from) / ((W - PAD - from) / n)); if (k < 0 || k >= n) return; pick(r, k); }
      commit();
    },
    hover(x: number, y: number): void {
      const [px, py] = local(x, y), i = open && within(px, py) ? rowAt(py) : -1;
      if (i !== hot) { hot = i; if (open) draw(); }
    },
    /** 누를 수 있는 것 위에 있는지 */
    over(x: number, y: number): boolean { const [px, py] = local(x, y); return open && within(px, py) && (rowAt(py) >= 0 || (py < HEAD && px > W - 62)); },
    /** 방향키로 고르고 바꾼다. 처리했으면 true */
    key(code: string): boolean {
      const list = rows(), r = list[focus], d = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0;
      if (code === 'ArrowDown' || code === 'ArrowUp') focus = focus < 0 ? 0 : (focus + (code === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      else if (!r) return !!d;
      else if (r.kind === 'action') { if (d || (code !== 'Enter' && code !== 'Space')) return d !== 0; this.toggle(false); r.run(); return true; }
      else if (r.kind === 'switch' && (d || code === 'Enter' || code === 'Space')) r.flip();
      else if (r.kind === 'slider' && d) r.set(Math.min(1, Math.max(0, Math.round((r.get() + d * 0.1) * 50) / 50)));
      else if (d && r.kind !== 'slider' && r.kind !== 'switch') {
        const { list, now } = options(r)!;
        pick(r, Math.min(list.length - 1, Math.max(0, list.findIndex(([id]) => id === now) + d)));
      } else return d !== 0;
      commit();
      return true;
    },
    /** 설정이 밖에서 바뀌었을 때 다시 그린다 */
    refresh(): void { if (open) draw(); },
    update(dt: number, night: boolean, under: boolean): void {
      if (night !== dark || under !== diving) { dark = night; diving = under; focus = -1; layout(); }
      slide += ((open ? 1 : 0) - slide) * (1 - Math.exp(-dt * 14));
      plate.mesh.visible = slide > 0.02;
      plate.mesh.material.opacity = slide;
      if (plate.mesh.visible) place();
    },
  };
}

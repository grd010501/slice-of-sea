import type { WaterColor } from '../config';
import { stage } from '../core/stage';
import { Plate } from './plate';
import type { Level, Settings } from './settings';
import { cross, sheet, shell, tone, write } from './skin';

const W = 312, HEAD = 58, PAD = 26;
const COLORS: [WaterColor, string, string][] = [['mint', '#5fd0c4', '민트'], ['azure', '#3f7fe0', '애저']];
const LEVELS: [Level, string][] = [['low', '낮음'], ['medium', '보통'], ['high', '높음']];

type Row = { label: string } & (
  | { kind: 'slider'; get: () => number; set: (v: number) => void }
  | { kind: 'color' } | { kind: 'level' }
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

/** 오른쪽 설정판. 마우스, 손가락, 키보드로 모두 다룬다. */
export function createPanel(settings: Settings, changed: () => void, tutorial: () => void) {
  const plate = new Plate(W, 300);
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 6;
  let open = false, tutor = true, slide = 0, dark = false, diving = false, row = 44, focus = -1, dragging = -1, hot = -1;

  const color: Row = { label: '물 색', kind: 'color' };
  const wave: Row = { label: '파도', kind: 'slider', get: () => settings.wave, set: (v) => { settings.wave = v; } };
  const common: Row[] = [
    { label: '소리', kind: 'slider', get: () => (settings.muted ? 0 : settings.volume), set: (v) => { settings.volume = v; settings.muted = v === 0; } },
    { label: '그래픽', kind: 'level' },
    { label: '프레임 표시', kind: 'switch', get: () => settings.fps, flip: () => { settings.fps = !settings.fps; } },
    ...(document.fullscreenEnabled ? [{ label: '전체 화면', kind: 'switch', get: () => !!document.fullscreenElement, flip: toggleFullscreen } as Row] : []),
  ];
  const again: Row = { label: '튜토리얼 다시 보기', kind: 'action', run: tutorial };
  // 바닷속에서는 섬의 물 설정이 보이지 않으므로 빼 둔다
  const rows = () => (diving ? common : [color, wave, ...common, ...(tutor ? [again] : [])]);

  const TRACK = [104, W - PAD - 10];
  const segment = (i: number, n: number, from: number) => { const w = (W - PAD - from) / n; return [from + i * w, w]; };

  const draw = () => {
    const t = tone(dark), list = rows();
    plate.draw((c) => {
      sheet(c, W, plate.h, 18, t);
      shell(c, PAD + 9, 34, 10, t.accent);
      write(c, '설정', PAD + 28, 40, 20, t.ink);
      cross(c, W - 34, 33, t.ink);
      list.forEach((r, i) => {
        const y = HEAD + i * row + row / 2;
        if (i === focus || i === hot) { c.beginPath(); c.roundRect(14, y - row / 2 + 2, W - 28, row - 4, 11); c.fillStyle = t.card; c.fill(); }
        if (i === focus) { c.strokeStyle = t.accent; c.lineWidth = 1.5; c.stroke(); }
        write(c, r.label, PAD, y + 5, 15, t.ink);
        if (r.kind === 'action') { // 오른쪽 화살표
          c.strokeStyle = t.accent; c.lineWidth = 2.6; c.lineCap = c.lineJoin = 'round';
          c.beginPath(); c.moveTo(W - PAD - 14, y - 6); c.lineTo(W - PAD - 7, y); c.lineTo(W - PAD - 14, y + 6); c.stroke();
        } else if (r.kind === 'slider') {
          const [a, b] = TRACK, v = r.get(), x = a + (b - a) * v;
          c.lineCap = 'round';
          c.lineWidth = 6;
          for (const [to, ink] of [[b, t.card.replace(/0\.08/, '0.2')], [x, t.accent]] as const) { c.strokeStyle = ink; c.beginPath(); c.moveTo(a, y); c.lineTo(to, y); c.stroke(); }
          c.beginPath(); c.arc(x, y, 11, 0, 7); c.fillStyle = t.paper; c.fill();
          c.strokeStyle = t.accent; c.lineWidth = 2; c.stroke();
          shell(c, x, y, 5.5, t.accent);
        } else if (r.kind === 'switch') {
          const on = r.get(), x = W - PAD - 44;
          c.beginPath(); c.roundRect(x, y - 12, 44, 24, 12); c.fillStyle = on ? t.accent : t.card.replace(/0\.08/, '0.24'); c.fill();
          c.beginPath(); c.arc(x + (on ? 32 : 12), y, 9, 0, 7); c.fillStyle = on ? t.onAccent : t.paper; c.fill();
        } else {
          const items = r.kind === 'color' ? COLORS.map(([id, , name]) => [id, name]) : LEVELS, now = r.kind === 'color' ? settings.color : settings.quality;
          items.forEach(([id, name], k) => {
            const [x, w] = segment(k, items.length, 84), on = id === now;
            c.beginPath(); c.roundRect(x + 2, y - 15, w - 4, 30, 10);
            c.fillStyle = on ? t.accent : t.card; c.fill();
            const swatch = r.kind === 'color' ? COLORS[k][1] : '';
            if (swatch) { c.beginPath(); c.arc(x + 13, y, 5.5, 0, 7); c.fillStyle = swatch; c.fill(); c.strokeStyle = on ? t.onAccent : t.edge; c.lineWidth = 1.2; c.stroke(); }
            write(c, name, x + w / 2 + (swatch ? 7 : 0), y + 5, swatch ? 12 : 13.5, on ? t.onAccent : t.ink, 'center');
          });
        }
      });
    });
  };
  document.addEventListener('fullscreenchange', () => { if (open) draw(); });

  const place = () => plate.mesh.position.set(Math.round(stage.w - 18 - W / 2 + (1 - slide) * 40), Math.round(stage.h - 18 - plate.h / 2), 0);
  const layout = () => {
    const n = rows().length;
    row = Math.max(30, Math.min(46, Math.floor((stage.h - 36 - HEAD - 20) / n)));
    plate.resize(W, HEAD + n * row + 20);
    place();
    if (open) draw();
  };
  const commit = () => { changed(); draw(); };
  const local = (x: number, y: number) => [x - plate.mesh.position.x + W / 2, y - (stage.h - plate.mesh.position.y) + plate.h / 2];
  const rowAt = (py: number) => { const i = Math.floor((py - HEAD) / row); return i >= 0 && i < rows().length ? i : -1; };
  const within = (px: number, py: number) => px >= 0 && py >= 0 && px <= W && py <= plate.h;
  const slideTo = (px: number) => {
    const r = rows()[dragging];
    if (r?.kind !== 'slider') return;
    r.set(Math.round(Math.min(1, Math.max(0, (px - TRACK[0]) / (TRACK[1] - TRACK[0]))) * 50) / 50);
    commit();
  };
  const pick = (r: Row, k: number) => {
    if (r.kind === 'color') settings.color = COLORS[k][0];
    if (r.kind === 'level') { settings.quality = LEVELS[k][0]; }
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    /** 시작 화면에서는 '튜토리얼 다시 보기'를 뺀다 */
    set tutor(v: boolean) { tutor = v; },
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
      if (!open || !within(px, py) || px < TRACK[0] - 16 || rows()[i]?.kind !== 'slider') return;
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
      else { const n = r.kind === 'color' ? COLORS.length : LEVELS.length, k = Math.floor((px - 84) / ((W - PAD - 84) / n)); if (k < 0 || k >= n) return; pick(r, k); }
      commit();
    },
    hover(x: number, y: number): void {
      const [px, py] = local(x, y), i = open && within(px, py) ? rowAt(py) : -1;
      if (i !== hot) { hot = i; if (open) draw(); }
    },
    /** 방향키로 고르고 바꾼다. 처리했으면 true */
    key(code: string): boolean {
      const list = rows(), r = list[focus], d = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0;
      if (code === 'ArrowDown' || code === 'ArrowUp') focus = focus < 0 ? 0 : (focus + (code === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      else if (!r) return !!d;
      else if (r.kind === 'action') { if (d || (code !== 'Enter' && code !== 'Space')) return d !== 0; this.toggle(false); r.run(); return true; }
      else if (r.kind === 'switch' && (d || code === 'Enter' || code === 'Space')) r.flip();
      else if (r.kind === 'slider' && d) r.set(Math.min(1, Math.max(0, Math.round((r.get() + d * 0.1) * 50) / 50)));
      else if (d && r.kind !== 'slider' && r.kind !== 'switch') {
        const now = r.kind === 'color' ? COLORS.findIndex(([id]) => id === settings.color) : LEVELS.findIndex(([id]) => id === settings.quality);
        pick(r, Math.min((r.kind === 'color' ? COLORS : LEVELS).length - 1, Math.max(0, now + d)));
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

import * as THREE from 'three';
import { stage } from '../core/stage';
import { SPECIES } from '../dive/species';
import { UNIT } from './codex';
import { GOODS, coins } from './economy';
import type { Album } from './photo';
import { Plate } from './plate';
import type { Game } from './save';
import { caption, cross, pager, sheet, tone, write } from './skin';

type Kind = 'fish' | 'goods';
/** have: 화면에 적는 수량. 비어 있으면 '없음' */
interface Item { name: string; have: string; art: (c: CanvasRenderingContext2D, x: number, y: number, size: number) => void }
const TABS: [Kind, string][] = [['fish', '재료'], ['goods', '양념/부재료']];
const NAMES = Object.keys(GOODS);
const clamp = THREE.MathUtils.clamp;

/** 재고관리: 잡아 온 재료와 상인에게 산 양념·부재료를 얼마나 가졌는지 본다. 따로 세지 않고 게임이 쓰는 보유량을 그대로 읽는다 */
export function createStore(album: Album, game: Game) {
  const plate = new Plate(100, 100);
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let open = false, dark = false, tab: Kind = 'fish', page = 0, pages = 1, stamp = 0;
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];

  /** 가진 것이 앞에 온다 */
  const items = (kind: Kind): Item[] => {
    const all: Item[] = kind === 'fish'
      ? SPECIES.map((s, i) => {
        const n = game.owned[s.id] ?? 0, cut = game.cuts[s.id] ? `조각 ${Math.max(1, Math.round(game.cuts[s.id] * 100))}%` : ''; // 한 마리를 잘라 쓰고 남은 것
        return { name: s.name, have: [n ? `${coins(n)}${UNIT(s)}` : '', cut].filter(Boolean).join(' + '), art: (c, x, y, size) => album.creature(c, i, x, y, size, true) };
      })
      : NAMES.map((name) => ({ name, have: game.goods[name] ? `${coins(game.goods[name])}개` : '', art: (c, x, y, size) => album.item(c, name, x, y, size) }));
    return [...all.filter((o) => o.have), ...all.filter((o) => !o.have)];
  };
  const sum = () => [game.owned, game.cuts, game.goods].reduce((n, o, k) => Object.values(o).reduce((m, v) => m + v * (k + 1), n), 0);

  const draw = () => {
    const W = plate.w, H = plate.h, tall = H > 520;
    const look = tone(dark), { ink, soft, card, accent } = look, dim = dark ? 'rgba(255,255,255,0.05)' : 'rgba(110,90,60,0.05)';
    const list = items(tab), gx = 20, gy = tall ? 74 : 58, gw = W - 40, gh = H - gy - (tall ? 58 : 44);
    const cols = Math.max(3, Math.floor(gw / (tall ? 128 : 98))), rows = Math.max(1, Math.floor(gh / (tall ? 134 : 112))), cw = gw / cols, ch = gh / rows, per = cols * rows, foot = tall ? 50 : 42;
    pages = Math.max(1, Math.ceil(list.length / per));
    page = Math.min(page, pages - 1);
    stamp = sum();
    zones = [];
    plate.draw((c) => {
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      const fit = (t: string, x: number, y: number, size: number, width: number, color: string) => { write(c, '', x, y, size, color, 'center'); write(c, t, x, y, size * Math.min(1, width / c.measureText(t).width), color, 'center'); };
      sheet(c, W, H, 22, look);
      write(c, '재고관리', 28, tall ? 47 : 42, tall ? 24 : 21, ink);
      let tx = 28 + c.measureText('재고관리').width + 20;
      for (const [kind, label] of TABS) {
        write(c, '', 0, 0, 15, ink);
        const w = c.measureText(label).width + 32, on = kind === tab, y = tall ? 22 : 18;
        box(tx, y, w, 34, 17, on ? accent : card);
        write(c, label, tx + w / 2, y + 22.5, 15, on ? look.onAccent : ink, 'center');
        zones.push({ x: tx - 3, y: 6, w: w + 6, h: 50, act: () => { if (kind !== tab) { tab = kind; page = 0; } } });
        tx += w + 8;
      }
      write(c, `보유 ${list.filter((o) => o.have).length} / ${list.length}가지`, tx + 10, tall ? 44.5 : 40.5, tall ? 15 : 13.5, soft);
      cross(c, W - 40, tall ? 39 : 35, ink);
      zones.push({ x: W - 64, y: 6, w: 56, h: 56, act: () => { open = false; } });

      list.slice(page * per, page * per + per).forEach((o, k) => {
        const x = gx + (k % cols) * cw + 3, y = gy + Math.floor(k / cols) * ch + 3, w = cw - 6, h = ch - 6, art = Math.min(w - 14, h - foot - 4), type = tall ? 15 : 13;
        box(x, y, w, h, 14, o.have ? card : dim);
        c.save();
        if (!o.have) c.globalAlpha = 0.32;
        o.art(c, x + (w - art) / 2, y + 4, art);
        c.globalAlpha = o.have ? 1 : 0.78;
        caption(c, o.name, x + w / 2, y + h - foot + (tall ? 17 : 14), type, w - 12, o.have ? ink : soft, 'center');
        fit(o.have || '없음', x + w / 2, y + h - (tall ? 12 : 10), type, w - 12, o.have ? accent : soft);
        c.restore();
      });
      if (pages > 1) for (const { d, ...zone } of pager(c, W / 2, H - (tall ? 26 : 19), page, pages, look)) zones.push({ ...zone, act: () => { page = clamp(page + d, 0, pages - 1); } });
    });
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    toggle(night: boolean): void {
      open = !open;
      dark = night;
      plate.mesh.visible = open;
      if (open) { tab = 'fish'; page = 0; this.layout(); }
    },
    layout(): void {
      plate.resize(Math.min(1080, stage.w - 20), Math.min(680, stage.h - 24));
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
    /** 펼쳐 둔 동안 보유량이 바뀌어도 바로 따라간다 */
    update(): void { if (open && sum() !== stamp) draw(); },
  };
}

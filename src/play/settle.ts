import * as THREE from 'three';
import { stage } from '../core/stage';
import { coins } from './economy';
import type { Album } from './photo';
import { Plate } from './plate';
import type { Report } from './service';
import { coin, write } from './skin';
import type { Sound } from './sound';

/** 화면이 다 어두워지는 데 걸리는 시간, 한 줄씩 나오는 간격, 다 보여 준 뒤 기다리는 시간, 다시 밝아지는 시간(초) */
const SLOW = { DARK: 1, BEAT: 0.28, COUNT: 0.8, HOLD: 3, DAWN: 1 };
/** '다음 날'을 눌렀을 때는 바로 어두워지고 모두 4초쯤에 끝난다 */
const BRISK = { DARK: 0.25, BEAT: 0.2, COUNT: 0.5, HOLD: 1.3, DAWN: 0.7 };
const W = 520, INK = '#f7efe0', SOFT = 'rgba(247,239,224,0.62)', GOLD = '#ffd873';

export interface Bill extends Report { date: string; sales: number; money: number }

/** 하루의 정산: 화면이 어두워지고 검은 화면에 오늘 번 돈을 한 줄씩 적은 뒤 다음 날 아침이 된다 */
export function createSettle(album: Album, sound: Sound) {
  const scene = new THREE.Scene(), plate = new Plate(W, 100);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  plate.mesh.renderOrder = 1;
  scene.add(shade, plate.mesh);
  const { clamp, smoothstep } = THREE.MathUtils;
  let { DARK, BEAT, COUNT, HOLD, DAWN } = SLOW;
  let t = -1, leave = -1, bill: Bill, swap: (() => void) | null = null, lines = 0, shown = 0, key = '';
  /** 마지막 합계까지 다 보이는 때 */
  const full = () => DARK + 0.3 + (lines + 1) * BEAT + COUNT;

  const paint = (seen: number, part: number) => plate.draw((c) => {
    const fit = (text: string, x: number, y: number, size: number, width: number, color: string) => { write(c, '', 0, 0, size, color); write(c, text, x, y, size * Math.min(1, width / c.measureText(text).width), color); };
    const money = (n: number, y: number, size: number, color: string, plus = '') => { const text = plus + coins(Math.abs(n)); write(c, text, W - 28, y, size, color, 'right'); coin(c, W - 28 - c.measureText(text).width - size * 0.75, y - size * 0.35, size * 0.5); };
    write(c, bill.date, W / 2, 34, 17, SOFT, 'center');
    write(c, '오늘의 정산', W / 2, 70, 28, INK, 'center');
    let y = 92, i = 0;
    for (const { name, plates, pay } of bill.rows) {
      if (i++ >= seen) return;
      const photo = album.photo(name);
      if (photo) { c.imageSmoothingQuality = 'high'; c.drawImage(photo, 26, y + 1, 36, 36); }
      fit(name, 74, y + 26, 18, 220, INK);
      write(c, `${plates}접시`, 350, y + 25, 15, SOFT, 'right');
      money(pay, y + 26, 18, INK);
      y += 38;
    }
    if (!bill.rows.length) { if (i++ >= seen) return; write(c, '오늘은 낸 요리가 없어요', W / 2, y + 26, 17, SOFT, 'center'); y += 38; }
    y += 6;
    const extra: [string, number | string][] = [...(bill.cut ? [['덜 익거나 너무 익혀서 깎인 돈', -bill.cut] as [string, number]] : []), ...(bill.tips ? [['손님이 준 팁', bill.tips] as [string, number]] : []), ...(bill.sales ? [['팔기에서 번 돈', bill.sales] as [string, number]] : []), ...(bill.missed ? [['놓친 주문', `${bill.missed}개`] as [string, string]] : [])];
    for (const [name, value] of extra) {
      if (i++ >= seen) return;
      write(c, name, 28, y + 20, 16, SOFT);
      if (typeof value === 'number') money(value, y + 20, 16, value < 0 ? '#ff9d86' : INK, value < 0 ? '-' : ''); else write(c, value, W - 28, y + 20, 16, '#ff9d86', 'right');
      y += 28;
    }
    if (i >= seen) return;
    c.fillStyle = 'rgba(247,239,224,0.25)'; c.fillRect(28, y + 6, W - 56, 1.5);
    const sum = bill.rows.reduce((n, r) => n + r.pay, 0) - bill.cut + bill.tips + bill.sales;
    write(c, '오늘 번 돈', 28, y + 44, 21, INK);
    money(Math.round(sum * part), y + 45, 27, GOLD, sum ? '+' : '');
    write(c, '가진 돈', 28, y + 74, 15.5, SOFT);
    money(bill.money - Math.round(sum * (1 - part)), y + 74, 15.5, SOFT);
  });

  return {
    get busy() { return t >= 0; },
    /** change: 화면이 다 어두워졌을 때 한 번 부른다. brisk면 짧게 지나간다 */
    start(b: Bill, change: () => void, brisk = false): void {
      ({ DARK, BEAT, COUNT, HOLD, DAWN } = brisk ? BRISK : SLOW);
      bill = b;
      [t, leave, swap, shown, key] = [0, -1, change, 0, ''];
      const extra = +!!b.cut + +!!b.tips + +!!b.sales + +!!b.missed, rows = Math.max(1, b.rows.length);
      lines = rows + extra;
      plate.resize(W, 92 + rows * 38 + 6 + extra * 28 + 92);
    },
    /** 누르면 남은 줄을 한꺼번에 보여 주고, 다 보였으면 바로 다음 날로 간다 */
    press(): void { if (t < DARK + 0.3 || leave >= 0) return; if (t < full()) t = full(); else leave = 0; },
    update(dt: number): void {
      if (t < 0) return;
      t += dt;
      if (swap && t > DARK + 0.1) { swap(); swap = null; }
      if (leave < 0 && t > full() + HOLD) leave = 0;
      if (leave >= 0) leave += dt;
      if (leave > 0.5 + DAWN) { t = -1; return; }
      const seen = clamp(Math.floor((t - DARK - 0.3) / BEAT) + 1, 0, lines + 1), part = smoothstep(t, full() - COUNT, full());
      if (seen > shown) { if (seen > lines) { if (bill.rows.length || bill.sales) sound.coins(); } else sound.tick(); shown = seen; }
      const next = `${seen}${part.toFixed(3)}`;
      if (next !== key) { key = next; paint(seen, part); }
      shade.material.opacity = smoothstep(t, 0, DARK) * (1 - smoothstep(leave, 0.5, 0.5 + DAWN));
      shade.position.set(stage.w / 2, stage.h / 2, 0);
      shade.scale.set(stage.w, stage.h, 1);
      plate.mesh.position.set(Math.round(stage.w / 2), Math.round(stage.h / 2), 0);
      plate.mesh.scale.setScalar(Math.min(1.35, (stage.h - 20) / plate.h, (stage.w - 24) / W));
      plate.mesh.material.opacity = smoothstep(t, DARK, DARK + 0.3) * (1 - smoothstep(leave, 0, 0.45));
    },
    render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void { if (t >= 0) renderer.render(scene, camera); },
  };
}

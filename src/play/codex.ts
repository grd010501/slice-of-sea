import * as THREE from 'three';
import { stage } from '../core/stage';
import { SPECIES, type Species, TOTAL, shapesOf } from '../dive/species';
import { Plate, SERIF } from './plate';

const CELL = 192, ACROSS = 8;
const FLAT = new Set(['stingray', 'manta', 'turtle']);
const UNIT = (s: Species) => (s.id === 'wakame' || s.id === 'kelp' ? '묶음' : s.habit === 'bed' ? '개' : '마리');

/** 실제 모델을 그대로 찍어 도감 그림으로 쓴다 */
function photograph(renderer: THREE.WebGLRenderer): HTMLCanvasElement {
  const rows = Math.ceil(TOTAL / ACROSS), w = CELL * ACROSS, h = CELL * rows;
  const target = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-4, 6, 3);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(undefined, material);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c4b0, 2.1), key, mesh);
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), p = new THREE.Vector3(), box = new THREE.Box3();
  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(target);
  renderer.clear();
  const auto = renderer.autoClear, shadows = renderer.shadowMap.needsUpdate;
  renderer.autoClear = false;
  SPECIES.forEach((s, i) => {
    mesh.geometry = shapesOf(s)[0];
    const above = s.habit === 'crawl' || s.habit === 'bed' || FLAT.has(s.id);
    if (above) camera.position.set(-3, 5.5, 4.5); else camera.position.set(-6, 1.1, 1.8);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    box.makeEmpty();
    const pos = mesh.geometry.attributes.position;
    for (let k = 0; k < pos.count; k += 3) box.expandByPoint(p.fromBufferAttribute(pos, k).applyMatrix4(camera.matrixWorldInverse));
    const half = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 0.54, cx = (box.max.x + box.min.x) / 2, cy = (box.max.y + box.min.y) / 2;
    Object.assign(camera, { left: cx - half, right: cx + half, top: cy + half, bottom: cy - half, near: 0.1, far: 30 });
    camera.updateProjectionMatrix();
    target.viewport.set((i % ACROSS) * CELL, h - CELL * (Math.floor(i / ACROSS) + 1), CELL, CELL);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  });
  const raw = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, raw);
  renderer.setRenderTarget(null);
  renderer.autoClear = auto;
  renderer.shadowMap.needsUpdate = shadows;
  renderer.setClearColor(clear, alpha);
  target.dispose();
  material.dispose();

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4, o = raw[a + 3];
    for (let k = 0; k < 3; k++) image.data[b + k] = o ? 255 * Math.min(1, raw[a + k] / o) ** (1 / 2.2) : 0; // 화면용 밝기로 바꾼다
    image.data[b + 3] = o;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** 도감: 얻은 해산물의 이름, 만들 수 있는 메뉴, 보유 개수 */
export function createCodex(renderer: THREE.WebGLRenderer, owned: Record<string, number>, seen: Set<string>) {
  const plate = new Plate(100, 100);
  plate.mesh.visible = false;
  plate.mesh.renderOrder = 5;
  let photos: HTMLCanvasElement | null = null, shadows: HTMLCanvasElement | null = null;
  let open = false, page = 0, pages = 1, chosen = 0, dark = false;
  let zones: { x: number; y: number; w: number; h: number; act: () => void }[] = [];

  const picture = (c: CanvasRenderingContext2D, i: number, x: number, y: number, size: number, known: boolean) =>
    c.drawImage(known ? photos! : shadows!, (i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL, CELL, CELL, x, y, size, size);

  const draw = () => {
    if (!photos) {
      photos = photograph(renderer);
      shadows = document.createElement('canvas');
      shadows.width = photos.width;
      shadows.height = photos.height;
      const s = shadows.getContext('2d')!;
      s.drawImage(photos, 0, 0);
      s.globalCompositeOperation = 'source-in';
      s.fillStyle = 'rgba(120,124,140,0.45)';
      s.fillRect(0, 0, shadows.width, shadows.height);
    }
    const W = plate.w, H = plate.h, wide = W > 640, tall = wide && H > 520; // 휴대폰 가로 화면은 넓지만 낮다
    const ink = dark ? '#eef0ff' : '#463c34', soft = dark ? 'rgba(222,228,255,0.66)' : 'rgba(70,60,52,0.66)';
    const paper = dark ? '#2b3558' : '#fdf9f1', card = dark ? 'rgba(255,255,255,0.07)' : 'rgba(110,90,60,0.07)', accent = dark ? '#7fd0dc' : '#1f7f8c';
    const side = wide ? (tall ? 316 : 290) : W - 40, below = wide ? 0 : 236;
    const gx = 20, gy = H < 520 ? 58 : 68, gw = wide ? W - side - 60 : W - 40, gh = H - gy - below - (H < 520 ? 44 : 54);
    const cols = Math.max(3, Math.floor(gw / 96)), rows = Math.max(1, Math.floor(gh / 104)), cw = gw / cols, ch = gh / rows, per = cols * rows;
    pages = Math.ceil(TOTAL / per);
    page = Math.min(page, pages - 1);
    zones = [];
    plate.draw((c) => {
      const text = (t: string, x: number, y: number, size: number, color = ink, align: CanvasTextAlign = 'left', weight = 600) => {
        c.font = `${weight} ${size}px ${SERIF}`;
        c.textAlign = align;
        c.fillStyle = color;
        c.fillText(t, x, y);
      };
      const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
      box(1, 1, W - 2, H - 2, 24, paper);
      text('도감', 26, 43, 25);
      text(`${seen.size} / ${TOTAL}종`, 88, 42, 15, soft);
      c.strokeStyle = ink;
      c.lineWidth = 2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(W - 42, 27); c.lineTo(W - 28, 41);
      c.moveTo(W - 28, 27); c.lineTo(W - 42, 41);
      c.stroke();
      zones.push({ x: W - 60, y: 8, w: 52, h: 52, act: () => { open = false; } });

      for (let k = 0; k < per; k++) {
        const i = page * per + k, s = SPECIES[i];
        if (!s) break;
        const x = gx + (k % cols) * cw + 3, y = gy + Math.floor(k / cols) * ch + 3, w = cw - 6, h = ch - 6, known = seen.has(s.id), size = Math.min(w - 8, h - 26);
        box(x, y, w, h, 14, card);
        if (i === chosen) { c.strokeStyle = accent; c.lineWidth = 2; c.stroke(); }
        picture(c, i, x + (w - size) / 2, y + 3, size, known);
        text(known ? s.name : '???', x + w / 2, y + h - 9, 13, known ? ink : soft, 'center');
        if (known) {
          const n = String(owned[s.id] ?? 0), bw = 14 + n.length * 7;
          box(x + w - bw - 5, y + 5, bw, 19, 9.5, accent);
          text(n, x + w - 5 - bw / 2, y + 19, 12, dark ? '#16203c' : '#ffffff', 'center');
        }
        zones.push({ x, y, w, h, act: () => { chosen = i; } });
      }
      if (pages > 1) {
        const y = gy + gh + 28, mid = gx + gw / 2;
        text(`${page + 1} / ${pages}`, mid, y, 14, soft, 'center');
        for (const d of [-1, 1]) {
          const on = page + d >= 0 && page + d < pages;
          text(d < 0 ? '‹' : '›', mid + d * 52, y + 3, 28, on ? ink : 'rgba(128,128,140,0.35)', 'center');
          zones.push({ x: mid + d * 52 - 28, y: y - 28, w: 56, h: 46, act: () => { page = THREE.MathUtils.clamp(page + d, 0, pages - 1); } });
        }
      }

      // 고른 해산물의 자세한 내용
      const s = SPECIES[chosen], known = seen.has(s.id);
      const dx = wide ? W - side - 20 : 20, dy = wide ? gy + 3 : H - below - 2, dh = wide ? H - gy - 23 : below - 16;
      box(dx, dy, side, dh, 18, card);
      const art = tall ? 200 : wide ? 92 : 112, tx = tall ? dx + side / 2 : dx + art + 26, align = tall ? 'center' : 'left';
      picture(c, chosen, tall ? dx + (side - art) / 2 : dx + 10, dy + (tall ? 8 : 6), art, known);
      let y = tall ? dy + art + 36 : dy + 38;
      text(known ? s.name : '???', tx, y, 23, ink, align);
      text(`난이도 ${'★'.repeat(s.level)}${'☆'.repeat(5 - s.level)}`, tx, (y += 26), tall ? 14 : 13, soft, align);
      text(known ? `보유 ${owned[s.id] ?? 0}${UNIT(s)}` : '아직 잡지 못했어요', tx, (y += 26), 16, known ? accent : soft, align);
      if (known) {
        y = tall ? y + 42 : dy + art + 26;
        text('만들 수 있는 메뉴', dx + 20, y, 14, soft);
        s.menus.forEach((m, i) => text(m, dx + 20 + (wide ? 0 : (i % 2) * (side / 2 - 8)), y + 28 + (wide ? i * (tall ? 27 : 24) : Math.floor(i / 2) * 25), tall ? 17 : 15));
      } else if (s.temper !== 'calm' && tall) text('건드리면 덤벼들 수 있어요', tx, y + 28, 14, soft, 'center');
    });
  };

  return {
    mesh: plate.mesh,
    get open() { return open; },
    toggle(night: boolean): void {
      open = !open;
      dark = night;
      if (open) { this.layout(); }
      plate.mesh.visible = open;
    },
    layout(): void {
      const w = stage.w, h = stage.h;
      plate.resize(Math.min(1080, w - 20), Math.min(680, h - 24));
      plate.mesh.position.set(Math.round(w / 2), Math.round(h / 2), 0);
      if (open) draw();
    },
    press(x: number, y: number): void {
      const px = x - plate.mesh.position.x + plate.w / 2, py = y - (stage.h - plate.mesh.position.y) + plate.h / 2;
      if (px < 0 || py < 0 || px > plate.w || py > plate.h) open = false; // 바깥을 누르면 닫는다
      else zones.find((z) => px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h)?.act();
      plate.mesh.visible = open;
      if (open) draw();
    },
    turn(d: number): void {
      page = THREE.MathUtils.clamp(page + d, 0, pages - 1);
      draw();
    },
    /** 새로 잡은 것을 펼쳤을 때 바로 보이게 한다 */
    select(id: string): void { chosen = SPECIES.findIndex((s) => s.id === id); },
  };
}

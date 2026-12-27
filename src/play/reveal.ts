import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils;
const BURST = 0.2, OUT = 1.5; // 연기가 다 덮는 때와 걷히는 때(초)
const draw = (size: number, paint: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
};
/** 0에서 1로 가며 살짝 넘쳤다 돌아온다 */
const spring = (k: number): number => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

interface Puff { s: THREE.Sprite; angle: number; reach: number; size: number; delay: number; rise: number; roll: number; front: boolean }

/** 완성 연출: 연기구름이 펑 터지고 그 속에서 요리 사진이 튀어나온다 */
export function createReveal(scene: THREE.Object3D) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const sprite = (map: THREE.Texture, order: number, extra: THREE.SpriteMaterialParameters = {}) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...extra }));
    s.renderOrder = order;
    group.add(s);
    return s;
  };
  // 뭉게구름 한 덩이: 크고 작은 송이를 부드럽게 겹치고 아래쪽에만 옅은 그늘을 준다
  const cloud = (seed: number) => draw(256, (c) => {
    const wave = (i: number, k: number) => Math.sin(i * k + seed * 3.7), lobes = Array.from({ length: 11 }, (_, i) => { const a = i * 0.571 + seed, d = 52 + 12 * wave(i, 2.3); return [128 + Math.cos(a) * d, 130 + Math.sin(a) * d * 0.8, 38 + 14 * wave(i, 1.7)]; });
    lobes.push([112, 116, 56], [146, 126, 50]);
    lobes.sort((a, b) => b[1] + b[2] - a[1] - a[2]);
    for (const [x, y, r] of lobes) {
      const g = c.createRadialGradient(x - r * 0.12, y - r * 0.2, r * 0.2, x, y, r);
      g.addColorStop(0, 'rgba(255,254,251,1)'); g.addColorStop(0.62, 'rgba(253,250,246,1)'); g.addColorStop(0.86, 'rgba(245,239,234,0.86)'); g.addColorStop(1, 'rgba(240,232,228,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    c.globalCompositeOperation = 'source-atop';
    const low = c.createLinearGradient(0, 110, 0, 236);
    low.addColorStop(0, 'rgba(206,190,196,0)'); low.addColorStop(1, 'rgba(206,190,196,0.6)');
    c.fillStyle = low;
    c.fillRect(0, 0, 256, 256);
  });
  const clouds = [cloud(0.3), cloud(1.9), cloud(4.1)];
  const glow = sprite(draw(128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.4, 'rgba(255,226,160,0.5)'); g.addColorStop(1, 'rgba(255,220,150,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), 17, { blending: THREE.AdditiveBlending });
  // 요리 밑에 까는 크림색 리넨 매트. 사진의 옅은 그림자가 밝은 천 위에서 자연스럽게 앉는다
  const mat = sprite(draw(1024, (c) => {
    const oval = (r: number) => { c.beginPath(); c.ellipse(512, 512, r, r, 0, 0, 7); };
    c.save();
    c.shadowColor = 'rgba(66,38,18,0.55)'; c.shadowBlur = 26; c.shadowOffsetY = 16;
    c.fillStyle = '#f8f1e4'; oval(470); c.fill();
    c.restore();
    c.save();
    oval(470); c.clip();
    const g = c.createRadialGradient(512, 500, 250, 512, 512, 470);
    g.addColorStop(0, '#fdf9f2'); g.addColorStop(0.86, '#fbf5ea'); g.addColorStop(1, '#eee2cd');
    c.fillStyle = g; c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 1024; i += 5) { c.fillStyle = `rgba(176,150,112,${0.03 + 0.035 * Math.abs(Math.sin(i * 12.9))})`; c.fillRect(i, 0, 1.6, 1024); c.fillRect(0, i, 1024, 2.2); }
    c.restore();
    c.lineWidth = 5; c.strokeStyle = '#2f8a94'; oval(436); c.stroke();
    c.lineWidth = 2.5; c.setLineDash([11, 9]); c.strokeStyle = '#c9b48f'; oval(456); c.stroke();
  }), 18);
  const picture = sprite(clouds[0], 20);
  const star = draw(64, (c) => { c.translate(32, 32); c.fillStyle = '#ffd45a'; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 8 : 30, a = i * Math.PI / 4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); c.fillStyle = '#fff6d2'; c.beginPath(); c.arc(0, 0, 7, 0, 7); c.fill(); });
  const puffs: Puff[] = Array.from({ length: 30 }, (_, i) => {
    const ring = i < 12 ? 0 : i < 22 ? 1 : 2, front = i % 5 !== 0; // 가운데, 둘레, 바깥
    return { s: sprite(clouds[i % 3], front ? 22 : 19), angle: i * 2.4, reach: [0.2, 0.42, 0.56][ring] + 0.05 * Math.sin(i * 5), size: [0.52, 0.44, 0.27][ring] * (0.88 + 0.24 * Math.abs(Math.sin(i * 3.1))), delay: ring * 0.03 + 0.02 * (i % 3), rise: 0.05 + 0.07 * Math.abs(Math.sin(i * 1.3)), roll: 0.5 * Math.sin(i * 7), front };
  });
  const stars = Array.from({ length: 14 }, (_, i) => ({ s: sprite(star, 23), angle: i * 0.449 + 0.2 * Math.sin(i * 9), reach: 0.5 + 0.12 * Math.sin(i * 4), size: 0.035 + 0.025 * Math.abs(Math.sin(i * 2.7)), delay: 0.16 + 0.05 * (i % 4) }));

  let time = 0, size = 1, fog = 1, drop = 0, map: THREE.Texture | null = null;
  const mid = new THREE.Vector3(), up = new THREE.Vector3();
  /** 화면과 나란한 면에서 x, y만큼 떨어진 곳 */
  const at = (s: THREE.Sprite, x: number, y: number, w: number, h = w, unit = size) => { s.position.copy(mid).addScaledVector(up, y * unit); s.position.x += x * unit; s.scale.set(w * unit, h * unit, 1); };
  return {
    /** 연기가 화면 가운데를 다 가렸다 */
    get covered() { return time >= BURST; },
    start(photo: ImageBitmap | null): void {
      time = 0;
      group.visible = true;
      map?.dispose();
      map = null;
      if (!photo) return;
      const sheet = document.createElement('canvas'); // ImageBitmap은 위아래가 뒤집혀 올라가므로 한 번 그려서 쓴다
      sheet.width = photo.width; sheet.height = photo.height;
      sheet.getContext('2d')!.drawImage(photo, 0, 0);
      map = new THREE.CanvasTexture(sheet);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      picture.material.map = map;
      // 그림의 위아래 끝을 재어 매트 한가운데에 놓는다
      const N = 48, small = document.createElement('canvas');
      small.width = small.height = N;
      const c = small.getContext('2d', { willReadFrequently: true })!;
      c.drawImage(photo, 0, 0, N, N);
      const d = c.getImageData(0, 0, N, N).data;
      let low = 0, high = N;
      for (let i = 0; i < N * N; i++) if (d[i * 4 + 3] > 200) { const y = Math.floor(i / N); low = Math.max(low, y + 1); high = Math.min(high, y); }
      drop = ((low + high) / 2 / N - 0.5) * 0.92;
    },
    /** 화면의 짧은 쪽에 맞춰 크기를 정한다 */
    fit(camera: THREE.PerspectiveCamera, look: number, away: number): void {
      const high = 2 * away * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      size = Math.min(high * 1.02, high * camera.aspect * 0.79);
      fog = clamp(high * camera.aspect * 0.8, size * 1.08, size * 1.4); // 넓은 화면에서는 연기도 넓게 퍼진다
      mid.set(0, look, 0);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    },
    update(dt: number): void {
      time += dt;
      const show = clamp((time - BURST) / 0.5, 0, 1), pop = show > 0 ? spring(show) : 0, idle = 1 + 0.006 * Math.sin(time * 1.8), k = (0.35 + 0.65 * pop) * idle;
      picture.visible = mat.visible = !!map && show > 0;
      picture.material.rotation = 0.07 * (1 - show) ** 2;
      at(picture, 0, drop + 0.05 * Math.sin(show * Math.PI), 0.92 * k);
      at(mat, 0, 0, 1.2 * k, 0.9 * k);
      const flash = clamp(time / 0.08, 0, 1) * (1 - clamp((time - 0.15) / 0.75, 0, 1));
      glow.visible = flash > 0;
      glow.material.opacity = 0.55 * flash;
      at(glow, 0, 0, 1.2 + time, undefined, fog);
      for (const p of puffs) {
        const t = time - p.delay, open = 1 - (1 - clamp(t / 0.26, 0, 1)) ** 3, drift = clamp((t - 0.2) / (OUT - 0.2), 0, 1), far = 1 - (1 - drift) ** 2.2;
        p.s.visible = t > 0 && drift < 1;
        const reach = p.reach * (open + 0.85 * far), grow = open * (1 + 0.25 * far) * (1 - 0.55 * drift ** 2);
        at(p.s, Math.cos(p.angle) * reach, Math.sin(p.angle) * reach * 0.78 + p.rise * far, Math.max(0.001, p.size * grow), undefined, fog);
        p.s.material.rotation = p.roll * (0.4 + far);
        p.s.material.opacity = (p.front ? 1 : 0.9) * (1 - clamp((drift - 0.12) / 0.72, 0, 1) ** 1.3);
      }
      for (const o of stars) {
        const t = clamp((time - o.delay) / 1.15, 0, 1), far = 1 - (1 - t) ** 3;
        o.s.visible = t > 0 && t < 1;
        at(o.s, Math.cos(o.angle) * o.reach * far * 1.08, Math.sin(o.angle) * o.reach * far * 0.84 - 0.05 * t * t, Math.max(0.001, o.size * lerp(1.5, 0.9, t) * Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.06))));
        o.s.material.rotation = o.angle + t * 2;
      }
    },
    clear(): void {
      group.visible = false;
      time = 0;
      map?.dispose();
      map = null;
      picture.material.map = clouds[0];
    },
  };
}

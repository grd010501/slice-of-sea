import * as THREE from 'three';
import { SPECIES, TOTAL, shapesOf } from '../dive/species';
import { dish } from './dishes';
import { MENUS } from './menus';

const CELL = 192, ACROSS = 8;
const FLAT = new Set(['stingray', 'manta', 'turtle']);

/** 실제 모델을 찍어 판에 붙일 그림을 만든다. pose는 i번째 모델과 보는 쪽을 돌려준다 */
function shoot(renderer: THREE.WebGLRenderer, count: number, pose: (i: number) => { model: THREE.Object3D; from: [number, number, number] }): HTMLCanvasElement {
  const rows = Math.ceil(count / ACROSS), w = CELL * Math.min(count, ACROSS), h = CELL * rows;
  const target = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-4, 6, 3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c4b0, 2.1), key);
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), p = new THREE.Vector3(), box = new THREE.Box3(), m = new THREE.Matrix4();
  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(target);
  renderer.clear();
  const auto = renderer.autoClear, shadows = renderer.shadowMap.needsUpdate;
  renderer.autoClear = false;
  for (let i = 0; i < count; i++) {
    const { model, from } = pose(i);
    scene.add(model);
    model.updateMatrixWorld(true);
    camera.position.set(...from);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    box.makeEmpty();
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const pos = o.geometry.attributes.position;
      m.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
      for (let k = 0; k < pos.count; k += 3) box.expandByPoint(p.fromBufferAttribute(pos, k).applyMatrix4(m));
    });
    const half = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 0.54, cx = (box.max.x + box.min.x) / 2, cy = (box.max.y + box.min.y) / 2;
    Object.assign(camera, { left: cx - half, right: cx + half, top: cy + half, bottom: cy - half, near: 0.1, far: 30 });
    camera.updateProjectionMatrix();
    target.viewport.set((i % ACROSS) * CELL, h - CELL * (Math.floor(i / ACROSS) + 1), CELL, CELL);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    scene.remove(model);
  }
  const raw = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, raw);
  renderer.setRenderTarget(null);
  renderer.autoClear = auto;
  renderer.shadowMap.needsUpdate = shadows;
  renderer.setClearColor(clear, alpha);
  target.dispose();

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

/** 아직 모르는 것은 그림자로 보여 준다 */
function shadowed(photo: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = photo.width;
  canvas.height = photo.height;
  const c = canvas.getContext('2d')!;
  c.drawImage(photo, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = 'rgba(120,124,140,0.45)';
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

type C = CanvasRenderingContext2D;
/** 도감과 주방이 함께 쓰는 사진첩. 필요할 때 처음 한 번만 찍는다 */
export function createAlbum(renderer: THREE.WebGLRenderer) {
  let creatures: { photo: HTMLCanvasElement; shadow: HTMLCanvasElement } | null = null;
  const dishes = new Map<number, HTMLCanvasElement>();
  return {
    creature(c: C, i: number, x: number, y: number, size: number, known: boolean): void {
      if (!creatures) {
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }), mesh = new THREE.Mesh(undefined, material);
        const photo = shoot(renderer, TOTAL, (k) => {
          const s = SPECIES[k];
          mesh.geometry = shapesOf(s)[0];
          return { model: mesh, from: s.habit === 'crawl' || s.habit === 'bed' || FLAT.has(s.id) ? [-3, 5.5, 4.5] : [-6, 1.1, 1.8] };
        });
        material.dispose();
        creatures = { photo, shadow: shadowed(photo) };
      }
      c.drawImage(known ? creatures.photo : creatures.shadow, (i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL, CELL, CELL, x, y, size, size);
    },
    /** 지금 펼친 쪽의 음식을 한꺼번에 찍어 둔다 */
    prepare(list: number[]): void {
      const fresh = list.filter((i) => !dishes.has(i));
      if (!fresh.length) return;
      const models = fresh.map((i) => dish(MENUS[i]));
      const sheet = shoot(renderer, fresh.length, (k) => ({ model: models[k], from: [-3, 5.5, 4.5] }));
      const shared = new Set(SPECIES.flatMap((s) => shapesOf(s)));
      for (const model of models) model.traverse((o) => { if (o instanceof THREE.Mesh && !shared.has(o.geometry)) o.geometry.dispose(); });
      fresh.forEach((i, k) => {
        const one = document.createElement('canvas');
        one.width = one.height = CELL;
        one.getContext('2d')!.drawImage(sheet, -(k % ACROSS) * CELL, -Math.floor(k / ACROSS) * CELL);
        dishes.set(i, one);
      });
    },
    dish(c: C, i: number, x: number, y: number, size: number, alpha = 1): void {
      this.prepare([i]);
      c.save();
      c.globalAlpha *= alpha;
      c.drawImage(dishes.get(i)!, x, y, size, size);
      c.restore();
    },
  };
}
export type Album = ReturnType<typeof createAlbum>;

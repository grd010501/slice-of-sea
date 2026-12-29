import { type Scan, scanMaterial } from '../core/seafood';
import * as THREE from 'three';
import { bytes } from '../core/dense';
import { surroundings } from '../core/surface';
import { SPECIES, TOTAL, shapesOf } from '../dive/species';
import { turtleMaterial } from '../dive/turtle';
import { DISH_NAMES } from './dishnames';
import { MENUS } from './menus';
import { jar } from './pantry';
import { PANTRY } from './recipes';

/** 메뉴 사진(AVIF. 그림이 들어갈 자리를 아끼려고 촘촘한 글자로 넣는다). 파일 번호는 `dishnames.ts`의 순서다 */
const PHOTOS = import.meta.glob<string>('../assets/dishes/*.avif', { eager: true, query: '?dense', import: 'default' });
const CELL = 192, ACROSS = 8;
const FLAT = new Set(['stingray', 'manta', 'turtle']);

/** 실제 모델을 찍어 판에 붙일 그림을 만든다. pose는 i번째 모델과 보는 쪽을 돌려준다 */
function shoot(renderer: THREE.WebGLRenderer, count: number, pose: (i: number) => { model: THREE.Object3D; from: [number, number, number] }): HTMLCanvasElement {
  const rows = Math.ceil(count / ACROSS), w = CELL * Math.min(count, ACROSS), h = CELL * rows;
  const target = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-4, 6, 3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c4b0, 1.5), key);
  scene.environment = surroundings(renderer, 'room');
  scene.environmentIntensity = 0.5;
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
function shadowed(photo: HTMLCanvasElement | ImageBitmap, scale = 1): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  const c = canvas.getContext('2d')!;
  c.drawImage(photo, 0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = 'rgba(120,124,140,0.45)';
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

type C = CanvasRenderingContext2D;
/** 도감과 주방이 함께 쓰는 사진첩. 필요할 때 처음 한 번만 찍는다 */
export function createAlbum(renderer: THREE.WebGLRenderer) {
  let creatures: { photo: HTMLCanvasElement; shadow: HTMLCanvasElement } | null = null;
  const names = Object.keys(PANTRY), dishes = new Map<string, ImageBitmap | null>(), shades = new Map<string, HTMLCanvasElement>();
  let jars: HTMLCanvasElement | null = null;
  return {
    creature(c: C, i: number, x: number, y: number, size: number, known: boolean): void {
      if (!creatures) {
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }), shelled = turtleMaterial(), mesh = new THREE.Mesh<THREE.BufferGeometry>(undefined, material);
        const skins: THREE.Material[] = [], scanned = (scan: Scan) => { const m = scanMaterial(scan, false); skins.push(m); return m; };
        const photo = shoot(renderer, TOTAL, (k) => {
          const s = SPECIES[k];
          mesh.geometry = shapesOf(s)[0];
          const scan = mesh.geometry.userData.scan as Scan | undefined;
          mesh.material = scan ? scanned(scan) : s.strokes ? shelled : material;
          return { model: mesh, from: s.habit === 'crawl' || s.habit === 'bed' || FLAT.has(s.id) ? [-3, 5.5, 4.5] : [-6, 1.1, 1.8] };
        });
        material.dispose();
        for (const m of skins) m.dispose();
        shelled.dispose();
        creatures = { photo, shadow: shadowed(photo) };
      }
      c.drawImage(known ? creatures.photo : creatures.shadow, (i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL, CELL, CELL, x, y, size, size);
    },
    /** 양념과 부재료 */
    item(c: C, name: string, x: number, y: number, size: number): void {
      jars ??= shoot(renderer, names.length, (k) => ({ model: jar(names[k]), from: names[k] === '국수' ? [2.4, 3.2, 5.5] : [-2.2, 2.6, 6] }));
      const i = names.indexOf(name);
      c.save(); // 흰 재료가 크림색 쪽지에 묻히지 않게 그림자를 두른다
      c.shadowColor = 'rgba(96, 62, 26, 0.55)'; c.shadowBlur = size * 0.16; c.shadowOffsetY = size * 0.03;
      c.drawImage(jars, (i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL, CELL, CELL, x, y, size, size);
      c.restore();
    },
    /** 메뉴 사진. known이 아니면 그림자만. 아직 읽는 중이면 비워 두고, 다 읽으면 loaded를 부른다 */
    dish(c: C, i: number, x: number, y: number, size: number, alpha = 1, known = true): void {
      const name = MENUS[i].name, photo = this.photo(name);
      if (!photo) return;
      if (!known && !shades.has(name)) shades.set(name, shadowed(photo, 0.6));
      c.save();
      c.globalAlpha *= alpha;
      c.imageSmoothingQuality = 'high';
      c.drawImage(known ? photo : shades.get(name)!, x, y, size, size);
      c.restore();
    },
    /** 이름으로 찾은 메뉴 사진. 처음 찾을 때 읽기 시작한다 */
    photo(name: string): ImageBitmap | null {
      const old = dishes.get(name), k = DISH_NAMES.indexOf(name);
      if (old !== undefined || k < 0) return old ?? null;
      dishes.set(name, null);
      createImageBitmap(new Blob([bytes(PHOTOS[`../assets/dishes/${String(k).padStart(3, '0')}.avif`])], { type: 'image/avif' })).then((image) => { dishes.set(name, image); this.loaded(); }, (error) => console.error('메뉴 사진을 읽지 못했습니다', name, error));
      return null;
    },
    /** 메뉴 사진 한 장이 읽혔을 때 */
    loaded: (): void => undefined,
  };
}
export type Album = ReturnType<typeof createAlbum>;

import * as THREE from 'three';
import { language, tr } from './words';

/** 꾹꾹체는 같은 크기에서 조금 작아 보여 키워 쓴다 */
export const GROW = 1.12;
export const FONT = '"Kkukkuk", sans-serif';

/** 글씨가 화면 화소만큼 또렷하도록 그리는 배율 */
const SHARP = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio)));

/** 글씨를 재고 그릴 때 고른 언어로 옮긴다 */
function speak(c: CanvasRenderingContext2D): CanvasRenderingContext2D {
  const { fillText, measureText } = c;
  c.measureText = (text) => measureText.call(c, tr(text));
  c.fillText = (text, x, y) => fillText.call(c, tr(text), x, y);
  return c;
}

/** 캔버스에 그린 그림을 화면 크기 그대로 붙이는 판 */
export class Plate {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private canvas = document.createElement('canvas');
  private ctx = speak(this.canvas.getContext('2d')!);
  private last: ((c: CanvasRenderingContext2D) => void) | null = null;
  private said = language();
  private texture!: THREE.CanvasTexture;
  w = 0;
  h = 0;

  constructor(w: number, h: number) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.mesh.onBeforeRender = () => { if (this.last && this.said !== language()) this.draw(this.last); }; // 언어를 바꾸면 다시 쓴다
    this.resize(w, h);
  }

  resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    [this.w, this.h] = [w, h];
    this.canvas.width = w * SHARP;
    this.canvas.height = h * SHARP;
    this.texture?.dispose();
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh.material.map = this.texture;
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.PlaneGeometry(w, h);
  }

  draw(paint: (c: CanvasRenderingContext2D) => void): void {
    const c = this.ctx;
    [this.last, this.said] = [paint, language()];
    c.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    paint(c);
    this.texture.needsUpdate = true;
  }
}

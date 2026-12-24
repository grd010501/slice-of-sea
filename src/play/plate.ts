import * as THREE from 'three';

export const SERIF = '"Nanum Myeongjo", "Noto Serif KR", "Apple SD Gothic Neo", serif';

/** 캔버스에 그린 그림을 화면 크기 그대로 붙이는 판 */
export class Plate {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private texture!: THREE.CanvasTexture;
  w = 0;
  h = 0;

  constructor(w: number, h: number) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.resize(w, h);
  }

  resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    [this.w, this.h] = [w, h];
    this.canvas.width = w * 2;
    this.canvas.height = h * 2;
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
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    paint(c);
    this.texture.needsUpdate = true;
  }
}

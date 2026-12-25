import * as THREE from 'three';
import { Plate } from './plate';
import { framed, tone, write } from './skin';

const W = 380, H = 196;
/** 알림이 뜬 뒤 어두워지기 시작하는 때, 다 어두워져 하루를 바꾸는 때, 다시 밝아지는 때, 끝(초) */
const DIM = 2.6, DARK = 3.8, DAWN = 4.6, END = 5.8;

/** 도는 점 고리. 하나씩 짙어진다 */
export function ring(plate: Plate, color: string): void {
  plate.draw((c) => {
    const m = plate.w / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      c.beginPath();
      c.arc(m + Math.cos(a) * m * 0.71, m + Math.sin(a) * m * 0.71, m * (0.053 + i * 0.0095), 0, 7);
      c.globalAlpha = 0.12 + i * 0.095;
      c.fillStyle = color;
      c.fill();
    }
  });
}

/** 하루치 에너지를 다 썼거나 밤이 깊었을 때: 알림창과 도는 고리가 뜨고, 어두워진 사이에 다음 날이 된다 */
export function createRest() {
  const group = new THREE.Group(), notice = new Plate(W, H), wheel = new Plate(64, 64);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0b1122, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  shade.renderOrder = 14;
  notice.mesh.renderOrder = 15;
  wheel.mesh.renderOrder = 16;
  group.add(shade, notice.mesh, wheel.mesh);
  group.visible = false;
  let t = -1, small = 1, swap: (() => void) | null = null;
  const { smoothstep } = THREE.MathUtils;
  return {
    group,
    get busy() { return t >= 0; },
    /** change: 화면이 다 어두워졌을 때 한 번 부른다 */
    start(dark: boolean, why: string, change: () => void): void {
      const look = tone(dark);
      notice.draw((c) => {
        framed(c, 1, 1, W - 2, H - 2, 26, look, 9);
        write(c, why, W / 2, 58, 20, look.ink, 'center');
        write(c, '저장하고 잠에 듭니다.', W / 2, 88, 17, look.soft, 'center');
      });
      ring(wheel, look.accent);
      [t, swap] = [0, change];
    },
    layout(w: number, h: number): void {
      small = Math.min(1, (w - 32) / W, (h - 32) / H);
      shade.position.set(w / 2, h / 2, 0);
      shade.scale.set(w, h, 1);
      notice.mesh.position.set(w / 2, h / 2, 0);
      wheel.mesh.position.set(w / 2, h / 2 - 42 * small, 0);
    },
    update(dt: number): void {
      group.visible = t >= 0;
      if (t < 0) return;
      t += dt;
      if (swap && t > DARK) { swap(); swap = null; }
      if (t >= END) { t = -1; group.visible = false; return; }
      const on = smoothstep(t, 0, 0.3) * (1 - smoothstep(t, DAWN - 0.4, DAWN)), grow = small * (0.9 + 0.1 * smoothstep(t, 0, 0.3));
      shade.material.opacity = (0.45 * smoothstep(t, 0, 0.4) + 0.55 * smoothstep(t, DIM, DARK - 0.1)) * (1 - smoothstep(t, DAWN, END));
      for (const { mesh } of [notice, wheel]) { mesh.material.opacity = on; mesh.scale.setScalar(grow); }
      wheel.mesh.rotation.z -= dt * 4.2;
    },
  };
}

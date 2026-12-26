import * as THREE from 'three';
import { Plate } from './plate';
import { ring as drawRing } from './rest';
import { write } from './skin';

const FADE = 0.45;

/** 로비를 드나들 때: 화면이 스르르 어두워졌다가 밝아진다. 준비가 길어지면 도는 고리를 보여 준다 */
export function createVeil() {
  const group = new THREE.Group(), ring = new Plate(64, 64), title = new Plate(200, 40);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x1b130d, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  shade.renderOrder = 10;
  ring.mesh.renderOrder = title.mesh.renderOrder = 12;
  group.add(shade, ring.mesh, title.mesh);
  group.visible = false;
  drawRing(ring, '#f6e3c5');
  title.draw((c) => write(c, 'Loading…', 100, 27, 21, '#f6e3c5', 'center'));
  let phase: 'idle' | 'cover' | 'wait' | 'reveal' = 'idle', t = 0, swap = (): Promise<void> | void => {};
  return {
    group,
    get busy() { return phase !== 'idle'; },
    /** 다 가리고 다음 장면을 준비하는 중 */
    get waiting() { return phase === 'wait'; },
    /** change: 화면이 다 가려졌을 때 한 번 부른다. 준비가 끝나면 밝아진다 */
    start(change: () => Promise<void> | void): void { [phase, t, swap] = ['cover', 0, change]; },
    layout(w: number, h: number): void {
      shade.position.set(w / 2, h / 2, 0);
      shade.scale.set(w, h, 1);
      ring.mesh.position.set(w / 2, h / 2 + 24, 0);
      title.mesh.position.set(w / 2, h / 2 - 34, 0);
    },
    update(dt: number): void {
      group.visible = phase !== 'idle';
      if (phase === 'idle') return;
      t += dt;
      const k = Math.min(t / FADE, 1);
      shade.material.opacity = phase === 'cover' ? k : phase === 'reveal' ? 1 - k : 1;
      ring.mesh.visible = title.mesh.visible = phase === 'wait';
      ring.mesh.rotation.z -= dt * 4.2;
      if (phase === 'cover' && t > FADE + 0.05) { // 완전히 가린 화면이 한 번은 그려진 뒤 바꾼다
        const show = () => { phase = 'reveal'; t = 0; }, work = swap();
        if (work) { phase = 'wait'; void work.then(show, show); } else show();
      } else if (phase === 'reveal' && k === 1) { phase = 'idle'; group.visible = false; }
    },
  };
}

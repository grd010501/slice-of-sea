import * as THREE from 'three';
import { Kit } from '../props/kit';

const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
const smooth = (t: number) => t * t * (3 - 2 * t);

/** 줄이 달린 작살. 화면 아래쪽에서 날아가 맞히고 다시 감겨 온다. */
export function createHarpoon(scene: THREE.Scene) {
  const kit = new Kit(401);
  kit.rod([0, -1.1, 0], [0, -0.12, 0], 0.02, 0.018, 0xb98a56, 0, 10);
  kit.rod([0, -0.14, 0], [0, 0.0, 0], 0.014, 0.001, 0xe4ecf0, 0, 10);
  for (const s of [-1, 1]) kit.rod([0, -0.06, 0], [s * 0.05, -0.16, 0], 0.008, 0.001, 0xe4ecf0, 0, 6);
  kit.rod([0, -0.2, 0], [0, -0.12, 0], 0.026, 0.022, 0xd8503a, 0, 10);
  const spear = kit.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xf4ead0 }));
  spear.visible = rope.visible = false;
  spear.frustumCulled = rope.frustumCulled = false;
  scene.add(spear, rope);
  const tip = new THREE.Vector3(), from = new THREE.Vector3(), start = new THREE.Vector3(), end = new THREE.Vector3();
  let phase: 'idle' | 'fly' | 'back' = 'idle', t = 0, length = 1;
  let aim = () => end, arrive = (): number => 0, carry = (_k: number) => {}, landed = () => {};

  return {
    tip,
    get busy() { return phase !== 'idle'; },
    /**
     * aimAt: 매 순간의 목표, onArrive: 닿았을 때 불리고 끌어올 무게(0이면 빈 작살)를 돌려준다,
     * onCarry: 감아올리는 동안 0~1, onLand: 다 감았을 때
     */
    shoot(camera: THREE.Camera, aimAt: () => THREE.Vector3, onArrive: () => number, onCarry: (k: number) => void, onLand: () => void): void {
      [aim, arrive, carry, landed] = [aimAt, onArrive, onCarry, onLand];
      start.set(0.35, -0.55, -0.9).applyMatrix4(camera.matrixWorld);
      length = THREE.MathUtils.clamp(start.distanceTo(aimAt()) / 42, 0.14, 0.42);
      phase = 'fly';
      t = 0;
    },
    update(dt: number, camera: THREE.Camera): void {
      spear.visible = rope.visible = phase !== 'idle';
      if (phase === 'idle') return;
      from.set(0.35, -0.55, -0.9).applyMatrix4(camera.matrixWorld);
      t += dt;
      const k = Math.min(t / length, 1);
      if (phase === 'fly') {
        tip.lerpVectors(start, aim(), k);
        dir.copy(aim()).sub(start);
        if (k >= 1) {
          end.copy(tip);
          const weight = arrive();
          phase = 'back';
          t = 0;
          length = weight ? 0.5 + 0.12 * weight : 0.3;
        }
      } else {
        tip.lerpVectors(end, from, smooth(k));
        dir.copy(end).sub(from);
        carry(k);
        if (k >= 1) { phase = 'idle'; landed(); }
      }
      spear.position.copy(tip);
      spear.quaternion.setFromUnitVectors(UP, dir.normalize());
      const tail = dir.multiplyScalar(-1.1).add(tip).sub(from);
      rope.position.copy(from);
      rope.scale.set(1, Math.max(tail.length(), 0.001), 1);
      rope.quaternion.setFromUnitVectors(UP, tail.normalize());
    },
  };
}

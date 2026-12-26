import * as THREE from 'three';
import body from '../assets/merchant-body.bin?inline';
import relief from '../assets/merchant-normal.webp';
import skin from '../assets/merchant-skin.webp';
import { loadPerson } from './person';
import { type Arrival, arriving } from './tradeboat';

/** 키(m)를 섬의 치수로 바꾼다. 1.8m가 0.6이다 */
const SCALE = 0.6 / 1.8;

/** 상인: 사용자가 만들어 준 모델이다. 숨 쉬고, 고개를 돌리고, 오른손을 흔든다 */
export async function createMerchant(show: Arrival) {
  const { mesh, bones } = await loadPerson(body, skin, relief), group = new THREE.Group();
  group.add(arriving(mesh, show));
  group.scale.setScalar(SCALE);
  return {
    group,
    /** wave는 손을 흔드는 정도 0~1 */
    update(time: number, wave: number): void {
      const breath = Math.sin(time * 1.7), k = wave * wave * (3 - 2 * wave);
      bones.body.scale.set(1, 1 + 0.002 * breath, 1 + 0.006 * breath);
      bones.body.rotation.z = 0.012 * Math.sin(time * 0.8);
      bones.head.rotation.set(0.03 * Math.sin(time * 0.9 + 1), 0.16 * Math.sin(time * 0.47), 0.04 * Math.sin(time * 0.63) - 0.07 * k);
      bones.armR.rotation.set(-0.25 * k, 0, 0.015 * breath - 0.75 * k);
      bones.elbowR.rotation.set(0, 0, (-1.85 + 0.24 * Math.sin(time * 7)) * k);
      bones.wristR.rotation.set(0, -1.2 * k, 0.12 * Math.sin(time * 7 - 0.6) * k);
      bones.armL.rotation.set(0.025 * Math.sin(time * 0.8 + 2), 0, -0.015 * breath);
    },
  };
}

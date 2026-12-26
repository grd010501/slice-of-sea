import * as THREE from 'three';

/** 이야기할 사람 앞으로 카메라가 다가갔다가, 끝나면 보던 자리로 돌아온다. 원래 시점은 건드리지 않고 그릴 때만 옮긴다 */
export function createApproach(camera: THREE.PerspectiveCamera, target: THREE.Vector3, spot: { at: THREE.Vector3; yaw: number; polar: number; far: number }) {
  const from = new THREE.Spherical(), eye = new THREE.Vector3(), turn = new THREE.Quaternion(), mid = new THREE.Vector3(), arm = new THREE.Vector3();
  let near = 0;
  const { lerp } = THREE.MathUtils;
  return {
    update(dt: number, on: boolean): void { near += ((on ? 1 : 0) - near) * (1 - Math.exp(-dt * 5)); if (!on && near < 0.002) near = 0; },
    /** draw를 부르는 동안만 다가간 시점이 된다. 거리와 각도를 따로 이어 섬을 뚫고 지나가지 않는다 */
    show(draw: () => void): void {
      if (!near) return draw();
      eye.copy(camera.position); turn.copy(camera.quaternion);
      from.setFromVector3(arm.copy(eye).sub(target));
      const swing = Math.atan2(Math.sin(spot.yaw - from.theta), Math.cos(spot.yaw - from.theta));
      from.set(lerp(from.radius, spot.far, near), lerp(from.phi, spot.polar, near), from.theta + swing * near);
      camera.position.setFromSpherical(from).add(mid.copy(target).lerp(spot.at, near));
      camera.lookAt(mid);
      camera.updateMatrixWorld();
      draw();
      camera.position.copy(eye); camera.quaternion.copy(turn);
      camera.updateMatrixWorld();
    },
  };
}

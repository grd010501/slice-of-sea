import * as THREE from 'three';

export function createLights() {
  const group = new THREE.Group();
  const sky = new THREE.HemisphereLight(0xdcecff, 0xe8cfa8, 1.45);

  // 왼쪽 앞 위에서 비춰 그림자가 오른쪽 뒤로 떨어진다.
  const sun = new THREE.DirectionalLight(0xffe6c0, 2.8);
  sun.position.set(-9, 17, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -11.5;
  cam.right = cam.top = 11.5;
  cam.near = 1;
  cam.far = 45;

  group.add(sky, sun);
  return { group, sun, sky };
}

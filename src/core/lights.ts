import * as THREE from 'three';

export function createLights(): THREE.Group {
  const group = new THREE.Group();
  const sky = new THREE.HemisphereLight(0xdcecff, 0xe8cfa8, 1.45);

  // 왼쪽 앞 위에서 비춰 그림자가 오른쪽 뒤로 떨어진다.
  const sun = new THREE.DirectionalLight(0xffe6c0, 2.8);
  sun.position.set(-9, 17, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -16;
  cam.right = cam.top = 16;
  cam.near = 1;
  cam.far = 45;

  group.add(sky, sun);
  return group;
}

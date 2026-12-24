import * as THREE from 'three';
import { createCamera } from './core/camera';
import { createLights } from './core/lights';
import { createRenderer } from './core/renderer';
import { createBackdrop } from './world/backdrop';
import { createBlock } from './world/block';
import { createTerrain } from './world/terrain';

const renderer = createRenderer();
const scene = new THREE.Scene();
scene.add(createLights(), createBackdrop(), createBlock(), createTerrain());

const { camera, controls, reset, resize } = createCamera(renderer.domElement);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  resize();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') reset();
});

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

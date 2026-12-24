import * as THREE from 'three';
import { mountCanvas, stage } from './stage';
import { BACKDROP } from '../config';

export function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(stage.w, stage.h);
  renderer.setClearColor(BACKDROP);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  mountCanvas(renderer.domElement);
  document.body.appendChild(renderer.domElement);
  return renderer;
}

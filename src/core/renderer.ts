import * as THREE from 'three';
import { mountCanvas, stage } from './stage';

export function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.setSize(stage.w, stage.h);
  renderer.setClearColor(0xeae6df);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  mountCanvas(renderer.domElement);
  document.body.appendChild(renderer.domElement);
  return renderer;
}

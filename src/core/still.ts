import * as THREE from 'three';

/** 방금 그린 화면을 한 장 떠 두고, 멈춰 있어도 되는 동안 장면 대신 그린다 */
export function createStill() {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), size = new THREE.Vector2();
  // 이미 톤을 맞춘 색이므로 바꾸지 않고 그대로 낸다
  const material = new THREE.ShaderMaterial({ uniforms: { tMap: { value: null as THREE.Texture | null } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tMap; varying vec2 vAt; void main() { gl_FragColor = vec4(texture2D(tMap, vAt).rgb, 1.0); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  let shot: THREE.FramebufferTexture | null = null;
  return {
    get held() { return !!shot; },
    /** 지금 화면을 담는다 */
    take(renderer: THREE.WebGLRenderer): void {
      renderer.getDrawingBufferSize(size);
      shot?.dispose();
      shot = new THREE.FramebufferTexture(size.x, size.y);
      renderer.copyFramebufferToTexture(shot);
      material.uniforms.tMap.value = shot;
    },
    draw(renderer: THREE.WebGLRenderer): void { renderer.render(scene, camera); },
    drop(): void { shot?.dispose(); shot = null; },
  };
}

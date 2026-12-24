import * as THREE from 'three';

/** 눈꺼풀이 벌어진 정도 [시각(초), 0 감음 ~ 1 뜸]. 한 번 깜빡이고 두 번째에 완전히 감긴다. 검은 화면이 이어진 뒤 다시 뜬다 */
const LIDS = [[0, 1], [0.3, 1], [1.05, 0], [1.2, 0], [1.9, 0.6], [2.2, 0.56], [3.2, 0], [4.5, 0], [6, 1]];
/** 흐려진 정도 [시각(초), 0 또렷함 ~ 1 아주 흐림] */
const HAZE = [[0, 0], [3.2, 1], [4.5, 0.8], [6, 0]];
const DARK = 3.7; // 완전히 감긴 뒤 장면을 바꾸는 때

const along = (keys: number[][], t: number) => {
  const i = keys.findIndex(([at]) => at > t), [a, from] = keys[i - 1], [b, to] = keys[i];
  return THREE.MathUtils.lerp(from, to, THREE.MathUtils.smoothstep(t, a, b));
};

/** 목숨을 다 잃었을 때 눈앞이 흐려지며 감기고, 메인섬에서 다시 눈을 뜬다 */
export function createEyes() {
  const uniforms = { uOpen: { value: 1 }, uHaze: { value: 0 }, uAspect: { value: 1 }, uView: { value: null as THREE.Texture | null } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uOpen, uHaze, uAspect;
      uniform sampler2D uView; // 이미 화면에 그려진 색이라 다시 바꾸지 않는다
      varying vec2 vUv;
      void main() {
        float wide = 0.045 * uHaze, lod = max(0.0, log2(wide * float(textureSize(uView, 0).y) * 0.35 + 1.0));
        vec3 c = vec3(0.0);
        for (int i = 0; i < 24; i++) { // 나선으로 퍼진 점을 모아 고르게 흐린다
          float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 24.0) * wide;
          c += textureLod(uView, vUv + r * vec2(cos(a) / uAspect, sin(a)), lod).rgb;
        }
        vec2 p = vUv * 2.0 - 1.0;
        float lid = uOpen * 1.9 * (1.0 - 0.3 * p.x * p.x), soft = 0.2 + 0.25 * uHaze;
        float shut = smoothstep(lid * (1.0 - soft) - 0.02, lid, abs(p.y));
        gl_FragColor = vec4(c / 24.0 * (1.0 - shut) * mix(0.5, 1.0, uOpen), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  }));
  mesh.frustumCulled = false;
  const scene = new THREE.Scene(), camera = new THREE.Camera(), size = new THREE.Vector2();
  scene.add(mesh);
  let t = -1, swap: (() => void) | null = null, view: THREE.FramebufferTexture | null = null;
  return {
    get busy() { return t >= 0; },
    /** change: 화면이 완전히 검을 때 한 번 부른다 */
    close(change: () => void): void { t = 0; swap = change; },
    update(dt: number): void {
      if (t < 0) return;
      t += dt;
      if (swap && t > DARK) { swap(); swap = null; }
      if (t >= LIDS[LIDS.length - 1][0]) {
        t = -1;
        view?.dispose();
        view = uniforms.uView.value = null;
        return;
      }
      uniforms.uOpen.value = along(LIDS, t);
      uniforms.uHaze.value = along(HAZE, t);
    },
    /** 다 그린 화면을 떠서 흐리게 다시 그린다 */
    render(renderer: THREE.WebGLRenderer): void {
      if (t < 0) return;
      renderer.getDrawingBufferSize(size);
      if (!view || view.image.width !== size.x || view.image.height !== size.y) {
        view?.dispose();
        view = new THREE.FramebufferTexture(size.x, size.y);
        view.generateMipmaps = true;
        view.minFilter = THREE.LinearMipmapLinearFilter;
        view.magFilter = THREE.LinearFilter;
        uniforms.uView.value = view;
        uniforms.uAspect.value = size.x / size.y;
      }
      renderer.copyFramebufferToTexture(view);
      // three는 뜬 화면의 축소본을 만들지 않으므로 직접 만든다. 없으면 흐린 부분이 검게 나온다
      const gl = renderer.getContext(), { __webglTexture: texture } = renderer.properties.get(view) as { __webglTexture: WebGLTexture };
      renderer.state.bindTexture(gl.TEXTURE_2D, texture);
      gl.generateMipmap(gl.TEXTURE_2D);
      renderer.state.unbindTexture();
      renderer.render(scene, camera);
    },
  };
}

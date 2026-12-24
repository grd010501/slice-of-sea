import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { BLOCK } from '../config';

const SIZE = 512;
const STEP = 1 / 120;

/** 클릭이나 물체가 만드는 파동. GPU에서 높이(r)와 속도(g)를 계산한다. */
export class Ripples {
  private targets: THREE.WebGLRenderTarget[];
  private quad: FullScreenQuad;
  private material: THREE.ShaderMaterial;
  private queue: THREE.Vector4[] = [];
  private time = 0;

  constructor(renderer: THREE.WebGLRenderer, heightMap: THREE.Texture) {
    // 정밀도가 낮으면 잔물결이 계단처럼 갈라지므로 가능하면 32비트로 계산한다
    const precise = renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('OES_texture_float_linear');
    const make = () => new THREE.WebGLRenderTarget(SIZE, SIZE, {
      type: precise ? THREE.FloatType : THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.targets = [make(), make()];
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uState: { value: null },
        uHeight: { value: heightMap },
        uDrop: { value: new THREE.Vector4() }, // uv, 반지름, 세기
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uState, uHeight;
        uniform vec4 uDrop;
        varying vec2 vUv;
        void main() {
          vec2 e = vec2(${(1 / SIZE).toFixed(8)}, 0.0);
          vec2 s = texture2D(uState, vUv).rg;
          float avg = 0.25 * (texture2D(uState, vUv + e.xy).r + texture2D(uState, vUv - e.xy).r
                            + texture2D(uState, vUv + e.yx).r + texture2D(uState, vUv - e.yx).r);
          s.g = (s.g + (avg - s.r) * 0.9) * 0.9945;
          s.r = (s.r + s.g) * 0.999;
          if (uDrop.w != 0.0) {
            float d = length(vUv - uDrop.xy) / uDrop.z;
            s.r -= uDrop.w * (1.0 - d * d) * exp(-d * d * 1.5);
          }
          s *= smoothstep(0.03, -0.06, texture2D(uHeight, vUv).r); // 해변에서 사라진다
          gl_FragColor = vec4(clamp(s, -0.5, 0.5), 0.0, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  get texture(): THREE.Texture {
    return this.targets[0].texture;
  }

  /** 월드 좌표 (x, z)에 물결을 일으킨다. */
  disturb(x: number, z: number, radius = 0.26, strength = 0.3): void {
    if (this.queue.length > 32) return;
    this.queue.push(new THREE.Vector4(x / BLOCK.size + 0.5, z / BLOCK.size + 0.5, radius / BLOCK.size, strength));
  }

  update(renderer: THREE.WebGLRenderer, dt: number): void {
    this.time = Math.min(this.time + dt, STEP * 6);
    while (this.time >= STEP) {
      this.time -= STEP;
      const [read, write] = this.targets;
      const u = this.material.uniforms;
      u.uState.value = read.texture;
      const drop = this.queue.shift();
      if (drop) u.uDrop.value.copy(drop);
      else u.uDrop.value.set(0, 0, 1, 0);
      renderer.setRenderTarget(write);
      this.quad.render(renderer);
      this.targets.reverse();
    }
    renderer.setRenderTarget(null);
  }
}

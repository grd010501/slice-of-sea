import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FIELD } from '../config';

const SIZE = 512;
const STEP = 1 / 120;

/** 클릭이나 물체가 만드는 파동. GPU에서 높이(r)와 속도(g)를 계산한다. */
export class Ripples {
  private targets: THREE.WebGLRenderTarget[];
  private quad: FullScreenQuad;
  private material: THREE.ShaderMaterial;
  private shaper: THREE.ShaderMaterial;
  private queue: THREE.Vector4[] = [];
  /** 물 표면이 읽는 모양. r,g: 기울기, b: 높이, a: 물이 이는 정도 */
  readonly shape = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  private time = 0;
  private rest = 0;

  /** origin: 이 무늬의 가운데 */
  constructor(renderer: THREE.WebGLRenderer, heightMap: THREE.Texture, private origin = { x: 0, z: 0 }) {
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
          s.g = (s.g + (avg - s.r) * 1.5) * 0.992;
          s.r = (s.r + s.g) * 0.999;
          if (uDrop.w != 0.0) {
            float d = length(vUv - uDrop.xy) / uDrop.z;
            s.r -= uDrop.w * (1.0 - d * d) * exp(-d * d * 1.5);
          }
          vec2 edge = smoothstep(0.5, 0.44, abs(vUv - 0.5));
          s *= mix(0.9, 1.0, edge.x * edge.y); // 끝에서 되돌아오지 않게 잦아든다
          s *= smoothstep(0.03, -0.06, texture2D(uHeight, vUv).r); // 해변에서 사라진다
          gl_FragColor = vec4(clamp(s, -0.5, 0.5), 0.0, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.shaper = new THREE.ShaderMaterial({
      uniforms: { uState: { value: null } },
      vertexShader: this.material.vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D uState;
        varying vec2 vUv;
        void main() {
          vec2 e = vec2(${(1 / SIZE).toFixed(8)}, 0.0), s = texture2D(uState, vUv).rg;
          float l = texture2D(uState, vUv - e.xy).r, r = texture2D(uState, vUv + e.xy).r, d = texture2D(uState, vUv - e.yx).r, u = texture2D(uState, vUv + e.yx).r;
          gl_FragColor = vec4(vec2(r - l, u - d) / (2.0 * e.x * ${FIELD.toFixed(1)}), 0.25 * (l + r + u + d), smoothstep(0.004, 0.16, abs(s.r) + abs(s.g) * 5.0));
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  get texture(): THREE.Texture {
    return this.targets[0].texture;
  }

  /** 마지막 파동이 가라앉을 때까지만 계산한다 */
  get busy(): boolean { return this.rest > 0; }

  /** 모두 지운다 */
  wipe(renderer: THREE.WebGLRenderer): void {
    const color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0); // 배경색으로 지우면 물이 통째로 솟는다
    for (const t of this.targets) { renderer.setRenderTarget(t); renderer.clear(); }
    renderer.setRenderTarget(null);
    renderer.setClearColor(color, alpha);
  }

  /** 펼친 좌표 (x, z)에 물결을 일으킨다. */
  disturb(x: number, z: number, radius = 0.26, strength = 0.3): void {
    if (this.queue.length > 32) return;
    this.rest = 12;
    this.queue.push(new THREE.Vector4((x - this.origin.x) / FIELD + 0.5, (z - this.origin.z) / FIELD + 0.5, radius / FIELD, strength));
  }

  update(renderer: THREE.WebGLRenderer, dt: number): void {
    if (!this.busy) return;
    this.rest -= dt;
    this.time = Math.min(this.time + dt, STEP * 6);
    this.quad.material = this.material;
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
    this.shaper.uniforms.uState.value = this.targets[0].texture;
    this.quad.material = this.shaper;
    renderer.setRenderTarget(this.shape);
    this.quad.render(renderer);
    renderer.setRenderTarget(null);
  }
}

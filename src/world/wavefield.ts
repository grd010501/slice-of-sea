import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FIELD } from '../config';
import { random } from './noise';
import { TOP, seaLevel } from './planet';

const SIZE = 1024;
const COUNT = 56; // 수면을 이루는 파도 수
const CHOP = 14; // 마루를 뾰족하게 만드는 긴 파도 수
const FOCUS = 18; // 바닥에 빛을 모으는 중간 길이 파도 수
const GRAVITY = 2.6; // 클수록 물이 가볍고 경쾌하게 찰랑인다

interface Wave { kx: number; kz: number; k: number; omega: number; phase: number; weight: number }

/** 길이와 방향이 모두 다른 파도 묶음. 겹치는 방향이 없어 격자무늬가 생기지 않는다. */
function spectrum(count: number, longest: number, shortest: number, seed: number): Wave[] {
  const rnd = random(seed);
  const wind = 0.75;
  return Array.from({ length: count }, (_, i) => {
    const t = (i + rnd() * 0.9) / count;
    const length = longest * (shortest / longest) ** t;
    const k = (Math.PI * 2) / length;
    // 긴 파도는 바람 방향으로 모이고 짧은 파도는 사방으로 퍼진다
    const spread = THREE.MathUtils.lerp(0.9, 2.3, t);
    const angle = wind + (rnd() + rnd() - 1) * spread;
    // 무늬의 양 끝이 이어지도록 물결의 수를 맞춘다. 그래야 행성을 빈틈없이 덮는다
    const kx = Math.round((Math.cos(angle) * k) / STEP) * STEP, kz = Math.round((Math.sin(angle) * k) / STEP) * STEP;
    return {
      kx, kz, k: Math.hypot(kx, kz),
      omega: Math.sqrt(GRAVITY * k), phase: rnd() * Math.PI * 2,
      // 가장 긴 너울을 눌러 묵직하게 출렁이지 않게 한다
      weight: THREE.MathUtils.lerp(0.4, 1, Math.min(t / 0.3, 1)) * (1 - 0.72 * t) * (0.7 + 0.6 * rnd()),
    };
  });
}

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const S = FIELD.toFixed(1), STEP = (Math.PI * 2) / FIELD;

/**
 * 수면 전체를 매 프레임 텍스처로 계산한다.
 * r,g: 기울기, b: 높이, a: 기울기 제곱(멀리서 뭉개진 잔물결을 부드러운 광택으로 바꾸는 데 쓴다)
 */
export class WaveField {
  readonly texture: THREE.Texture;
  readonly caustics: THREE.Texture;
  private field: THREE.WebGLRenderTarget;
  private light: THREE.WebGLRenderTarget;
  private waves = spectrum(COUNT, 2.7, 0.26, 7);
  private focus = spectrum(FOCUS, 1.9, 0.5, 21);
  private fieldPass: THREE.ShaderMaterial;
  private lightPass: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();

  constructor(heightMap: THREE.Texture) {
    const make = (size: number) => {
      const rt = new THREE.WebGLRenderTarget(size, size, {
        type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      });
      rt.texture.anisotropy = 8;
      return rt;
    };
    this.field = make(SIZE);
    this.light = make(SIZE);
    this.texture = this.field.texture;
    this.caustics = this.light.texture;

    const vectors = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());
    this.fieldPass = new THREE.ShaderMaterial({
      uniforms: { uWaves: { value: vectors(COUNT) } },
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
        uniform vec4 uWaves[${COUNT}]; // 파수 xy, 높이, 위상
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * ${S};
          vec2 q = p;
          for (int i = 0; i < ${CHOP}; i++) {
            vec4 w = uWaves[i];
            q += w.xy / length(w.xy) * w.z * 1.6 * sin(dot(w.xy, p) + w.w);
          }
          vec2 slope = vec2(0.0);
          float h = 0.0;
          for (int i = 0; i < ${COUNT}; i++) {
            vec4 w = uWaves[i];
            float a = dot(w.xy, q) + w.w;
            h += w.z * cos(a);
            slope -= w.xy * w.z * sin(a);
          }
          gl_FragColor = vec4(slope, h, dot(slope, slope));
        }`,
      depthTest: false, depthWrite: false,
    });

    this.lightPass = new THREE.ShaderMaterial({
      uniforms: { uWaves: { value: vectors(FOCUS) }, uRipple: { value: null }, uHeight: { value: heightMap } },
      vertexShader: VERTEX,
      // 수면이 볼록렌즈처럼 빛을 모으는 정도를 직접 계산한다.
      // 바닥 x에 닿는 빛이 떠난 수면 위치 s를 구하고, 그 주변 빛다발이 좁아진 만큼 밝힌다.
      fragmentShader: /* glsl */ `
        uniform vec4 uWaves[${FOCUS}];
        uniform sampler2D uRipple, uHeight;
        varying vec2 vUv;
        float focus(vec2 x, float depth, bool stir) {
          float c = 1.0 - exp(-depth * 1.6);
          vec2 s = x;
          for (int n = 0; n < 4; n++) {
            vec2 g = vec2(0.0);
            for (int i = 0; i < ${FOCUS}; i++) g -= uWaves[i].xy * uWaves[i].z * sin(dot(uWaves[i].xy, s) + uWaves[i].w);
            s = mix(s, x - c * g, 0.8);
          }
          vec3 H = vec3(0.0); // xx, yy, xy
          for (int i = 0; i < ${FOCUS}; i++) {
            vec4 w = uWaves[i];
            H -= vec3(w.x * w.x, w.y * w.y, w.x * w.y) * w.z * cos(dot(w.xy, s) + w.w);
          }
          if (stir) {
            vec2 e = vec2(2.5 / 512.0, 0.0);
            vec2 ruv = s / ${S} + 0.5;
            float m = texture2D(uRipple, ruv).r;
            float k = 0.55 * depth / pow(e.x * ${S}, 2.0);
            H.x += k * (texture2D(uRipple, ruv + e.xy).r + texture2D(uRipple, ruv - e.xy).r - 2.0 * m);
            H.y += k * (texture2D(uRipple, ruv + e.yx).r + texture2D(uRipple, ruv - e.yx).r - 2.0 * m);
          }
          H *= c;
          float det = (1.0 + H.x) * (1.0 + H.y) - H.z * H.z;
          return min(1.0 / sqrt(det * det + 0.035), 5.0);
        }
        void main() {
          vec2 x = (vUv - 0.5) * ${S};
          vec2 edge = smoothstep(0.5, 0.45, abs(vUv - 0.5));
          float depth = mix(1.3, max(-texture2D(uHeight, vUv).r, 0.0), edge.x * edge.y), wide = max(depth, 1.1);
          float near = focus(x, depth, true);
          // g: 섬이 없는 바깥 바다에서 되풀이할 무늬
          gl_FragColor = vec4(near, wide > depth ? focus(x, wide, false) : near, 0.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
  }

  setSize(size: number): void {
    for (const rt of [this.field, this.light]) if (rt.width !== size) rt.setSize(size, size);
  }

  update(renderer: THREE.WebGLRenderer, time: number, strength: number, ripple: THREE.Texture): void {
    // 파도의 가파른 정도를 정해 두고 거기에 맞춰 높이를 나눈다
    const steepness = THREE.MathUtils.lerp(0.035, 0.24, strength ** 1.25);
    this.fill(this.fieldPass, this.waves, time, (w) => (steepness * w.weight) / w.k, 1);
    // 빛무늬는 파도가 약해도 또렷하도록 휘는 정도를 기준으로 맞춘다
    this.fill(this.lightPass, this.focus, time * 0.6, (w) => (0.5 * w.weight) / (w.k * w.k), 2);
    this.lightPass.uniforms.uRipple.value = ripple;
    for (const [pass, target] of [[this.fieldPass, this.field], [this.lightPass, this.light]] as const) {
      this.quad.material = pass;
      renderer.setRenderTarget(target);
      this.quad.render(renderer);
    }
    renderer.setRenderTarget(null);
  }

  /** 물에 뜬 물체를 움직이기 위한 수면 높이. 긴 물결만 따라간다. */
  heightAt(x: number, z: number): number {
    let h = 0;
    for (const w of this.fieldPass.uniforms.uWaves.value.slice(0, 26) as THREE.Vector4[]) h += w.z * Math.cos(w.x * (x - TOP.x) + w.y * (z - TOP.z) + w.w);
    return h + seaLevel(x, z);
  }

  /** amplitude가 정한 비율을 유지하면서, 전체 제곱평균이 목표에 맞게 정규화한다. */
  private fill(pass: THREE.ShaderMaterial, waves: Wave[], time: number, amplitude: (w: Wave) => number, order: 1 | 2): void {
    let sum = 0, goal = 0;
    for (const w of waves) {
      const v = amplitude(w) * w.k ** order;
      sum += (v * v) / 2;
      goal = Math.max(goal, v / w.weight);
    }
    const scale = goal / Math.sqrt(sum);
    waves.forEach((w, i) => {
      const phase = (w.phase - w.omega * time) % (Math.PI * 2);
      pass.uniforms.uWaves.value[i].set(w.kx, w.kz, amplitude(w) * scale, phase);
    });
  }
}

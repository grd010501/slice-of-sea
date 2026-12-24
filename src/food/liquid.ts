import * as THREE from 'three';
import { NOISE } from '../core/surface';
import { foodClock } from './material';

/**
 * 국물과 기름의 겉면. 투명도와 색은 깊이로, 반짝임은 주변 그림으로 정한다.
 * 가장자리에는 거품 띠가 서고, 끓으면 표면이 들썩이며 공기 방울이 올라온다.
 */
export interface Liquid { mesh: THREE.Mesh; color: THREE.Color; set(o: { clear?: number; boil?: number; oil?: number; foam?: number; swirl?: number }): void }
export function liquid(environment: THREE.Texture | null, inside = false): Liquid {
  const uniforms = { uTime: foodClock, uColor: { value: new THREE.Color(0xf4e8cc) }, uClear: { value: 0.5 }, uBoil: { value: 0 }, uOil: { value: 0 }, uFoam: { value: 0.4 }, uSwirl: { value: 0 } };
  const g = new THREE.RingGeometry(0.0001, 1, 72, 26).rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhysicalMaterial({ transparent: true, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, envMap: environment, envMapIntensity: 0.34, depthWrite: false, side: inside ? THREE.DoubleSide : THREE.FrontSide });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    const common = /* glsl */ `
      uniform float uTime, uClear, uBoil, uOil, uFoam, uSwirl; uniform vec3 uColor; varying vec2 vAt;
      ${NOISE}
      vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
      /** 방울: 칸마다 하나씩 부풀었다 터진다. x 둥근 높이, y 테두리 */
      vec2 bubbles(vec2 p, float cells, float amount) {
        vec2 g = p * cells, i = floor(g), best = vec2(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 c = i + vec2(x, y); float seed = sHash(vec3(c, 3.0)), life = fract(uTime * (0.35 + seed * 0.6) + seed * 7.0), beat = floor(uTime * (0.35 + seed * 0.6) + seed * 7.0);
          vec2 at = c + 0.2 + 0.6 * vec2(sHash(vec3(c, beat)), sHash(vec3(c, beat + 9.0)));
          float on = step(1.0 - amount, sHash(vec3(c, beat + 4.0))), r = 0.44 * smoothstep(0.0, 0.7, life) * (0.35 + 0.65 * seed) * on * step(life, 0.94), d = length(g - at);
          if (r > 0.01 && d < r) best = max(best, vec2(sqrt(1.0 - d * d / (r * r)), smoothstep(0.72, 0.97, d / r)));
        }
        return best;
      }
      float wave(vec2 p) {
        vec2 q = spin(p, uSwirl * (1.0 - 0.6 * length(p)));
        float calm = 0.006 * sNoise(vec3(q * 3.0, uTime * 0.35)) + 0.0025 * sNoise(vec3(q * 9.0, uTime * 0.6));
        float roll = uBoil * (0.034 * sNoise(vec3(q * 3.4, uTime * 1.9)) + 0.016 * sNoise(vec3(q * 8.5, uTime * 2.8)));
        return calm + roll + 0.02 * smoothstep(0.93, 1.0, length(p)); // 벽을 타고 살짝 오른다
      }`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${common}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz; transformed.y += wave(vAt);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${common}\nfloat fFoam, fRing, fDrop;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          float e = 0.012, r = length(vAt); vec2 q = spin(vAt, uSwirl * (1.0 - 0.6 * r));
          vec2 b1 = bubbles(q, 7.0, 0.62 * uBoil), b2 = bubbles(q + 3.3, 17.0, 0.85 * uBoil), edge = bubbles(q * 1.0 + 7.7, 30.0, uFoam) * smoothstep(0.86, 0.97, r + 0.05 * (sNoise(vec3(q * 6.0, uTime * 0.2)) - 0.5));
          float h0 = wave(vAt);
          vec3 up = normalize(vec3(-(wave(vAt + vec2(e, 0)) - h0) / e, 1.0, -(wave(vAt + vec2(0, e)) - h0) / e));
          float dome = max(b1.x, max(b2.x * 0.7, edge.x * 0.6));
          normal = normalize((viewMatrix * vec4(up, 0.0)).xyz + 0.55 * vec3(dFdx(dome), dFdy(dome), 0.0) / max(fwidth(vAt.x) * 14.0, 1e-4) * -0.25);
          fRing = max(b1.y, max(b2.y, edge.y)); fDrop = dome;
          float lace = sNoise(vec3(q * 15.0, uTime * 0.25)) * 0.6 + sNoise(vec3(q * 34.0, uTime * 0.3)) * 0.4;
          fFoam = smoothstep(0.42, 0.75, lace + 0.55 * smoothstep(0.83, 0.99, r) - 0.26) * smoothstep(0.8, 0.93, r) * uFoam;
          fFoam = max(fFoam, smoothstep(0.62, 0.8, lace) * uBoil * 0.42 * (1.0 - uOil));
          float disc = 0.0; // 국물에 뜬 기름방울
          vec2 g = q * 8.0, i = floor(g); vec2 at = i + 0.25 + 0.5 * vec2(sHash(vec3(i, 21.0)), sHash(vec3(i, 22.0))); float rad = 0.36 * sHash(vec3(i, 23.0)) * step(0.45, sHash(vec3(i, 24.0)));
          disc = smoothstep(rad, rad - 0.05, length(g - at)) * (1.0 - uOil) * step(0.05, rad);
          vec3 tint = pow(uColor, vec3(1.12)) * mix(0.88, 1.12, sNoise(vec3(q * 2.2, uTime * 0.2)));
          diffuseColor.rgb = mix(mix(tint, tint * vec3(1.25, 1.05, 0.6) + 0.05, 0.4 * disc), mix(uColor * 1.15 + vec3(0.06, 0.05, 0.03), vec3(1.0, 0.9, 0.72), mix(0.24, 0.5, uOil)), clamp(0.8 * fFoam + 0.4 * fRing, 0.0, 1.0));
          roughnessFactor = mix(0.07, 0.5, fFoam);
        }`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        float graze = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
        diffuseColor.a = clamp(mix(0.94, 0.16, uClear) + 0.45 * graze + 0.7 * fFoam + 0.35 * fRing + 0.12 * fDrop + dot(outgoingLight, vec3(0.05)), 0.0, 1.0);
        #include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = 5;
  return { mesh, color: uniforms.uColor.value, set: (o) => { if (o.clear !== undefined) uniforms.uClear.value = o.clear; if (o.boil !== undefined) uniforms.uBoil.value = o.boil; if (o.oil !== undefined) uniforms.uOil.value = o.oil; if (o.foam !== undefined) uniforms.uFoam.value = o.foam; if (o.swirl !== undefined) uniforms.uSwirl.value = o.swirl; } };
}

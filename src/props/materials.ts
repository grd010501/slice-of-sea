import * as THREE from 'three';
import { BLOCK } from '../config';
import { applyUnderwater, seaUniforms } from '../world/underwater';
import { patch } from './patch';

/** 조명 상태. bounce: 모래에서 되비친 빛의 세기 (낮 1, 밤 0) */
export const lightUniforms = { uBounce: { value: 1 } };

/** 그늘진 면에도 모래에서 되비친 빛이 은은하게 들게 한다. 햇빛이 드는 쪽 면이 더 밝다. */
export function bounce<T extends THREE.Material>(material: T, ambient: number, sunny: number): T {
  return patch(material, `bounce${ambient},${sunny}`, (shader) => {
    shader.uniforms.uBounce = lightUniforms.uBounce;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBounce;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.88) * uBounce
          * (${ambient.toFixed(3)} + ${sunny.toFixed(3)} * max(dot(worldN, vec3(-0.6, 0.0, 0.8)), 0.0));`);
  });
}

/** 나뭇결이 있는 나무. uv는 실제 길이 단위(x가 결 방향)다. */
export function woodMaterial(): THREE.MeshStandardMaterial {
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 'wood', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGrain;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vGrain;
        float gHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9583.13); }
        float gNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
        }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float grain = gNoise(vec2(vGrain.x * 5.0, vGrain.y * 70.0)) * 0.6 + gNoise(vec2(vGrain.x * 14.0, vGrain.y * 170.0)) * 0.4;
        float detail = 1.0 - smoothstep(0.004, 0.02, max(fwidth(vGrain.y), fwidth(vGrain.x) * 0.1)); // 멀면 결을 지워 깜빡임을 막는다
        diffuseColor.rgb *= 1.0 + (grain - 0.5) * 0.55 * detail;`);
  });
  return applyUnderwater(bounce(mat, 0.05, 0.12));
}

/** 바람에 흔들리는 움직임. aSway = (나무마다 다른 위상, 줄기 흔들림, 잎끝 흔들림) */
function sway(shader: Parameters<THREE.Material['onBeforeCompile']>[0]): void {
  shader.uniforms.uTime = seaUniforms.uTime;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aSway;\nuniform float uTime;')
    .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      float g = uTime * 1.15 + aSway.x;
      #ifdef USE_INSTANCING
        g += dot(instanceMatrix[3].xz, vec2(0.37, 0.29)); // 같은 모양도 자리마다 따로 흔들린다
      #endif
      float gust = sin(g) * 0.6 + sin(g * 2.3 + 1.7) * 0.25 + 0.35;
      transformed.xz += vec2(0.8, 0.6) * gust * 0.05 * aSway.y;
      transformed += vec3(sin(g * 2.1 + position.z * 3.0) * 0.4, sin(g * 1.7 + position.x * 3.1 + position.z * 2.0), cos(g * 1.9 + position.x * 2.7) * 0.4) * 0.04 * aSway.z;`);
}

/** 잎. 양면이 같은 방향의 빛을 받아 햇빛이 비쳐 드는 것처럼 보인다. */
export function leafMaterial(underwater = false): THREE.MeshStandardMaterial {
  const mat = patch(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }),
    'leaf',
    (shader) => {
      sway(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
      );
    },
  );
  return underwater ? applyUnderwater(mat) : mat;
}

/** 흔들리는 물체의 그림자도 함께 흔들리게 한다. */
export function swayDepthMaterial(): THREE.MeshDepthMaterial {
  return patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), 'sway', sway);
}

/** 벽, 천, 도장한 표면 */
export const matte = (side: THREE.Side = THREE.FrontSide, roughness = 0.85, ambient = 0.08) =>
  applyUnderwater(bounce(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side }), ambient, 0.34));

/**
 * 물속 생물과 바위. 물이 붉은빛을 먼저 흡수해 모두 잿빛이 되므로,
 * 눈까지 오는 동안 잃을 색을 keep 비율만큼 미리 되살린다.
 */
export function vivid<T extends THREE.MeshStandardMaterial>(material: T, keep = 0.72): T {
  const half = (BLOCK.size / 2).toFixed(1);
  return applyUnderwater(patch(material, `vivid${keep}`, (shader) => {
    shader.uniforms.uAbsorb = seaUniforms.uAbsorb;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAbsorb;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 toEye = normalize(cameraPosition - vSea);
        vec3 exits = (vec3(${half}, 0.0, ${half}) * vec3(sign(toEye.x), 1.0, sign(toEye.z)) - vSea) / toEye;
        float wet = clamp(min(exits.x, toEye.y > 0.0 ? min(exits.y, exits.z) : exits.z), 0.0, 5.0) + max(-vSea.y, 0.0) * 0.6;
        outgoingLight *= min(exp(uAbsorb * wet * ${keep.toFixed(2)}), vec3(9.0));
        #include <opaque_fragment>`);
  }));
}

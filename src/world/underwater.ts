import * as THREE from 'three';
import { BLOCK } from '../config';
import { CAUSTICS } from './water-glsl';

/** 물속 재질과 물 표면이 공유하는 값 */
export const seaUniforms = {
  uTime: { value: 0 },
  uWave: { value: 0.45 }, // 파도 세기 0~1
  uRipple: { value: null as THREE.Texture | null },
};

/**
 * 재질에 빛무늬와 젖은 물가 색을 더한다. 물에 잠기는 모든 물체에 쓴다.
 * 직사광에만 곱해 그림자 속에는 빛무늬가 생기지 않는다.
 */
export function applyUnderwater<T extends THREE.MeshStandardMaterial>(material: T): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, seaUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec4 sea = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sea = instanceMatrix * sea;
        #endif
        vSea = (modelMatrix * sea).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vSea;
        uniform float uTime, uWave;
        uniform sampler2D uRipple;
        ${CAUSTICS}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.86, 0.82, 0.77), vec3(1.0), smoothstep(0.03, 0.13, vSea.y));`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        float seaDepth = -vSea.y;
        if (seaDepth > 0.0) {
          vec2 sunShift = vSea.xz + vec2(-0.53, 0.29) * seaDepth; // 햇빛이 들어온 수면 위치
          float light = caustics(sunShift, uTime);
          // 파동의 볼록한 곳은 렌즈처럼 빛을 모은다
          vec2 ruv = sunShift / ${BLOCK.size.toFixed(1)} + 0.5, e = vec2(0.012, 0.0);
          float lens = 4.0 * texture2D(uRipple, ruv).r
            - texture2D(uRipple, ruv + e.xy).r - texture2D(uRipple, ruv - e.xy).r
            - texture2D(uRipple, ruv + e.yx).r - texture2D(uRipple, ruv - e.yx).r;
          float amount = smoothstep(0.0, 0.35, seaDepth) * (0.75 + 0.5 * uWave);
          reflectedLight.directDiffuse *= max(0.4, 1.0 + ((light - 0.22) * 2.0 + clamp(lens * 14.0, -0.5, 1.6)) * amount);
        }`);
  };
  return material;
}

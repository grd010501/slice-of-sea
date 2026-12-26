import * as THREE from 'three';
import { patch } from '../props/patch';
import { WATER_COLORS } from '../config';
import { PLANET } from './planet';

/** 물속 재질과 물 표면이 공유하는 값 */
export const seaUniforms = {
  uTime: { value: 0 },
  uWave: { value: 0.45 }, // 파도 세기 0~1
  uNight: { value: 0 }, // 0 낮, 1 밤
  uDusk: { value: 0 }, // 노을의 정도
  uAbsorb: { value: new THREE.Vector3(...WATER_COLORS.mint.absorb) }, // 거리마다 물이 흡수하는 색
  uField: { value: null as THREE.Texture | null }, // 수면 (wavefield.ts)
  uCaustics: { value: null as THREE.Texture | null }, // 바닥 빛무늬
};

/**
 * 재질에 빛무늬와 젖은 물가 색을 더한다. 물에 잠기는 모든 물체에 쓴다.
 * 직사광에만 곱해 그림자 속에는 빛무늬가 생기지 않는다.
 */
export function applyUnderwater<T extends THREE.MeshStandardMaterial>(material: T): T {
  return patch(material, 'underwater', (shader) => {
    Object.assign(shader.uniforms, seaUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea, vSpot;\n${PLANET}`)
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec4 sea = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sea = instanceMatrix * sea;
        #endif
        vSea = (modelMatrix * sea).xyz;
        vSpot = vec3(unfold(vSea), above(vSea)); // 펼친 좌표와 수면에서의 높이`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vSea, vSpot;
        ${PLANET}
        uniform sampler2D uCaustics;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.86, 0.82, 0.77), vec3(1.0), smoothstep(0.03, 0.13, vSpot.z));`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        float seaDepth = -vSpot.z;
        if (seaDepth > 0.0) {
          vec2 sunShift = vSpot.xy + vec2(-0.53, 0.29) * seaDepth; // 햇빛이 들어온 수면 위치
          vec2 lens = texture2D(uCaustics, sunShift / TILE + 0.5).rg; // r은 섬 둘레의 깊이, g는 되풀이되는 바깥 바다
          float light = mix(lens.r, lens.g, smoothstep(5.4, 5.9, max(abs(sunShift.x), abs(sunShift.y)))) - 1.0;
          reflectedLight.directDiffuse *= 1.0 + clamp(light * 0.75, -0.5, 1.7) * smoothstep(0.0, 0.3, seaDepth);
        }`);
  });
}

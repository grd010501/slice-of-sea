import * as THREE from 'three';
import { patch } from '../props/patch';

/** 주변을 비추는 그림. 젖은 비늘, 그릇, 금속에 하늘과 물빛이 비쳐 질감이 살아난다 */
const LIGHTS = {
  sea: { top: 0xc8fbf4, side: 0x4fb4bf, floor: 0x8f9c80, lamps: [[0, 9, 0, 7, 7, 5], [-6, 7, 3, 3, 2, 7]] },
  sky: { top: 0xbcdcf6, side: 0xf2ead8, floor: 0xd8c39c, lamps: [[-6, 8, 4, 3.4, 3.4, 9]] },
  room: { top: 0xfff8ec, side: 0xd9cdbb, floor: 0xb58a5c, lamps: [[-6, 5, 3, 3.2, 4.4, 9], [2, 8, 2, 6, 2, 5], [7, 3, 4, 1.4, 4, 4]] },
} as const;
const made = new Map<string, THREE.Texture>();
export function surroundings(renderer: THREE.WebGLRenderer, kind: keyof typeof LIGHTS): THREE.Texture {
  let map = made.get(kind);
  if (!map) {
    const { top, side, floor, lamps } = LIGHTS[kind], scene = new THREE.Scene(), maker = new THREE.PMREMGenerator(renderer);
    const dome = new THREE.SphereGeometry(20, 32, 24), p = dome.attributes.position, color = new Float32Array(p.count * 3), c = new THREE.Color(), t = new THREE.Color(top), s = new THREE.Color(side), f = new THREE.Color(floor);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20; c.copy(s).lerp(y > 0 ? t : f, Math.min(1, Math.abs(y) * 1.7)).toArray(color, i * 3); }
    dome.setAttribute('color', new THREE.BufferAttribute(color, 3));
    scene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const [x, y, z, w, h, power] of lamps) { // 창문처럼 밝은 면
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.9).multiplyScalar(power), side: THREE.DoubleSide }));
      lamp.position.set(x, y, z);
      lamp.lookAt(0, 0, 0);
      scene.add(lamp);
    }
    map = maker.fromScene(scene, 0.02).texture;
    maker.dispose();
    scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    made.set(kind, map);
  }
  return map;
}

/** 셰이더 안에서 쓰는 잡음과, 높이로 표면을 울퉁불퉁하게 하는 함수 */
export const NOISE = /* glsl */ `
  float sHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float sNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sHash(i), sHash(i + vec3(1, 0, 0)), f.x), mix(sHash(i + vec3(0, 1, 0)), sHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(sHash(i + vec3(0, 0, 1)), sHash(i + vec3(1, 0, 1)), f.x), mix(sHash(i + vec3(0, 1, 1)), sHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;
export const TOOLS = /* glsl */ `${NOISE}
  /** 화면에서 이웃한 높이의 차이로 법선을 기울인다 */
  vec3 emboss(vec3 n, vec3 eye, float h) {
    vec3 sx = dFdx(eye), sy = dFdy(eye), r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    vec3 bent = abs(det) * n - g;
    return dot(bent, bent) > 1e-12 ? normalize(bent) : n;
  }`;

type Skin = 'creature' | 'rock' | 'coral' | 'sand' | 'wood' | 'glaze' | 'quartz' | 'grain' | 'dust' | 'brushed';
/** at: 무늬를 매길 좌표를 고르는 GLSL, 높이는 h(표면 단위 길이), 어두워지는 정도는 shade로 돌려준다 */
const HEIGHT: Record<Skin, string> = {
  // vKind 0 지느러미, 1 비늘, 2 껍질과 살갗, 3 매끈한 큰 동물
  creature: /* glsl */ `
    float fine = max(fwidth(q.z), max(fwidth(q.y), fwidth(q.x)));
    if (vKind > 0.5 && vKind < 1.5) {
      vec2 c = vec2(q.z * 46.0, (q.y + abs(q.x) * 0.45) * 40.0);
      float keep = 1.0 - smoothstep(0.25, 0.7, max(fwidth(c.x), fwidth(c.y)));
      c.x += 0.5 * mod(floor(c.y), 2.0);
      vec2 f = fract(c) - vec2(0.35, 0.5);
      float edge = length(f * vec2(1.0, 0.95)); // 뒤로 겹쳐 눕는 비늘
      shade = 1.0 - 0.3 * keep * smoothstep(0.36, 0.56, edge);
      h = keep * 0.0045 * (1.0 - smoothstep(0.1, 0.6, edge)) * step(-0.36, q.z) * (1.0 - smoothstep(0.28, 0.34, q.z));
      shade = mix(1.0, shade, step(-0.36, q.z) * (1.0 - smoothstep(0.28, 0.34, q.z)));
    } else if (vKind > 1.5 && vKind < 2.5) {
      float keep = 1.0 - smoothstep(0.004, 0.02, fine);
      float n = sNoise(q * 34.0) * 0.6 + sNoise(q * 85.0) * 0.4;
      h = keep * 0.007 * n;
      shade = 1.0 + keep * 0.26 * (n - 0.5);
    } else if (vKind > 2.5) {
      float keep = 1.0 - smoothstep(0.004, 0.02, fine);
      float n = sNoise(q * vec3(40.0, 40.0, 9.0));
      h = keep * 0.0016 * n;
      shade = 1.0 + keep * 0.1 * (n - 0.5);
    }`,
  rock: /* glsl */ `
    float keep = 1.0 - smoothstep(0.02, 0.1, fwidth(q.x) + fwidth(q.y) + fwidth(q.z));
    float a = sNoise(q * 3.1), b = sNoise(q * 8.3 + a * 2.0), c = sNoise(q * 23.0);
    float crack = smoothstep(0.0, 0.16, abs(b - 0.5));
    h = 0.075 * a + 0.03 * b + keep * 0.012 * c + 0.022 * crack;
    shade = (0.74 + 0.3 * a + 0.2 * keep * (c - 0.35)) * mix(0.72, 1.0, crack);`,
  coral: /* glsl */ `
    float keep = 1.0 - smoothstep(0.006, 0.03, (fwidth(q.x) + fwidth(q.y) + fwidth(q.z)) * 0.5);
    vec3 c = q * 24.0; // 오돌토돌한 산호 폴립
    float d = length(fract(c) - 0.5 + 0.22 * (vec3(sHash(floor(c)), sHash(floor(c) + 7.0), sHash(floor(c) + 13.0)) - 0.5));
    float dot1 = 1.0 - smoothstep(0.14, 0.46, d), n = sNoise(q * 6.0);
    h = keep * 0.011 * dot1 + 0.012 * n;
    shade = (0.86 + 0.24 * n) * (1.0 + keep * 0.26 * (dot1 - 0.3));`,
  sand: /* glsl */ `
    float away = fwidth(q.x) + fwidth(q.z), keep = 1.0 - smoothstep(0.01, 0.05, away);
    float bend = sin(q.x * 0.7) * 1.1 + sin(q.z * 0.9 + 1.0) * 0.9 + 0.8 * sNoise(vec3(q.xz * 0.8, 0.0));
    float wave = sin(q.z * 7.0 + q.x * 2.4 + bend * 2.0), soft = 1.0 - smoothstep(0.1, 0.5, away * 5.0);
    float grit = sNoise(q * 60.0) * 0.6 + sNoise(q * 140.0) * 0.4, lump = sNoise(vec3(q.xz * 2.2, 3.0));
    h = soft * 0.022 * (1.0 - abs(wave)) + 0.03 * lump + keep * 0.005 * grit;
    shade = 1.0 + 0.07 * soft * (0.4 - abs(wave)) + keep * 0.34 * (grit - 0.5) + 0.12 * (lump - 0.5);`,
  // 결이 x 방향으로 흐르는 나무
  wood: /* glsl */ `
    float across = fwidth(q.y) + fwidth(q.z), keep = 1.0 - smoothstep(0.006, 0.03, across);
    float ring = sNoise(vec3(q.x * 0.5, q.y * 3.0, q.z * 5.0 + 0.6 * sNoise(q * vec3(0.8, 1.0, 2.0)))) * 9.0;
    float band = abs(fract(ring) - 0.5) * 2.0, fiber = sNoise(q * vec3(4.0, 90.0, 90.0)) * 0.65 + sNoise(q * vec3(9.0, 190.0, 190.0)) * 0.35;
    h = keep * 0.004 * fiber + 0.002 * band;
    shade = 0.88 + 0.14 * band + keep * 0.34 * (fiber - 0.45);`,
  // 유약을 바른 그릇의 옅은 물결과 점
  glaze: /* glsl */ `
    float keep = 1.0 - smoothstep(0.01, 0.05, fwidth(q.x) + fwidth(q.y) + fwidth(q.z)), n = sNoise(q * 5.0), dots = smoothstep(0.76, 0.84, sNoise(q * 38.0));
    h = 0.006 * n;
    shade = 0.95 + 0.08 * n - 0.16 * keep * dots;`,
  // 잔돌이 섞인 인조석 상판
  quartz: /* glsl */ `
    float keep = 1.0 - smoothstep(0.006, 0.04, fwidth(q.x) + fwidth(q.z));
    float cloud = sNoise(q * 0.9) * 0.6 + sNoise(q * 2.7) * 0.4, a = smoothstep(0.68, 0.8, sNoise(q * 34.0)), b = smoothstep(0.7, 0.82, sNoise(q * 52.0 + 9.0));
    shade = 0.95 + 0.07 * cloud + keep * (0.09 * b - 0.2 * a);`,
  // 쌀이나 깨 같은 낟알
  grain: /* glsl */ `
    float keep = 1.0 - smoothstep(0.004, 0.022, (fwidth(q.x) + fwidth(q.y) + fwidth(q.z)) * 0.5);
    vec3 c = q * vec3(30.0, 38.0, 30.0) + 1.4 * sNoise(q * 9.0), o = vec3(sHash(floor(c)), sHash(floor(c) + 7.0), sHash(floor(c) + 13.0)) - 0.5;
    float d = length((fract(c) - 0.5 + 0.35 * o) * vec3(1.0, 1.3, 1.0));
    h = keep * 0.012 * (1.0 - smoothstep(0.1, 0.5, d));
    shade = mix(0.92, 1.1 - 0.42 * smoothstep(0.24, 0.52, d) + 0.16 * o.x, keep);`,
  // 고운 가루
  dust: /* glsl */ `
    float keep = 1.0 - smoothstep(0.003, 0.02, (fwidth(q.x) + fwidth(q.y) + fwidth(q.z)) * 0.5), n = sNoise(q * 5.0), d = sNoise(q * 70.0) * 0.6 + sNoise(q * 150.0) * 0.4;
    h = 0.012 * n + keep * 0.002 * d;
    shade = 0.93 + 0.1 * n + keep * 0.16 * (d - 0.5);`,
  // 가로로 간 금속
  brushed: /* glsl */ `
    float keep = 1.0 - smoothstep(0.004, 0.03, fwidth(q.y) + fwidth(q.z)), n = sNoise(q * vec3(1.2, 120.0, 120.0));
    h = keep * 0.0006 * n;
    shade = 0.96 + keep * 0.1 * (n - 0.5) + 0.05 * sNoise(q * vec3(0.3, 2.0, 2.0));`,
};

/** 가까이서 보이는 잔무늬와 요철을 더한다. 멀어지면 저절로 사라져 깜빡이지 않는다. world면 놓인 자리의 좌표로 무늬를 매긴다 */
export function relief<T extends THREE.MeshStandardMaterial>(material: T, skin: Skin, world = false): T {
  const live = skin === 'creature';
  return patch(material, `relief${skin}${world}`, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSkin;${live ? '\nattribute float aSkin;\nvarying float vKind;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSkin = position;${live ? '\nvKind = aSkin;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        ${world ? `{ vec4 w = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          vSkin = (modelMatrix * w).xyz; }` : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSkin;${live ? '\nvarying float vKind;' : ''}\n${TOOLS}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 q = vSkin;
          float h = 0.0, shade = 1.0;
          ${HEIGHT[skin]}
          diffuseColor.rgb *= shade;
          // 물체의 크기에 맞춰 높이를 늘린다
          float size = length(dFdx(vViewPosition)) / max(length(dFdx(vSkin)), 1e-6);
          normal = emboss(normal, -vViewPosition, h * clamp(size, 0.0, 12.0));
          ${live ? /* glsl */ `
          if (vKind > 0.5 && vKind < 1.5) roughnessFactor *= 0.8;
          if (vKind < 0.5) roughnessFactor = 0.6;
          float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
          diffuseColor.rgb += diffuseColor.rgb * rim * vec3(0.35, 0.7, 0.75) + rim * vec3(0.02, 0.06, 0.07);` : ''}
        }`);
  });
}

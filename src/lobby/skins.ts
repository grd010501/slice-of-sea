import * as THREE from 'three';
import { patch } from '../props/patch';
import type { Skin } from './builder';

/** 로비 전체가 함께 쓰는 빛. day 창으로 드는 빛의 색과 세기, warm 등의 세기 */
export const lobbyLight = {
  uDayMap: { value: null as THREE.Texture | null }, uWarmMap: { value: null as THREE.Texture | null },
  uDay: { value: new THREE.Color(1, 1, 1) }, uWarm: { value: 1 }, uMoon: { value: 0 }, uTime: { value: 0 },
  uMirror: { value: null as THREE.Texture | null }, uScreen: { value: new THREE.Vector2(1, 1) },
};

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  // 이어 붙여도 티가 나지 않는 잡음. f는 가로세로 칸 수(정수)
  float n(vec2 u, vec2 f) {
    vec2 p = u * f, i = floor(p), t = fract(p); t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    #define H(o) hash(mod(i + o, f) + f * 0.37)
    return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), t.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), t.x), t.y);
  }
  float n(vec2 u, float f) { return n(u, vec2(f)); }
  float cloud(vec2 u, float f) { return n(u, f) * 0.5 + n(u + 0.13, f * 2.0) * 0.27 + n(u + 0.37, f * 4.0) * 0.15 + n(u + 0.71, f * 8.0) * 0.08; }
  float wood(vec2 u, float lines) { // 결이 u.x를 따라 흐른다
    float bend = n(u, vec2(2, 5)) * 0.05 + n(u, vec2(3, 11)) * 0.02;
    float ring = n(u + vec2(0.0, bend), vec2(1, lines)) * 0.6 + n(u + vec2(0.0, bend), vec2(2, lines * 3.0)) * 0.4;
    float fiber = n(u, vec2(10, lines * 9.0)) * 0.6 + n(u, vec2(24, lines * 16.0)) * 0.4;
    return ring * 0.62 + fiber * 0.38;
  }`;

/** 표면 한 조각의 모습. size는 조각의 실제 크기(m), look은 (높이 m, 밝기 배수, 거칠기 배수)를 돌려준다 */
const TILES: Record<Exclude<Skin, 'glow' | 'leaf'>, { size: number; look: string; rough: number; metal?: number; bump?: number }> = {
  stone: { size: 2.4, rough: 0.24, bump: 0.6, look: /* glsl */ `
    vec2 s = u * 2.0, id = floor(s), e = min(fract(s), 1.0 - fract(s)) * 1.2; float joint = 1.0 - smoothstep(0.0012, 0.0032, min(e.x, e.y));
    vec2 q = u + hash(id) * 0.5; float c = cloud(q, 4.0), v = abs(n(u + 0.03 * cloud(q, 7.0), vec2(5, 9)) - 0.5), pit = smoothstep(0.8, 0.9, n(u, 150.0)) * smoothstep(0.45, 0.7, n(u, 12.0));
    float shade = 0.86 + 0.26 * c + 0.05 * (hash(id + 3.0) - 0.5) - 0.07 * (1.0 - smoothstep(0.0, 0.05, v)) - 0.12 * pit + 0.05 * (n(u, 190.0) - 0.5);
    return vec3(-0.0015 * joint - 0.0006 * pit + 0.0009 * n(u, 9.0), mix(shade, 0.62, joint * 0.75), 0.8 + 0.4 * n(q, 16.0) + 0.6 * joint);` },
  plaster: { size: 2.5, rough: 0.86, bump: 0.9, look: /* glsl */ `
    float a = cloud(u + 0.05 * n(u, 5.0), 3.0), b = n(u + 0.03 * n(u, 9.0), vec2(14, 26)), g = n(u, 240.0);
    return vec3(0.0022 * a + 0.0007 * b + 0.00012 * g, 0.87 + 0.2 * a + 0.05 * b + 0.03 * (g - 0.5), 1.0);` },
  travertine: { size: 1.6, rough: 0.5, bump: 0.8, look: /* glsl */ `
    vec2 q = u + vec2(0.0, 0.018 * n(u, vec2(4, 6)) + 0.006 * n(u, vec2(12, 20)));
    float band = n(q, vec2(1, 26)) * 0.5 + n(q, vec2(2, 70)) * 0.3 + n(q, vec2(5, 160)) * 0.2;
    float hole = smoothstep(0.7, 0.84, n(q, vec2(70, 300))) * smoothstep(0.42, 0.7, n(q, vec2(4, 30)));
    float joint = 1.0 - smoothstep(0.0008, 0.0024, min(fract(u.x * 2.0), 1.0 - fract(u.x * 2.0)) * 0.8);
    return vec3(-0.0022 * hole + 0.0005 * band - 0.0012 * joint, (0.72 + 0.52 * band) * (1.0 - 0.3 * hole) * (1.0 - 0.4 * joint), 0.9 + 0.7 * hole);` },
  brick: { size: 0.6, rough: 0.92, bump: 1.0, look: /* glsl */ `
    float a = cloud(u, 5.0), g = n(u, 90.0) * 0.6 + n(u, 200.0) * 0.4, p = smoothstep(0.76, 0.86, n(u, 60.0));
    return vec3(0.003 * a + 0.0011 * g - 0.0016 * p, (0.74 + 0.36 * a + 0.22 * (g - 0.5)) * (1.0 - 0.35 * p), 1.0);` },
  oak: { size: 1.2, rough: 0.5, bump: 0.6, look: /* glsl */ `float w = wood(u, 14.0); return vec3(0.0004 * w, 0.62 + 0.76 * w, 0.9 + 0.3 * w);` },
  walnut: { size: 1.2, rough: 0.42, bump: 0.6, look: /* glsl */ `float w = wood(u, 9.0); return vec3(0.0004 * w, 0.5 + 0.98 * w, 0.85 + 0.35 * w);` },
  slat: { size: 0.96, rough: 0.55, bump: 1.0, look: /* glsl */ `
    float k = u.y * 14.0, id = floor(k), f = fract(k), e = min(f, 0.76 - f) * 0.0686, gap = 1.0 - smoothstep(-0.0012, 0.0012, e), w = wood(vec2(u.x, fract(u.y + hash(vec2(id, 5.0)))), 12.0);
    return vec3(mix(0.0014 * smoothstep(0.0, 0.004, e), -0.004, gap), mix((0.66 + 0.6 * w) * (0.88 + 0.24 * hash(vec2(id, 1.0))), 0.05, gap), 1.0);` },
  fabric: { size: 0.32, rough: 0.96, bump: 0.75, look: /* glsl */ `
    vec2 c = u * 64.0; float over = mod(floor(c.x) + floor(c.y), 2.0); vec2 f = fract(c) - 0.5;
    float yarn = mix(cos(f.x * 3.0) * (1.0 - 1.4 * f.y * f.y), cos(f.y * 3.0) * (1.0 - 1.4 * f.x * f.x), over), slub = n(u, vec2(9, 64)) * 0.5 + n(u, vec2(64, 9)) * 0.5;
    return vec3(0.0011 * yarn + 0.0011 * slub, 0.76 + 0.2 * yarn + 0.18 * slub, 1.0);` },
  rug: { size: 1.2, rough: 1, bump: 1.0, look: /* glsl */ `
    float t = n(u + 0.004 * n(u, 60.0), vec2(120, 170)), a = cloud(u, 3.0), s = n(u, vec2(4, 90));
    return vec3(0.005 * t + 0.002 * s, 0.55 + 0.42 * t + 0.34 * a + 0.12 * (s - 0.5), 1.0);` },
  clay: { size: 0.6, rough: 0.72, bump: 0.8, look: /* glsl */ `
    float t = n(u, vec2(2, 60)), g = n(u, 110.0), a = cloud(u, 4.0); return vec3(0.0009 * t + 0.0005 * g, 0.8 + 0.24 * a + 0.1 * t - 0.2 * smoothstep(0.8, 0.88, g), 1.0);` },
  glaze: { size: 0.6, rough: 0.28, look: /* glsl */ `return vec3(0.0004 * n(u, 8.0), 0.96 + 0.06 * n(u, 5.0), 1.0);` },
  metal: { size: 0.4, rough: 0.36, metal: 0.9, look: /* glsl */ `return vec3(0.0, 0.95 + 0.08 * n(u, vec2(2, 160)), 0.85 + 0.3 * n(u, vec2(3, 120)));` },
  soil: { size: 0.4, rough: 1, bump: 1.0, look: /* glsl */ `float a = n(u, 14.0), g = n(u, 46.0); return vec3(0.012 * a + 0.006 * g, 0.45 + 0.5 * a + 0.4 * g, 1.0);` },
  grass: { size: 1, rough: 1, look: /* glsl */ `return vec3(0.0, 0.8 + 0.4 * cloud(u, 6.0), 1.0);` },
  bark: { size: 0.3, rough: 0.9, bump: 1.0, look: /* glsl */ `float a = n(u, vec2(30, 6)), g = n(u, vec2(9, 40)); return vec3(0.002 * a + 0.001 * g, 0.65 + 0.4 * a + 0.3 * g, 1.0);` },
};

/** 표면 무늬를 그래픽카드로 한 번 그려 둔다. rg 기울기, b 밝기, a 거칠기. 이미지 파일을 쓰지 않는다 */
function drawTile(renderer: THREE.WebGLRenderer, skin: keyof typeof TILES): THREE.Texture {
  const { size, look, bump = 0.5 } = TILES[skin], px = 1024;
  const target = new THREE.WebGLRenderTarget(px, px, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vUv; ${NOISE}
      vec3 look(vec2 u) { u = fract(u); ${look} }
      void main() {
        const float e = ${(1 / px).toFixed(7)}; vec3 a = look(vUv);
        vec2 slope = vec2(look(vUv + vec2(e, 0.0)).x - look(vUv - vec2(e, 0.0)).x, look(vUv + vec2(0.0, e)).x - look(vUv - vec2(0.0, e)).x) / (2.0 * e * ${size.toFixed(3)}) * ${bump.toFixed(2)};
        gl_FragColor = vec4(-slope / sqrt(1.0 + dot(slope, slope)) * 0.5 + 0.5, a.y * 0.5, a.z * 0.5);
      }`,
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
  }));
  const scene = new THREE.Scene(), camera = new THREE.Camera(), before = renderer.getRenderTarget();
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(before);
  quad.geometry.dispose(); quad.material.dispose();
  return target.texture;
}

/** 요철 때문에 생기는 음영을 어느 쪽 빛으로 계산할지: [빛의 방향, 바탕 면의 방향] */
const GRAZE: Partial<Record<Skin, [string, string]>> = {
  brick: ['vec3(-0.42, 0.9, 0.1)', 'vec3(-1.0, 0.0, 0.0)'],
  oak: ['vec3(0.12, 0.72, 0.68)', 'vec3(0.0, 0.0, 1.0)'],
};

export function createSkins(renderer: THREE.WebGLRenderer) {
  const tiles = new Map<Skin, THREE.Texture>(), made = new Map<string, THREE.Material>();
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  /** mapped면 빛 그림에서, 아니면 꼭짓점에서 미리 계산한 빛을 읽는다 */
  return (skin: Skin, mapped: boolean, out: boolean): THREE.Material => {
    if (skin === 'glow') return glow;
    const key = `${skin}|${mapped}|${out}`, known = made.get(key);
    if (known) return known;
    const leaf = skin === 'leaf', tile = leaf ? null : TILES[skin], floor = skin === 'stone' && !out;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: tile?.rough ?? 0.46, metalness: tile?.metal ?? 0, side: leaf ? THREE.DoubleSide : THREE.FrontSide });
    if (tile && !tiles.has(skin)) tiles.set(skin, drawTile(renderer, skin as keyof typeof TILES));
    const [ray, base] = GRAZE[skin] ?? ['normalize(flatW * 0.75 + vec3(-0.25, flatW.y < -0.5 ? 0.0 : 0.6, 0.2))', 'flatW'], gain = out ? 8 : leaf ? 1.45 : 1; // 잎은 빛이 비쳐 들어 더 밝다
    made.set(key, patch(mat, `lobby${key}`, (shader) => {
      Object.assign(shader.uniforms, lobbyLight, { uTile: { value: tiles.get(skin) ?? null } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec2 vTile; ${mapped ? 'attribute vec2 light; varying vec2 vLight;' : 'attribute vec3 aDay; attribute vec3 aWarm; varying vec3 vDay; varying vec3 vWarmth;'} uniform float uTime;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTile = uv; ${mapped ? 'vLight = light;' : 'vDay = aDay; vWarmth = aWarm;'}
          ${leaf ? `{ float s = uv.y * uv.y * ${out ? '0.02' : '0.006'}, g = uTime * 1.3 + position.x * 5.0 + position.z * 4.0; transformed += s * vec3(sin(g), sin(g * 1.3 + 1.0) * 0.6, cos(g * 0.9)); }` : ''}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          varying vec2 vTile; ${mapped ? 'varying vec2 vLight; uniform sampler2D uDayMap, uWarmMap;' : 'varying vec3 vDay; varying vec3 vWarmth;'}
          uniform vec3 uDay; uniform float uWarm, uMoon; ${tile ? 'uniform sampler2D uTile;' : ''} ${floor ? 'uniform sampler2D uMirror; uniform vec2 uScreen;' : ''}
          vec3 openUp(vec3 c) { return 3.0 * pow(c, vec3(2.4)); }
          vec3 flatN; vec3 bakedLight;`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `flatN = normal;
          ${tile ? /* glsl */ `{
            vec2 q = vTile / ${tile.size.toFixed(3)}; vec4 t = texture2D(uTile, q);
            vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec2 ux = dFdx(vTile), uy = dFdy(vTile);
            vec3 r1 = cross(-dy, normal), r2 = cross(normal, -dx); vec3 T = r1 * ux.x + r2 * uy.x, B = r1 * ux.y + r2 * uy.y;
            float big = max(dot(T, T), dot(B, B)); vec2 m = t.rg * 2.0 - 1.0;
            if (big > 0.0) normal = normalize(normal * sqrt(max(0.0, 1.0 - dot(m, m))) + (T * m.x + B * m.y) * inversesqrt(big) * faceDirection);
            diffuseColor.rgb *= t.b * 2.0; roughnessFactor = clamp(roughnessFactor * t.a * 2.0, 0.05, 1.0);
          }` : ''}`)
        .replace('#include <lights_fragment_maps>', /* glsl */ `{
          vec3 day = openUp(${mapped ? 'texture2D(uDayMap, vLight).rgb' : 'vDay'}), warm = openUp(${mapped ? 'texture2D(uWarmMap, vLight).rgb' : 'vWarmth'});
          bakedLight = (day * uDay + warm * uWarm * vec3(0.96, 1.0, 1.07)) * ${gain.toFixed(1)} ${out ? '+ uMoon * vec3(0.05, 0.075, 0.13)' : ''};
          vec3 flatW = inverseTransformDirection(flatN, viewMatrix), n = inverseTransformDirection(normal, viewMatrix), ray = ${ray}, ground = ${base};
          float tilt = (max(dot(n, ray), 0.0) + 0.18) / (max(dot(ground, ray), 0.0) + 0.18);
          bakedLight *= clamp(tilt, 0.25, 1.9);
          irradiance += bakedLight * PI;
          float open = smoothstep(0.0, 0.3, dot(bakedLight, vec3(0.33)));
          ${floor ? /* glsl */ `
            vec2 at = gl_FragCoord.xy / uScreen; at.x = 1.0 - at.x; vec3 bend = (viewMatrix * vec4(n - flatW, 0.0)).xyz; at += vec2(-bend.x, bend.y) * 0.05;
            float near = 1.0 / max(1.0, length(vViewPosition)); vec3 sum = vec3(0.0); float total = 0.0;
            for (int i = -4; i <= 4; i++) { float f = float(i), w = exp(-f * f * 0.14); sum += w * textureLod(uMirror, at + vec2(0.0016 * sin(f * 2.4), f * 0.011 * (0.35 + near * 1.6)), 2.0 + 0.8 * near * 3.0).rgb; total += w; }
            radiance += min(sum / total, vec3(6.0)) * 1.8;` : `
            #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
              radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * open;
            #endif`}
        }`);
    }));
    return made.get(key)!;
  };
}

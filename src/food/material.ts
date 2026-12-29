import * as THREE from 'three';
import { NOISE, TOOLS } from '../core/surface';
import { patch } from '../props/patch';

const CUTS = 8;
const shared = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-3, 6, 3.4).normalize() } };
/** 움직이는 물결의 시계 */
export const foodClock = shared.uTime;

/** 재료마다 따로 갖는 상태 */
export function foodState() {
  return {
    uCook: { value: 0 }, // 익은 정도 0~1
    uBrown: { value: 0 }, // 마른 불에 노릇해진 정도
    uGrill: { value: 0 }, // 석쇠 자국
    uCoat: { value: 0 }, // 튀김옷
    uSoak: { value: 0 }, // 양념이 밴 정도
    uSauce: { value: new THREE.Color(0x6a3418) },
    uLevel: { value: -9 }, // 국물의 높이(월드)
    uMurk: { value: new THREE.Color(0xf4e8cc) },
    uDeep: { value: 4 }, // 국물이 탁한 정도
    uCuts: { value: Array.from({ length: CUTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, // x, z, 각도, 반길이
    uDepth: { value: 0.05 },
    uGlass: { value: 0 }, // 속이 비치는 정도 (해파리)
    uMeat: { value: new THREE.Color(0xf6e2d4) },
  };
}
export type FoodState = ReturnType<typeof foodState>;

const DECLARE = /* glsl */ `
  uniform float uCook, uBrown, uGrill, uCoat, uSoak, uLevel, uDeep, uDepth, uTime, uGlass;
  uniform vec3 uSauce, uMurk, uMeat, uSun;
  uniform vec4 uCuts[${CUTS}];
  varying vec3 vCoord, vRest, vWorld;
  varying vec4 vSkin4;
  varying float vUp;
  /** 칼집의 깊이 0~1. 익으면 벌어진다 */
  float cutAt(vec3 p) {
    float k = 0.0;
    for (int i = 0; i < ${CUTS}; i++) {
      vec4 c = uCuts[i];
      if (c.w <= 0.0) continue;
      vec2 d = p.xz - c.xy, n = vec2(cos(c.z), sin(c.z));
      float a = abs(dot(d, n)), b = abs(dot(d, vec2(-n.y, n.x))) / c.w, w = mix(0.009, 0.021, uCook) * (1.0 - 0.75 * b * b);
      k = max(k, b < 1.0 ? 1.0 - smoothstep(0.0, max(w, 1e-4), a) : 0.0);
    }
    return k;
  }`;

/** 갈래마다 색의 농담(shade), 요철(h), 윤기(gloss)를 정한다. q는 무늬 좌표, m은 세기 */
const KINDS = /* glsl */ `
  if (kind == 1) { // 비늘: 뒤로 포개져 눕는다
    vec2 c = q.xy * vec2(46.0, 40.0);
    float keep = 1.0 - smoothstep(0.3, 0.8, max(fwidth(c.x), fwidth(c.y)));
    c.x += 0.5 * mod(floor(c.y), 2.0);
    vec2 f = fract(c) - vec2(0.32, 0.5);
    float edge = length(f * vec2(0.92, 1.05));
    keep *= q.z;
    h = keep * m * 0.0055 * (1.0 - smoothstep(0.08, 0.62, edge));
    shade = 1.0 - keep * m * 0.26 * smoothstep(0.36, 0.58, edge) + keep * m * 0.12 * (1.0 - smoothstep(0.0, 0.3, length(f - vec2(-0.08, 0.1))));
  } else if (kind == 2) { // 조개의 성장선. q.y 자란 정도, q.x 둘레
    float g = q.y * 46.0 + 1.6 * sNoise(vec3(q.x * 2.0, q.y * 9.0, 2.0)), keep = 1.0 - smoothstep(0.35, 1.1, fwidth(g));
    float ridge = pow(0.5 + 0.5 * sin(g * 3.14159), 1.6), big = sNoise(vec3(0.0, q.y * 11.0, 5.0));
    float ray = 0.5 + 0.5 * sin(q.x * 150.0);
    h = m * (keep * 0.0042 * ridge + 0.006 * big + keep * 0.0009 * ray);
    shade = 0.88 + m * (0.2 * keep * (ridge - 0.6) + 0.2 * (big - 0.4)) + 0.05 * keep * ray;
    if (q.z > 0.0) { // 바지락의 천막 무늬
      float s = q.z, t = q.x * 26.0 + 0.8 * sNoise(vec3(q.x * 9.0, q.y * 6.0, s)), zig = abs(fract(t) - 0.5) * 2.0, tent = 0.5 + 0.5 * sin(q.y * 44.0 + zig * 4.4 + s * 3.0 + 2.0 * sNoise(vec3(q.x * 12.0, q.y * 4.0, s + 4.0)));
      float where = smoothstep(0.36, 0.62, sNoise(vec3(q.x * 13.0, q.y * 2.6, s * 1.7)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.075, 0.045), 0.85 * smoothstep(0.5, 0.66, tent) * where * smoothstep(0.1, 0.3, q.y));
    }
  } else if (kind == 3) { // 갑각: 자잘한 돌기와 얼룩
    float keep = 1.0 - smoothstep(0.01, 0.05, fwidth(q.x) + fwidth(q.y) + fwidth(q.z)), n = sNoise(q * 13.0), d = sNoise(q * 62.0);
    h = m * (0.004 * n + keep * 0.0032 * smoothstep(0.62, 0.86, d));
    shade = 0.86 + 0.26 * n + keep * 0.22 * m * smoothstep(0.6, 0.85, d);
  } else if (kind == 4) { // 결이 있는 살
    float keep = 1.0 - smoothstep(0.01, 0.05, fwidth(q.x) + fwidth(q.y) + fwidth(q.z));
    float n = sNoise(q * vec3(9.0, 34.0, 34.0)), k = sNoise(q * 7.0);
    h = m * (keep * 0.003 * n + 0.006 * k) * (0.6 + uCook);
    shade = 0.93 + 0.12 * k + keep * m * 0.12 * (n - 0.5);
  } else if (kind == 5) { // 살의 층과 지방: 결을 가로지르는 흰 막
    float n1 = sNoise(q * 2.6), n2 = sNoise(q * 7.0 + 4.0), away = sqrt((q.z - 0.05) * (q.z - 0.05) + 0.0012);
    // 완만한 V자로 휜 근막이 나란히 늘어선다. 자리마다 굵기와 진하기가 다르다
    float f = q.x * 10.5 + away * 7.5 + away * away * 9.0 + q.y * 5.0 + 1.1 * n1 + 0.3 * n2, tri = abs(fract(f) - 0.5) * 2.0, w = fwidth(f);
    float wide = (0.06 + 0.2 * m * n1) * (0.6 + 0.8 * n2), vein = (1.0 - smoothstep(wide * 0.3, wide + 0.12 + w, tri)) * (0.5 + 0.5 * smoothstep(0.25, 0.6, n2)) * (1.0 - smoothstep(0.7, 1.6, w));
    // 살결: 가늘게 이어지는 실
    float thread = sNoise(vec3(q.x * 12.0 + away * 16.0, q.y * 70.0, q.z * 70.0));
    // 뱃살의 서리 같은 지방
    float frost = smoothstep(0.52, 0.72, sNoise(vec3(q.x * 26.0 + away * 20.0, q.y * 24.0, q.z * 13.0 - q.x * 7.0)) * 0.7 + sNoise(q * 38.0) * 0.3) * smoothstep(0.85, 1.1, m);
    float fat = clamp(vein * min(1.0, m * 1.15) + 0.55 * frost, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.88, 0.8), fat * mix(0.66, 0.28, uCook));
    h = -0.012 * uCook * vein + 0.0018 * thread * (1.0 + uCook) + 0.0012 * fat;
    shade = 0.92 + 0.1 * n1 + 0.12 * (thread - 0.5) - 0.26 * uCook * vein;
  } else if (kind == 6) { // 거친 껍데기와 돌
    float n = sNoise(q * 7.0), d = sNoise(q * 21.0), e = sNoise(q * 60.0);
    h = m * (0.016 * n + 0.009 * d + 0.003 * e);
    shade = 0.62 + 0.42 * n + 0.28 * d;
  } else if (kind == 7) { // 말랑한 살갗: 자잘한 반점
    float keep = 1.0 - smoothstep(0.012, 0.05, fwidth(q.x) + fwidth(q.y) + fwidth(q.z)), n = sNoise(q * 10.0), d = smoothstep(0.62, 0.8, sNoise(q * 58.0));
    h = 0.005 * m * n;
    shade = 0.92 + 0.14 * n - keep * 0.3 * m * d;
  } else if (kind == 8) { // 잎맥. q.x 가운데에서 떨어진 거리, q.y 길이
    float a = abs(q.x), mid = 1.0 - smoothstep(0.0, 0.07, a), s = abs(fract(q.y * 7.0 - a * 2.6) - 0.5) * 2.0, side = 1.0 - smoothstep(0.0, 0.16, s);
    h = -0.004 * m * max(mid, 0.6 * side);
    shade = 0.94 + 0.3 * m * max(mid, 0.5 * side) + 0.12 * (sNoise(q * 9.0) - 0.5);
  } else if (kind == 9) { // 빵과 반죽
    float n = sNoise(q * 8.0), d = sNoise(q * 40.0), e = sNoise(q * 95.0);
    h = m * (0.006 * n + 0.004 * d + 0.002 * e);
    shade = 0.84 + 0.24 * n + 0.14 * m * (d - 0.5);
  } else if (kind == 11) { // 그림을 입힌 생선: 익으면 노릇해지고 눈은 하얘진다
    float n = sNoise(vRest * 9.0) * 0.65 + sNoise(vRest * 31.0) * 0.35;
    vec3 done = diffuseColor.rgb * vec3(0.86, 0.56, 0.3) + vec3(0.045, 0.012, 0.0);
    done = mix(done, vec3(0.2, 0.062, 0.01), smoothstep(0.45, 0.85, n) * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, m > 0.5 ? vec3(0.66, 0.62, 0.54) : done, uCook * (m > 0.5 ? 0.85 : 1.0));
    fGloss = mix(fGloss, 0.62, uCook);
  } else if (kind == 10) { // 진주층: 보는 각도마다 빛깔이 달라진다
    float n = sNoise(q * 6.0), a = dot(normal, normalize(vViewPosition)) * 2.4 + n * 1.9 + q.x * 2.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.72 + 0.42 * cos(6.283 * (a * 0.5 + vec3(0.0, 0.33, 0.62)))), 0.62 * m);
    h = 0.009 * n;
  }`;

/** 재료의 재질. 젖은 정도, 속비침, 노릇함, 튀김옷, 국물에 잠긴 깊이를 한 셰이더로 다룬다 */
export function foodMaterial(state = foodState(), extra: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial {
  const material = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.2, side: THREE.DoubleSide, ...extra }), 'food', (shader) => {
    Object.assign(shader.uniforms, state, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aSkin;\nattribute vec3 aCoord;\n${DECLARE}\n${NOISE}`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vCoord = aCoord; vSkin4 = aSkin; vRest = position; vUp = normal.y;`)
      .replace('#include <project_vertex>', /* glsl */ `
        if (uDepth > 0.0 && aSkin.x > 0.5) transformed.y -= uDepth * cutAt(position) * smoothstep(0.1, 0.45, normal.y);
        if (uCoat > 0.0) transformed += objectNormal * uCoat * (0.012 + 0.036 * sNoise(position * 11.0) + 0.014 * sNoise(position * 29.0));
        #include <project_vertex>
        { vec4 w = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          vWorld = (modelMatrix * w).xyz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECLARE}\n${TOOLS}\nfloat fGloss, fThin;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 q = vCoord;
          int kind = int(vSkin4.x + 0.5);
          float m = vSkin4.w, h = 0.0, shade = 1.0;
          fGloss = vSkin4.y; fThin = vSkin4.z;
          ${KINDS}
          diffuseColor.rgb *= shade;
          float cut = uDepth > 0.0 && kind > 0 ? cutAt(vRest) * smoothstep(0.1, 0.45, vUp) : 0.0;
          if (cut > 0.0) { // 칼집 안쪽은 속살
            h = mix(h, 0.0, cut) - uDepth * 0.8 * cut;
            vec3 inside = mix(uMeat, uMeat * vec3(0.98, 0.95, 0.88) + 0.06, uCook) * (0.82 + 0.25 * sNoise(vRest * 60.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, inside * mix(vec3(1.0), mix(vec3(0.5, 0.2, 0.18), vec3(0.62, 0.42, 0.28), uCook), smoothstep(0.45, 1.0, cut)), smoothstep(0.12, 0.42, cut));
          }
          // 노릇함: 도드라진 곳부터 얼룩덜룩 짙어진다
          float patchy = sNoise(vRest * 9.0) * 0.6 + sNoise(vRest * 27.0) * 0.4, top = 0.45 + 0.55 * abs(vUp);
          float toast = uBrown * smoothstep(0.08, 0.62, patchy * 0.62 + 0.46 * top * uBrown) * (1.0 - 0.75 * cut);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.56, 0.235, 0.065) + vec3(0.05, 0.016, 0.0), 0.95 * toast);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.035, 0.014), 0.55 * uBrown * smoothstep(0.72, 0.98, patchy * top + 0.12 * uBrown));
          if (uGrill > 0.0) { float g = abs(fract((vRest.x + vRest.z * 0.55) * 5.2) - 0.5) * 2.0, bar = (1.0 - smoothstep(0.1, 0.27, g)) * smoothstep(0.25, 0.75, vUp + 0.25 * patchy) * uGrill; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.03, 0.014), 0.86 * bar); h -= 0.006 * bar; fGloss *= 1.0 - 0.4 * bar; }
          if (uSoak > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uSauce * 2.1 + uSauce * 0.18, uSoak * (0.55 + 0.35 * sNoise(vRest * 7.0))); fGloss = mix(fGloss, 0.95, uSoak); }
          if (uCoat > 0.0) { // 튀김옷: 허연 반죽이 바삭한 황금색으로
            float a = sNoise(vRest * 11.0), b = sNoise(vRest * 29.0), c = sNoise(vRest * 75.0);
            vec3 batter = vec3(0.93, 0.84, 0.66), gold = mix(vec3(0.8, 0.36, 0.06), vec3(0.4, 0.13, 0.025), smoothstep(0.35, 0.85, 0.55 * a + 0.5 * b));
            gold = mix(gold, vec3(0.95, 0.58, 0.17), smoothstep(0.55, 0.9, c) * 0.55);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(batter * (0.9 + 0.14 * c), gold, smoothstep(0.1, 1.0, uCook)), smoothstep(0.0, 0.35, uCoat) * (0.94 + 0.06 * a));
            h = 0.014 * a + 0.016 * b + 0.007 * c;
            fGloss = mix(0.62, 0.42, uCook); fThin = 0.15;
          }
          float size = length(dFdx(vViewPosition)) / max(length(dFdx(vRest)), 1e-6);
          normal = emboss(normal, -vViewPosition, h * clamp(size, 0.0, 3.0));
          roughnessFactor = mix(0.86, 0.3, fGloss);
        }`)
      .replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
        #ifdef USE_CLEARCOAT
          clearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.75));
        #endif`)
      .replace('#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
        material.clearcoat = smoothstep(0.35, 0.95, fGloss) * 0.85;
        material.clearcoatRoughness = mix(0.42, 0.12, fGloss);`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if (uGlass > 0.0) diffuseColor.a = mix(1.0, clamp(0.3 + 0.75 * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 1.6) + 0.2 * dot(outgoingLight, vec3(0.333)), 0.0, 0.96), uGlass * smoothstep(0.9, 1.0, fThin));
        #include <opaque_fragment>`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        { // 속비침: 빛을 등진 쪽도 살빛으로 은은히 밝다
          vec3 L = normalize((viewMatrix * vec4(uSun, 0.0)).xyz), E = normalize(vViewPosition);
          float back = pow(clamp(dot(E, -normalize(L + normal * 0.45)), 0.0, 1.0), 3.0), wrap = clamp(0.5 - 0.5 * dot(normal, L), 0.0, 1.0), rim = pow(1.0 - abs(dot(normal, E)), 2.5);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.9, 0.8) * fThin * (0.3 * wrap + 0.9 * back + 0.22 * rim);
        }`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if (vWorld.y < uLevel) { // 잠긴 곳은 깊을수록 국물빛에 묻힌다
          float d = uLevel - vWorld.y;
          outgoingLight = mix(outgoingLight * mix(vec3(1.0), uMurk, 0.5), uMurk * 0.62, 1.0 - exp(-d * uDeep));
        }
        #include <opaque_fragment>`);
  });
  material.userData.state = state;
  return material;
}

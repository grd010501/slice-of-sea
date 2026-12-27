import * as THREE from 'three';
import { TOOLS } from '../core/surface';
import { patch } from '../props/patch';
import { seaUniforms } from '../world/underwater';

/** 해가 있는 쪽. 빛줄기, 그림자, 빛그물이 모두 이 방향을 따른다 */
export const SUN = new THREE.Vector3(0.44, 1, -0.5).normalize();
const vec = (v: THREE.Vector3) => `vec3(${v.toArray().map((n) => n.toFixed(4)).join(', ')})`;

/** 멀어질수록 잠기는 물빛. 위는 밝고 아래는 깊으며 해 쪽은 부옇게 빛난다. 배경과 안개가 같은 식을 쓰므로 경계가 없다 */
export const TINT = /* glsl */ `
  vec3 seaTint(vec3 dir, vec3 horizon) {
    vec3 c = dir.y > 0.0
      ? mix(horizon, horizon * vec3(1.12, 1.2, 1.18) + horizon.b * vec3(0.10, 0.13, 0.12), smoothstep(0.0, 0.75, dir.y))
      : mix(horizon, horizon * vec3(0.4, 0.66, 0.9), smoothstep(0.0, 0.55, -dir.y));
    float sun = max(dot(dir, ${vec(SUN)}), 0.0);
    return c * (1.0 + 0.32 * sun * sun) + horizon.b * vec3(0.24, 0.24, 0.18) * pow(sun, 7.0);
  }`;
/** 물을 지나온 색. 붉은빛이 먼저 사라지고, 멀리서는 물빛만 남는다 */
const VEIL = /* glsl */ `
  vec3 seaVeil(vec3 c, vec3 ray, vec3 horizon, float thick) {
    float d = length(ray);
    c *= exp(-d * vec3(0.026, 0.006, 0.003));
    return mix(c, seaTint(ray / max(d, 1e-4), horizon), 1.0 - exp(-pow(d * thick, 1.55)));
  }`;

// 안개가 있는 장면(바닷속)의 모든 재질에 물빛을 입힌다. 안개가 없는 섬과 로비는 그대로다
const chunk = THREE.ShaderChunk;
chunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif';
chunk.fog_vertex = '#ifdef USE_FOG\n vFogRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
chunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor;\n uniform float fogDensity;\n varying vec3 vFogRay;\n${TINT}${VEIL}\n#endif`;
chunk.opaque_fragment += '\n#ifdef USE_FOG\n gl_FragColor.rgb = seaVeil(gl_FragColor.rgb, vFogRay, sRGBTransferEOTF(vec4(fogColor, 1.0)).rgb, fogDensity);\n#endif';
chunk.fog_fragment = '';

const HASH = /* glsl */ `
  vec2 hash2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.137); p += dot(p, p.yx + 33.33); return fract(vec2((p.x + p.y) * p.x * 7.13, (p.x + p.y) * p.y * 9.71)); }`;
/** 이어 붙여도 표가 나지 않는 무늬들. n은 한 변에 되풀이되는 칸 수 */
const TILED = /* glsl */ `${HASH}
  float tNoise(vec2 p, float n) {
    p *= n; vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define T(o) hash2(mod(i + o, n)).x
    return mix(mix(T(vec2(0.0)), T(vec2(1.0, 0.0)), f.x), mix(T(vec2(0.0, 1.0)), T(vec2(1.0)), f.x), f.y);
  }
  float tFbm(vec2 p, float n) { float s = 0.0, a = 0.5; for (int k = 0; k < 6; k++) { s += a * tNoise(p, n); n *= 2.0; p += 0.37; a *= 0.52; } return s; }
  /** 가까운 두 점까지의 거리 */
  vec2 tCell(vec2 p, float n, float t) {
    p *= n; vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), h = hash2(mod(i + g, n)), r = g + 0.5 + 0.44 * sin(t + 6.2831 * h) - f;
      float d = dot(r, r);
      if (d < a) { b = a; a = d; } else b = min(b, d);
    }
    return sqrt(vec2(a, b));
  }`;

/** 돌: 큰 결, 숭숭 뚫린 구멍, 갈라진 금, 고운 알갱이 */
const STONE = /* glsl */ `
  float high(vec2 p) {
    vec2 w = p + 0.05 * vec2(tFbm(p, 4.0), tFbm(p + 0.5, 4.0));
    float h = 0.9 * tFbm(w, 4.0);
    vec2 big = tCell(w, 7.0, 1.0), small = tCell(w + 0.31, 19.0, 2.0);
    float some = smoothstep(0.42, 0.62, tFbm(p + 0.2, 3.0));
    h -= 0.42 * some * (1.0 - smoothstep(0.12, 0.42, big.x));
    h -= 0.2 * (1.0 - smoothstep(0.08, 0.36, small.x)) * smoothstep(0.35, 0.6, tFbm(p + 0.7, 5.0));
    vec2 bent = p + 0.16 * vec2(tFbm(p + 0.3, 5.0), tFbm(p + 0.8, 5.0)) + 0.03 * vec2(tNoise(p, 16.0), tNoise(p + 0.4, 16.0));
    vec2 crack = tCell(bent + 0.13, 4.0, 0.4);
    h -= 0.2 * (1.0 - smoothstep(0.0, 0.05, crack.y - crack.x)) * smoothstep(0.44, 0.62, tFbm(p + 0.45, 4.0)); // 드문드문 갈라진 금
    return h + 0.12 * tFbm(p, 40.0);
  }
  float tone(vec2 p) { return tFbm(p + 0.6, 5.0); }
  const float STEEP = 0.055;`;
/** 모래: 물결 자국과 알갱이 */
const SAND = /* glsl */ `
  float high(vec2 p) {
    float bend = tFbm(p, 3.0) * 1.5 + 0.35 * tNoise(p, 9.0);
    float wave = 0.5 + 0.5 * sin(6.2831 * (p.y * 11.0 + p.x * 2.0 + bend * 1.6));
    return 0.34 * pow(wave, 1.6) * (0.45 + 0.75 * tFbm(p + 0.4, 3.0)) + 0.1 * tFbm(p, 32.0) + 0.05 * tNoise(p, 230.0);
  }
  float tone(vec2 p) { return tNoise(p, 256.0) * 0.5 + tFbm(p + 0.1, 6.0) * 0.5; }
  const float STEEP = 0.04;`;

const FLAT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const net = { value: null as THREE.Texture | null };
const stone = { value: null as THREE.Texture | null };
const sand = { value: null as THREE.Texture | null };
export const caustics = net;

/** 무늬를 그림 파일 대신 처음 한 번 그려 둔다. xy 기울기, z 높이, w 얼룩 */
export function createPatterns(renderer: THREE.WebGLRenderer) {
  const target = (size: number) => new THREE.WebGLRenderTarget(size, size, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, depthBuffer: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), camera = new THREE.Camera();
  quad.frustumCulled = false;
  const draw = (to: THREE.WebGLRenderTarget, material: THREE.ShaderMaterial) => {
    const before = renderer.getRenderTarget(), auto = renderer.autoClear;
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(quad, camera);
    renderer.setRenderTarget(before);
    renderer.autoClear = auto;
  };
  const once = (body: string, size: number) => {
    const to = target(size), material = new THREE.ShaderMaterial({ vertexShader: FLAT, depthTest: false, fragmentShader: /* glsl */ `
      varying vec2 vUv; ${TILED}${body}
      void main() {
        const float e = 1.0 / ${size.toFixed(1)};
        float h = high(vUv), x = high(vUv + vec2(e, 0.0)) - h, y = high(vUv + vec2(0.0, e)) - h;
        vec3 n = normalize(vec3(-vec2(x, y) * STEEP / e, 1.0));
        gl_FragColor = vec4(n.xy * 0.5 + 0.5, clamp(h, 0.0, 1.0), tone(vUv));
      }` });
    draw(to, material);
    material.dispose();
    return to.texture;
  };
  stone.value = once(STONE, 1024);
  sand.value = once(SAND, 1024);

  // 수면이 모은 빛의 그물. 매 프레임 한 장을 그려 모든 재질이 함께 쓴다
  const web = target(512), live = new THREE.ShaderMaterial({ uniforms: { uTime: seaUniforms.uTime }, vertexShader: FLAT, depthTest: false, fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform float uTime; ${TILED}
    float line(vec2 p) {
      p += 0.018 * vec2(sin(6.2831 * (p.y * 2.0 + 0.03 * uTime)) + 0.6 * sin(6.2831 * (p.y * 5.0 + p.x * 2.0 - 0.05 * uTime)), cos(6.2831 * (p.x * 2.0 - 0.04 * uTime)) + 0.6 * cos(6.2831 * (p.x * 4.0 - p.y * 3.0 + 0.045 * uTime)));
      vec2 a = tCell(p, 6.0, uTime * 0.62), b = tCell(p + 0.4, 10.0, 2.0 + uTime * 0.8);
      float thick = exp(-(a.y - a.x) * 8.5), thin = exp(-(b.y - b.x) * 9.0);
      return thick * thick * 0.62 + 0.2 * thin * thin + 0.42 * thick * thin + 0.1 * thick;
    }
    void main() { // 물이 빛을 나누어 가장자리에 옅은 무지개가 진다
      gl_FragColor = vec4(line(vUv + 0.0011), line(vUv), line(vUv - 0.0011), 1.0);
    }` });
  net.value = web.texture;
  return { update: () => draw(web, live) };
}

/** 물속 빛: 햇빛에 실린 빛그물과, 밤에 스스로 은은히 빛나는 색. cut이면 눈앞에 바짝 붙은 것이 비쳐 보인다 */
export function seabedLight<T extends THREE.MeshStandardMaterial>(material: T, glow = 0.12, cut = false): T {
  material.transparent ||= cut;
  return patch(material, `seabed${glow}${cut}`, (shader) => {
    Object.assign(shader.uniforms, { uNight: seaUniforms.uNight, uNet: net });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBed;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec4 bed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          bed = instanceMatrix * bed;
        #endif
        vBed = (modelMatrix * bed).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBed;\nuniform float uNight;\nuniform sampler2D uNet;')
      .replace('#include <opaque_fragment>', cut ? /* glsl */ `
        diffuseColor.a *= 1.0 - 0.94 * smoothstep(2.9, 1.0, distance(vBed, cameraPosition));
        #include <opaque_fragment>` : '#include <opaque_fragment>')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        vec2 lp = vBed.xz - vBed.y * ${`vec2(${(SUN.x / SUN.y).toFixed(4)}, ${(SUN.z / SUN.y).toFixed(4)})`};
        vec3 net = texture2D(uNet, lp * 0.105).rgb;
        reflectedLight.directDiffuse *= 0.46 + 3.3 * net;`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * mix(${glow.toFixed(3)}, ${(glow * 2.2).toFixed(3)}, uNight);`);
  });
}

/** 밤이면 파란 점이 빛나는 몸. 점광원 없이 재질의 밝기로만 나타낸다. `seabedLight`를 입힌 재질에 쓴다 */
export function nightGlow<T extends THREE.MeshStandardMaterial>(material: T): T {
  return patch(material, 'nightglow', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        float lamp = smoothstep(0.3, 0.8, vColor.b - vColor.r);
        float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.16, 0.42, 0.95), uNight);
        totalEmissiveRadiance += uNight * mix(vec3(0.0, 0.07, 0.3) + rim * vec3(0.02, 0.4, 1.1), vec3(0.35, 2.0, 3.6), lamp);`);
  });
}

/** 동굴 안의 빛: 천장 틈과 입구에서 번지는 빛, 은은하게 빛나는 이끼(정점 색의 파랑). 점광원을 쓰지 않고 재질이 스스로 계산한다. spots는 [x, y, z, 번지는 거리, 색] */
export function grottoLight<T extends THREE.MeshStandardMaterial>(material: T, spots: [number, number, number, number, number][], moss: boolean): T {
  const c = new THREE.Color(), f = (v: number) => v.toFixed(3);
  return patch(material, `grotto${moss}${spots.length}`, (shader) => {
    Object.assign(shader.uniforms, { uStone: stone, uTime: seaUniforms.uTime });
    if (!shader.fragmentShader.includes('uniform sampler2D uStone') && !shader.fragmentShader.includes('uSand, uStone')) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uStone;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        {
          vec3 n = inverseTransformDirection(normal, viewMatrix), sum = vec3(0.0), d;
          ${spots.map(([x, y, z, r, color]) => { c.set(color); return `d = vec3(${f(x)}, ${f(y)}, ${f(z)}) - vBed; sum += vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)}) * (0.3 + 0.7 * max(dot(n, normalize(d)), 0.0)) / (1.0 + dot(d, d) / ${f(r * r)});`; }).join('\n')}
          totalEmissiveRadiance += diffuseColor.rgb * sum * mix(vec3(1.0), vec3(0.24, 0.36, 0.6), uNight);
          ${moss ? /* glsl */ `
          vec2 q = vBed.xz + vBed.y * vec2(0.7, -0.6);
          vec4 wide = texture2D(uStone, q * 0.063), fine = texture2D(uStone, q * 0.46 + 0.2);
          float some = vColor.b * smoothstep(0.5, 0.6, wide.w + 0.2 * (fine.w - 0.5) + 0.05 * n.y), bead = smoothstep(0.3, 0.75, texture2D(uStone, q * 1.7).z);
          vec3 shine = mix(vec3(0.05, 0.62, 0.42), vec3(0.12, 0.42, 0.95), smoothstep(0.35, 0.65, texture2D(uStone, q * 0.021 + 0.5).w));
          totalEmissiveRadiance += shine * some * (0.1 + 0.75 * bead * bead) * (0.82 + 0.18 * sin(uTime * 0.7 + vBed.x * 0.4 + vBed.z * 0.3));` : ''}
        }`);
  });
}

/** 스스로 빛나는 부분이 있는 몸(손전등고기의 눈 밑, 진주). 질감 번호(aSkin) 5가 빛나는 곳이고, 밝기는 aBeat.z로 받는다 */
export function lampLight<T extends THREE.MeshStandardMaterial>(material: T): T {
  return patch(material, 'lamp', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('attribute vec2 aBeat;', 'attribute vec3 aBeat;\nvarying float vLamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = step(4.5, aSkin) * aBeat.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLamp;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vLamp * 1.9;');
  });
}

const TRI = /* glsl */ `
  /** 세 방향에서 비춘 무늬를 섞는다. n은 무늬만큼 기울어진 법선, xy는 높이와 얼룩 */
  vec2 wrapStone(sampler2D map, vec3 q, vec3 w, inout vec3 n, float deep) {
    vec4 a = texture2D(map, q.zy), b = texture2D(map, q.xz), c = texture2D(map, q.xy);
    vec2 na = (a.xy * 2.0 - 1.0) * deep, nb = (b.xy * 2.0 - 1.0) * deep, nc = (c.xy * 2.0 - 1.0) * deep;
    n = normalize(n + vec3(0.0, na.y, na.x) * w.x + vec3(nb.x, 0.0, nb.y) * w.y + vec3(nc.x, nc.y, 0.0) * w.z);
    return a.zw * w.x + b.zw * w.y + c.zw * w.z;
  }`;

/** 바위. 정점 색은 (옅은 정도, 그늘, 이끼) */
export function stoneMaterial(cut: boolean): THREE.MeshStandardMaterial {
  return patch(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.03, cut), 'stone', (shader) => {
    shader.uniforms.uStone = stone;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uStone;\n${TRI}`)
      .replace('#include <color_fragment>', 'vec3 kind = vColor.rgb;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 n = inverseTransformDirection(normal, viewMatrix), w = pow(abs(n), vec3(4.0));
          w /= w.x + w.y + w.z;
          float up = n.y;
          vec2 s = wrapStone(uStone, vBed * 0.27, w, n, 1.6), d = wrapStone(uStone, vBed.zxy * 0.95 + 0.4, w.yzx, n, 0.0);
          vec4 broad = texture2D(uStone, vBed.xz * 0.041 + 0.2);
          float high = s.x * 0.72 + d.x * 0.28, pale = kind.r;
          float lit = smoothstep(0.3, 0.78, up + (high - 0.42) * 0.9); // 해를 받아 바랜 윗면
          float band = texture2D(uStone, vec2(vBed.y * 0.19 + broad.w * 0.1, 0.37)).z; // 가로로 쌓인 층
          vec3 cream = mix(vec3(0.94, 0.86, 0.74), vec3(0.95, 0.77, 0.74), smoothstep(0.35, 0.65, s.y));
          vec3 shade = mix(mix(vec3(0.23, 0.25, 0.47), vec3(0.46, 0.29, 0.3), smoothstep(0.36, 0.62, broad.w)), vec3(0.62, 0.56, 0.7), pale);
          shade *= 0.74 + 0.75 * smoothstep(0.2, 0.6, band);
          vec3 c = mix(shade, cream, lit * mix(0.92, 1.0, pale));
          float moss = min(kind.b, 1.0) * smoothstep(0.5, 0.64, broad.w + 0.3 * (d.y - 0.5) + 0.07 * up) * smoothstep(-0.1, 0.55, up);
          c = mix(c, mix(vec3(0.13, 0.38, 0.24), vec3(0.5, 0.68, 0.27), smoothstep(0.3, 0.7, d.y + 0.35 * lit - 0.1)), moss * 0.88);
          c *= mix(0.42, 1.12, smoothstep(0.12, 0.5, high)) * (0.86 + 0.28 * d.y);
          diffuseColor.rgb = c * kind.g;
          roughnessFactor = mix(0.94, 0.72, lit * (1.0 - moss));
          normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
        }`);
  });
}

/**
 * 동굴의 바위 (참고 사진 둘). 정점 색은 바위와 같이 (옅은 정도, 그늘, 이끼)이고, aMix는 (둘레의 산호가 비추는 빛, 모래).
 * 앞쪽 방은 짙은 청록, 하트 천장의 방과 깊은 방은 남보랏빛이다. 윗면은 이끼, 모서리는 옥빛으로 밝다
 */
export function caveStone(cut: boolean): THREE.MeshStandardMaterial {
  return patch(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.05, cut), 'cavestone', (shader) => {
    shader.uniforms.uStone = stone;
    shader.uniforms.uSand = sand;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMix;\nvarying vec2 vMix;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vMix;\nuniform sampler2D uSand, uStone;\n${TRI}`)
      .replace('#include <color_fragment>', 'vec3 kind = vColor.rgb;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 n = inverseTransformDirection(normal, viewMatrix), w = pow(abs(n), vec3(4.0));
          w /= w.x + w.y + w.z;
          float up = n.y;
          vec2 s = wrapStone(uStone, vBed * 0.21, w, n, 2.1), d = wrapStone(uStone, vBed.zxy * 0.8 + 0.4, w.yzx, n, 0.0);
          vec4 broad = texture2D(uStone, vBed.xz * 0.037 + 0.2);
          float high = s.x * 0.7 + d.x * 0.3, lit = smoothstep(0.25, 0.85, up + (high - 0.42) * 1.1);
          float blue = max(smoothstep(-22.0, -36.0, vBed.z) * smoothstep(26.0, 14.0, vBed.x), smoothstep(-30.0, -42.0, vBed.x)); // 남보랏빛 방
          float band = texture2D(uStone, vec2(vBed.y * 0.12 + broad.w * 0.12, 0.37)).z;
          vec3 dark = mix(vec3(0.05, 0.17, 0.2), mix(vec3(0.05, 0.07, 0.26), vec3(0.24, 0.09, 0.42), smoothstep(0.42, 0.58, texture2D(uStone, vBed.xy * 0.045 + vBed.z * 0.03).w)), blue);
          vec3 pale = mix(vec3(0.24, 0.5, 0.5), vec3(0.42, 0.52, 0.9), blue);
          vec3 c = mix(dark, pale, smoothstep(0.3, 0.75, high) * (0.45 + 0.4 * band) + 0.25 * kind.r);
          c = mix(c, mix(vec3(0.5, 0.86, 0.8), vec3(0.62, 0.9, 0.94), blue), lit * (0.45 + 0.25 * blue)); // 빛을 받은 윗면
          float moss = min(kind.b, 1.0) * smoothstep(0.32, 0.5, broad.w + 0.5 * (d.y - 0.5) + 0.32 * up - 0.12 * blue) * smoothstep(-0.25, 0.45, up + 0.25 * kind.b);
          vec4 leaf = texture2D(uStone, vBed.xz * 1.9 + vBed.y), blade = texture2D(uStone, vBed.xz * 0.52 + 0.31);
          vec3 turf = mix(vec3(0.02, 0.15, 0.12), mix(vec3(0.07, 0.42, 0.27), vec3(0.4, 0.62, 0.17), smoothstep(0.42, 0.66, blade.w)), smoothstep(0.2, 0.62, leaf.z * 0.7 + blade.z * 0.4));
          turf += vec3(0.42, 0.62, 0.2) * smoothstep(0.62, 0.8, leaf.z) * 0.5;
          turf = mix(turf, mix(vec3(0.05, 0.3, 0.42), vec3(0.5, 0.92, 0.86), smoothstep(0.25, 0.7, leaf.z * 0.6 + blade.z * 0.5)), blue * smoothstep(0.62, 0.44, blade.w)); // 남보랏빛 방의 윗면은 옥빛이 섞인다
          c = mix(c, turf, moss * 0.92);
          c *= mix(mix(0.4, 0.66, blue), 1.12, smoothstep(0.1, 0.5, high)) * mix(1.0, 0.62 + 0.75 * smoothstep(0.25, 0.6, band), 0.75 * (1.0 - abs(up)));
          n = normalize(n + vec3(leaf.x - 0.5, 0.0, leaf.y - 0.5) * 1.6 * moss);
          float bare = smoothstep(0.36, 0.62, vMix.y + 0.5 * (blade.w - 0.5) + 0.36 * (leaf.z - 0.45)); // 모래가 드러난 길
          if (bare > 0.0) {
            vec2 p = vBed.xz, q = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
            vec4 a = texture2D(uSand, q * 0.19 + broad.xy * 0.12), b = texture2D(uSand, p * 0.61);
            vec3 grain = mix(vec3(0.41, 0.53, 0.48), vec3(0.66, 0.68, 0.59), smoothstep(0.05, 0.5, a.z)) * (0.84 + 0.3 * b.w);
            vec3 flat1 = normalize(vec3(a.x * 2.0 - 1.0, 1.4, a.y * 2.0 - 1.0) + vec3(b.x - 0.5, 0.0, b.y - 0.5) * 0.5);
            c = mix(c, grain, bare);
            n = normalize(mix(n, flat1, bare));
          }
          diffuseColor.rgb = c * kind.g;
          roughnessFactor = mix(0.95, 0.7, lit * (1.0 - moss));
          normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
          vec3 web = texture2D(uNet, vBed.xz * 0.115 + vBed.y * 0.05).rgb;
          totalEmissiveRadiance += (diffuseColor.rgb + 0.03) * vMix.x * vec3(0.25, 0.95, 0.92) * 0.85
            + diffuseColor.rgb * web * smoothstep(0.2, 0.8, up) * (0.3 + 0.5 * bare) * mix(vec3(0.5, 0.95, 0.9), vec3(0.16, 0.3, 0.55), uNight); // 그늘에서도 물그물 빛이 어린다
          totalEmissiveRadiance += mix(vec3(0.02, 0.16, 0.15), vec3(0.04, 0.42, 0.52), blue) * smoothstep(0.5, 0.74, high) * lit * 0.7 * mix(1.0, 0.45, uNight);
        }`);
  });
}

/** 바닥. 희고 민트빛이 도는 모래에 푸른 이끼가 드문드문 깔린다 */
export function sandMaterial(): THREE.MeshStandardMaterial {
  return patch(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.05), 'bed', (shader) => {
    shader.uniforms.uSand = sand;
    shader.uniforms.uStone = stone;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSand, uStone;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec2 p = vBed.xz;
          vec4 broad = texture2D(uStone, p * 0.021), mid = texture2D(uStone, p * 0.13 + 0.3);
          vec2 turn = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
          vec4 a = texture2D(uSand, turn * 0.17 + broad.xy * 0.12), b = texture2D(uSand, p * 0.61);
          float weed = smoothstep(0.52, 0.66, broad.w + 0.34 * (mid.w - 0.5));
          vec3 n = inverseTransformDirection(normal, viewMatrix);
          vec2 g = (a.xy * 2.0 - 1.0) * vec2(1.0) * (1.0 - 0.7 * weed) + (b.xy * 2.0 - 1.0) * 0.35 + (mid.xy * 2.0 - 1.0) * weed * 0.4;
          n = normalize(n + vec3(g.x, 0.0, g.y) * 0.9);
          vec3 c = mix(vec3(0.5, 0.71, 0.7), vec3(0.8, 0.88, 0.81), smoothstep(0.08, 0.5, a.z + 0.3 * (broad.z - 0.3))) * (0.9 + 0.2 * b.w);
          c = mix(c, mix(vec3(0.1, 0.42, 0.42), vec3(0.4, 0.68, 0.38), smoothstep(0.35, 0.65, mid.w)) * (0.65 + 0.8 * mid.z), weed * 0.72);
          diffuseColor.rgb = c * vColor.rgb;
          normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
        }`);
  });
}

/** 산호. 겉이 오톨도톨하고, 얇은 끝과 가장자리로 빛이 배어 나온다 */
export function coralMaterial(cut: boolean): THREE.MeshStandardMaterial {
  return patch(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), 0.16, cut), 'coral', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSkin;\n${TOOLS}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          float fine = 1.0 - smoothstep(0.004, 0.016, max(fwidth(vSkin.x), max(fwidth(vSkin.y), fwidth(vSkin.z))));
          float bud = sNoise(vSkin * 52.0);
          normal = emboss(normal, -vViewPosition, 0.007 * fine * bud);
          float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          diffuseColor.rgb *= 1.0 + fine * 0.34 * (bud - 0.5);
          totalEmissiveRadiance += diffuseColor.rgb * (0.1 + 0.5 * edge * edge) * mix(vec3(1.0), vec3(1.0, 0.85, 1.1), edge);
        }`);
  });
}

import * as THREE from 'three';
import { FIELD, WATER_COLORS, type WaterColor } from '../config';
import { TRADE, hullDistance, waterlineDistance } from '../props/layout';
import { CORE, PLANET, RADIUS, TOP, planetGeometry, ringsOf, unfold } from './planet';
import { Ripples } from './ripples';
import { terrainHeight } from './terrain';
import { seaUniforms } from './underwater';
import { SAMPLE_FIELD } from './water-glsl';
import { WaveField } from './wavefield';

/** 수면의 자리. rel은 꼭대기에서 펼친 좌표, up은 그 자리의 위쪽 */
const SPOT = /* glsl */ `
  uniform sampler2D uField, uHeight, uHome, uFar;
  uniform vec4 uFarAt; // 행성의 다른 곳을 눌렀을 때 생기는 파동의 가운데와 세기
  uniform float uHomeOn;
  float inHome(vec2 rel) { vec2 e = smoothstep(5.95, 5.4, abs(rel)); return e.x * e.y; }
  /** 섬 둘레의 바닥 높이. 멀리서는 깊은 바다로 본다 */
  vec4 bedAt(vec2 rel) { return mix(vec4(-1.3, 9.0, 9.0, 0.0), texture2D(uHeight, rel / TILE + 0.5), inHome(rel)); }
  /** 펼친 좌표의 기울기를 그 자리의 땅에 눕힌다 */
  vec3 lay(vec2 g, vec3 up) { vec3 v = vec3(g.x, 0.0, g.y); return v - dot(v, up) / max(1.0 + up.y, 0.02) * (up + vec3(0.0, 1.0, 0.0)); }
  /** 그 자리의 위쪽이 y가 되도록 방향을 돌린다 */
  vec3 stand(vec3 v, vec3 up) { vec3 h = up + vec3(0.0, 1.0, 0.0); return v - dot(v, h) / max(h.y, 0.02) * h + 2.0 * dot(v, up) * vec3(0.0, 1.0, 0.0); }
  /** 누른 곳을 가운데로 하는 평면의 좌표 */
  vec2 farAt(vec3 p, out vec3 t1, out vec3 t2) {
    vec3 n = normalize(uFarAt.xyz - CORE), d = p - uFarAt.xyz;
    t1 = normalize(cross(n, vec3(0.31, 0.2, 0.93))); t2 = cross(n, t1);
    return dot(d, n) < -3.0 ? vec2(99.0) : vec2(dot(d, t1), dot(d, t2));
  }`;

const vertexShader = /* glsl */ `
  attribute vec2 aFlat;
  varying vec3 vWorld, vUp;
  varying vec2 vRel;
  varying float vSurface;
  ${PLANET}
  ${SPOT}
  void main() {
    vRel = aFlat - vec2(${TOP.x.toFixed(3)}, ${TOP.z.toFixed(3)});
    vUp = normal;
    vec2 uv = vRel / TILE + 0.5;
    // 물가로 갈수록 파도가 잦아든다
    float shoal = mix(0.35, 1.0, smoothstep(0.0, 0.7, -bedAt(vRel).r));
    float h = textureLod(uField, uv, 2.0).b;
    if (uHomeOn > 0.0) h += textureLod(uHome, uv, 0.0).b * inHome(vRel);
    if (uFarAt.w > 0.0) { vec3 a, b; vec2 q = farAt(position, a, b) / TILE + 0.5; if (abs(q.x - 0.5) < 0.5 && abs(q.y - 0.5) < 0.5) h += textureLod(uFar, q, 0.0).b; }
    vSurface = h * shoal;
    vWorld = position + normal * vSurface;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uScene, uDepth, uMirror;
  uniform mat4 uInvViewProj, uMirrorMatrix, projectionMatrix;
  uniform vec2 uResolution;
  uniform vec3 uAbsorb, uDeep, uSun;
  uniform float uGuest;
  uniform float uTime, uNight, uDusk;
  varying vec3 vWorld, vUp;
  varying vec2 vRel;
  varying float vSurface;
  ${PLANET}
  ${SPOT}
  ${SAMPLE_FIELD}

  /**
   * 행성을 덮는 파도. xy: 기울기(펼친 좌표), w: 기울기 제곱, big: 잔물결을 뺀 큰 물결.
   * 펼친 좌표는 멀어질수록 옆으로 눌리므로, 허리께에서는 띠처럼 두른 무늬로 바꿔 간다
   */
  vec4 waves(out vec2 big) {
    float s = length(vRel), band = smoothstep(12.5, 17.0, s);
    vec2 e = vRel / max(s, 1e-4), a = vec2(-e.y, e.x);
    vec4 f = vec4(0.0);
    big = vec2(0.0);
    if (band < 1.0) {
      vec2 uv = vRel / TILE + 0.5;
      f = smoothSample(uField, uv) * (1.0 - band);
      big = texture2D(uField, uv, 3.5).xy * (1.0 - band);
    }
    if (band > 0.0) {
      float turn = atan(e.y, e.x) / 6.283185, other = fract(turn); // 이음매가 없는 쪽을 고른다
      vec2 uv = vec2((fwidth(turn) <= fwidth(other) + 1e-5 ? turn : other) * 7.0, s / TILE);
      vec4 g = smoothSample(uField, uv);
      vec2 b = texture2D(uField, uv, 3.5).xy;
      f += vec4(a * g.x + e * g.y, g.zw) * band;
      big += (a * b.x + e * b.y) * band;
    }
    return f;
  }

  vec3 scenePosition(vec2 uv) {
    vec4 p = uInvViewProj * vec4(vec3(uv, texture2D(uDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }

  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
               mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }

  // 스튜디오 하늘. 위쪽에 크고 부드러운 조명판이 있어 물결에 결이 비친다
  vec3 studio(vec3 r) {
    float tall = r.y;
    vec3 c = mix(vec3(0.66, 0.78, 0.82), vec3(0.50, 0.74, 0.92), smoothstep(0.0, 0.9, tall));
    vec3 dark = mix(vec3(0.055, 0.075, 0.16), vec3(0.02, 0.035, 0.1), smoothstep(0.0, 0.9, tall));
    vec3 glow = mix(vec3(1.0, 0.52, 0.27), vec3(0.62, 0.42, 0.58), smoothstep(0.05, 0.85, tall)); // 노을 진 하늘
    c = mix(c, glow, uDusk * 0.8);
    c = mix(c, dark, uNight);
    return c + mix(vec3(1.0, 0.97, 0.92), vec3(0.16, 0.22, 0.4), uNight) * 0.45 * smoothstep(0.55, 1.0, dot(r, normalize(vec3(-0.35, 0.9, -0.25))));
  }

  // 거칠기에 따라 퍼지는 하이라이트 (GGX)
  float highlight(vec3 n, vec3 h, float a2) {
    float c = max(dot(n, h), 0.0);
    float d = c * c * (a2 - 1.0) + 1.0;
    return a2 / (3.14159 * d * d);
  }

  void main() {
    vec3 up = normalize(vUp);
    vec2 xz = vRel;
    vec3 rd = normalize(vWorld - cameraPosition);
    float viewZ = -(viewMatrix * vec4(vWorld, 1.0)).z;
    vec4 near = bedAt(xz);
    float depth = vSurface - near.r;

    // 1) 법선: 파도와 클릭 파동
    float calm = smoothstep(-0.05, 0.6, depth), stir = 0.0;
    vec2 big;
    vec4 f = waves(big);
    // 화면에서 너무 작아 뭉개진 잔물결은 조각내지 않고 부드러운 광택으로 바꾼다
    float rough = 0.006 + 2.0 * max(f.a - dot(f.xy, f.xy), 0.0) * calm;
    if (uHomeOn > 0.0) {
      float inside = inHome(xz);
      if (inside > 0.0) { vec4 g = cubic(uHome, xz / TILE + 0.5) * inside; f.xy += g.xy; big += g.xy; stir = g.a; }
    }
    vec3 slope = lay(f.xy * calm, up), wide = lay(mix(f.xy, big, 0.8) * calm, up); // wide: 굴절용. 잔물결을 뺀 큰 물결만 따라가 물속 윤곽이 찢어지지 않는다
    if (uFarAt.w > 0.0) {
      vec3 t1, t2; vec2 q = farAt(vWorld, t1, t2);
      if (max(abs(q.x), abs(q.y)) < 5.95) { vec4 g = cubic(uFar, q / TILE + 0.5); vec3 d = t1 * g.x + t2 * g.y; d -= up * dot(d, up); slope += d; wide += d; stir = max(stir, g.a); }
    }
    vec3 n = normalize(up - slope), lens = normalize(up - wide);

    // 2) 굴절: 물결 기울기만큼 뒤 화면을 밀어 읽는다
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec3 hit = scenePosition(uv);
    float exitD = leaves(vWorld - up * 0.02, rd);
    float len = min(distance(hit, vWorld), exitD);
    vec3 bend = (viewMatrix * vec4(lens - up, 0.0)).xyz;
    vec2 offset = -bend.xy * 0.42 * min(len, 1.6) * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 0.5 / viewZ;
    vec3 hit2 = scenePosition(clamp(uv + offset, 0.001, 0.999));
    float z2 = -(viewMatrix * vec4(hit2, 1.0)).z;
    // 물 앞이나 물 위의 물체가 가까워지면 굴절을 서서히 거둔다 (번짐과 끊김 방지)
    float keep = smoothstep(0.0, 0.25, z2 - viewZ) * (1.0 - smoothstep(-0.12, 0.04, above(hit2)));
    uv = clamp(uv + offset * keep, 0.001, 0.999);
    hit = scenePosition(uv);
    len = min(distance(hit, vWorld), exitD);
    vec3 behind = texture2D(uScene, uv).rgb;

    // 3) 깊이별 흡수: 시선 거리 + 햇빛이 내려온 깊이
    float sunPath = len < exitD - 0.01 ? clamp(-above(hit), 0.0, 3.0) * 0.6 : 0.7;
    // 비탈은 곧장 내려다보게 되어 물이 얇아 보인다. 비스듬히 볼 때만큼 두껍게 쳐서 섬 둘레와 같은 물빛으로 맞춘다
    float slant = 1.0 + 0.55 * smoothstep(0.5, 0.95, dot(-rd, up)) * smoothstep(0.985, 0.88, up.y);
    vec3 T = exp(-uAbsorb * (len + sunPath) * slant);
    vec3 glow = mix(vec3(1.0), vec3(0.09, 0.13, 0.26), uNight) * mix(vec3(1.0), vec3(1.25, 0.66, 0.66), uDusk); // 밤에는 물 스스로의 빛이 줄고, 노을에는 붉게 물든다
    vec3 deep = uDeep * glow;
    vec3 color = behind * T * mix(vec3(1.0), vec3(1.2, 0.84, 0.8), uDusk) + deep * (1.0 + 1.6 * vSurface) * (1.0 - T);

    // 4) 물결의 명암과 해안 거품
    vec3 toSun = uSun - up * dot(uSun, up);
    {
      float body = smoothstep(0.05, 0.6, depth);
      float lit = dot(n, toSun / max(length(toSun), 0.25)) / 0.3;
      lit = lit / sqrt(1.0 + lit * lit); // 부드럽게 눌러 경계가 생기지 않는다
      color *= 1.0 + 0.24 * lit * body;
      color += (deep * 0.5 + 0.05 * glow) * 0.3 * max(lit, 0.0) * max(lit, 0.0) * body;

      float drift = vnoise(xz * 1.6 + uTime * 0.05) * 0.65 + vnoise(xz * 4.3 - uTime * 0.07) * 0.35;
      float swash = 0.008 + 0.035 * drift + 0.012 * sin(uTime * 1.15 + drift * 7.0);
      float foam = 0.8 * smoothstep(swash + 0.03, swash - 0.03, depth); // 물가를 덮는 얇은 거품
      float ring = (depth - swash - 0.12 - 0.05 * sin(uTime * 0.7 + drift * 4.0)) / 0.03;
      foam += 0.22 * exp(-ring * ring) * smoothstep(0.35, 0.75, drift); // 물러나며 남긴 옅은 띠
      float hull = min(near.g, near.b + (1.0 - uGuest) * 1.2) - 0.02 * sin(uTime * 1.6 + drift * 9.0); // 기둥과 선체 둘레
      foam += (0.25 + 0.4 * drift) * smoothstep(0.075, 0.0, hull);
      color = mix(color, vec3(0.93, 0.95, 0.93) * mix(vec3(1.0), vec3(0.16, 0.22, 0.4), uNight) * mix(vec3(1.0), vec3(1.05, 0.8, 0.7), uDusk), clamp(foam, 0.0, 0.9));
    }

    // 5) 반사와 반짝임
    float cosV = clamp(dot(-rd, n), 0.0, 1.0);
    float F = 0.025 + 0.975 * pow(1.0 - cosV, 5.0);
    vec3 r = reflect(rd, n);
    float tall = dot(r, up);
    r += up * (abs(tall) - tall);
    // 하늘과 조명은 어디서나 그 자리의 머리 위에 있는 것으로 본다. 그래야 섬 앞과 행성 옆구리의 물빛이 같다
    vec3 sky = studio(stand(r, up));
    float level = 1.0 - smoothstep(4.0, 5.6, length(xz)); // 섬 둘레의 평평한 수면에만 비친다
    if (level > 0.0) {
      // 섬과 배가 비친 모습. 물결 기울기만큼 흔들리고, 거칠수록 하늘빛에 묻힌다
      vec4 m = uMirrorMatrix * vec4(vWorld.x + n.x * 0.35, 0.0, vWorld.z + n.z * 0.35, 1.0);
      vec4 image = texture2D(uMirror, m.xy / m.w) * level;
      sky = sky * (1.0 - image.a) + image.rgb;
    }
    color = mix(color, sky, min(F, 0.65));
    float spec = highlight(n, normalize(uSun - rd), rough) * 0.03 * mix(0.1, 1.0, smoothstep(0.84, 0.985, up.y)); // 비탈에서는 해가 정면으로 비치므로 눈부시지 않게 누른다
    {
      // 스튜디오 뒤쪽 조명: 어느 방향에서 봐도 마루가 은은하게 빛난다
      vec3 along = rd - up * dot(rd, up);
      vec3 back = normalize(along / max(length(along), 1e-3) * 0.42 + up * 0.91);
      spec += highlight(n, normalize(back - rd), rough + 0.006) * 0.003;
    }
    color += mix(vec3(1.0, 0.96, 0.88), vec3(0.4, 0.5, 0.8), uNight) * spec / (1.0 + 0.9 * spec);
    float rim = 0.55 * pow(1.0 - clamp(dot(-rd, up), 0.0, 1.0), 5.0);
    color += (uDeep * 0.35 + 0.16) * mix(vec3(1.0), vec3(0.16, 0.25, 0.42), uNight) * mix(vec3(1.0), vec3(1.5, 0.95, 0.8), uDusk) * rim; // 둘레를 감싸는 밝은 젤리 테두리

    // 밤바다: 물결이 이는 자리에서 발광 플랑크톤이 푸르게 빛난다
    if (uNight > 0.0 && stir > 0.0) {
      color += vec3(0.02, 0.5, 0.75) * stir * uNight * (0.2 + 0.75 * vnoise(xz * 9.0 + uTime * 0.3));
    }

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (hash21(gl_FragCoord.xy) - 0.5) / 255.0; // 색 계단 방지
  }
`;

/** 바닥 높이(r)와 물에 잠긴 물체까지의 거리(g, 상인의 배는 b)를 텍스처로 굽는다. 해안선, 파동, 거품에 쓴다. */
function bakeHeightMap(): THREE.DataTexture {
  const n = 384;
  const data = new Uint16Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = TOP.x + ((i + 0.5) / n - 0.5) * FIELD, z = TOP.z + ((j + 0.5) / n - 0.5) * FIELD;
      data[(j * n + i) * 4] = THREE.DataUtils.toHalfFloat(terrainHeight(x, z));
      data[(j * n + i) * 4 + 1] = THREE.DataUtils.toHalfFloat(Math.min(waterlineDistance(x, z), 9));
      data[(j * n + i) * 4 + 2] = THREE.DataUtils.toHalfFloat(Math.min(hullDistance({ ...TRADE, length: 1.7, beam: 0.36 }, x, z, 3), 9)); // 상인의 배
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export class Water {
  readonly group = new THREE.Group();
  private home: Ripples;
  private far: Ripples;
  private field: WaveField;
  /** 목표 파도 세기 0~1. 부드럽게 따라간다. */
  wave = 0.45;
  private target: WaterColor = 'mint';
  private absorb = seaUniforms.uAbsorb.value;
  private deep = new THREE.Vector3(...WATER_COLORS.mint.deep);
  private tmp = new THREE.Vector3();
  private behind: THREE.WebGLRenderTarget;
  private mirror: THREE.WebGLRenderTarget;
  private mirrorCamera = new THREE.PerspectiveCamera();
  /** 수면에 비치지 않는 것 (배경, 물속에만 있는 것) */
  readonly unreflected: THREE.Object3D[] = [];
  /** 물속에만 있어 본 화면에서는 물에 가려지는 것 */
  readonly sunk: THREE.Object3D[] = [];
  /** 물을 통해 볼 일이 없는 것 (땅 위의 집과 나무) */
  readonly dry: THREE.Object3D[] = [];
  private mirrorScale = 0.5;
  private away = new THREE.PerspectiveCamera(1, 1, 0.1, 1);
  private speck = new THREE.WebGLRenderTarget(1, 1);
  private uniforms;

  constructor(renderer: THREE.WebGLRenderer, sun: THREE.DirectionalLight) {
    this.sunDirection = sun.position.clone().normalize();
    const heightMap = bakeHeightMap();
    this.home = new Ripples(renderer, heightMap, TOP);
    const sea = new THREE.DataTexture(new Float32Array([-1.3, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
    sea.needsUpdate = true;
    this.far = new Ripples(renderer, sea);
    this.field = new WaveField(heightMap);
    seaUniforms.uField.value = this.field.texture;
    seaUniforms.uCaustics.value = this.field.caustics;
    this.behind = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.behind.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.mirror = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.uniforms = {
      ...seaUniforms,
      uScene: { value: this.behind.texture },
      uDepth: { value: this.behind.depthTexture },
      uHeight: { value: heightMap },
      uHome: { value: this.home.shape.texture },
      uHomeOn: { value: 0 },
      uFar: { value: this.far.shape.texture },
      uFarAt: { value: new THREE.Vector4(0, 0, 0, 0) },
      uMirror: { value: this.mirror.texture },
      uMirrorMatrix: { value: new THREE.Matrix4() },
      uInvViewProj: { value: new THREE.Matrix4() },
      uResolution: { value: new THREE.Vector2() },
      uGuest: { value: 0 },
      uDeep: { value: this.deep },
      uSun: { value: this.sunDirection },
    };
    const material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader });
    const mesh = new THREE.Mesh(planetGeometry(ringsOf(0.2), 440), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1; // 먼저 그려 가려질 모래를 두 번 칠하지 않는다
    this.group.add(mesh);
  }

  /** 월드의 수면 위 한 점에 물결을 일으킨다. 섬에서 먼 곳은 누른 자리를 가운데로 따로 계산한다 */
  disturb(p: THREE.Vector3): void {
    const at = unfold(p, this.spot), w = this.uniforms.uFarAt.value;
    if (Math.max(Math.abs(at.x - TOP.x), Math.abs(at.y - TOP.z)) < 4.6) return this.home.disturb(at.x, at.y);
    this.arm.copy(p).sub(CORE).setLength(RADIUS).add(CORE);
    if (!this.far.busy || this.arm.distanceTo(this.heart) > 4) { this.heart.copy(this.arm); this.moved = true; w.set(this.arm.x, this.arm.y, this.arm.z, 1); }
    // 셰이더의 farAt과 같은 축
    const up = this.tmp.copy(this.heart).sub(CORE).normalize(), t1 = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0.31, 0.2, 0.93)).normalize(), t2 = new THREE.Vector3().crossVectors(up, t1);
    this.arm.sub(this.heart);
    this.far.disturb(this.arm.dot(t1), this.arm.dot(t2));
  }
  private spot = new THREE.Vector2();
  private arm = new THREE.Vector3();
  private heart = new THREE.Vector3();
  private moved = false;

  /** 상인의 배 둘레의 거품 0~1 */
  set guest(v: number) { this.uniforms.uGuest.value = v; }

  setQuality(q: { field: number; mirror: number; samples: number }): void {
    this.field.setSize(q.field);
    this.mirrorScale = q.mirror;
    for (const rt of [this.behind, this.mirror]) if (rt.samples !== q.samples) { rt.samples = q.samples; rt.dispose(); }
  }

  setColor(name: WaterColor): void {
    this.target = name;
  }

  readonly sunDirection: THREE.Vector3;

  /** 물에 뜬 물체를 움직이기 위한 수면 높이 */
  heightAt = (x: number, z: number): number => this.field.heightAt(x, z);

  /** 본 화면을 그리기 전에 부른다: 파동 계산 → 물 없는 장면을 따로 그림 */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number): void {
    const k = 1 - Math.exp(-dt * 2.5);
    this.absorb.lerp(this.tmp.fromArray(WATER_COLORS[this.target].absorb), k);
    this.deep.lerp(this.tmp.fromArray(WATER_COLORS[this.target].deep), k);
    seaUniforms.uWave.value += (this.wave - seaUniforms.uWave.value) * k;
    seaUniforms.uTime.value += dt;

    if (this.moved) { this.moved = false; this.far.wipe(renderer); }
    this.home.update(renderer, dt);
    this.far.update(renderer, dt);
    this.uniforms.uHomeOn.value = +this.home.busy;
    this.uniforms.uFarAt.value.w = +this.far.busy;
    this.field.update(renderer, seaUniforms.uTime.value, seaUniforms.uWave.value, this.home.texture);

    const size = renderer.getDrawingBufferSize(this.uniforms.uResolution.value);
    if (this.behind.width !== size.x || this.behind.height !== size.y) this.behind.setSize(size.x, size.y);
    camera.updateMatrixWorld();
    this.uniforms.uInvViewProj.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();

    this.group.visible = false;
    for (const o of this.sunk) o.visible = true;
    if (renderer.shadowMap.needsUpdate) {
      // 아무것도 없는 곳을 보는 카메라로 그림자만 먼저 그린다. 그래야 아래 두 화면에서 안 보이는 것을 뺄 수 있다
      this.away.position.set(0, 900, 0);
      this.away.lookAt(0, 1000, 1);
      renderer.setRenderTarget(this.speck);
      renderer.render(scene, this.away);
    }
    for (const o of this.dry) o.visible = false;
    renderer.setRenderTarget(this.behind);
    renderer.render(scene, camera);
    for (const o of this.dry) o.visible = true;
    this.reflect(renderer, scene, camera, size);
    renderer.setRenderTarget(null);
    this.group.visible = true;
    for (const o of this.sunk) o.visible = false;
  }

  /** 수면 아래로 뒤집은 카메라로 물 위 장면만 작게 그린다. */
  private reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, size: THREE.Vector2): void {
    const w = Math.ceil(size.x * this.mirrorScale), h = Math.ceil(size.y * this.mirrorScale);
    if (this.mirror.width !== w || this.mirror.height !== h) this.mirror.setSize(w, h);
    const cam = this.mirrorCamera, e = camera.matrixWorld.elements;
    cam.position.set(e[12], -e[13], e[14]);
    cam.up.set(0, 1, 0);
    cam.lookAt(e[12] - e[8], -(e[13] - e[9]), e[14] - e[10]);
    cam.updateMatrixWorld();
    const P = cam.projectionMatrix.copy(camera.projectionMatrix);
    this.uniforms.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(P).multiply(cam.matrixWorldInverse);

    // 가까운 면을 수면에 맞춰 기울여 물속 물체를 잘라 낸다 (Lengyel, Oblique View Frustum)
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.01).applyMatrix4(cam.matrixWorldInverse);
    const c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = P.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + p[8]) / p[0], (Math.sign(c.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    c.multiplyScalar(2 / c.dot(q));
    p[2] = c.x; p[6] = c.y; p[10] = c.z + 1; p[14] = c.w;
    cam.projectionMatrixInverse.copy(P).invert();

    const background = scene.background, alpha = renderer.getClearAlpha();
    const color = renderer.getClearColor(new THREE.Color());
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    for (const o of this.unreflected) o.visible = false;
    renderer.setRenderTarget(this.mirror);
    renderer.clear();
    renderer.render(scene, cam);
    for (const o of this.unreflected) o.visible = true;
    renderer.setClearColor(color, alpha);
    scene.background = background;
  }
}

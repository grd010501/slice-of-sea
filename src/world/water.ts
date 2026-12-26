import * as THREE from 'three';
import { BLOCK, SEGMENTS as SEG, WATER_COLORS, type WaterColor } from '../config';
import { TRADE, hullDistance, waterlineDistance } from '../props/layout';
import { Ripples } from './ripples';
import { terrainHeight } from './terrain';
import { seaUniforms } from './underwater';
import { SAMPLE_FIELD } from './water-glsl';
import { WaveField } from './wavefield';

const HALF = BLOCK.size / 2;

const S = BLOCK.size.toFixed(1);

const vertexShader = /* glsl */ `
  attribute float aTop; // 1: 수면과 함께 움직이는 점, 0: 바닥에 붙은 점
  uniform sampler2D uField, uHeight;
  varying vec3 vWorld, vFace;
  varying float vSurface;
  void main() {
    vec3 p = position;
    vec2 uv = p.xz / ${S} + 0.5;
    // 물가로 갈수록 파도가 잦아든다
    float shoal = mix(0.35, 1.0, smoothstep(0.0, 0.7, -textureLod(uHeight, uv, 0.0).r));
    vSurface = textureLod(uField, uv, 2.0).b * shoal;
    p.y += vSurface * aTop;
    vWorld = p;
    vFace = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uScene, uDepth, uField, uHeight, uMirror;
  uniform mat4 uInvViewProj, uMirrorMatrix, projectionMatrix;
  uniform vec2 uResolution;
  uniform vec3 uAbsorb, uDeep, uSun;
  uniform float uGuest;
  uniform float uTime, uNight, uDusk;
  uniform sampler2D uRipple;
  varying vec3 vWorld, vFace;
  varying float vSurface;
  ${SAMPLE_FIELD}

  const float HALF = ${HALF.toFixed(1)};

  vec3 scenePosition(vec2 uv) {
    vec4 p = uInvViewProj * vec4(vec3(uv, texture2D(uDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }

  // 물 상자를 빠져나가는 거리
  float exitDistance(vec3 ro, vec3 rd) {
    vec3 lo = vec3(-HALF, ${BLOCK.bottom.toFixed(1)}, -HALF), hi = vec3(HALF, 0.05, HALF);
    vec3 t = max((lo - ro) / rd, (hi - ro) / rd);
    return max(min(min(t.x, t.y), t.z), 0.0);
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
    vec3 c = mix(vec3(0.66, 0.78, 0.82), vec3(0.50, 0.74, 0.92), smoothstep(0.0, 0.9, r.y));
    vec3 dark = mix(vec3(0.055, 0.075, 0.16), vec3(0.02, 0.035, 0.1), smoothstep(0.0, 0.9, r.y));
    vec3 glow = mix(vec3(1.0, 0.52, 0.27), vec3(0.62, 0.42, 0.58), smoothstep(0.05, 0.85, r.y)); // 노을 진 하늘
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
    bool top = vFace.y > 0.5;
    vec2 xz = vWorld.xz;
    vec2 muv = xz / ${S} + 0.5;
    vec3 rd = normalize(vWorld - cameraPosition);
    float viewZ = -(viewMatrix * vec4(vWorld, 1.0)).z;
    float bed = texture2D(uHeight, muv).r;

    // 1) 법선: 파도와 클릭 파동 + 젤리처럼 둥근 모서리
    vec3 n, lens; // lens: 굴절용. 잔물결을 뺀 큰 물결만 따라가 물속 윤곽이 찢어지지 않는다
    float rim, rough;
    if (top) {
      vec4 f = smoothSample(uField, muv);
      float calm = smoothstep(-0.05, 0.6, vWorld.y - bed);
      vec2 slope = f.xy * calm;
      // 화면에서 너무 작아 뭉개진 잔물결은 조각내지 않고 부드러운 광택으로 바꾼다
      rough = 0.006 + 2.0 * max(f.a - dot(f.xy, f.xy), 0.0) * calm;
      n = normalize(vec3(-slope.x, 1.0, -slope.y));
      vec2 wide = mix(f.xy, texture2D(uField, muv, 3.5).xy, 0.8) * calm;
      lens = normalize(vec3(-wide.x, 1.0, -wide.y));
      vec2 edge = smoothstep(HALF - 0.11, HALF, abs(xz));
      n = normalize(n + vec3(sign(xz.x) * edge.x, 0.0, sign(xz.y) * edge.y) * 0.9);
      rim = max(edge.x, edge.y);
    } else {
      float below = vSurface - vWorld.y;
      vec2 g = smoothSample(uField, muv - vFace.xz * below * 0.03).xy * 0.12;
      n = normalize(vFace + vec3(-g.x * abs(vFace.z), -(g.x + g.y) * 0.5, -g.y * abs(vFace.x)));
      rim = 1.0 - smoothstep(0.0, 0.11, below);
      n = normalize(n + vec3(0.0, rim * 0.9, 0.0));
      rough = 0.01;
      lens = n;
    }

    // 2) 굴절: 물결 기울기만큼 뒤 화면을 밀어 읽는다
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec3 hit = scenePosition(uv);
    float exitD = exitDistance(vWorld, rd);
    float len = min(distance(hit, vWorld), exitD);
    vec3 bend = (viewMatrix * vec4(lens - vFace, 0.0)).xyz;
    vec2 offset = -bend.xy * 0.42 * min(len, 1.6) * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 0.5 / viewZ;
    vec3 hit2 = scenePosition(clamp(uv + offset, 0.001, 0.999));
    float z2 = -(viewMatrix * vec4(hit2, 1.0)).z;
    // 물 앞이나 물 위의 물체가 가까워지면 굴절을 서서히 거둔다 (번짐과 끊김 방지)
    float keep = smoothstep(0.0, 0.25, z2 - viewZ) * (top ? 1.0 - smoothstep(-0.12, 0.04, hit2.y) : 1.0);
    uv = clamp(uv + offset * keep, 0.001, 0.999);
    hit = scenePosition(uv);
    len = min(distance(hit, vWorld), exitD);
    vec3 behind = texture2D(uScene, uv).rgb;

    // 3) 깊이별 흡수: 시선 거리 + 햇빛이 내려온 깊이
    float sunPath = len < exitD - 0.01 ? clamp(-hit.y, 0.0, 3.0) * 0.6 : 0.7;
    vec3 T = exp(-uAbsorb * (len + sunPath));
    vec3 glow = mix(vec3(1.0), vec3(0.09, 0.13, 0.26), uNight) * mix(vec3(1.0), vec3(1.25, 0.66, 0.66), uDusk); // 밤에는 물 스스로의 빛이 줄고, 노을에는 붉게 물든다
    vec3 deep = uDeep * glow;
    vec3 color = behind * T * mix(vec3(1.0), vec3(1.2, 0.84, 0.8), uDusk) + deep * (1.0 + 1.6 * vSurface) * (1.0 - T);

    // 4) 물결의 명암과 해안 거품
    if (top) {
      float body = smoothstep(0.05, 0.6, vWorld.y - bed);
      float lit = dot(n.xz, normalize(uSun.xz)) / 0.3;
      lit = lit / sqrt(1.0 + lit * lit); // 부드럽게 눌러 경계가 생기지 않는다
      color *= 1.0 + 0.24 * lit * body;
      color += (deep * 0.5 + 0.05 * glow) * 0.3 * max(lit, 0.0) * max(lit, 0.0) * body;

      float depth = vWorld.y - bed;
      float drift = vnoise(xz * 1.6 + uTime * 0.05) * 0.65 + vnoise(xz * 4.3 - uTime * 0.07) * 0.35;
      float swash = 0.008 + 0.035 * drift + 0.012 * sin(uTime * 1.15 + drift * 7.0);
      float foam = 0.8 * smoothstep(swash + 0.03, swash - 0.03, depth); // 물가를 덮는 얇은 거품
      float ring = (depth - swash - 0.12 - 0.05 * sin(uTime * 0.7 + drift * 4.0)) / 0.03;
      foam += 0.22 * exp(-ring * ring) * smoothstep(0.35, 0.75, drift); // 물러나며 남긴 옅은 띠
      vec4 near = texture2D(uHeight, muv);
      float hull = min(near.g, near.b + (1.0 - uGuest) * 0.3) - 0.02 * sin(uTime * 1.6 + drift * 9.0); // 기둥과 선체 둘레
      foam += (0.25 + 0.4 * drift) * smoothstep(0.075, 0.0, hull);
      color = mix(color, vec3(0.93, 0.95, 0.93) * mix(vec3(1.0), vec3(0.16, 0.22, 0.4), uNight) * mix(vec3(1.0), vec3(1.05, 0.8, 0.7), uDusk), clamp(foam, 0.0, 0.9));
    }

    // 5) 반사와 반짝임
    float cosV = clamp(dot(-rd, n), 0.0, 1.0);
    float F = 0.025 + 0.975 * pow(1.0 - cosV, 5.0);
    vec3 r = reflect(rd, n);
    r.y = abs(r.y);
    vec3 sky = studio(r);
    if (top) {
      // 섬과 배가 비친 모습. 물결 기울기만큼 흔들리고, 거칠수록 하늘빛에 묻힌다
      vec4 m = uMirrorMatrix * vec4(xz.x + n.x * 0.35, 0.0, xz.y + n.z * 0.35, 1.0);
      vec4 image = texture2D(uMirror, m.xy / m.w);
      sky = sky * (1.0 - image.a) + image.rgb;
    }
    color = mix(color, sky, min(F, 0.65) * (top ? 1.0 : 0.6));
    float spec = highlight(n, normalize(uSun - rd), rough) * 0.03;
    if (top) {
      // 스튜디오 뒤쪽 조명: 어느 방향에서 봐도 마루가 은은하게 빛난다
      vec3 back = normalize(vec3(normalize(rd.xz) * 0.42, 0.91).xzy);
      spec += highlight(n, normalize(back - rd), rough + 0.006) * 0.003;
    }
    color += mix(vec3(1.0, 0.96, 0.88), vec3(0.4, 0.5, 0.8), uNight) * spec / (1.0 + 0.9 * spec);
    color += (uDeep * 0.35 + 0.16) * mix(vec3(1.0), vec3(0.16, 0.25, 0.42), uNight) * mix(vec3(1.0), vec3(1.5, 0.95, 0.8), uDusk) * rim * (top ? 0.8 : 1.0); // 밝은 젤리 테두리

    // 밤바다: 물결이 이는 자리에서 발광 플랑크톤이 푸르게 빛난다
    if (top && uNight > 0.0) {
      vec2 q = texture2D(uRipple, muv).rg;
      float stir = smoothstep(0.004, 0.16, abs(q.r) + abs(q.g) * 5.0);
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
      const x = ((i + 0.5) / n - 0.5) * BLOCK.size, z = ((j + 0.5) / n - 0.5) * BLOCK.size;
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

function surfaceGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(BLOCK.size, BLOCK.size, SEG, SEG).rotateX(-Math.PI / 2);
  geo.setAttribute('aTop', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
  return geo;
}

/** 물 덩어리의 옆 단면 네 면 */
function sideGeometry(): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], aTop: number[] = [], index: number[] = [];
  const corners = [[-HALF, HALF], [HALF, HALF], [HALF, -HALF], [-HALF, -HALF]];
  const normals = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  corners.forEach(([x0, z0], side) => {
    const [x1, z1] = corners[(side + 1) % 4];
    for (let i = 0; i <= SEG; i++) {
      const x = THREE.MathUtils.lerp(x0, x1, i / SEG), z = THREE.MathUtils.lerp(z0, z1, i / SEG);
      const a = position.length / 3;
      position.push(x, terrainHeight(x, z), z, x, BLOCK.waterLevel, z);
      normal.push(normals[side][0], 0, normals[side][1], normals[side][0], 0, normals[side][1]);
      aTop.push(0, 1);
      if (i < SEG) index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('aTop', new THREE.Float32BufferAttribute(aTop, 1));
  geo.setIndex(index);
  return geo;
}

export class Water {
  readonly group = new THREE.Group();
  readonly ripples: Ripples;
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
  /** 물을 통해 볼 일이 없는 것 (땅 위의 집과 나무) */
  readonly dry: THREE.Object3D[] = [];
  private mirrorScale = 0.5;
  private away = new THREE.PerspectiveCamera(1, 1, 0.1, 1);
  private speck = new THREE.WebGLRenderTarget(1, 1);
  private uniforms;

  constructor(renderer: THREE.WebGLRenderer, sun: THREE.DirectionalLight) {
    this.sunDirection = sun.position.clone().normalize();
    const heightMap = bakeHeightMap();
    this.ripples = new Ripples(renderer, heightMap);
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
      uRipple: { value: null as THREE.Texture | null },
      uMirror: { value: this.mirror.texture },
      uMirrorMatrix: { value: new THREE.Matrix4() },
      uInvViewProj: { value: new THREE.Matrix4() },
      uResolution: { value: new THREE.Vector2() },
      uGuest: { value: 0 },
      uDeep: { value: this.deep },
      uSun: { value: this.sunDirection },
    };
    const material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader });
    for (const geo of [surfaceGeometry(), sideGeometry()]) {
      const mesh = new THREE.Mesh(geo, material);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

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

  /** 물 색에 맞춰 옅게 물드는 그림자 등에서 참조한다. */
  get color(): THREE.Vector3 {
    return this.deep;
  }

  /** 본 화면을 그리기 전에 부른다: 파동 계산 → 물 없는 장면을 따로 그림 */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number): void {
    const k = 1 - Math.exp(-dt * 2.5);
    this.absorb.lerp(this.tmp.fromArray(WATER_COLORS[this.target].absorb), k);
    this.deep.lerp(this.tmp.fromArray(WATER_COLORS[this.target].deep), k);
    seaUniforms.uWave.value += (this.wave - seaUniforms.uWave.value) * k;
    seaUniforms.uTime.value += dt;

    this.ripples.update(renderer, dt);
    this.uniforms.uRipple.value = this.ripples.texture;
    this.field.update(renderer, seaUniforms.uTime.value, seaUniforms.uWave.value, this.ripples.texture);

    const size = renderer.getDrawingBufferSize(this.uniforms.uResolution.value);
    if (this.behind.width !== size.x || this.behind.height !== size.y) this.behind.setSize(size.x, size.y);
    camera.updateMatrixWorld();
    this.uniforms.uInvViewProj.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();

    this.group.visible = false;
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

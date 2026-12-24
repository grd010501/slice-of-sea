import * as THREE from 'three';
import { BLOCK, WATER_COLORS, type WaterColor } from '../config';
import { Ripples } from './ripples';
import { terrainHeight } from './terrain';
import { seaUniforms } from './underwater';
import { WAVES } from './water-glsl';

const HALF = BLOCK.size / 2;
const SEG = 180;

const vertexShader = /* glsl */ `
  attribute float aTop; // 1: 수면과 함께 움직이는 점, 0: 바닥에 붙은 점
  uniform float uTime, uWave;
  uniform sampler2D uRipple;
  varying vec3 vWorld, vFace;
  varying float vSurface;
  ${WAVES}
  void main() {
    vec3 p = position;
    vSurface = waves(p.xz, uTime, 7).x * mix(0.05, 0.42, uWave)
             + texture2D(uRipple, p.xz / ${BLOCK.size.toFixed(1)} + 0.5).r;
    p.y += vSurface * aTop;
    vWorld = p;
    vFace = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uScene, uDepth, uRipple, uHeight;
  uniform mat4 uInvViewProj, projectionMatrix;
  uniform vec2 uResolution;
  uniform vec3 uAbsorb, uDeep, uSun, uSunColor;
  uniform float uTime, uWave;
  varying vec3 vWorld, vFace;
  varying float vSurface;
  ${WAVES}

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

  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
               mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }

  // 스튜디오 하늘: 크림색 지평선, 위쪽은 옅은 하늘색
  vec3 studio(vec3 r) {
    return mix(vec3(0.66, 0.78, 0.82), vec3(0.58, 0.80, 0.95), smoothstep(0.0, 0.8, r.y));
  }

  void main() {
    bool top = vFace.y > 0.5;
    vec2 xz = vWorld.xz;
    vec2 muv = xz / ${BLOCK.size.toFixed(1)} + 0.5;
    vec3 rd = normalize(vWorld - cameraPosition);
    float viewZ = -(viewMatrix * vec4(vWorld, 1.0)).z;
    float bed = texture2D(uHeight, muv).r;

    // 1) 법선: 파도 + 클릭 파동 + 젤리처럼 둥근 모서리
    vec3 n;
    float rim;
    if (top) {
      vec3 w = waves(xz, uTime, 18);
      vec2 e = vec2(1.0 / 256.0, 0.0);
      vec2 rg = vec2(texture2D(uRipple, muv + e.xy).r - texture2D(uRipple, muv - e.xy).r,
                     texture2D(uRipple, muv + e.yx).r - texture2D(uRipple, muv - e.yx).r) * ${(256 / (2 * BLOCK.size)).toFixed(3)};
      vec2 slope = w.yz * mix(0.10, 0.52, uWave) * smoothstep(0.0, 0.5, vWorld.y - bed + 0.1) + rg;
      n = normalize(vec3(-slope.x, 1.0, -slope.y));
      vec2 edge = smoothstep(HALF - 0.11, HALF, abs(xz));
      n = normalize(n + vec3(sign(xz.x) * edge.x, 0.0, sign(xz.y) * edge.y) * 0.9);
      rim = max(edge.x, edge.y);
    } else {
      float u = abs(vFace.x) > 0.5 ? xz.y : xz.x;
      vec2 g = waves(vec2(u, vWorld.y * 1.6 + 20.0), uTime * 0.6, 6).yz * 0.05;
      n = normalize(vFace + (abs(vFace.x) > 0.5 ? vec3(0.0, -g.y, -g.x) : vec3(-g.x, -g.y, 0.0)));
      rim = 1.0 - smoothstep(0.0, 0.11, vSurface - vWorld.y);
      n = normalize(n + vec3(0.0, rim * 0.9, 0.0));
    }

    // 2) 굴절: 물결 기울기만큼 뒤 화면을 밀어 읽는다
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec3 hit = scenePosition(uv);
    float exitD = exitDistance(vWorld, rd);
    float len = min(distance(hit, vWorld), exitD);
    vec3 bend = (viewMatrix * vec4(n - vFace, 0.0)).xyz;
    vec2 offset = -bend.xy * 0.36 * min(len, 1.6) * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 0.5 / viewZ;
    vec2 uv2 = clamp(uv + offset, 0.001, 0.999);
    vec3 hit2 = scenePosition(uv2);
    float z2 = -(viewMatrix * vec4(hit2, 1.0)).z;
    // 물 앞이나 물 위에 있는 물체는 굴절시키지 않는다 (번짐 방지)
    if (z2 > viewZ && !(top && hit2.y > 0.06)) {
      uv = uv2;
      hit = hit2;
      len = min(distance(hit, vWorld), exitD);
    }
    vec3 behind = texture2D(uScene, uv).rgb;

    // 3) 깊이별 흡수: 시선 거리 + 햇빛이 내려온 깊이
    float sunPath = len < exitD - 0.01 ? clamp(-hit.y, 0.0, 3.0) * 0.6 : 0.7;
    vec3 T = exp(-uAbsorb * (len + sunPath));
    float glow = 0.9 + 0.5 * vSurface / mix(0.05, 0.42, uWave); // 마루가 조금 더 밝다
    vec3 color = behind * T + uDeep * glow * (1.0 - T);

    // 4) 물결의 명암과 해안 거품
    if (top) {
      float lit = dot(n.xz, normalize(uSun.xz));
      float body = smoothstep(0.05, 0.5, vWorld.y - bed); // 아주 얕은 곳은 맑게
      color *= 1.0 + clamp(lit * 1.1, -0.3, 0.45) * body;
      color += (uDeep + 0.12) * smoothstep(0.1, 0.42, lit) * 0.42 * body;

      float depth = vWorld.y - bed;
      float lace = vnoise(xz * 7.0 + vec2(uTime * 0.25, -uTime * 0.18)) * 0.6 + vnoise(xz * 17.0 - uTime * 0.2) * 0.4;
      float swash = 0.055 + 0.03 * sin(uTime * 0.9 + vnoise(xz * 1.3) * 6.0);
      float foam = smoothstep(swash + 0.05, swash - 0.03, depth + (lace - 0.5) * 0.13);
      float band = 1.0 - smoothstep(0.0, 0.028, abs(depth - 0.17 - 0.05 * sin(uTime * 0.6) + (lace - 0.5) * 0.12));
      foam = max(foam * 0.9, band * 0.45 * smoothstep(0.42, 0.62, lace));
      color = mix(color, vec3(0.97, 0.98, 0.95), foam);
    }

    // 5) 반사와 반짝임
    float cosV = clamp(dot(-rd, n), 0.0, 1.0);
    float F = 0.03 + 0.97 * pow(1.0 - cosV, 5.0);
    color = mix(color, studio(reflect(rd, n)), min(F, 0.6) * (top ? 0.9 : 0.6));
    float ndh = max(dot(n, normalize(uSun - rd)), 0.0);
    color += uSunColor * (pow(ndh, 420.0) * 1.6 + pow(ndh, 40.0) * 0.045);
    if (top) {
      // 스튜디오 뒤쪽 조명: 어느 방향에서 봐도 마루가 드문드문 반짝인다
      vec3 back = normalize(vec3(normalize(rd.xz) * 0.55, 0.84).xzy);
      float g = max(dot(n, normalize(back - rd)), 0.0);
      color += vec3(1.0, 0.97, 0.9) * (pow(g, 3200.0) * 1.1 + pow(g, 160.0) * 0.06);
    }
    color += (uDeep * 0.35 + 0.16) * rim * (top ? 0.8 : 1.0); // 밝은 젤리 테두리

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 바닥 높이를 텍스처로 구워 해안선과 파동 계산에 쓴다. */
function bakeHeightMap(): THREE.DataTexture {
  const n = 256;
  const data = new Uint16Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h = terrainHeight(((i + 0.5) / n - 0.5) * BLOCK.size, ((j + 0.5) / n - 0.5) * BLOCK.size);
      data[(j * n + i) * 4] = THREE.DataUtils.toHalfFloat(h);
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
  /** 목표 파도 세기 0~1. 부드럽게 따라간다. */
  wave = 0.45;
  private target: WaterColor = 'mint';
  private absorb = new THREE.Vector3(...WATER_COLORS.mint.absorb);
  private deep = new THREE.Vector3(...WATER_COLORS.mint.deep);
  private tmp = new THREE.Vector3();
  private behind: THREE.WebGLRenderTarget;
  private uniforms;

  constructor(sun: THREE.DirectionalLight) {
    this.sunDirection = sun.position.clone().normalize();
    const heightMap = bakeHeightMap();
    this.ripples = new Ripples(heightMap);
    this.behind = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.behind.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.uniforms = {
      ...seaUniforms,
      uScene: { value: this.behind.texture },
      uDepth: { value: this.behind.depthTexture },
      uHeight: { value: heightMap },
      uInvViewProj: { value: new THREE.Matrix4() },
      uResolution: { value: new THREE.Vector2() },
      uAbsorb: { value: this.absorb },
      uDeep: { value: this.deep },
      uSun: { value: this.sunDirection },
      uSunColor: { value: sun.color.clone().multiplyScalar(sun.intensity) },
    };
    const material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader });
    for (const geo of [surfaceGeometry(), sideGeometry()]) {
      const mesh = new THREE.Mesh(geo, material);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  setColor(name: WaterColor): void {
    this.target = name;
  }

  readonly sunDirection: THREE.Vector3;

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
    seaUniforms.uRipple.value = this.ripples.texture;

    const size = renderer.getDrawingBufferSize(this.uniforms.uResolution.value);
    if (this.behind.width !== size.x || this.behind.height !== size.y) this.behind.setSize(size.x, size.y);
    camera.updateMatrixWorld();
    this.uniforms.uInvViewProj.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();

    this.group.visible = false;
    renderer.setRenderTarget(this.behind);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    this.group.visible = true;
  }
}

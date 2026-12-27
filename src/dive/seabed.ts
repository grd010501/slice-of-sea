import * as THREE from 'three';
import { hurry } from '../core/breathe';
import { random } from '../world/noise';
import { seaUniforms } from '../world/underwater';
import { SUN, TINT, caustics, createPatterns } from './haze';
import { type Open, SURFACE, goInside, openAt, seabedHeight } from './land';
import { createCave } from './cave';
import { createScatter } from './scatter';

const HORIZON = new THREE.Color(), GLSL_SUN = `vec3(${SUN.toArray().map((n) => n.toFixed(4)).join(', ')})`;
const shared = { uTime: seaUniforms.uTime, uNight: seaUniforms.uNight, uHorizon: { value: HORIZON }, uNet: caustics };
/** 구역마다 다른 물빛. 옮겨 가면 서서히 바뀐다 */
const WATER: Record<Open, number> = { reef: 0x3fb2dc, garden: 0x6cb4e4, kelp: 0x5cc4b4, sand: 0x74cccf, deep: 0x2a84cc };
const NIGHT = new THREE.Color(0x0c2c5a);
/** 동굴 안의 물빛: 앞쪽 방은 청록, 하트 천장의 방은 파랑, 깊은 방은 남보라. 어둡지만 무섭지 않게 */
const CAVE = { day: new THREE.Color(0x0b6070), heart: new THREE.Color(0x1c3090), deep: new THREE.Color(0x272874), dusk: new THREE.Color(0x3c4672), night: new THREE.Color(0x0c2348) };
const THICK = 0.029; // 바다의 물빛이 짙어지는 정도. 동굴은 더 맑다

/** 멀리까지 이어지는 물빛 배경 */
function water(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 24), new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon;
      varying vec3 vDir;
      ${TINT}
      void main() {
        gl_FragColor = vec4(seaTint(normalize(vDir), uHorizon), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = -2;
  return mesh;
}

/**
 * 아래에서 올려다본 수면 (참고 그림 1). 물결의 기울기마다 하늘과 햇빛, 물가의 푸른 잎, 되비친 바다색이 번갈아 비친다.
 * 가까이서는 또렷하고, 멀어지면 물빛에 녹는다.
 */
function surface(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(320, 320).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vAt; void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon;
      uniform float uTime, uNight;
      uniform sampler2D uNet;
      varying vec3 vAt;
      ${TINT}
      float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        #define H(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5453)
        return mix(mix(H(vec2(0.0)), H(vec2(1.0, 0.0)), f.x), mix(H(vec2(0.0, 1.0)), H(vec2(1.0)), f.x), f.y); }
      /** 크고 작은 물결의 기울기. 멀리서 자글거리지 않게 가는 물결부터 지운다 */
      vec2 slope(vec2 p, float blur) {
        vec2 s = vec2(0.0);
        p += 0.9 * vec2(n1(p * 0.21 + uTime * 0.05), n1(p * 0.21 + 9.0 - uTime * 0.04));
        for (int i = 0; i < 8; i++) {
          float k = float(i), a = k * 2.4 + 0.5, f = 0.42 * pow(1.55, k);
          vec2 d = vec2(cos(a), sin(a));
          p += 0.32 / f * vec2(d.y, -d.x) * sin(dot(p, d) * f * 0.7 + k + uTime * 0.2);
          s += d * cos(dot(p, d) * f + uTime * (0.55 + 0.27 * k)) * 0.12 * (1.0 - smoothstep(0.5, 2.2, blur * f));
        }
        return s;
      }
      void main() {
        vec3 ray = vAt - cameraPosition;
        float far = length(ray);
        vec3 dir = ray / far;
        vec2 blur2 = fwidth(vAt.xz);
        vec2 s = slope(vAt.xz, max(blur2.x, blur2.y));
        vec3 n = normalize(vec3(s.x, 1.0, s.y));
        float lean = dot(dir, n);
        vec3 out1 = refract(dir, -n, 1.33); // 물 밖으로 나간 시선
        float window = smoothstep(0.60, 0.76, lean); // 이보다 비스듬하면 수면이 바다를 되비춘다
        vec3 day = uHorizon / max(uHorizon.b, 0.001);
        // 하늘: 푸른 곳, 흰 구름, 물가에 드리운 잎
        vec2 sky = vAt.xz * 0.05 + (length(out1) > 0.0 ? out1.xz : dir.xz) * 1.1;
        float cloud = smoothstep(0.42, 0.72, n1(sky * 1.7 + 3.0) * 0.65 + n1(sky * 4.1) * 0.35);
        vec3 above = mix(vec3(0.2, 0.56, 1.0), vec3(1.1, 1.12, 1.1), cloud);
        float leaf = smoothstep(0.56, 0.68, n1(vAt.xz * 0.045 + 7.0) * 0.72 + n1(sky * 3.3 + 5.0) * 0.34);
        above = mix(above, mix(vec3(0.16, 0.5, 0.3), vec3(0.72, 0.9, 0.36), n1(sky * 7.0 + s * 6.0)), leaf * 0.72);
        // 되비친 바다: 짙은 청록과 옥빛이 층층이 섞인다
        vec3 below = mix(vec3(0.02, 0.3, 0.46), vec3(0.26, 0.86, 0.88), smoothstep(-0.2, 0.24, s.x * 0.7 + s.y)) * mix(vec3(1.0), day, 0.4);
        below = mix(below, vec3(0.12, 0.5, 0.32), 0.7 * smoothstep(0.52, 0.7, n1(vAt.xz * 0.06 + s * 2.4)));
        vec3 c = mix(below, above, window);
        // 해: 물결마다 부서지는 하얀 빛과 옅은 무지개
        float glow = max(dot(length(out1) > 0.0 ? normalize(out1) : dir, ${GLSL_SUN}), 0.0);
        c += vec3(1.0, 0.97, 0.86) * (0.55 * pow(glow, 7.0) + 2.4 * pow(glow, 90.0)) * window;
        vec3 net = texture2D(uNet, vAt.xz * 0.06 + s * 0.12).rgb;
        c += net * vec3(1.05, 1.0, 1.0) * (0.6 + 0.9 * window) * exp(-far * 0.016);
        c *= mix(vec3(1.0), vec3(0.05, 0.13, 0.3), uNight);
        float keep = exp(-pow(far * 0.0145, 1.9));
        gl_FragColor = vec4(mix(seaTint(dir, uHorizon), c, keep), smoothstep(155.0, 120.0, far));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

const SPAN = 36; // 빛줄기와 떠다니는 것이 보는 사람을 따라 되풀이되는 간격
/** 수면에서 비스듬히 내려오는 빛줄기. 넓고 흐린 것과 가늘고 또렷한 것이 섞여 있다 */
function rays(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const position: number[] = [], shape: number[] = [], seed: number[] = [], rnd = random(207);
  for (let i = 0; i < 74; i++) {
    const broad = i < 16, w = broad ? 0.8 + rnd() * 1.6 : 0.06 + 0.16 * rnd(), x = rnd() * SPAN, z = rnd() * SPAN, s = rnd() * 9;
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { position.push(x, w, z); shape.push(u, v); seed.push(s, broad ? 0.1 : 0.17); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 2));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 2));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { ...shared, uCenter: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      uniform vec3 uCenter;
      attribute vec2 aShape, aSeed;
      varying vec2 vShape, vSeed;
      varying float vFar;
      varying vec3 vAt;
      void main() {
        vShape = aShape; vSeed = aSeed;
        vec3 along = ${GLSL_SUN} / ${SUN.y.toFixed(4)};
        vec2 near = mod(position.xz - uCenter.xz, ${SPAN.toFixed(1)}) - ${(SPAN / 2).toFixed(1)};
        vFar = smoothstep(${(SPAN / 2).toFixed(1)}, ${(SPAN / 3).toFixed(1)}, max(abs(near.x), abs(near.y)));
        vec3 p = vec3(near.x + uCenter.x, -2.0, near.y + uCenter.z) + along * (aShape.y * ${(SURFACE + 2).toFixed(1)} - ${(SURFACE * 0.3).toFixed(1)}) + vec3(0.0, ${(SURFACE * 0.3).toFixed(1)}, 0.0);
        vec3 side = normalize(cross(along, cameraPosition - p));
        p += side * aShape.x * position.y * (1.35 - 0.55 * aShape.y);
        vAt = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight;
      varying vec2 vShape, vSeed;
      varying float vFar;
      varying vec3 vAt;
      void main() {
        float x = vShape.x, s = vSeed.x;
        float streak = 0.55 + 0.45 * sin(x * 5.0 + s * 3.0 + uTime * 0.35) * sin(x * 2.3 - uTime * 0.22 + s);
        float edge = pow(1.0 - x * x, 1.6) * smoothstep(0.0, 0.3, vShape.y) * smoothstep(1.0, 0.8, vShape.y);
        float pulse = pow(0.5 + 0.5 * sin(uTime * (0.25 + 0.04 * s) + s * 7.0), 1.6);
        float d = distance(vAt, cameraPosition);
        float a = vFar * edge * streak * (0.2 + 0.8 * pulse) * vSeed.y * smoothstep(1.2, 5.0, d);
        gl_FragColor = vec4(mix(vec3(0.95, 1.0, 0.92), vec3(0.3, 0.5, 0.9), uNight), a * mix(1.0, 0.35, uNight));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/** 떠다니는 공기 방울과 부유물. 자리는 그래픽 장치가 스스로 계산한다 */
function bubbles(): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const n = 340, at = new Float32Array(n * 3), kind = new Float32Array(n * 3), rnd = random(211);
  for (let i = 0; i < n; i++) {
    const bubble = i < 130;
    at.set([rnd() * 26, rnd() * 13, rnd() * 26], i * 3);
    kind.set([bubble ? 0.02 + 0.055 * rnd() ** 3 : 0.012 + 0.016 * rnd(), bubble ? 1 : 0, rnd() * 6.28], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 3));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { ...shared, uCenter: { value: new THREE.Vector3() }, uHeight: { value: 720 } }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aKind;
      uniform vec3 uCenter;
      uniform float uTime, uHeight;
      varying float vBubble, vFade;
      void main() {
        vec3 p = position + vec3(0.25 * sin(uTime * 0.4 + aKind.z), uTime * mix(0.03, 0.4 + aKind.x * 5.0, aKind.y), 0.25 * cos(uTime * 0.33 + aKind.z * 2.0));
        vec3 box = vec3(26.0, 13.0, 26.0);
        p = mod(p - uCenter, box) - box * 0.5;
        vFade = smoothstep(0.5, 0.36, max(abs(p.x) / 26.0, max(abs(p.y) / 13.0, abs(p.z) / 26.0)));
        p += uCenter;
        if (p.y > ${(SURFACE - 0.3).toFixed(1)}) vFade = 0.0;
        vBubble = aKind.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = 2.0 * aKind.x * projectionMatrix[1][1] * uHeight * 0.5 / gl_Position.w * mix(2.0, 1.0, aKind.y);
        vFade *= smoothstep(0.5, 1.6, gl_Position.w);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying float vBubble, vFade;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float rim = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.92, r), spark = exp(-dot(p - vec2(-0.34, -0.36), p - vec2(-0.34, -0.36)) * 22.0) + 0.5 * exp(-dot(p - vec2(0.36, 0.42), p - vec2(0.36, 0.42)) * 16.0);
        float a = mix(0.55 * pow(1.0 - r, 2.0), 0.1 + 0.6 * rim + spark, vBubble) * vFade;
        gl_FragColor = vec4(mix(vec3(0.93, 1.0, 1.0), vec3(0.4, 0.65, 1.0), uNight * 0.8), min(a, 1.0) * mix(1.0, 0.5, uNight));
        #include <colorspace_fragment>
      }`,
  }));
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => { points.material.uniforms.uHeight.value = renderer.getDrawingBufferSize(size).y; };
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}

/** 물결을 따라 흘러 다니는 꽃잎과 잎 조각 (참고 그림 3) */
function petals(): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const n = 130, rnd = random(223), at = new Float32Array(n * 4), tint = new Float32Array(n * 3), c = new THREE.Color();
  const colors = [0xff8f9c, 0xffb0a0, 0xffd27a, 0xa8e08c, 0x8cd8f0, 0xffc4d4, 0xd8c0ff, 0x7cc8c0];
  for (let i = 0; i < n; i++) {
    at.set([rnd() * 24, rnd() * 9, rnd() * 24, rnd()], i * 4);
    c.set(colors[Math.floor(rnd() * colors.length)]).toArray(tint, i * 3);
  }
  const geo = new THREE.InstancedBufferGeometry();
  // 잎 모양: 양끝이 뾰족하고 가운데가 접혔다
  const outline = [[0, -1], [0.34, -0.45], [0.42, 0.05], [0.26, 0.6], [0, 1]], position: number[] = [];
  for (let k = 0; k < 4; k++) for (const s of [1, -1]) {
    const [x0, y0] = outline[k], [x1, y1] = outline[k + 1];
    position.push(0, y0, 0, s * x0, y0, x0 * 0.5, s * x1, y1, x1 * 0.5, 0, y0, 0, s * x1, y1, x1 * 0.5, 0, y1, 0);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  geo.instanceCount = n;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { ...shared, uCenter: { value: new THREE.Vector3() } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aAt;
      attribute vec3 aTint;
      uniform vec3 uCenter;
      uniform float uTime;
      varying vec3 vTint, vRay;
      varying float vFade, vLight;
      mat3 turn(vec3 a) { vec3 s = sin(a), c = cos(a); return mat3(c.y, 0.0, -s.y, 0.0, 1.0, 0.0, s.y, 0.0, c.y) * mat3(1.0, 0.0, 0.0, 0.0, c.x, s.x, 0.0, -s.x, c.x) * mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0); }
      void main() {
        float s = aAt.w * 6.2831;
        vec3 box = vec3(24.0, 9.0, 24.0);
        vec3 p = aAt.xyz + vec3(uTime * 0.16 + 0.5 * sin(uTime * 0.3 + s), -uTime * 0.05 + 0.22 * sin(uTime * 0.5 + s * 3.0), uTime * 0.07 + 0.5 * cos(uTime * 0.26 + s * 2.0));
        p = mod(p - uCenter, box) - box * 0.5;
        vFade = smoothstep(0.5, 0.38, max(abs(p.x) / 24.0, max(abs(p.y) / 9.0, abs(p.z) / 24.0))) * smoothstep(0.7, 1.8, length(p));
        mat3 m = turn(vec3(uTime * 0.5 + s * 5.0, uTime * 0.37 + s * 3.0, uTime * 0.23 + s));
        vLight = 0.72 + 0.4 * abs((m * vec3(0.3, 0.0, 1.0)).y);
        p += uCenter + m * position * (0.035 + 0.05 * fract(aAt.w * 7.0));
        vTint = aTint;
        vRay = p - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon;
      uniform float uNight;
      varying vec3 vTint, vRay;
      varying float vFade, vLight;
      ${TINT}
      void main() {
        float d = length(vRay);
        vec3 c = vTint * vLight * mix(1.0, 0.3, uNight);
        gl_FragColor = vec4(mix(c, seaTint(vRay / d, uHorizon), 1.0 - exp(-pow(d * 0.034, 1.3))), vFade * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

/** 불러온 칸 바깥의 바닥. 물빛에 묻히는 곳까지 이어져 끝이 보이지 않는다 */
function plain(sand: THREE.Material) {
  const R = [44, 52, 62, 76, 96, 130], N = 72, position = new Float32Array(R.length * N * 3), normal = new Float32Array(position.length), index: number[] = [];
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  for (let j = 0; j < R.length - 1; j++) for (let k = 0; k < N; k++) { const a = j * N + k, b = j * N + ((k + 1) % N); index.push(a, b, a + N, b, b + N, a + N); }
  const geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(position, 3), last = new THREE.Vector2(1e9, 0);
  geo.setIndex(index);
  geo.setAttribute('position', at);
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(position.length).fill(1), 3));
  const mesh = new THREE.Mesh(geo, sand);
  mesh.frustumCulled = false;
  return {
    mesh,
    follow(eye: THREE.Vector3): void {
      if (Math.hypot(eye.x - last.x, eye.z - last.y) < 1.5) return;
      last.set(eye.x, eye.z);
      R.forEach((r, j) => {
        for (let k = 0; k < N; k++) {
          const a = (k / N) * Math.PI * 2, x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r;
          at.setXYZ(j * N + k, x, seabedHeight(x, z) - (j ? 0 : 0.5), z);
        }
      });
      at.needsUpdate = true;
    },
    reset: () => last.set(1e9, 0),
  };
}

/** 선착장에서 배를 타고 나가면 만나는 산호초 바닷속 */
export async function createSeabed(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), patterns = createPatterns(renderer);
  scene.fog = new THREE.FogExp2(0x000000, THICK); // 짙어지는 식은 haze.ts
  const sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.09;
  const REACH = 25; // 그림자가 드리우는 거리
  const shafts = rays(), far = water(), top = surface(), air = bubbles(), drift = petals();
  top.position.y = SURFACE;
  const world = new THREE.Group(); // 바깥 바다. 동굴에 들어가면 통째로 감춘다
  world.add(far, top, shafts, drift);
  scene.add(sky, sun, sun.target, air, world);
  const scatter = await createScatter(world), floor = plain(scatter.sand);
  world.add(floor.mesh);
  let cave: Awaited<ReturnType<typeof createCave>> | null = null, inside = false;
  const reach = (r: number, end: number) => { Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: end }); sun.shadow.camera.updateProjectionMatrix(); };

  const day = new THREE.Color(WATER.reef), wish = new THREE.Color(), c = new THREE.Color();
  let before = 0;
  reach(REACH, 90);
  /** 바다와 동굴을 바꾼다. 화면이 가려져 있을 때 부른다 */
  const change = (into: boolean) => {
    inside = into;
    goInside(into);
    world.visible = !into;
    scene.background = into ? HORIZON : null; // 틈이 있어도 검게 뚫려 보이지 않는다
    if (cave) cave.group.visible = into;
    (scene.fog as THREE.FogExp2).density = into ? 0.0185 : THICK;
    if (into) reach(82, 230); else reach(REACH, 90);
  };
  return {
    scene,
    get inside() { return inside; },
    get cave() { return !!cave; },
    leave: () => change(false),
    async enter(): Promise<void> {
      if (!cave) { cave = await hurry(createCave); scene.add(cave.group); }
      change(true);
    },
    /** 새로 무작위 바다를 펼친다 */
    async renew(seed: number, eye: THREE.Vector3): Promise<void> {
      change(false);
      await scatter.renew(seed, eye);
      floor.reset();
      day.set(WATER[openAt(eye.x, eye.z)]);
    },
    setRange: scatter.setRange,
    tiles: scatter.tiles,
    setShadow(size: number): void {
      if (sun.shadow.mapSize.x === size) return;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
    update(time: number, night: number, dusk: number, camera: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
      const eye = camera.position, dt = Math.min(0.1, Math.max(0, time - before));
      before = time;
      air.material.uniforms.uCenter.value.copy(eye);
      patterns.update();
      if (inside) { // 동굴: 빛은 천장 틈으로만 든다
        HORIZON.copy(CAVE.day).lerp(CAVE.heart, THREE.MathUtils.smoothstep(-eye.z, 14, 34) * THREE.MathUtils.smoothstep(34 - eye.x, 0, 12)).lerp(CAVE.deep, THREE.MathUtils.smoothstep(-eye.x, 30, 46)).lerp(CAVE.dusk, dusk * 0.6).lerp(CAVE.night, night);
        (scene.fog as THREE.FogExp2).color.copy(HORIZON);
        sky.color.setHex(0x8cd8e4).lerp(c.setHex(0x5f86d0), night);
        sky.groundColor.setHex(0x1d4c60).lerp(c.setHex(0x1c3264), night);
        sky.intensity = THREE.MathUtils.lerp(0.46, 0.42, night);
        scene.environmentIntensity = 0.13;
        sun.intensity = THREE.MathUtils.lerp(4.6, 1.5, night);
        sun.color.setHex(0xfff4dc).lerp(c.setHex(0xffa468), dusk * 0.75).lerp(c.setHex(0x9db8ff), night);
        sun.target.position.set(-5, 2, -13);
        sun.position.copy(SUN).multiplyScalar(115).add(sun.target.position);
        cave!.update(night, dusk);
        return;
      }
      day.lerp(wish.set(WATER[openAt(eye.x, eye.z)]), 1 - Math.exp(-dt * 0.45));
      HORIZON.copy(day).lerp(c.setHex(0xc87fa6), dusk * 0.62).lerp(NIGHT, night);
      (scene.fog as THREE.FogExp2).color.copy(HORIZON);
      sky.color.setHex(0xd4f2fa).lerp(c.setHex(0xffd0b8), dusk * 0.5).lerp(c.setHex(0x5b86d8), night);
      sky.groundColor.setHex(0x86b4c8).lerp(c.setHex(0x1c3c6c), night);
      sky.intensity = THREE.MathUtils.lerp(1.25, 0.6, night);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.45, 0.16, night);
      sun.intensity = THREE.MathUtils.lerp(3.6, 0.8, night);
      sun.color.setHex(0xfff1d8).lerp(c.setHex(0xff9a58), dusk * 0.75).lerp(c.setHex(0x9db8ff), night);
      // 그림자가 보는 곳을 따라온다. 칸 단위로 옮겨 떨림을 막는다
      const cell = (2 * REACH) / 2048 * 8, fx = Math.round(focus.x / cell) * cell, fz = Math.round(focus.z / cell) * cell;
      sun.target.position.set(fx, 2, fz);
      sun.position.copy(SUN).multiplyScalar(48).add(sun.target.position);
      far.position.copy(eye);
      top.position.set(eye.x, SURFACE, eye.z);
      floor.follow(eye);
      scatter.update(camera);
      for (const m of [shafts, drift]) m.material.uniforms.uCenter.value.copy(eye);
    },
  };
}

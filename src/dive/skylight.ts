import * as THREE from 'three';
import { random } from '../world/noise';
import { seaUniforms } from '../world/underwater';
import { CRACKS, HEART, WINDOW, caveFloor } from './grotto';
import { SUN, caustics } from './haze';

const GLSL = (v: THREE.Vector3) => `vec3(${v.toArray().map((n) => n.toFixed(4)).join(', ')})`;
/** 한 층 올라갈 때 해 쪽으로 옮겨 가는 거리 */
export const SLOPE = SUN.clone().divideScalar(SUN.y);
const shared = { uTime: seaUniforms.uTime, uNight: seaUniforms.uNight, uDusk: seaUniforms.uDusk, uNet: caustics };
/** 때마다 달라지는 바깥의 빛 */
const HOUR = /* glsl */ `
  uniform float uTime, uNight, uDusk; uniform sampler2D uNet;
  vec3 hour(vec3 c) { return c * mix(mix(vec3(1.0), vec3(1.02, 0.78, 0.74), uDusk * 0.7), vec3(0.13, 0.24, 0.5), uNight); }
  float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    #define H(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5453)
    return mix(mix(H(vec2(0.0)), H(vec2(1.0, 0.0)), f.x), mix(H(vec2(0.0, 1.0)), H(vec2(1.0)), f.x), f.y); }`;

/** 천장 구멍 너머로 올려다보이는 환한 수면. 물결이 결을 이루어 흐르고 해가 부서진다 */
const surface = () => new THREE.ShaderMaterial({
  uniforms: shared, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vUv; varying vec3 vAt; attribute vec2 aFlat; void main() { vUv = aFlat; vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
  fragmentShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vAt;
    ${HOUR}
    void main() {
      // 크게 휘도는 물결을 따라 결을 늘인다
      vec2 p = vUv * 0.3, q = p + 1.6 * vec2(n1(p * 0.4 + uTime * 0.05), n1(p * 0.4 + 7.0 - uTime * 0.04)) + 0.45 * vec2(n1(p * 1.3 - uTime * 0.09), n1(p * 1.3 + 4.0 + uTime * 0.08));
      float swell = n1(q * vec2(0.5, 1.5) + vec2(0.0, uTime * 0.1)), fine = n1(q * vec2(1.5, 5.6) - vec2(uTime * 0.12, uTime * 0.2)), thin = n1(q * vec2(2.7, 12.0) + vec2(uTime * 0.2, -uTime * 0.3));
      vec3 net = texture2D(uNet, q * vec2(0.055, 0.17)).rgb;
      vec3 c = mix(vec3(0.03, 0.46, 0.58), vec3(0.24, 0.84, 0.88), smoothstep(0.2, 0.8, swell * 0.7 + fine * 0.3));
      c = mix(c, vec3(0.02, 0.36, 0.54), 0.65 * smoothstep(0.5, 0.85, n1(q * vec2(0.8, 2.5) + 11.0)));
      float sun = exp(-dot(vUv - vec2(-2.0, 4.0), vUv - vec2(-2.0, 4.0)) * 0.014);
      c += vec3(0.85, 0.98, 0.92) * (0.7 * smoothstep(0.6, 0.9, fine * 0.5 + swell * 0.3 + thin * 0.3) + 0.55 * net * net) * (0.35 + 0.9 * sun);
      c += vec3(0.55, 0.7, 0.62) * sun * 0.55;
      gl_FragColor = vec4(hour(c), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
/** 수면 한 조각. 구멍보다 넉넉히 넓고, 구멍을 막은 바위 밖에 놓인다 */
function pool(at: THREE.Vector3, normal: THREE.Vector3, r: number, dx = 0, dz = 0): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(r, 40), pos = geo.attributes.position;
  geo.setAttribute('aFlat', new THREE.Float32BufferAttribute(Array.from({ length: pos.count }, (_, i) => [pos.getX(i) + dx, pos.getY(i) + dz]).flat(), 2));
  return geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)).translate(at.x, at.y, at.z);
}
export function pools(holes: { x: number; y: number; z: number; r: number }[]): THREE.Mesh[] {
  const water = surface(), down = new THREE.Vector3(0, -1, 0);
  return [...holes.map(({ x, y, z, r }, i) => pool(new THREE.Vector3(x + SLOPE.x * (23.9 - y), 23.9 + i * 0.12, z + SLOPE.z * (23.9 - y)), down, r * (i ? 2.8 : 2.1), i * 7, i * 5)), pool(HEART.at.clone().addScaledVector(HEART.out, 9.5), HEART.out.clone().negate(), 13)].map((geo) => new THREE.Mesh(geo, water));
}

/** 낮은 창 너머의 바깥 바다: 청록빛 물과 햇살, 떼 지어 지나가는 물고기 그림자 */
export function outside(): THREE.Object3D[] {
  const [x, y] = WINDOW, back = new THREE.Mesh(new THREE.PlaneGeometry(150, 80), new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: 'varying vec3 vAt; void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: /* glsl */ `
      varying vec3 vAt;
      ${HOUR}
      void main() {
        float high = smoothstep(-16.0, 20.0, vAt.y), u = vAt.x - vAt.y * 0.3;
        float ray = n1(vec2(u * 0.3 + uTime * 0.05, uTime * 0.06)) * 0.6 + n1(vec2(u * 0.9 - uTime * 0.07, 3.0)) * 0.4;
        vec3 c = mix(vec3(0.01, 0.23, 0.42), vec3(0.16, 0.82, 0.86), high) * (0.82 + 0.5 * smoothstep(0.35, 0.8, ray) * high);
        float hill = -3.5 + 5.0 * n1(vec2(vAt.x * 0.11, 2.0)) + 2.0 * n1(vec2(vAt.x * 0.35, 5.0));
        c = mix(c, c * vec3(0.35, 0.62, 0.78), 0.75 * smoothstep(0.8, -0.8, vAt.y - hill)); // 먼 바위 언덕
        gl_FragColor = vec4(hour(c), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  back.position.set(x, y + 4, -104);
  const rnd = random(88), COUNT = 150, body = new THREE.BufferGeometry(); // 옆에서 본 납작한 물고기. 앞이 +x다
  const outline = [[0.5, 0], [0.32, 0.1], [0.05, 0.15], [-0.25, 0.06], [-0.5, 0.15], [-0.42, 0], [-0.5, -0.15], [-0.25, -0.06], [0.05, -0.13], [0.32, -0.08]];
  body.setAttribute('position', new THREE.Float32BufferAttribute(outline.flatMap((a, i) => { const b = outline[(i + 1) % outline.length]; return [-0.1, 0, 0, a[0], a[1], 0, b[0], b[1], 0]; }), 3));
  const fish = new THREE.InstancedBufferGeometry(), seed: number[] = [];
  fish.setAttribute('position', body.attributes.position);
  for (let i = 0; i < COUNT; i++) { const school = i % 3, s = Math.sqrt(rnd()), a = rnd() * 6.28; seed.push(school, Math.cos(a) * s * 5.5, Math.sin(a) * s * 2.3, 0.5 + 0.7 * rnd()); }
  fish.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
  fish.instanceCount = COUNT;
  const school = new THREE.Mesh(fish, new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; varying float vFar;
      vec3 way(float t) { float k = aSeed.x; return vec3(sin(t * (0.075 + 0.02 * k) + k * 2.1) * (15.0 + 4.0 * k), sin(t * 0.13 + k * 1.7) * 1.6 + (k - 1.0) * 2.4, -4.0 * k + 2.5 * cos(t * (0.075 + 0.02 * k) + k * 2.1)); }
      void main() {
        vec3 c = way(uTime), d = way(uTime + 0.2) - c;
        float face = d.x < 0.0 ? -1.0 : 1.0, s = aSeed.w, wag = sin(uTime * 7.0 + aSeed.y * 5.0) * 0.05 * smoothstep(0.1, -0.5, position.x);
        vec3 p = position * s; p.y += wag * s; p.x *= face;
        c += vec3(aSeed.y, aSeed.z + 0.25 * sin(uTime * 0.7 + aSeed.y * 3.0), aSeed.z * 0.6);
        vFar = aSeed.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(c + p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vFar; ${HOUR}
      void main() { gl_FragColor = vec4(hour(mix(vec3(0.0, 0.17, 0.3), vec3(0.03, 0.4, 0.5), vFar * 0.4)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  school.position.set(x, y + 2.6, -86);
  school.frustumCulled = false;
  return [back, school];
}

/** 천장 구멍에서 비스듬히 내려오는 빛줄기. 넓고 부드러운 것 사이로 가는 것이 섞인다 */
export function beams(): THREE.Mesh {
  const position: number[] = [], shape: number[] = [], look: number[] = [], rnd = random(33), t = HEART.at.y + 2.5;
  const wells: [number, number, number, number][] = [...CRACKS.map(([x, z, r]): [number, number, number, number] => [x, z, r, 1]), [HEART.at.x - SLOPE.x * t, HEART.at.z - SLOPE.z * t, 8, 1.4]];
  for (const [x, z, r, bright] of wells) for (let i = 0; i < 5 + r * 3.4; i++) {
    const broad = i < 2 + r * 0.6, a = rnd() * 6.28, d = r * (broad ? 0.7 : 0.95) * Math.sqrt(rnd()), w = broad ? Math.min(r * 0.6, 0.9 + 1.7 * rnd()) : 0.12 + 0.34 * rnd(), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, y = caveFloor(px, pz) - 0.2, s = rnd() * 9;
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { position.push(px, y, pz); shape.push(u * w, v * (23.4 - y), v); look.push(s, bright * (broad ? 0.15 : 0.2), u); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 3));
  geo.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 3));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aShape, aLook;
      varying vec3 vLook, vAt;
      varying float vUp;
      void main() {
        vec3 along = ${GLSL(SLOPE)}, p = position + along * aShape.y;
        p += normalize(cross(along, cameraPosition - p)) * aShape.x * (1.3 - 0.45 * aShape.z);
        vLook = aLook; vUp = aShape.z; vAt = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLook, vAt;
      varying float vUp;
      ${HOUR}
      void main() {
        float x = vLook.z, s = vLook.x, streak = 0.6 + 0.4 * sin(x * 5.0 + s * 3.0 + uTime * 0.33) * sin(x * 2.3 - uTime * 0.2 + s);
        float pulse = 0.55 + 0.45 * sin(uTime * (0.22 + 0.03 * s) + s * 7.0), d = distance(vAt, cameraPosition), edge = 1.0 - x * x;
        float a = edge * edge * smoothstep(0.0, 0.3, vUp) * (0.3 + 0.7 * vUp) * streak * pulse * vLook.y * smoothstep(1.5, 9.0, d) * exp(-d * 0.012);
        gl_FragColor = vec4(mix(vec3(0.72, 1.0, 0.95), vec3(0.34, 0.52, 0.95), uNight), a * mix(1.0, 0.45, uNight));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

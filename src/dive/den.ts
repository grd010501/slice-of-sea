import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patch } from '../props/patch';
import { random } from '../world/noise';
import { seaUniforms } from '../world/underwater';
import { blend, carve, ease as smooth, egg, lumps, tint } from './carve';
import { grottoLight, stoneMaterial } from './haze';

/** 구멍의 가운데 높이와, 겨누어 드나들 수 있는 반지름 */
export const DOOR = { y: 4, r: 4.6 };
/** 부딪히는 통 [오른쪽, 앞, 반지름, 높이] */
export const DEN_WALLS: [number, number, number, number][] = [[-6.6, 0.6, 2.5, 10], [6.6, 0.6, 2.5, 10], [0, -8.4, 7.4, 13], [-6, -5.5, 5, 12], [6, -5.5, 5, 11], [-11, -1.8, 2.2, 13.5], [10.8, -0.8, 2, 10]];

/** 아치 곡선까지의 거리. 아래는 곧은 다리, 위는 둥근 활 */
const arc = (x: number, y: number, wide: number, tall: number): number => (Math.hypot(x / wide, Math.max(0, y - 2.4) / tall) - 1) * wide;
/** 바위 산. 앞에는 굵은 아치가 둘러 있고 양옆으로 뾰족한 바위가 솟는다. 바위 속이 음수 */
const hill = (x: number, y: number, z: number): number => {
  let d = egg(x, y - 1, z + 6.6, 9.4, 10.6, 7.8);
  d = blend(d, Math.hypot(arc(x, y, 6.5, 7.4), (z - 1.3) * 0.8) - 1.75, 1.4);
  d = blend(d, egg(x + 11, y - 2, z + 1.8, 2.1, 12.2, 2.3), 1.6);
  d = blend(d, egg(x - 10.8, y - 1.2, z + 0.8, 1.9, 9.4, 2.1), 1.6);
  d = blend(d, egg(x + 13.4, y, z - 0.6, 1.5, 6, 1.6), 1.2);
  d = blend(d, egg(x - 13.2, y, z + 2.6, 1.6, 5.4, 1.7), 1.2);
  return blend(d, egg(x - 2.6, y - 9.4, z + 4.6, 3.2, 3.6, 3), 2);
};
/** 안으로 파인 구멍. 들어갈수록 좁아진다 */
const hole = (x: number, y: number, z: number): number => Math.max(arc(x, y, 4.7 - 0.2 * Math.max(0, -z), 5.7 - 0.24 * Math.max(0, -z)), -z - 9.6, 0.15 + 0.9 * smooth(z, 1.6, -4) - y);

/** 해저동굴로 들어가는 커다란 바위 아치. 앞은 +z */
export async function denShape(): Promise<THREE.BufferGeometry> {
  const rough = (x: number, y: number, z: number) => -Math.max(hill(x, y, z), -hole(x, y, z));
  const geo = await carve((x, y, z) => rough(x, y, z) + 1.7 * (lumps(x * 0.36 + 3, y * 0.45, z * 0.36) - 0.5) + 0.55 * (lumps(x * 1.1, y * 1.5, z * 1.1) - 0.5) + 0.13 * Math.sin(y * 3.1 + x * 0.4), rough, 1.9, new THREE.Box3(new THREE.Vector3(-16.5, -3, -16), new THREE.Vector3(16.5, 16, 5)), 0.46);
  return tint(geo, (p) => {
    const h = hole(p.x, p.y, p.z), into = smooth(-h, -0.8, 0.1) * smooth(p.z, 1.4, -4.5), rim = Math.exp(-((h / 1.5) ** 2)) * smooth(p.z, -4, 0); // 속으로 갈수록 어둡고 테두리의 이끼가 빛난다
    return [0.3, (0.55 + 0.45 * smooth(p.y, -0.2, 1.4)) * (1 - 0.93 * into), (0.5 + 1.9 * rim) * (1 - 0.5 * into)];
  });
}
export const denMaterial = (cut: boolean): THREE.MeshStandardMaterial => grottoLight(stoneMaterial(cut), [], true);

const paint = (geo: THREE.BufferGeometry, color: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color): THREE.BufferGeometry => tint(geo, (p, n) => color(p, n).toArray() as [number, number, number]);
/** 입구를 알리는 빛: 아치를 따라 돋은 수정, 늘어진 이끼 실, 입구까지 이어지는 빛나는 조약돌 */
export function denLights(): THREE.BufferGeometry {
  const rnd = random(818), parts: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  const HUES = [[0x1a8f96, 0x9ffff0], [0x5a58d0, 0xcfd0ff], [0xb85aa8, 0xffd0ee]].map((l) => l.map((h) => new THREE.Color(h)));
  /** 끝이 뾰족한 육각 수정 하나 */
  const crystal = (at: THREE.Vector3, dir: THREE.Vector3, long: number, hue: number) => {
    const geo = new THREE.LatheGeometry([[0.001, 0], [0.17, 0], [0.21, 0.62], [0.001, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 6).toNonIndexed(), [low, high] = HUES[hue];
    geo.deleteAttribute('uv');
    geo.computeVertexNormals();
    paint(geo, (p, n) => c.copy(low).lerp(high, Math.min(1, 0.85 * p.y ** 1.5 + 0.42 * Math.max(0, n.x * 0.5 + n.z * 0.7 + n.y * 0.4))));
    parts.push(geo.applyMatrix4(m.compose(at, q.setFromUnitVectors(up, dir.normalize()), new THREE.Vector3(long * 0.8, long, long * 0.8))));
  };
  const cluster = (x: number, y: number, z: number, ox: number, oy: number, oz: number, size: number, hue: number) => {
    for (let i = 0; i < 6; i++) crystal(new THREE.Vector3(x + (rnd() - 0.5) * 0.7 * size, y + (rnd() - 0.5) * 0.4 * size, z + (rnd() - 0.5) * 0.5 * size), new THREE.Vector3(ox + (rnd() - 0.5) * 1.3, oy + (rnd() - 0.5) * 1.1, oz + (rnd() - 0.5) * 0.8), size * (i ? 0.45 + 0.5 * rnd() : 1.15), i % 3 === 2 ? (hue + 1) % 3 : hue);
  };
  for (let i = 0; i < 13; i++) { // 아치의 앞면을 따라
    const a = Math.PI * (0.03 + 0.94 * i / 12), x = Math.cos(a) * 6.7, y = 2.5 + Math.sin(a) * 7.6;
    cluster(x, y, 3.2, Math.cos(a) * 0.8, Math.sin(a) * 0.8, 1, 1.5 + 0.9 * rnd(), i % 3);
  }
  for (const [x, z, s, hue] of [[-6.9, 5, 3.1, 0], [7.1, 4.9, 3.5, 1], [-10, 3.8, 2.4, 2], [10.4, 3.9, 2.2, 0], [-13.4, 3, 1.8, 1], [13.6, 2.4, 1.7, 2]]) cluster(x, 0, z, x * 0.03, 1, 0.25, s, hue);
  const bead = new THREE.IcosahedronGeometry(1, 1);
  bead.deleteAttribute('uv');
  const drop = (x: number, y: number, z: number, sx: number, sy: number, color: THREE.Color) => parts.push(paint(bead.clone(), (p) => c.copy(color).multiplyScalar(0.55 + 0.45 * smooth(p.y, -1, 0.8))).applyMatrix4(m.makeScale(sx, sy, sx).setPosition(x, y, z)));
  const mint = new THREE.Color(0xa6ffe4), sky = new THREE.Color(0xa8dcff);
  for (let i = 0; i < 30; i++) { // 들보에서 늘어진 실
    const x = -4.3 + 8.6 * (i / 29) + (rnd() - 0.5) * 0.2, top = 2.4 + 5.9 * Math.sqrt(Math.max(0.05, 1 - (x / 4.8) ** 2)), long = 0.9 + 2 * rnd() * (1 - Math.abs(x) / 6), z = 0.6 + 1.4 * rnd(), color = i % 3 ? mint : sky;
    drop(x, top - long / 2, z, 0.012, long / 2 + 0.3, c.clone().set(0x3fae9c));
    for (let k = 1; k <= 5; k++) drop(x, top - (long * k) / 5, z, 0.03 + 0.012 * k, 0.045 + 0.016 * k, color);
  }
  for (let i = 0; i < 26; i++) { // 입구까지 이어지는 빛나는 조약돌
    const t = i / 26, side = i % 2 ? 1 : -1, r = 0.17 + 0.16 * rnd();
    drop(side * (3.1 + 1.5 * t + 0.5 * rnd()), 0.1, 3.6 + 11 * t, r * 1.25, r * 0.75, i % 5 ? mint : sky);
  }
  for (const p of parts) { if (p.index) p.setIndex(null); p.deleteAttribute('normal'); }
  return mergeGeometries(parts.map((p) => p))!;
}
/** 수정과 실의 재질: 스스로 빛나고, 숨 쉬듯 아주 천천히 밝아졌다 어두워진다 */
export const denLightMaterial = (): THREE.Material => patch(new THREE.MeshBasicMaterial({ vertexColors: true }), 'denLight', (shader) => {
  Object.assign(shader.uniforms, { uTime: seaUniforms.uTime });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLow = position.x * 0.5 + position.y * 0.4;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow;\nuniform float uTime;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.05 + 0.22 * sin(uTime * 0.9 + vLow);');
});

/** 구멍 안쪽에서 새어 나오는 빛과, 멀리서도 보이는 위로 뻗은 빛기둥. aGlow는 [가로 -1~1, 세로 0~1, 종류] */
export function denGlow(): THREE.BufferGeometry {
  const position: number[] = [], glow: number[] = [];
  const quad = (a: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, kind: number) => { for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { position.push(...a.clone().addScaledVector(u, s).addScaledVector(v, t).toArray()); glow.push(s, t, kind); } };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  quad(v(0, -1.5, -6), v(6, 0, 0), v(0, 11, 0), 0);
  quad(v(0, -2.6, 0.4), v(8, 0, 0), v(0, 13.6, 0), 0);
  for (const a of [0, 1.05, 2.1]) quad(v(0, 8, -2), v(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2), v(0, 21, 0), 1);
  for (const x of [-2.6, 0, 2.4]) quad(v(x, 4.6, -3), v(0.9, 0.5, 0), v(x * 0.9, -4.2, 15), 2); // 바닥으로 비스듬히 뻗는 빛살
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 3));
  return geo;
}
export const denGlowMaterial = (): THREE.Material => new THREE.ShaderMaterial({
  uniforms: { uTime: seaUniforms.uTime, uNight: seaUniforms.uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec3 aGlow;
    varying vec3 vGlow;
    varying float vFar;
    void main() {
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = viewMatrix * modelMatrix * p;
      vGlow = aGlow; vFar = length(p.xyz);
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uNight;
    varying vec3 vGlow;
    varying float vFar;
    void main() {
      float x = vGlow.x, t = vGlow.y, side = pow(max(0.0, 1.0 - x * x), 1.6), a;
      if (vGlow.z < 0.5) { float k = max(0.0, 1.0 - length(vec2(x, t * 2.0 - 0.9))); a = 0.75 * k * k; }
      else if (vGlow.z < 1.5) a = 0.3 * side * smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.3) * (0.8 + 0.2 * sin(x * 7.0 + uTime * 0.5));
      else a = 0.24 * side * smoothstep(0.0, 0.2, t) * (1.0 - t);
      a *= (0.88 + 0.12 * sin(uTime * 0.9)) * exp(-vFar * 0.014) * smoothstep(1.0, 5.0, vFar);
      gl_FragColor = vec4(mix(vec3(0.42, 1.0, 0.9), vec3(0.36, 0.78, 1.0), uNight), a);
      #include <colorspace_fragment>
    }`,
});

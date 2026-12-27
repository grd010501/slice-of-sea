import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patch } from '../props/patch';
import { random } from '../world/noise';
import { seaUniforms } from '../world/underwater';
import { seabedLight } from './haze';

/** 스스로 은은하게 빛나는 반투명한 산호 (참고 사진 1). 키는 약 1이다 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BASE = new THREE.Color(0x3cb8c4), MID = new THREE.Color(0xa8f0f2), TIP = new THREE.Color(0xf6ffff);
const tone = (t: number) => (t < 0.5 ? BASE.clone().lerp(MID, t * 2) : MID.clone().lerp(TIP, t * 2 - 1));

/** 고리들을 이어 겉을 만든다. t는 밑동 0에서 끝 1까지의 색 */
function skin(rings: { at: THREE.Vector3[]; t: number }[]): THREE.BufferGeometry {
  const n = rings[0].at.length, position: number[] = [], color: number[] = [], index: number[] = [];
  rings.forEach(({ at, t }, j) => { const c = tone(t); at.forEach((p, i) => { position.push(p.x, p.y, p.z); color.push(c.r, c.g, c.b); if (j) { const a = (j - 1) * n + i, b = (j - 1) * n + ((i + 1) % n); index.push(a, b, a + n, b, b + n, a + n); } }); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
/** 통통한 관. mouth면 끝이 벌어져 속이 보이고, 아니면 둥글게 닫힌다 */
function pipe(path: THREE.Vector3[], r0: number, r1: number, steps: number, sides = 8, mouth = false): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(path), frame = curve.computeFrenetFrames(steps), rings: { at: THREE.Vector3[]; t: number }[] = [];
  const ring = (i: number, r: number, t: number, push = 0) => { const c = curve.getPointAt(i / steps).addScaledVector(frame.tangents[i], push); rings.push({ t, at: Array.from({ length: sides }, (_, k) => { const a = (k / sides) * Math.PI * 2; return c.clone().addScaledVector(frame.normals[i], Math.cos(a) * r).addScaledVector(frame.binormals[i], Math.sin(a) * r); }) }); };
  for (let i = 0; i <= steps; i++) { const t = i / steps; ring(i, (r0 + (r1 - r0) * t) * (1 + 0.5 * Math.max(0, 1 - t * 7)), t); }
  if (mouth) { ring(steps, r1 * 1.22, 1, r1 * 0.25); ring(steps, r1 * 0.86, 0.9, r1 * 0.3); ring(steps, r1 * 0.7, 0.2, -r1 * 1.2); }
  else { ring(steps, r1 * 0.8, 1, r1 * 0.55); ring(steps, r1 * 0.35, 1, r1 * 0.95); ring(steps, 0.001, 1, r1 * 1.02); }
  return skin(rings);
}

/** 키가 다른 관이 모여 선 산호 */
function tubes(): THREE.BufferGeometry {
  const rnd = random(11);
  return mergeGeometries(Array.from({ length: 7 }, (_, i) => { const a = i * 2.4, d = i ? 0.1 + 0.085 * Math.sqrt(i) : 0, h = (i ? 0.38 : 1) + (i ? 0.5 * rnd() : 0), x = Math.cos(a) * d, z = Math.sin(a) * d; return pipe([V(x, -0.08, z), V(x * 1.1, h * 0.5, z * 1.1), V(x * 1.35, h, z * 1.35)], 0.062, 0.078, 2, 8, true); }));
}
/** 끝이 도르르 말린 촉수 */
function curls(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [turn, h, x, z, r] of [[0.3, 1, 0, 0, 0.085], [2.6, 0.66, 0.2, 0.08, 0.066], [4.5, 0.44, -0.16, 0.12, 0.055]]) {
    const path = [V(0, -0.08, 0), V(0.1 * h, h * 0.2, 0), V(-0.09 * h, h * 0.45, 0), V(0.02 * h, h * 0.7, 0)], c = V(0.17 * h, h * 0.8, 0);
    for (let i = 0; i <= 8; i++) { const a = Math.PI * 0.92 - i * 0.72, w = 0.2 * h * (1 - i / 11); path.push(c.clone().add(V(Math.cos(a) * w, Math.sin(a) * w, 0.012 * i))); }
    parts.push(pipe(path, r, r * 0.42, 48, 10).rotateY(turn).translate(x, 0, z));
  }
  return mergeGeometries(parts);
}
/** 손가락처럼 갈라져 일렁이는 산호 */
function hands(): THREE.BufferGeometry {
  const rnd = random(23), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.92 + rnd() * 0.3, h = 0.55 + 0.45 * rnd(), lean = 0.2 + 0.26 * rnd(), s = rnd() * 6, at = (t: number) => { const w = lean * t ** 1.2 + 0.05; return V(Math.cos(a) * w + 0.06 * t * Math.sin(t * 7 + s), h * t - 0.08, Math.sin(a) * w + 0.06 * t * Math.cos(t * 6 + s)); };
    parts.push(pipe([0, 0.25, 0.5, 0.75, 1].map(at), 0.06, 0.05, 6, 6));
    if (i % 2) { const b = at(0.55), q = a + 0.9; parts.push(pipe([b, b.clone().add(V(Math.cos(q) * 0.1, 0.09, Math.sin(q) * 0.1)), b.clone().add(V(Math.cos(q) * 0.13, 0.27, Math.sin(q) * 0.13))], 0.045, 0.04, 3, 6)); }
  }
  return mergeGeometries(parts);
}
/** 가장자리가 물결치는 잔. spread가 크면 넓은 조개 모양이다 */
function cup(at: THREE.Vector3, high: number, spread: number, waves: number, ruffle: number, tilt = 0): THREE.BufferGeometry {
  const n = waves * (spread > high ? 8 : 6), rows = 8;
  const geo = skin(Array.from({ length: rows }, (_, j) => { const t = j / (rows - 1); return { t: 0.12 + 0.88 * t, at: Array.from({ length: n }, (_, i) => {
    const a = -(i / n) * Math.PI * 2, rib = Math.cos(a * waves), r = 0.05 + spread * t ** 1.7 * (1 + ruffle * 0.55 * t * rib);
    return V(Math.cos(a) * r, high * (t ** (spread > high ? 1.25 : 0.72)) + ruffle * 0.34 * spread * t ** 3 * Math.sin(a * waves + 0.6) - 0.05, Math.sin(a) * r);
  }) }; }));
  return geo.rotateX(tilt).translate(at.x, at.y, at.z);
}
const vases = () => mergeGeometries([cup(V(), 0.95, 0.4, 5, 0.3), cup(V(0.34, 0, 0.16), 0.6, 0.27, 5, 0.3, 0.12), cup(V(-0.22, 0, 0.3), 0.42, 0.2, 4, 0.3, 0.2)]);
const clam = () => mergeGeometries([cup(V(), 0.42, 0.95, 12, 0.24), cup(V(0, 0.05, 0), 0.26, 0.55, 8, 0.3)]);
/** 작은 봉오리들 */
function buds(): THREE.BufferGeometry {
  const rnd = random(31);
  return mergeGeometries(Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, d = 0.12 * Math.sqrt(i), h = 0.14 + 0.24 * rnd() * (1.3 - d); return pipe([V(Math.cos(a) * d, -0.04, Math.sin(a) * d), V(Math.cos(a) * d * 1.15, h * 0.6, Math.sin(a) * d * 1.15), V(Math.cos(a) * d * 1.25, h, Math.sin(a) * d * 1.25)], 0.032, 0.05, 2, 6); }));
}
/** 순서: 관, 말린 촉수, 손가락, 잔, 조개, 봉오리 */
export const JELLY = [tubes, curls, hands, vases, clam, buds];

/** 반투명한 몸: 가장자리와 끝이 밝고 가운데로 뒤가 비친다 */
export function jellyMaterial(): THREE.MeshStandardMaterial {
  return patch(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, side: THREE.DoubleSide, transparent: true, forceSinglePass: true }), 0.1), 'jelly', (shader) => {
    shader.uniforms.uTime = seaUniforms.uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      { float a = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z, w = max(position.y, 0.0); w *= w * 0.055;
        transformed.xz += w * vec2(sin(uTime * 0.7 + a + position.y * 2.2), cos(uTime * 0.55 + a * 1.4 + position.y * 1.8)); }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      {
        float edge = 1.0 - abs(dot(normal, normalize(vViewPosition))), tip = smoothstep(0.35, 0.95, vColor.r);
        float rim = edge * edge, vein = 0.5 + 0.5 * sin(vBed.y * 46.0 + 3.0 * sin(vBed.x * 9.0 + vBed.z * 7.0)); // 속으로 비치는 잔결
        totalEmissiveRadiance += vColor.rgb * vec3(0.66, 1.0, 1.0) * (0.27 + 0.09 * vein + 1.05 * rim + 0.5 * tip) * mix(1.0, 0.8, uNight);
        diffuseColor.rgb *= 0.55;
        diffuseColor.a = clamp(0.46 + 0.6 * rim + 0.2 * tip, 0.0, 1.0);
      }`);
  });
}

/** 산호 밑동에 맺힌 빛무리 */
export function sparks(places: [number, number, number, number][]): THREE.Mesh {
  const geo = new THREE.BufferGeometry(), position: number[] = [], corner: number[] = [];
  for (const [x, y, z, r] of places) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { position.push(x, y, z); corner.push(u, v, r); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 3));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uTime: seaUniforms.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aCorner; uniform float uTime; varying vec3 vAt;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        float d = -at.z;
        vAt = vec3(aCorner.xy, (0.75 + 0.25 * sin(uTime * 0.8 + position.x * 3.0 + position.z)) * exp(-d * 0.024) * smoothstep(0.6, 2.5, d));
        at.xyz += vec3(aCorner.xy * aCorner.z, min(0.35, d * 0.1)); // 바위에 묻히지 않게 조금 앞으로
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vAt;
      void main() {
        float k = max(0.0, 1.0 - length(vAt.xy));
        gl_FragColor = vec4(vec3(0.5, 1.0, 0.98), (0.26 * k * k + 0.5 * pow(k, 9.0)) * vAt.z);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 3;
  return mesh;
}

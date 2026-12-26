import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loft } from '../props/kit';
import { patch } from '../props/patch';
import { noise } from '../world/noise';
import { TOOLS } from '../core/surface';
import { seabedLight } from './haze';
import { curve } from './shape';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type P = [number, number, number];

/**
 * 모래 위에 잠든 큰 고래의 뼈 (참고 그림 3). 머리는 -x, 꼬리는 +x, 길이 약 19, 등뼈 높이 약 4.6.
 * 원점은 갈비뼈가 둘러싼 곳의 바닥이고, 그 안에 큰 진주가 놓여 있다.
 */
export const PEARL: P = [0.1, 1.0, 0];
export const SKULL: P = [-6.0, 0, 0];

function bones(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); parts.push(g); };
  /** 굵기가 변하는 뼈. flat은 납작한 정도 */
  const bone = (points: P[], radii: number[], sides = 10, steps = points.length * 5, flat = 1, axis = V(0, 0, 1)) => {
    const path = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), r = curve(radii.map((v, i) => [i / (radii.length - 1), v])), rings: THREE.Vector3[][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, c = path.getPointAt(t), d = path.getTangentAt(t), a = axis.clone().addScaledVector(d, -axis.dot(d)).normalize(), b = d.clone().cross(a), w = Math.max(r(t), 0.002);
      rings.push(Array.from({ length: sides }, (_, k) => { const q = (k / sides) * Math.PI * 2, bump = 1 + 0.07 * (noise(c.x * 2.3 + k, c.y * 2.3 + c.z) - 0.5); return c.clone().addScaledVector(a, Math.cos(q) * w * flat * bump).addScaledVector(b, Math.sin(q) * w * bump); }));
    }
    const caps = [rings[0], rings[steps]].map((ring) => ring.map(() => ring.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / sides)));
    push(loft([caps[0], ...rings, caps[1]]));
  };
  const lump = (at: P, size: P, detail = 14) => push(new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)).applyMatrix4(new THREE.Matrix4().makeScale(...size).setPosition(...at)));

  // 등뼈: 목에서 솟아 꼬리로 갈수록 모래에 닿는다
  const spine = new THREE.CatmullRomCurve3(([[-4.1, 2.7, 0], [-2.6, 3.7, 0], [-0.4, 4.35, 0.05], [2.0, 4.0, 0.1], [4.6, 2.9, 0.1], [7.2, 1.6, -0.25], [9.6, 0.7, -0.9], [11.8, 0.22, -1.9]] as P[]).map((p) => V(...p)));
  const N = 30, size = curve([[0, 0.3], [0.25, 0.36], [0.55, 0.32], [0.8, 0.2], [1, 0.08]]), crest = curve([[0, 0.6], [0.14, 1.35], [0.3, 1.5], [0.48, 1.05], [0.7, 0.5], [1, 0.05]]);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), c = spine.getPointAt(t), d = spine.getTangentAt(t), up = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), side = d.clone().cross(up), r = size(t), half = spine.getLength() / N * 0.41;
    const at = (a: number, b: number, e: number): P => c.clone().addScaledVector(d, a).addScaledVector(up, b).addScaledVector(side, e).toArray() as P;
    bone([at(-half, 0, 0), at(-half * 0.6, 0, 0), at(half * 0.6, 0, 0), at(half, 0, 0)], [r * 1.06, r * 0.84, r * 0.84, r * 1.06], 12, 8, 1, side);
    const tall = crest(t);
    if (tall > 0.12) bone([at(0, r * 0.6, 0), at(0.1, r + tall * 0.45, 0), at(0.24 * tall, r + tall * 0.85, 0), at(0.42 * tall, r + tall * 1.12, 0)], [0.2 * r / 0.36, 0.15, 0.16, 0.15 * Math.min(1, tall), 0.02], 9, 11, 0.42, side); // 등 쪽으로 솟은 가시
    for (const s of [1, -1]) if (r > 0.12) bone([at(0, 0.02, s * r * 0.7), at(0.05, 0.02, s * (r + 0.5 * r)), at(0.12, -0.05, s * (r + 1.5 * r))], [0.12, 0.09, 0.1].map((v) => v * r / 0.34), 7, 5, 0.6, up);
  }
  // 갈비뼈: 등에서 벌어졌다가 모래로 모인다
  for (let i = 0; i < 11; i++) {
    const t = 0.1 + i * 0.041, c = spine.getPointAt(t), wide = 1.75 * Math.sin(Math.PI * (0.24 + 0.055 * i)) + 0.12, low = i > 8 ? 0.7 : 0.02, lean = 0.12 + i * 0.05;
    for (const s of [1, -1]) {
      const foot = low + (i % 3 === 1 ? 0.12 : 0), k = c.y - foot;
      bone([[c.x, c.y - 0.12, c.z + s * 0.26], [c.x + 0.04, c.y - 0.1, c.z + s * wide * 0.62], [c.x + lean * 0.5, c.y - k * 0.3, c.z + s * wide * 1.02], [c.x + lean, c.y - k * 0.64, c.z + s * wide], [c.x + lean * 1.3, foot - 0.1, c.z + s * wide * 0.72]], [0.1, 0.13, 0.145, 0.14, 0.1], 8, 15, 0.62, V(1, 0, 0));
    }
  }
  // 머리뼈: 둥근 뒤통수에서 길게 휘어 내린 부리
  const wide = curve([[0, 0.45], [0.08, 0.95], [0.2, 1.12], [0.32, 0.8], [0.5, 0.5], [0.78, 0.3], [1, 0.07]]), high = curve([[0, 0.4], [0.1, 0.78], [0.22, 0.74], [0.36, 0.42], [0.6, 0.24], [1, 0.07]]), rise = curve([[0, 2.55], [0.2, 2.65], [0.45, 2.45], [0.75, 1.75], [1, 0.75]]);
  const n = 26, rows = 40;
  push(loft(Array.from({ length: rows + 1 }, (_, j) => {
    const t = j / rows, x = -4.0 - 6.6 * t;
    return Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), groove = s > 0 ? 0.26 * Math.exp(-((c / 0.26) ** 2)) * THREE.MathUtils.smoothstep(t, 0.2, 0.42) : 0.35 * Math.exp(-((c / 0.5) ** 2)); // 위쪽 콧등의 골, 아래쪽의 오목한 입천장
      const socket = 0.3 * Math.exp(-(((t - 0.225) / 0.05) ** 2) - (((s - 0.05) / 0.5) ** 2)); // 눈구멍
      return V(x, rise(t) + s * high(t) * (1 - groove) + 0.03 * noise(x * 3, a * 3), c * wide(t) * (1 - socket));
    });
  })));
  for (const s of [1, -1]) {
    bone([[-4.7, 2.95, s * 0.8], [-5.0, 3.12, s * 1.16], [-5.5, 3.12, s * 1.24], [-6.0, 2.9, s * 1.0], [-6.35, 2.72, s * 0.62]], [0.16, 0.2, 0.18, 0.17, 0.1], 9, 18); // 눈두덩
    bone([[-4.6, 2.5, s * 0.9], [-5.1, 2.2, s * 1.2], [-5.8, 2.18, s * 1.12], [-6.4, 2.35, s * 0.72]], [0.2, 0.15, 0.13, 0.08], 9, 16); // 광대
    // 아래턱: 모래에 놓여 앞으로 모인다
    bone([[-4.55, 1.25, s * 1.15], [-5.0, 0.8, s * 1.5], [-6.6, 0.42, s * 1.62], [-8.6, 0.2, s * 1.15], [-10.4, 0.12, s * 0.3]], [0.17, 0.27, 0.22, 0.15, 0.03], 12, 30, 0.55, V(0, 0, 1));
    lump([-4.62, 1.2, s * 1.18], [0.2, 0.24, 0.17]);
    // 가슴지느러미 뼈: 옆으로 눕는다
    const f = (x: number, y: number, z: number): P => [x, y, s * z];
    bone([f(-2.6, 0.75, 2.0), f(-2.1, 0.4, 2.5), f(-1.7, 0.24, 2.9)], [0.27, 0.2, 0.27], 10, 12);
    for (const k of [0, 1]) bone([f(-1.6 + k * 0.22, 0.2, 3.0 - k * 0.26), f(-0.8 + k * 0.2, 0.15, 3.5 - k * 0.3), f(-0.1 + k * 0.16, 0.12, 3.85 - k * 0.32)], [0.15, 0.1, 0.14], 8, 10);
    for (let k = 0; k < 4; k++) for (let j = 0; j < 4 - (k % 3 === 0 ? 1 : 0); j++) {
      const a = 0.62 - k * 0.24, q = 0.25 + j * 0.42, x = 0.05 + k * 0.05, z = 3.8 - k * 0.12;
      bone([f(x + Math.cos(a) * q, 0.09, z + Math.sin(a) * q), f(x + Math.cos(a) * (q + 0.34), 0.08, z + Math.sin(a) * (q + 0.34))], [0.085 - j * 0.012, 0.055, 0.08 - j * 0.012], 7, 5);
    }
  }
  lump([-4.0, 2.72, 0], [0.42, 0.46, 0.6]);
  return mergeGeometries(parts);
}

export function whaleShape(): THREE.BufferGeometry {
  const frame = bones(), pearl = new THREE.SphereGeometry(1.02, 48, 32).translate(PEARL[0], PEARL[1], PEARL[2]);
  pearl.deleteAttribute('uv');
  const dye = (g: THREE.BufferGeometry, v: number) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => (i % 3 ? 1 : v)), 3));
  dye(frame, 0);
  dye(pearl, 1);
  const geo = mergeGeometries([frame, pearl]);
  geo.computeBoundingSphere();
  return geo;
}

/** 자개처럼 보는 각도에 따라 민트, 분홍, 연보라, 노랑이 도는 뼈 */
export function opalMaterial(cut: boolean): THREE.MeshStandardMaterial {
  return patch(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0 }), 0.1, cut), 'opal', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBone;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBone = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBone;\n${TOOLS}`)
      .replace('#include <color_fragment>', 'float pearl = vColor.r;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          float grain = sNoise(vBone * vec3(5.0, 16.0, 16.0)) * 0.6 + sNoise(vBone * 34.0) * 0.4;
          normal = emboss(normal, -vViewPosition, 0.006 * grain * (1.0 - pearl) * (1.0 - smoothstep(0.02, 0.09, fwidth(vBone.x) + fwidth(vBone.y))));
          vec3 n = inverseTransformDirection(normal, viewMatrix);
          float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          float film = 0.8 * edge + 1.9 * sNoise(vBone * mix(0.9, 1.3, pearl) + 4.0) + 0.5 * n.y + 0.09 * vBone.x;
          vec3 opal = 0.5 + 0.5 * cos(6.2831 * (film + vec3(0.02, 0.36, 0.66)));
          opal = mix(opal, vec3(0.5, 1.0, 0.94), 0.3);
          vec3 c = mix(vec3(0.98, 1.0, 0.97), opal, mix(0.5, 0.62, pearl) * (0.7 + 0.3 * edge));
          c *= mix(0.95 + 0.1 * grain, 1.0, pearl);
          c = mix(c, vec3(0.45, 0.62, 0.56), (1.0 - pearl) * 0.3 * smoothstep(0.35, 0.0, vBone.y)); // 모래에 닿은 곳의 이끼
          diffuseColor.rgb = c;
          roughnessFactor = mix(0.4, 0.16, pearl);
          totalEmissiveRadiance += mix(vec3(1.0), opal, 0.7) * (0.2 + 0.2 * uNight) * (0.45 + edge) * (1.0 + pearl);
        }`);
  });
}

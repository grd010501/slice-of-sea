import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { random } from '../world/noise';
import { settle } from '../world/planet';
import { terrainHeight } from '../world/terrain';
import { seaUniforms } from '../world/underwater';
import { loft } from './kit';
import { vivid } from './materials';
import { patch } from './patch';

interface School {
  count: number;
  size: number;
  height: number; // 몸 높이 비율
  /** 몸통 무늬: s는 꼬리 0 → 머리 1, v는 배 0 → 등 1 */
  paint: (s: number, v: number) => number;
  fin: number;
  center: [number, number];
  reach: [number, number];
  speed: number;
  phase: number;
}

const NEAR: School[] = [
  { // 주황 줄무늬
    count: 16, size: 0.25, height: 0.36, fin: 0xff8a1e,
    paint: (s) => (Math.abs(s - 0.72) < 0.055 || Math.abs(s - 0.42) < 0.06 || s < 0.13 ? 0xffffff : 0xff7a14),
    center: [0.5, 3.3], reach: [3.7, 1.5], speed: 0.2, phase: 0,
  },
  { // 노란 꼬리의 파란 물고기
    count: 18, size: 0.23, height: 0.42, fin: 0xffd21f,
    paint: (s, v) => (s < 0.18 ? 0xffd21f : v > 0.72 ? 0x1b3fae : 0x3a7bff),
    center: [3.9, -0.6], reach: [1.1, 3.1], speed: 0.23, phase: 2.1,
  },
  { // 노란 나비고기
    count: 12, size: 0.22, height: 0.62, fin: 0xffe45c,
    paint: (s) => (Math.abs(s - 0.86) < 0.05 ? 0x2b2622 : s < 0.2 ? 0xfff7de : 0xffdc2e),
    center: [-3.6, 3.4], reach: [1.4, 1.5], speed: 0.26, phase: 4.4,
  },
];

/** 섬에서 먼 바다를 도는 무리: [모양, 자리, 자리] */
const AWAY: [number, number, number][] = [[2, 6.5, 7.5], [0, -8.5, 4.5], [1, -2.5, 11], [0, 11, 1.5], [1, -13, -3], [2, 3, 17], [1, 9, -11], [0, -7, -13], [2, 16, 8]];
const SCHOOLS: School[] = [...NEAR, ...AWAY.map(([k, x, z], i): School => ({ ...NEAR[k], count: 10, center: [x, z], reach: [2.2, 1.4], phase: i * 1.7 }))];

function fishGeometry(school: Pick<School, 'height' | 'paint' | 'fin'>): THREE.BufferGeometry {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const rows = 16, sides = 12;
  const profile = (s: number) => Math.sin(Math.PI * Math.min(1, 0.06 + s * 0.94) ** 0.82) ** 0.75 + 0.1;
  const body = loft(Array.from({ length: rows + 1 }, (_, i) => {
    const s = i / rows, end = i === rows ? 0.02 : 1;
    const h = (school.height / 2) * profile(s) * end * (s < 0.12 ? 0.75 : 1), w = h * 0.42 + 0.004;
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      return V(Math.cos(a) * w, Math.sin(a) * h, s - 0.42);
    });
  }));
  const color = new Float32Array(body.attributes.position.count * 3), c = new THREE.Color();
  for (let i = 0; i <= rows; i++) for (let k = 0; k < sides; k++) {
    const v = 0.5 + 0.5 * Math.sin((k / sides) * Math.PI * 2);
    c.setHex(school.paint(i / rows, v)).multiplyScalar(0.92 + 0.14 * v).toArray(color, (i * sides + k) * 3);
  }
  body.setAttribute('color', new THREE.BufferAttribute(color, 3));

  // 꼬리와 지느러미, 눈
  const h = school.height;
  const tri = [
    [0, 0, -0.38], [0, h * 0.55, -0.66], [0, 0.0, -0.55], [0, 0, -0.38], [0, 0, -0.55], [0, -h * 0.55, -0.66],
    [0, h * 0.42, 0.18], [0, h * 0.4, -0.22], [0, h * 0.78, -0.2],
    [0, -h * 0.4, 0.08], [0, -h * 0.7, -0.2], [0, -h * 0.34, -0.2],
  ];
  const fins = new THREE.BufferGeometry();
  fins.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
  fins.setAttribute('normal', new THREE.Float32BufferAttribute(tri.flatMap(() => [0.6, 0.8, 0]), 3));
  fins.setAttribute('color', new THREE.Float32BufferAttribute(tri.flatMap(() => new THREE.Color(school.fin).toArray()), 3));
  const eyes = [-1, 1].map((k) => {
    const g = new THREE.SphereGeometry(0.03, 8, 6).translate(k * h * 0.14, h * 0.08, 0.42).toNonIndexed();
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.02), 3));
    return g;
  });
  return mergeGeometries([body.toNonIndexed(), fins, ...eyes]);
}

/** 꼬리를 흔들며 헤엄치는 재질 */
function swimMaterial(): THREE.MeshStandardMaterial {
  return patch(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }), 'fish', (shader) => {
      shader.uniforms.uTime = seaUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
          float tail = clamp(0.35 - position.z, 0.0, 1.0);
          transformed.x += sin(uTime * 9.0 + float(gl_InstanceID) * 1.7 + position.z * 4.5) * 0.13 * tail * tail;`);
    });
}

/** 물고기 떼. 앞선 물고기의 길을 조금씩 늦게 따라가 무리가 자연스럽게 늘어진다. */
export function createFish() {
  const group = new THREE.Group();
  const material = vivid(swimMaterial());
  const rnd = random(71);
  const shapes = NEAR.map(fishGeometry);
  const schools = SCHOOLS.map((s) => {
    const mesh = new THREE.InstancedMesh(shapes[NEAR.findIndex((o) => o.paint === s.paint)], material, s.count);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    const members = Array.from({ length: s.count }, () => ({
      delay: rnd() * 0.42, side: (rnd() - 0.5) * 0.7, high: rnd(), wobble: rnd() * 6.28, size: s.size * (0.8 + rnd() * 0.45),
    }));
    return { s, mesh, members };
  });

  const at = (s: School, t: number, out: THREE.Vector3) => out.set(
    s.center[0] + s.reach[0] * Math.sin(t + s.phase), 0, s.center[1] + s.reach[1] * Math.sin(t * 2 + s.phase * 1.7) * 0.8,
  );
  const a = new THREE.Vector3(), b = new THREE.Vector3(), dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';

  return {
    group,
    update(time: number): void {
      for (const { s, mesh, members } of schools) {
        members.forEach((m, i) => {
          const t = time * s.speed - m.delay;
          at(s, t, a);
          at(s, t + 0.02, b);
          const yaw = Math.atan2(b.x - a.x, b.z - a.z) + 0.22 * Math.sin(time * 1.3 + m.wobble);
          const offset = m.side + 0.09 * Math.sin(time * 0.9 + m.wobble);
          a.x += Math.cos(yaw) * offset;
          a.z -= Math.sin(yaw) * offset;
          const bed = terrainHeight(a.x, a.z);
          a.y = THREE.MathUtils.lerp(bed + 0.3, Math.max(-0.22, bed + 0.35), m.high) + 0.05 * Math.sin(time * 0.8 + m.wobble);
          dummy.position.copy(a);
          dummy.rotation.set(0.12 * Math.cos(time * 0.8 + m.wobble), yaw, 0);
          dummy.scale.setScalar(m.size);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, settle(dummy.matrix));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

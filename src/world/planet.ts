import * as THREE from 'three';
import { FIELD } from '../config';

/**
 * 물의 행성. 섬과 선착장이 있는 꼭대기는 반지름 FLAT까지 평평하고, 그 바깥은 큰 구를 따라 휘어 내려간다.
 * 모든 자리는 '펼친 좌표' (x, z)로 정한다: 꼭대기(TOP)에서 어느 쪽으로 얼마나 걸어갔는지다. 꼭대기에서는 월드 좌표와 같다.
 */
export const TOP = { x: -0.9, z: -2.3 };
export const RADIUS = 12.5;
const DEPTH = RADIUS - 1; // 구의 중심에서 평평한 꼭대기까지
const FLAT = 4.25, SOFT = 0.3, EDGE = [4, 5.7] as const, TILT = Math.atan(FLAT / DEPTH);
export const CORE = new THREE.Vector3(TOP.x, -DEPTH, TOP.z);
/** 꼭대기에서 맞은편 끝까지 걸어간 거리 */
export const WALK = FLAT + (Math.PI - TILT) * RADIUS;

const { smoothstep } = THREE.MathUtils;
const blend = (a: number, b: number) => { const h = Math.max(SOFT - Math.abs(a - b), 0) / SOFT; return (h * h * SOFT) / 4; };
/** 걸어간 거리에 따른 방향(중심에서 본 각도) */
const angle = (s: number) => (s < FLAT ? Math.atan(s / DEPTH) : TILT + (s - FLAT) / RADIUS);

/** 펼친 좌표의 물 위 높이 y인 점을 월드로 옮긴다. up에는 그 자리의 위쪽 방향이 담긴다 */
export function onPlanet(x: number, y: number, z: number, out: THREE.Vector3, up = new THREE.Vector3()): THREE.Vector3 {
  const dx = x - TOP.x, dz = z - TOP.z, s = Math.hypot(dx, dz);
  if (s <= EDGE[0]) { up.set(0, 1, 0); return out.set(x, y, z); }
  const a = angle(s), c = Math.cos(a), top = c > 0.05 ? DEPTH / c : 1e3, r = Math.min(RADIUS, top) - blend(RADIUS, top), lean = a * smoothstep(s, EDGE[0], EDGE[1]), ex = dx / s, ez = dz / s;
  up.set(ex * Math.sin(lean), Math.cos(lean), ez * Math.sin(lean));
  return out.set(ex * Math.sin(a) * r, c * r, ez * Math.sin(a) * r).add(CORE).addScaledVector(up, y);
}

const Y = new THREE.Vector3(0, 1, 0), up = new THREE.Vector3(), at = new THREE.Vector3(), lean = new THREE.Quaternion(), turned = new THREE.Matrix4();
/** 펼친 좌표에 놓은 물체를 그 자리의 땅에 맞춰 세운다 (모양은 휘지 않는다) */
export function settle(m: THREE.Matrix4): THREE.Matrix4 {
  const e = m.elements;
  onPlanet(e[12], e[13], e[14], at, up);
  if (up.y > 0.99999) return m;
  m.setPosition(0, 0, 0).premultiply(turned.makeRotationFromQuaternion(lean.setFromUnitVectors(Y, up)));
  return m.setPosition(at);
}

/** 월드 (x, z) 바로 아래 잔잔한 수면의 높이. 카메라와 배가 쓴다 */
export function seaLevel(x: number, z: number): number {
  const r = Math.min(Math.hypot(x - TOP.x, z - TOP.z), RADIUS), y = CORE.y + Math.sqrt(RADIUS * RADIUS - r * r);
  return Math.min(0, y) - blend(0, y);
}

const v = new THREE.Vector3();
/** 월드의 점을 펼친 좌표로 되돌린다 (y는 그대로 둔다) */
export function unfold(p: THREE.Vector3, out: THREE.Vector2): THREE.Vector2 {
  v.copy(p).sub(CORE);
  const flat = Math.hypot(v.x, v.z), a = Math.atan2(flat, v.y), s = a < TILT ? DEPTH * Math.tan(a) : FLAT + (a - TILT) * RADIUS;
  return flat < 1e-6 ? out.set(TOP.x, TOP.z) : out.set(v.x, v.z).multiplyScalar(s / flat).add(at2.set(TOP.x, TOP.z));
}
const at2 = new THREE.Vector2();

const ball = new THREE.Sphere(CORE, RADIUS), plane = new THREE.Plane(Y, 0);
/** 시선이 닿는 수면의 점 */
export function touch(ray: THREE.Ray, out: THREE.Vector3): THREE.Vector3 | null {
  if (ray.intersectPlane(plane, out) && Math.hypot(out.x - TOP.x, out.z - TOP.z) < 4.9) return out;
  return ray.intersectSphere(ball, out);
}

/** 꼭대기에서 바깥으로 퍼지는 고리로 구를 덮는다. rings는 고리마다 걸어간 거리. 높이는 lift가 정한다 */
export function planetGeometry(rings: number[], around: number, lift?: (x: number, z: number) => number): THREE.BufferGeometry {
  const n = rings.length * around, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), flat = new Float32Array(n * 2), index = new Uint32Array((rings.length - 1) * around * 6), p = new THREE.Vector3(), u = new THREE.Vector3();
  rings.forEach((s, i) => {
    for (let k = 0; k < around; k++) {
      const a = (k / around) * Math.PI * 2, x = TOP.x + Math.cos(a) * s, z = TOP.z + Math.sin(a) * s, o = i * around + k;
      onPlanet(x, lift?.(x, z) ?? 0, z, p, u).toArray(position, o * 3);
      u.toArray(normal, o * 3);
      flat.set([x, z], o * 2);
      if (i === rings.length - 1) continue;
      const b = i * around + ((k + 1) % around);
      index.set([o, b, o + around, b, b + around, o + around], o * 6);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aFlat', new THREE.BufferAttribute(flat, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
/** 섬 둘레는 촘촘하게, 멀어질수록 성기게 놓은 고리. widest는 가장 넓은 간격 */
export function ringsOf(widest: number): number[] {
  const rings = [0];
  for (let s = 0; s < WALK; rings.push(s)) s = Math.min(WALK, s + THREE.MathUtils.lerp(0.05, s > 26 ? widest * 2.5 : widest, smoothstep(s, 5, 10)));
  return rings;
}

const f = (n: number) => n.toFixed(5);
/** 셰이더에서 쓰는 같은 계산 */
export const PLANET = /* glsl */ `
  const vec3 CORE = vec3(${CORE.toArray().map(f).join(', ')});
  const float RADIUS = ${f(RADIUS)};
  /** 잔잔한 수면에서 떨어진 높이. 물속이면 음수 */
  float above(vec3 p) {
    float a = length(p - CORE) - RADIUS, h = max(${f(SOFT)} - abs(a - p.y), 0.0) / ${f(SOFT)};
    return max(a, p.y) + h * h * ${f(SOFT / 4)};
  }
  /** 물속의 점에서 dir 쪽으로 물을 빠져나가는 거리 */
  float leaves(vec3 p, vec3 dir) {
    vec3 v = p - CORE;
    float b = dot(v, dir), t = -b + sqrt(max(b * b - dot(v, v) + RADIUS * RADIUS, 0.0));
    return max(dir.y > 1e-4 ? min(t, (0.05 - p.y) / dir.y) : t, 0.0);
  }
  /** 월드의 점을 펼친 좌표로. 꼭대기(0, 0)에서 걸어간 방향과 거리다 */
  vec2 unfold(vec3 p) {
    vec3 v = p - CORE;
    float flat1 = length(v.xz), a = atan(flat1, v.y);
    return mix(v.xz, v.xz / max(flat1, 1e-4) * (${f(FLAT)} + (a - ${f(TILT)}) * RADIUS), v.y < 0.0 ? 1.0 : smoothstep(${f(EDGE[0])}, ${f(EDGE[1])}, flat1));
  }
  const float TILE = ${f(FIELD)};`;

import * as THREE from 'three';
import { random } from '../world/noise';
import { type Hue, V, lerp, mix } from './clay';
import { foodMaterial, foodState, type FoodState } from './material';

/** 길쭉한 쌀 한 톨. 한쪽에 씨눈 자리가 살짝 패어 있다 */
function riceGrain(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 6, 5).rotateZ(Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), notch = Math.max(0, x - 0.55) * Math.max(0, y) * 0.5; p.setXYZ(i, x, (y - notch) * (1 - 0.1 * x), z * 0.86); }
  g.computeVertexNormals();
  return dress(g, 0.92, 0.6, 0.2);
}
/** 보통 도형에 조리 재질이 읽는 값을 붙인다 */
export function dress(g: THREE.BufferGeometry, gloss: number, thin: number, mark = 1, kind = 0): THREE.BufferGeometry {
  const n = g.attributes.position.count, skin = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) skin.set([kind, gloss, thin, mark], i * 4);
  g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4));
  g.setAttribute('aCoord', g.attributes.position.clone());
  if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return g;
}
export const RICE_RAW = 0xe9e2cc, RICE_DONE = 0xfff6e2;
let grain: THREE.BufferGeometry | null = null;

export interface Heap { mesh: THREE.Object3D; state: FoodState; /** 익은 정도 0~1: 단단한 생쌀이 부풀어 엉긴다 */ cook(k: number): void }
/** 밥알이 엉긴 더미. top(x,z)는 겉면의 높이(반지름 1 기준), 겉에 보이는 톨만 심는다 */
export function rice(count: number, top: (x: number, z: number) => number, o: { tint?: Hue; radius?: number; size?: number; seed?: number; oval?: number } = {}): Heap {
  const { radius = 1, size = 0.05, seed = 1, oval = 1 } = o, rnd = random(seed * 97 + 5), group = new THREE.Group(), state = foodState();
  state.uDepth.value = 0;
  const tint = new THREE.Color(o.tint ?? RICE_DONE), raw = new THREE.Color(o.tint ? mix(RICE_RAW, o.tint, 0.55) : RICE_RAW);
  // 밑덩이: 톨 사이로 보이는 그늘진 밥
  const plane = new THREE.RingGeometry(0.001, 1, 40, 12).rotateX(-Math.PI / 2), pp = plane.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) { const x = pp.getX(i) * 0.985, z = pp.getZ(i) * 0.985 * oval; pp.setXYZ(i, x * radius, top(x, z / oval) - size * 0.35, z * radius); }
  plane.computeVertexNormals();
  const under = new THREE.Mesh(dress(plane, 0.6, 0.4), foodMaterial(state, { color: tint.clone().multiplyScalar(0.8) }));
  under.receiveShadow = true;
  const mesh = new THREE.InstancedMesh((grain ??= riceGrain()), foodMaterial(state), count), put: { p: THREE.Vector3; q: THREE.Quaternion; n: THREE.Vector3; s: number }[] = [], q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + rnd() * 0.5, d = Math.sqrt((i + 0.5) / count) * 0.99, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.02, y = top(x, z), n = V(top(x - h, z) - top(x + h, z), 2 * h * radius, top(x, z - h) - top(x, z + h)).normalize();
    // 저마다 다른 쪽으로 눕고, 몇 톨은 비스듬히 선다
    q.setFromUnitVectors(V(0, 1, 0), n).multiply(new THREE.Quaternion().setFromEuler(e.set(0, rnd() * 6.283, (rnd() - 0.5) * (rnd() < 0.25 ? 1.7 : 0.7))));
    put.push({ p: V(x * radius, y + (rnd() - 0.35) * size * 0.45, z * oval * radius), q: q.clone(), n, s: 0.88 + rnd() * 0.24 });
    mesh.setColorAt(i, raw);
  }
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  let last = -1;
  const cook = (k: number) => {
    if (Math.abs(k - last) < 0.02) return;
    last = k;
    const c = raw.clone().lerp(tint, k), one = new THREE.Color();
    put.forEach((g, i) => { const long = size * lerp(0.62, 0.86, k) * g.s, fat = size * lerp(0.24, 0.43, k) * g.s; mesh.setMatrixAt(i, m.compose(g.p, g.q, V(long, fat, fat))); mesh.setColorAt(i, one.copy(c).multiplyScalar(0.93 + 0.1 * (((i * 7) % 10) / 10))); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  };
  cook(1);
  group.add(under, mesh);
  return { mesh: group, state, cook };
}

/** 면. 뻣뻣한 생면이 익으면서 휘어져 둥글게 감긴다 */
export function noodles(count: number, o: { color: Hue; done?: Hue; r?: number; radius?: number; seed?: number; high?: number }): Heap {
  const { r = 0.021, radius = 1, seed = 1, high = 0.26 } = o, rnd = random(seed * 53 + 9), state = foodState(), rows = 34, sides = 6;
  const n = count * (rows + 1) * sides, raw = new Float32Array(n * 3), soft = new Float32Array(n * 3), nr = new Float32Array(n * 3), ns = new Float32Array(n * 3), index: number[] = [], col = new Float32Array(n * 3), col2 = new Float32Array(n * 3);
  const c0 = new THREE.Color(o.color), c1 = new THREE.Color(o.done ?? o.color);
  for (let k = 0; k < count; k++) {
    const tilt = (rnd() - 0.5) * 0.5, off = (rnd() - 0.5) * 0.5, up = rnd(), turn = rnd() * 6.283, wide = 0.3 + 0.62 * Math.sqrt(rnd()), cx = (rnd() - 0.5) * (0.95 - wide) * 1.4, cz = (rnd() - 0.5) * (0.95 - wide) * 1.4, spin = 3.4 + rnd() * 3, lift = rnd() * 6, shade = 0.9 + 0.14 * rnd();
    const line = (hot: boolean) => (t: number) => {
      if (!hot) { const s = (t - 0.5) * 1.7; return V(Math.cos(tilt) * s * radius, 0.03 + up * 0.12 + 0.02 * s * tilt, (Math.sin(tilt) * s + off * (1 - 0.3 * Math.abs(s))) * radius); }
      const a = turn + t * spin, w = wide * (0.72 + 0.28 * Math.sin(t * 4 + lift)), x = cx + Math.cos(a) * w, z = cz + Math.sin(a) * w, d = Math.min(1, Math.hypot(x, z));
      return V(x * radius, 0.02 + (high * (1 - d * d * 0.85)) * (0.25 + 0.75 * up) + 0.03 * Math.sin(a * 2.3 + lift), z * radius);
    };
    for (const hot of [false, true]) {
      const f = line(hot), out = hot ? soft : raw, on = hot ? ns : nr;
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, p = f(t), d = f(Math.min(1, t + 0.01)).sub(f(Math.max(0, t - 0.01))).normalize(), side = V(-d.z, 0, d.x).normalize(), nn = side.clone().cross(d).multiplyScalar(-1), w = r * (hot ? 1.15 : 0.72) * (i === 0 || i === rows ? 0.5 : 1);
        for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2, v = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(nn, Math.sin(a)), at = (k * (rows + 1) * sides + i * sides + j) * 3; v.toArray(on, at); p.clone().addScaledVector(v, w).toArray(out, at); (hot ? c1 : c0).clone().multiplyScalar(shade).toArray(hot ? col2 : col, at); }
      }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) { const b = k * (rows + 1) * sides, a = b + i * sides + j, d = b + i * sides + ((j + 1) % sides); index.push(a, d, a + sides, d, d + sides, a + sides); }
  }
  const g = new THREE.BufferGeometry(), A = (a: Float32Array) => new THREE.BufferAttribute(a, 3);
  g.setAttribute('position', A(raw)); g.setAttribute('normal', A(nr)); g.setAttribute('color', A(col));
  g.setIndex(index);
  dress(g, 0.95, 0.5, 0.3);
  g.morphAttributes = { position: [A(soft)], normal: [A(ns)], color: [A(col2)] };
  g.boundingSphere = new THREE.Sphere(V(), radius * 1.4);
  const mesh = new THREE.Mesh(g, foodMaterial(state));
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, state, cook: (k) => { mesh.morphTargetInfluences![0] = k; } };
}

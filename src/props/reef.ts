import * as THREE from 'three';
import { noise, random } from '../world/noise';
import { onPlanet, settle } from '../world/planet';
import { CLUSTERS, groveMeshes, rockShape } from '../world/rocks';
import { terrainHeight } from '../world/terrain';
import { Kit, Strands, loft, place } from './kit';
import { leafMaterial, vivid } from './materials';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Rnd = () => number;
/** 멀리 있는 산호는 면을 줄여 만든다 */
let fine = 1;
const few = (n: number, least = 4) => Math.max(least, Math.round(n * fine));
type Part = { geo: THREE.BufferGeometry; color: THREE.Color | ((p: THREE.Vector3) => THREE.Color); matrix?: THREE.Matrix4 };

/** 가지 산호: 위로 갈수록 가늘고 밝아진다. flat이면 한 평면에서 갈라지는 부채 산호가 된다. */
function branches(rnd: Rnd, color: THREE.Color, flat: boolean): Part[] {
  const parts: Part[] = [];
  const tip = color.clone().lerp(new THREE.Color(0xfff3e4), 0.55);
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, length);
    const kit = new THREE.CylinderGeometry(radius * 0.72, radius, length, few(7), 1, true);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir)).setPosition(from.clone().lerp(to, 0.5));
    parts.push({ geo: kit, color: color.clone().lerp(tip, 1 - depth / 4), matrix: m });
    parts.push({ geo: new THREE.SphereGeometry(radius * 0.74, few(7), few(5, 3)), color: color.clone().lerp(tip, 1.15 - depth / 4), matrix: place([to.x, to.y, to.z]) });
    if (depth === 0) return;
    const n = flat ? 2 + (rnd() < 0.45 ? 1 : 0) : 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const side = flat
        ? V((i - (n - 1) / 2) * 1.1 + (rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.12)
        : V(Math.cos(i * (6.28 / n) + rnd() * 1.5), 0, Math.sin(i * (6.28 / n) + rnd() * 1.5)).multiplyScalar(0.55 + rnd() * 0.35);
      const next = dir.clone().add(side).add(V(0, 0.35, 0)).normalize();
      grow(to, next, length * (0.72 + rnd() * 0.18), radius * 0.72, depth - 1);
    }
  };
  if (flat) grow(V(0, -0.05, 0), V(0, 1, 0), 0.26, 0.045, 4);
  else for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + rnd();
    grow(V(Math.cos(a) * 0.08, -0.05, Math.sin(a) * 0.08), V(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(), 0.3, 0.075, 2);
  }
  return parts;
}

/** 뇌 산호: 구불구불한 골이 파인 둥근 덩어리 */
function brain(rnd: Rnd): THREE.BufferGeometry {
  const seed = rnd() * 50;
  const n = few(52), m = few(24);
  const rings = Array.from({ length: m + 1 }, (_, j) => {
    const b = (j / m) * Math.PI * 0.62;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const p = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
      const groove = Math.abs(noise(p.x * 6.5 + seed + p.y * 3, p.z * 6.5 - p.y * 3 + seed) - 0.5) * 2;
      return p.multiplyScalar(0.46 + 0.07 * Math.min(1, groove * 2.4)).multiply(V(1, 0.8, 1));
    }).reverse();
  });
  return loft(rings);
}

/** 관 해면: 속이 빈 통 몇 개 */
function tubes(rnd: Rnd, color: THREE.Color): Part[] {
  return Array.from({ length: 5 }, (_, i) => {
    const h = 0.45 + rnd() * 0.5, r = 0.075 + rnd() * 0.035, a = i * 1.35, d = i === 0 ? 0 : 0.17;
    const profile = [[r * 0.75, -0.06], [r * 0.95, h * 0.4], [r * 1.12, h * 0.95], [r * 1.02, h], [r * 0.72, h * 0.97], [r * 0.6, h * 0.55]];
    return {
      geo: new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), few(14, 7)),
      color: color.clone().multiplyScalar(0.85 + rnd() * 0.3),
      matrix: place([Math.cos(a) * d, 0, Math.sin(a) * d], [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22]),
    };
  });
}

/** 접시 산호: 물결치는 넓은 판 */
function plate(rnd: Rnd): THREE.BufferGeometry {
  const seed = rnd() * 9, n = few(30, 15);
  const profile = [[0.09, -0.08, 0], [0.07, 0.16, 0], [0.3, 0.25, 0.4], [0.52, 0.3, 1], [0.54, 0.315, 1], [0.3, 0.285, 0.4], [0.001, 0.25, 0]];
  return loft(profile.map(([r, y, wavy]) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const w = 1 + wavy * 0.13 * Math.sin(a * 3 + seed) + wavy * 0.06 * Math.sin(a * 7 + seed * 2);
    return V(Math.cos(a) * r * w, y + wavy * 0.035 * Math.sin(a * 5 + seed), Math.sin(a) * r * w);
  }).reverse()));
}

/** 위치에 따라 밝기가 달라지는 색 */
const shaded = (color: THREE.Color, light: (p: THREE.Vector3) => number) => (p: THREE.Vector3) => color.clone().multiplyScalar(light(p));

export const PALETTE = [0xff4a38, 0xff9a1f, 0xff4f78, 0xffc21f, 0xffe2c4, 0xff6a2a, 0xff7f9a];

/** 산호 한 그루. kind: 0 가지, 1 뇌, 2 관 해면, 3 부채, 4 접시 */
export function coral(kind: number, rnd: Rnd, color: THREE.Color): Part[] {
  if (kind === 0) return branches(rnd, color, false);
  if (kind === 1) return [{ geo: brain(rnd), color: shaded(color, (p) => 0.3 + 0.8 * THREE.MathUtils.smoothstep(p.clone().multiply(V(1, 1.25, 1)).length(), 0.455, 0.53)) }];
  if (kind === 2) return tubes(rnd, color);
  if (kind === 3) return branches(rnd, color, true);
  return [{ geo: plate(rnd), color: shaded(color, (p) => 0.4 + 0.6 * Math.hypot(p.x, p.z) / 0.55 + 0.14 * Math.sin(Math.atan2(p.z, p.x) * 15)) }];
}

/** 산호 무리 하나를 심는다. bedAt은 바닥 높이, set은 자리를 행성의 땅에 맞춘다 */
function grove(kit: Kit, weeds: Strands, rnd: Rnd, c: number, cx: number, cz: number, bedAt: (x: number, z: number) => number, set: (p: THREE.Vector3, up?: THREE.Vector3) => THREE.Vector3, stand: (m: THREE.Matrix4) => THREE.Matrix4): void {
  const count = 9 + (c % 3) * 2;
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + c, d = 0.38 + 0.62 * Math.sqrt(rnd());
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const bed = bedAt(x, z);
    if (bed > -0.45) continue;
    const size = Math.min(0.28 + rnd() * 0.22, -bed * 0.55) * ((i + c) % 5 === 4 ? 0.8 : 1);
    const color = new THREE.Color(PALETTE[(i + c * 3) % PALETTE.length]);
    const base = stand(place([x, bed, z], [0, rnd() * 6.28, 0], size));
    const parts = coral((i + c) % 5, rnd, color);
    for (const p of parts) kit.add(p.geo, p.color, p.matrix ? base.clone().multiply(p.matrix) : base, 0.04);
  }
  // 바다풀
  for (let i = 0; i < 70; i++) {
    const a = rnd() * 6.28, d = 0.5 + rnd() * 0.75;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const bed = bedAt(x, z);
    if (bed > -0.4) continue;
    const h = Math.min(0.16 + rnd() * 0.3, -bed * 0.6), t = rnd() * 6.28;
    const side = V(Math.cos(t), 0, Math.sin(t)), lean = V(Math.sin(t), 0, -Math.cos(t)).multiplyScalar(h * 0.25);
    const up = V(0, 1, 0), path = [0, 0.33, 0.66, 1].map((s) => set(V(x, bed - 0.02 + h * s, z).addScaledVector(lean, s * s), up));
    const root = new THREE.Color(0x2f8f5a), tip = new THREE.Color(0xb5e06a).multiplyScalar(0.8 + rnd() * 0.3);
    weeds.ribbon(path, side, [0.011, 0.013, 0.011, 0], up, [0, 0.35, 0.7, 1].map((s) => root.clone().lerp(tip, s)), [0, 0.35, 1.1, 2.2].map((s) => [t, 0, s]));
  }
}

/** 바위 무리 둘레의 산호밭과 흔들리는 바다풀, 불가사리. 행성의 나머지 바다에는 같은 산호밭 네 가지를 돌려 심는다 */
export function createReef() {
  const kit = new Kit(61), weeds = new Strands();
  const rnd = random(62);
  CLUSTERS.forEach(([cx, cz], c) => grove(kit, weeds, rnd, c, cx, cz, terrainHeight, (p, up) => onPlanet(p.x, p.y, p.z, p, up), settle));

  // 모래 위 불가사리
  for (const [x, z, color] of [[-1.9, 2.6, 0xff7a4a], [1.9, 1.6, 0xff5f7a], [4.2, 2.4, 0xffb347], [-4.7, 1.4, 0xff6a55], [0.4, 3.6, 0xffa03c]]) {
    const n = 40;
    const ring = (r: number, y: number) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, arm = (0.5 + 0.5 * Math.cos(a * 5)) ** 1.6;
      return V(Math.cos(a) * r * (0.32 + 0.68 * arm), y * (1 - 0.35 * arm), Math.sin(a) * r * (0.32 + 0.68 * arm));
    }).reverse();
    kit.add(loft([ring(0.001, 0.034), ring(0.06, 0.03), ring(0.12, 0.018), ring(0.135, -0.01)]), color, settle(place([x, terrainHeight(x, z) + 0.004, z], [0, x, 0])));
  }

  const group = new THREE.Group(), skin = vivid(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), 0.85), leaf = leafMaterial(true);
  const grass = new THREE.Mesh(weeds.geometry(), leaf);
  grass.receiveShadow = true;
  const stone = vivid(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.22), boulder = rockShape(3);
  fine = 0.5;
  const far = groveMeshes([0, 1, 2, 3].flatMap((kind) => {
    const corals = new Kit(80 + kind), blades = new Strands(), rocks = new Kit(90 + kind), dice = random(70 + kind);
    grove(corals, blades, dice, kind + 1, 0, 0, () => -1.1, (p) => p.setY(p.y + 1.1), (m) => m.setPosition(m.elements[12], m.elements[13] + 1.1, m.elements[14]));
    for (let i = 0; i < 3 + (kind % 3); i++) {
      const a = dice() * 6.28, d = i ? 0.35 + 0.35 * dice() : 0, s = (i ? 0.13 : 0.34) + 0.1 * dice();
      rocks.add(boulder, i % 3 ? 0x8f8a80 : 0xa89a86, place([Math.cos(a) * d, s * 0.2, Math.sin(a) * d], [0, a, 0], s));
    }
    return [{ geo: corals.mesh(skin).geometry, material: skin, kind }, { geo: blades.geometry(), material: leaf, kind }, { geo: rocks.mesh(stone).geometry, material: stone, kind }];
  }));
  fine = 1;
  group.add(kit.mesh(skin), grass, ...far.meshes);
  return { group, update: far.update };
}

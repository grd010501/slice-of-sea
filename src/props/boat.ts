import * as THREE from 'three';
import { Floating } from './floating';
import { Kit, loft, place } from './kit';
import { BOAT } from './layout';
import { matte } from './materials';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const DARK = 0x2c2a2c, WHITE = 0xfbf9f5;

/** 선체의 반폭과 갑판 높이. t는 고물 0 → 이물 1 */
const half = (t: number) => BOAT.beam * (t < 0.42 ? lerp(0.8, 1, Math.sin((t / 0.42) * Math.PI / 2)) : Math.max(Math.cos(((t - 0.42) / 0.58) * Math.PI / 2), 0) ** 0.72 * 0.98 + 0.02);
const deck = (t: number) => 0.155 + 0.055 * t * t;
const along = (t: number) => (t - 0.5) * BOAT.length;

/** 모서리가 셋인 돛. 가운데가 바람을 받아 옆으로 부푼다. */
function sail(tack: THREE.Vector3, head: THREE.Vector3, clew: THREE.Vector3, belly: number, roach: number): THREE.BufferGeometry {
  const rows = 26, cols = 12;
  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const luff = tack.clone().lerp(head, v);
    const leech = clew.clone().lerp(head, v).add(V(0, 0, roach * Math.sin(v * Math.PI)));
    rings.push(Array.from({ length: cols + 1 }, (_, j) => {
      const u = j / cols;
      const p = luff.clone().lerp(leech, u);
      p.x += belly * Math.sin(u ** 0.8 * Math.PI) * (1 - v) ** 0.6 * Math.min(1, v * 6 + 0.4);
      return p;
    }));
  }
  return loft(rings, false);
}

/** 참고 이미지의 하얀 돛단배. 물결을 따라 흔들린다. */
export function createBoat(heightAt: (x: number, z: number) => number) {
  const kit = new Kit(51);

  // 선체
  const stations = 30, points = 24;
  const rings = Array.from({ length: stations + 1 }, (_, i) => {
    const t = i / stations, b = half(t), top = deck(t);
    const keel = -0.1 * Math.sin(Math.min(1, (1 - t) * 1.6 + 0.12) * Math.PI / 2) * lerp(0.75, 1, Math.min(1, t * 3));
    return Array.from({ length: points + 1 }, (_, k) => {
      const a = (k / points) * Math.PI, c = Math.cos(a);
      const flare = Math.sin(a) ** 0.72;
      return V(Math.sign(c) * Math.abs(c) ** 0.55 * b, lerp(top, keel, flare), along(t) + 0.05 * (t - 0.5) * (1 - flare) * 2);
    });
  });
  kit.add(loft(rings, false), WHITE);
  kit.add(loft([rings[0], rings[0].map((p) => V(0, lerp(p.y, 0.06, 0.9), p.z))], false), WHITE); // 고물 판
  // 갑판과 옅은 나무 바닥
  const lid = (from: number, to: number, inset: number, y: number, color: number) => {
    const n = 26;
    const row = Array.from({ length: n + 1 }, (_, i) => {
      const t = lerp(from, to, i / n), b = Math.max(half(t) - inset, 0.001);
      return [V(b, deck(t) + y, along(t) + 0.05 * (t - 0.5) * 2), V(-b, deck(t) + y, along(t) + 0.05 * (t - 0.5) * 2)];
    });
    kit.add(loft(row, false), color);
  };
  lid(0, 1, 0.002, -0.004, WHITE);
  lid(0.03, 0.34, 0.035, 0.002, 0xd9b48c);
  // 선실
  const cabin = Array.from({ length: 15 }, (_, i) => {
    const s = i / 14, t = lerp(0.3, 0.74, s), w = half(t) * 0.62, h = 0.085 * Math.min(1, Math.sin(Math.PI * (0.1 + 0.9 * s ** 1.25)) * 1.5 + 0.02);
    return Array.from({ length: 17 }, (_, k) => {
      const a = (k / 16) * Math.PI, c = Math.cos(a);
      return V(Math.sign(c) * Math.abs(c) ** 0.5 * w, deck(t) - 0.01 + h * Math.sin(a) ** 0.5, along(t));
    });
  });
  kit.add(loft(cabin, false), WHITE);
  // 어두운 창: 선실 옆과 선체 옆
  for (const s of [-1, 1]) {
    for (const [t, y, w] of [[0.43, 0.215, 0.12], [0.56, 0.22, 0.1]]) kit.box(0.008, 0.022, w, [s * half(t) * 0.605, y, along(t)], DARK, 0, [0, 0, 0]);
    for (const [t, w] of [[0.3, 0.09], [0.44, 0.09], [0.58, 0.08]]) kit.box(0.01, 0.018, w, [s * half(t) * 0.985, 0.095, along(t)], DARK, 0, [0, t > 0.5 ? -s * 0.12 : 0, 0]);
  }

  // 돛대와 활대
  const mastZ = along(0.6), mastTop = 2.82, boomY = 0.44;
  kit.rod([0, 0.2, mastZ], [0, mastTop, mastZ], 0.014, 0.009, 0x55504e);
  kit.box(0.05, 0.022, 0.05, [0, mastTop, mastZ], DARK);
  const boomEnd = along(0.1);
  kit.rod([0, boomY, mastZ], [0.02, boomY + 0.015, boomEnd], 0.017, 0.015, DARK);
  const cloth = new Kit(52);
  cloth.add(sail(V(0, boomY + 0.03, mastZ - 0.012), V(0, mastTop - 0.05, mastZ - 0.012), V(0.02, boomY + 0.045, boomEnd + 0.02), 0.075, -0.05), 0xffffff);
  const bow = V(0, deck(1) + 0.03, along(1) + 0.03);
  cloth.add(sail(bow, V(0, mastTop - 0.12, mastZ + 0.02), V(0.05, 0.34, mastZ - 0.06), 0.1, 0.0), 0xffffff);
  // 돛의 활살
  for (const v of [0.22, 0.47, 0.71]) {
    const z = lerp(boomEnd, mastZ, v), y = lerp(boomY, mastTop, v);
    for (const x of [0.012, -0.012]) kit.beam([x + 0.03 * (1 - v), y - 0.01, z + 0.02], [x + 0.055 * (1 - v), y + 0.012, z + 0.2 * (1 - v * 0.6)], 0.004, 0.005, 0x8a8683);
  }
  // 당김줄
  const wire = (a: THREE.Vector3, b: THREE.Vector3, r = 0.0032) => kit.rod([a.x, a.y, a.z], [b.x, b.y, b.z], r, r, 0x9a9794, 0, 5);
  wire(V(0, mastTop, mastZ), V(0, deck(0) + 0.02, along(0)));
  for (const s of [-1, 1]) {
    wire(V(0, mastTop * 0.93, mastZ), V(s * half(0.56), deck(0.56), along(0.56)));
    kit.rod([0, 1.55, mastZ], [s * 0.11, 1.56, mastZ - 0.02], 0.004, 0.004, 0x8a8683);
  }

  // 그늘막과 난간
  for (const s of [-1, 1]) {
    for (const t of [0.09, 0.3]) kit.rod([s * half(t) * 0.8, deck(t), along(t)], [s * half(t) * 0.72, 0.37, along(t)], 0.0045, 0.0045, 0xd8d5d0);
    const rail = Array.from({ length: 9 }, (_, i): [number, number, number] => {
      const t = lerp(0.36, 0.985, i / 8);
      return [s * Math.max(half(t) - 0.012, 0.004), deck(t) + 0.085, along(t)];
    });
    kit.tube(rail, 0.0038, 0xd8d5d0, 5);
    for (const i of [0, 2, 4, 6]) kit.rod([rail[i][0], rail[i][1] - 0.085, rail[i][2]], rail[i], 0.0035, 0.0035, 0xd8d5d0);
  }
  const canopy = Array.from({ length: 9 }, (_, i) => {
    const s = i / 8;
    return Array.from({ length: 9 }, (_, k) => V((k / 4 - 1) * 0.185, 0.365 + 0.03 * Math.sin(Math.PI * k / 8) + 0.012 * Math.sin(Math.PI * s), lerp(along(0.05), along(0.36), s)));
  });
  kit.add(loft(canopy, false), DARK);
  // 타륜
  kit.add(new THREE.TorusGeometry(0.045, 0.004, 6, 24), 0xd8d5d0, place([0, 0.25, along(0.16)]));
  kit.rod([0, deck(0.16), along(0.17)], [0, 0.25, along(0.165)], 0.008, 0.006, 0xeeeae4);

  const group = new THREE.Group();
  group.add(kit.mesh(matte(THREE.DoubleSide, 0.38)), cloth.mesh(matte(THREE.DoubleSide, 0.9, 0.26)));
  const floating = new Floating(heightAt, BOAT.length, BOAT.beam * 2);

  return {
    group,
    update(dt: number): void {
      group.position.set(BOAT.x, 0, BOAT.z);
      group.rotation.set(0, BOAT.yaw, 0, 'YXZ');
      floating.apply(group, BOAT.x, BOAT.z, BOAT.yaw, dt);
    },
  };
}

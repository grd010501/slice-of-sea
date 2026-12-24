import * as THREE from 'three';
import { random } from '../world/noise';
import { Strands } from './kit';
import { houseToWorld, onIsland } from './layout';
import { leafMaterial, swayDepthMaterial } from './materials';
import { terrainHeight } from '../world/terrain';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const lerp = THREE.MathUtils.lerp;

interface FrondOptions {
  length: number;
  rise: number; // 처음 솟는 각도(라디안)
  droop: number; // 끝으로 갈수록 처지는 각도
  pairs: number; // 한쪽 작은 잎 수
  leaf: number; // 작은 잎 길이 비율
  base: THREE.Color;
  tip: THREE.Color;
  phase: number;
  trunk: number; // 줄기 흔들림을 물려받는 정도
}

/** 가운데 줄기 양옆으로 가는 잎이 갈라진 야자 잎 한 장 */
function frond(out: Strands, origin: THREE.Vector3, azimuth: number, o: FrondOptions, rnd: () => number): void {
  const heading = V(Math.cos(azimuth), 0, Math.sin(azimuth));
  const across = V(-heading.z, 0, heading.x);
  const steps = 14;
  const rib: THREE.Vector3[] = [origin.clone()];
  const tangent: THREE.Vector3[] = [];
  for (let i = 0; i < steps; i++) {
    const s = i / steps;
    const angle = o.rise - o.droop * s ** 1.15;
    const d = heading.clone().multiplyScalar(Math.cos(angle)).addScaledVector(UP, Math.sin(angle));
    tangent.push(d);
    rib.push(rib[i].clone().addScaledVector(d, o.length / steps));
  }
  tangent.push(tangent[steps - 1]);
  const at = (s: number) => {
    const f = s * steps, i = Math.min(Math.floor(f), steps - 1);
    return { p: rib[i].clone().lerp(rib[i + 1], f - i), d: tangent[i].clone().lerp(tangent[i + 1], f - i).normalize() };
  };
  const swayAt = (s: number, extra = 0): [number, number, number] => [o.phase, o.trunk, s * s + extra];

  // 줄기
  const ribColor = o.base.clone().lerp(new THREE.Color(0xc9b45a), 0.45);
  out.ribbon(
    rib, across, rib.map((_, i) => lerp(0.012, 0.002, i / steps) * Math.min(1, o.length)), UP,
    rib.map(() => ribColor), rib.map((_, i) => swayAt(i / steps)),
  );

  for (let i = 0; i < o.pairs; i++) {
    const s = lerp(0.1, 0.995, (i + 0.5) / o.pairs);
    const { p, d } = at(s);
    const up = new THREE.Vector3().crossVectors(across, d).normalize();
    if (up.y < 0) up.negate();
    const shape = Math.sin(Math.PI * (0.13 + 0.8 * s) ** 0.85);
    for (const k of [-1, 1]) {
      const len = o.length * o.leaf * Math.max(shape, 0.16) * (0.88 + rnd() * 0.24);
      const dir = across.clone().multiplyScalar(k).addScaledVector(d, 0.45 + 0.75 * s).addScaledVector(up, 0.28 - 0.1 * s).normalize();
      const w = 0.0145 * Math.min(1.1, o.length) * (0.85 + rnd() * 0.3);
      const a = p.clone();
      const b = a.clone().addScaledVector(dir, len * 0.45);
      const c = a.clone().addScaledVector(dir, len * 0.85).add(V(0, -len * (0.46 + rnd() * 0.2), 0));
      const width = new THREE.Vector3().crossVectors(dir, up).normalize().addScaledVector(up, k * 0.35).normalize();
      const shade = 0.82 + rnd() * 0.36;
      const c0 = o.base.clone().multiplyScalar(0.72 * shade);
      const c1 = o.base.clone().lerp(o.tip, 0.35 + 0.4 * s).multiplyScalar(shade);
      const c2 = o.tip.clone().multiplyScalar(shade * 1.05);
      const normal = up.clone().addScaledVector(dir, 0.25).add(V(0, 0.35, 0)).normalize();
      out.ribbon([a, b, c], width, [w * 0.6, w, 0], normal, [c0, c1, c2], [swayAt(s), swayAt(s, 0.12), swayAt(s, 0.3)]);
    }
  }
}

interface Palm { a: number; b: number; height: number; lean: [number, number]; bow: number; crown: number; fronds: number; lime: number }

/** 참고 이미지의 여섯 그루. lean은 (화면 오른쪽, 카메라 쪽) 기울기 */
const PALMS: Palm[] = [
  { a: -1.62, b: 0.62, height: 3.5, lean: [-0.42, 0.05], bow: -0.42, crown: 1.28, fronds: 22, lime: 0.35 }, // 왼쪽 앞 큰 나무
  { a: -2.2, b: -0.25, height: 2.1, lean: [-0.35, 0.1], bow: 0.1, crown: 1.0, fronds: 18, lime: 0.3 },
  { a: 0.05, b: -2.05, height: 2.75, lean: [0.1, 0.0], bow: 0.1, crown: 1.25, fronds: 19, lime: 0.6 }, // 지붕 뒤 가운데
  { a: -1.05, b: -1.85, height: 2.0, lean: [-0.1, 0.0], bow: 0.1, crown: 0.95, fronds: 16, lime: 0.25 },
  { a: 1.15, b: -1.8, height: 2.05, lean: [0.1, 0.0], bow: 0.1, crown: 1.05, fronds: 17, lime: 0.3 },
  { a: 1.85, b: -0.75, height: 2.9, lean: [0.8, 0.1], bow: -0.5, crown: 1.2, fronds: 20, lime: 0.85 }, // 오른쪽 휜 나무
];

function palmTrees(leaves: Strands, trunks: Strands): void {
  const rnd = random(77);
  const right = V(0.848, 0, -0.53), near = V(0.53, 0, 0.848);
  PALMS.forEach((palm, index) => {
    const phase = index * 1.37;
    const root = onIsland(palm.a, palm.b);
    root.y -= 0.1;
    const lean = right.clone().multiplyScalar(palm.lean[0]).addScaledVector(near, palm.lean[1]);
    const curve = (s: number) =>
      root.clone()
        .addScaledVector(lean, s + palm.bow * Math.sin(s * Math.PI) * 0.9)
        .add(V(0, palm.height * s, 0));

    // 마디가 있는 줄기: 마디마다 아래가 좁고 위가 벌어진다
    const rings = Math.round(palm.height * 13), sub = 3, sides = 12;
    const rows: { p: THREE.Vector3; r: number; c: THREE.Color; s: number }[] = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j < sub; j++) {
      const s = Math.min((i + j / sub) / rings, 1);
      const taper = lerp(0.062, 0.034, s ** 0.7) + 0.045 * Math.exp(-s * 14);
      const flare = [0.93, 1.0, 1.13][j];
      const tone = new THREE.Color([0x9a6a40, 0xc4925a, 0xddb27a][j]).multiplyScalar(0.9 + rnd() * 0.18);
      rows.push({ p: curve(s), r: taper * flare, c: tone, s });
    }
    const ring = (row: typeof rows[0], k: number) => {
      const a = (k / sides) * Math.PI * 2;
      return { n: V(Math.cos(a), 0.05, Math.sin(a)), p: row.p.clone().add(V(Math.cos(a) * row.r, 0, Math.sin(a) * row.r)) };
    };
    const sw = (s: number): [number, number, number] => [phase, s * s, 0];
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < sides; k++) {
      const A = ring(rows[i], k), B = ring(rows[i], k + 1), C = ring(rows[i + 1], k + 1), D = ring(rows[i + 1], k);
      const n = A.n.clone().add(B.n).normalize();
      const [lo, hi] = [rows[i], rows[i + 1]];
      trunks.triangle([A.p, C.p, B.p], n, [lo.c, hi.c, lo.c], [sw(lo.s), sw(hi.s), sw(lo.s)]);
      trunks.triangle([A.p, D.p, C.p], n, [lo.c, hi.c, hi.c], [sw(lo.s), sw(hi.s), sw(hi.s)]);
    }

    // 잎: 위는 솟고 아래는 처지는 세 층
    const crown = curve(1);
    const green = new THREE.Color(0x5c9222), lime = new THREE.Color(0xc8cc2c), deep = new THREE.Color(0x2f6a1e);
    for (let i = 0; i < palm.fronds; i++) {
      const layer = i / palm.fronds; // 0 위 → 1 아래
      const azimuth = i * 2.39996 + index;
      const fresh = THREE.MathUtils.clamp(palm.lime + (0.5 - layer) * 0.5 + (rnd() - 0.5) * 0.3, 0, 1);
      frond(leaves, crown.clone().add(V(Math.cos(azimuth) * 0.03, 0.02 - layer * 0.05, Math.sin(azimuth) * 0.03)), azimuth, {
        length: palm.crown * (0.86 + rnd() * 0.24) * (layer < 0.2 ? 0.86 : 1),
        rise: lerp(1.25, -0.02, layer ** 0.8) + (rnd() - 0.5) * 0.18,
        droop: lerp(2.0, 1.65, layer) + rnd() * 0.35,
        pairs: 34, leaf: 0.34,
        base: deep.clone().lerp(green, 0.4 + 0.6 * fresh), tip: green.clone().lerp(lime, fresh),
        phase, trunk: 1,
      }, rnd);
    }
    // 코코넛
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + index;
      const g = new THREE.IcosahedronGeometry(0.042, 2).translate(crown.x + Math.cos(a) * 0.065, crown.y - 0.055, crown.z + Math.sin(a) * 0.065);
      const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
      const c = new THREE.Color(i % 2 ? 0x8a6a35 : 0x7d8a3a);
      for (let t = 0; t < p.count; t += 3) {
        trunks.triangle([0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(p, t + q)), new THREE.Vector3().fromBufferAttribute(n, t), [c, c, c], [sw(1), sw(1), sw(1)]);
      }
    }
  });
}

/** 둥근 잎이 빽빽한 덤불 */
function bush(out: Strands, center: THREE.Vector3, size: THREE.Vector3, leaf: number, count: number, dark: number, light: number, seed: number, trunk = 0): void {
  const rnd = random(seed);
  const cDark = new THREE.Color(dark), cLight = new THREE.Color(light);
  // 울퉁불퉁한 덩어리 몇 개를 겹쳐 자연스러운 윤곽을 만든다
  const lumps = Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.4 + seed, r = i === 0 ? 0 : 0.5;
    return { c: V(Math.cos(a) * r, (rnd() - 0.35) * 0.55, Math.sin(a) * r), r: 0.52 + rnd() * 0.16 };
  });
  for (let i = 0; i < count; i++) {
    const lump = lumps[i % lumps.length];
    const y = 1 - 2 * rnd(), a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    const n = V(Math.cos(a) * r, y, Math.sin(a) * r);
    const shell = 0.72 + 0.32 * rnd();
    const p = lump.c.clone().addScaledVector(n, lump.r * shell).multiply(size).add(center);
    const lit = THREE.MathUtils.clamp(0.25 + 0.55 * n.y + 0.4 * (shell - 0.72) / 0.32 - 0.2 + rnd() * 0.25, 0, 1);
    const c = cDark.clone().lerp(cLight, lit);
    const dir = n.clone().add(V(rnd() - 0.5, rnd() * 0.5 - 0.1, rnd() - 0.5)).normalize();
    const side = new THREE.Vector3().crossVectors(dir, V(rnd() - 0.5, 1, rnd() - 0.5)).normalize();
    const l = leaf * (0.7 + rnd() * 0.6);
    const normal = n.clone().addScaledVector(UP, 0.5).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6)).normalize();
    const mid = p.clone().addScaledVector(dir, l * 0.45), end = p.clone().addScaledVector(dir, l).add(V(0, -l * 0.25, 0));
    const s: [number, number, number] = [seed, trunk, 0.25];
    out.ribbon([p, mid, end], side, [l * 0.08, l * 0.26, 0], normal, [c.clone().multiplyScalar(0.75), c, c.clone().multiplyScalar(1.12)], [s, s, s]);
  }
}

function fern(out: Strands, at: THREE.Vector3, size: number, seed: number, light = 0.4): void {
  const rnd = random(seed);
  const base = new THREE.Color(0x3f7a22), tip = new THREE.Color(0x86ab35).lerp(new THREE.Color(0xc3d04a), light);
  for (let i = 0; i < 11; i++) {
    frond(out, at, i * 2.39996 + seed, {
      length: size * (0.75 + rnd() * 0.4), rise: 1.25 - (i / 11) * 0.7, droop: 1.3 + rnd() * 0.4,
      pairs: 15, leaf: 0.3, base, tip, phase: seed, trunk: 0,
    }, rnd);
  }
}

/** 데크 둘레와 계단 옆의 풀 */
function grass(out: Strands): void {
  const rnd = random(5);
  const root = new THREE.Color(0x5c8020), tips = [0xa9c02c, 0xc6d03c, 0x86a82a].map((c) => new THREE.Color(c));
  const patches: [THREE.Vector3, THREE.Vector3, number, number][] = [
    // 시작, 끝(집 좌표), 폭, 가닥 수
    [houseToWorld(-1.2, 0, -1.2), houseToWorld(-1.16, 0, 1.25), 0.3, 3200],
    [houseToWorld(-0.6, 0, 1.92), houseToWorld(0.15, 0, 1.92), 0.16, 420],
    [houseToWorld(0.95, 0, 1.95), houseToWorld(1.8, 0, 1.6), 0.22, 900],
    [houseToWorld(1.84, 0, 1.4), houseToWorld(1.8, 0, -1.1), 0.3, 1600],
    [houseToWorld(1.3, 0, -1.3), houseToWorld(-1.1, 0, -1.35), 0.45, 1700],
  ];
  for (const [from, to, width, count] of patches) for (let i = 0; i < count; i++) {
    const p = from.clone().lerp(to, rnd());
    p.x += (rnd() + rnd() - 1) * width * 1.5;
    p.z += (rnd() + rnd() - 1) * width * 1.5;
    p.y = terrainHeight(p.x, p.z) - 0.01;
    if (p.y < 0.17) continue;
    const a = rnd() * Math.PI * 2, h = 0.07 + rnd() * 0.1;
    const bend = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(h * (0.25 + rnd() * 0.5));
    const side = V(-Math.sin(a), 0, Math.cos(a));
    const tip = tips[Math.floor(rnd() * 3)].clone().multiplyScalar(0.85 + rnd() * 0.3);
    const mid = p.clone().addScaledVector(bend, 0.35).add(V(0, h * 0.6, 0)), end = p.clone().add(bend).add(V(0, h, 0));
    out.ribbon([p, mid, end], side, [0.0085, 0.0075, 0], V(bend.x, 0.9, bend.z).normalize(), [root, tip.clone().lerp(root, 0.4), tip], [[a, 0, 0], [a, 0, 0.1], [a, 0, 0.3]]);
  }
}

export function createFoliage(): THREE.Group {
  const leaves = new Strands(), trunks = new Strands();
  palmTrees(leaves, trunks);

  const add = (a: number, b: number, y: number, size: [number, number, number], leaf: number, n: number, seed: number) =>
    bush(leaves, onIsland(a, b).add(V(0, y, 0)), V(...size), leaf, n, 0x1d3a14, 0x5d8a2c, seed);
  add(-1.75, -0.95, 0.5, [0.5, 0.62, 0.5], 0.13, 1500, 3);
  add(-2.2, -0.7, 0.32, [0.4, 0.42, 0.4], 0.12, 900, 4);
  add(1.5, -1.25, 0.55, [0.5, 0.68, 0.5], 0.13, 1500, 8);
  add(1.95, -0.85, 0.3, [0.32, 0.4, 0.32], 0.11, 700, 9);
  add(0.3, -2.05, 0.42, [0.62, 0.5, 0.45], 0.13, 1300, 12);

  fern(leaves, onIsland(-2.05, 0.5), 0.55, 21, 0.7);
  fern(leaves, onIsland(-1.75, 0.95), 0.4, 22, 0.9);
  fern(leaves, onIsland(-2.35, 0.1), 0.5, 23, 0.4);
  fern(leaves, onIsland(1.75, 0.05), 0.42, 24, 0.5);
  fern(leaves, onIsland(-0.6, -2.3), 0.5, 25, 0.4);
  grass(leaves);

  // 화분: 동그랗게 다듬은 나무와 잎이 긴 화초
  bush(leaves, houseToWorld(-0.95, 0.45, 0), V(0.13, 0.15, 0.13), 0.05, 620, 0x2f6420, 0x6fa83a, 31);
  fern(leaves, houseToWorld(0.74, 0.14, 0.74), 0.24, 32, 0.1);

  const group = new THREE.Group();
  const depth = swayDepthMaterial();
  const trunkMaterial = leafMaterial();
  trunkMaterial.roughness = 0.9;
  for (const [strands, material] of [[leaves, leafMaterial()], [trunks, trunkMaterial]] as const) {
    const mesh = new THREE.Mesh(strands.geometry(), material);
    mesh.customDepthMaterial = depth;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

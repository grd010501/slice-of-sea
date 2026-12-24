import * as THREE from 'three';
import { terrainHeight } from '../world/terrain';
import { Kit, Strands, place } from './kit';
import { HOUSE, houseFrame, houseToWorld } from './layout';
import { matte, woodMaterial } from './materials';

const WALL = 0xf6f1e8;
const FRAME = 0xb87a48;
const DECK = 0xc48660;
const BEAM = 0xa66c4c;
const LEG = 0xc98a62;

/** 구멍이 뚫린 벽. 원점은 왼쪽 아래, +z가 바깥이다. */
function wall(width: number, height: number, holes: [number, number, number, number][], depth = 0.07): THREE.BufferGeometry {
  const shape = new THREE.Shape([[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, y, w, h] of holes) {
    shape.holes.push(new THREE.Path([[x, y], [x, y + h], [x + w, y + h], [x + w, y]].map(([a, b]) => new THREE.Vector2(a, b))));
  }
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, bevelOffset: -0.006 })
    .translate(0, 0, -depth);
}

/** 주름 잡힌 커튼 */
function curtain(width: number, height: number, folds: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height, folds * 8, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / width) * folds * Math.PI * 2) * 0.014);
  g.computeVertexNormals();
  return g;
}

/** 초가지붕: 어두운 바탕 위에 짚을 처마부터 여러 겹 이어 덮는다. */
const EAVE = { x0: -1.1, x1: 1.24, z0: -1.1, z1: 1.44, y: 0.83 };
const RIDGE = { x0: -0.34, x1: 0.5, z: 0.15, rise: 0.84 };

function roofPoint(face: number, u: number, t: number): THREE.Vector3 {
  const { x0, x1, z0, z1, y } = EAVE;
  const corners = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
  const tops = [[RIDGE.x0, RIDGE.z], [RIDGE.x1, RIDGE.z], [RIDGE.x1, RIDGE.z], [RIDGE.x0, RIDGE.z]];
  const n = (face + 1) % 4;
  const mix = THREE.MathUtils.lerp;
  const ex = mix(corners[face][0], corners[n][0], u), ez = mix(corners[face][1], corners[n][1], u);
  const tx = mix(tops[face][0], tops[n][0], u), tz = mix(tops[face][1], tops[n][1], u);
  // 가운데가 살짝 부풀고 처마로 갈수록 완만해진다
  const h = RIDGE.rise * (t * 0.52 + 0.48 * Math.sin((t * Math.PI) / 2));
  return new THREE.Vector3(mix(ex, tx, t), y + h, mix(ez, tz, t));
}

function thatch(): THREE.Group {
  const group = new THREE.Group();
  const base = new Strands();
  const dark = new THREE.Color(0x6e5341);
  const normals = [0, 1, 2, 3].map((f) => {
    const a = roofPoint(f, 0.3, 0.1), b = roofPoint(f, 0.7, 0.1), c = roofPoint(f, 0.5, 0.8);
    return b.sub(a).cross(c.sub(a)).normalize();
  });
  const N = 12;
  for (let f = 0; f < 4; f++) {
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const q = (a: number, b: number) => roofPoint(f, a / N, b / N).addScaledVector(normals[f], -0.02);
      base.triangle([q(i, j), q(i + 1, j), q(i + 1, j + 1)], normals[f], [dark, dark, dark]);
      base.triangle([q(i, j), q(i + 1, j + 1), q(i, j + 1)], normals[f], [dark, dark, dark]);
    }
  }

  const straw = new Strands();
  const rnd = new Kit(31).rnd;
  const palette = [0x9a775f, 0xb8937a, 0xcfab8f, 0xe2c4a8, 0xa9856c, 0xeed6bc].map((c) => new THREE.Color(c));
  const rows = 17;
  for (let f = 0; f < 4; f++) {
    const n = normals[f];
    for (let r = 0; r < rows; r++) {
      const t0 = r / rows;
      const width = roofPoint(f, 0, t0).distanceTo(roofPoint(f, 1, t0));
      const count = Math.ceil(width / 0.0125) + 6;
      for (let i = 0; i < count; i++) {
        const u = THREE.MathUtils.clamp((i + rnd()) / count, 0, 1);
        const t = THREE.MathUtils.clamp(t0 + (rnd() * 1.4 - 0.2) / rows, 0, 0.995);
        const top = roofPoint(f, u, Math.min(t + 0.16, 1));
        const down = roofPoint(f, u, t).sub(roofPoint(f, u, t + 0.02)).normalize();
        const across = new THREE.Vector3().crossVectors(down, n).normalize();
        down.addScaledVector(across, (rnd() + rnd() - 1) * 0.55).normalize();
        const side = new THREE.Vector3().crossVectors(down, n).normalize();
        const length = 0.24 + rnd() * 0.16 + (r === 0 ? 0.05 : 0);
        const lift = 0.012 + rnd() * 0.035 + (rnd() < 0.04 ? 0.04 : 0); // 몇 가닥은 삐죽 솟는다
        const path = [0, 0.55, 1].map((s) => top.clone().addScaledVector(down, length * s).addScaledVector(n, lift * (0.3 + s)));
        path[2].y -= 0.012 + rnd() * 0.02; // 끝이 살짝 처진다
        const w = 0.0045 + rnd() * 0.0045;
        const c = palette[Math.floor(rnd() * palette.length)].clone().multiplyScalar(0.82 + rnd() * 0.32);
        const tilt = n.clone().addScaledVector(side, (rnd() - 0.5) * 0.9).addScaledVector(down, (rnd() - 0.5) * 0.4).normalize();
        straw.ribbon(path, side, [w, w, w * 0.25], tilt, [c.clone().multiplyScalar(0.72), c, c.clone().multiplyScalar(1.08)]);
      }
    }
  }
  // 용마루: 양쪽으로 넘겨 덮은 짚
  for (let i = 0; i < 260; i++) {
    const x = THREE.MathUtils.lerp(RIDGE.x0 - 0.05, RIDGE.x1 + 0.05, rnd());
    const a = rnd() * Math.PI * 2;
    const out = new THREE.Vector3(Math.cos(a) * 0.5, 0, Math.sin(a)).normalize();
    const p = new THREE.Vector3(x, EAVE.y + RIDGE.rise + 0.035, RIDGE.z);
    const path = [p, p.clone().addScaledVector(out, 0.1).add(new THREE.Vector3(0, -0.03, 0)), p.clone().addScaledVector(out, 0.25).add(new THREE.Vector3(0, -0.185, 0))];
    const side = new THREE.Vector3(-out.z, 0, out.x);
    const c = palette[Math.floor(rnd() * palette.length)].clone().multiplyScalar(0.85 + rnd() * 0.3);
    straw.ribbon(path, side, [0.008, 0.008, 0.002], out.clone().setY(1).normalize(), [c, c, c]);
  }

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  for (const s of [base, straw]) {
    const mesh = new THREE.Mesh(s.geometry().applyMatrix4(houseFrame), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function createHouse(): THREE.Group {
  const group = new THREE.Group();
  const solid = new Kit(11, houseFrame); // 벽, 화분, 천
  const wood = new Kit(12, houseFrame);
  const glass = new Kit(13, houseFrame);
  const H = 1.04;
  const HALF_PI = Math.PI / 2;

  // ── 벽 ── 왼쪽 면은 뒤쪽 절반이 한 단 들어가 있다
  const left = (z0: number, z1: number, x: number, win: [number, number, number, number]) => {
    // 벽의 왼쪽이 -z가 되도록 돌린다
    solid.add(wall(z1 - z0, H, [win]), WALL, place([x, 0, z0], [0, -HALF_PI, 0]));
    windowFrame([x, win[1] + win[3] / 2, z0 + win[0] + win[2] / 2], -HALF_PI, win[2], win[3]);
  };
  const windowFrame = (at: [number, number, number], yaw: number, w: number, h: number) => {
    const m = place(at, [0, yaw, 0]);
    const part = (gw: number, gh: number, gd: number, x: number, y: number, z: number, kit: Kit, color: number) =>
      kit.add(new THREE.BoxGeometry(gw, gh, gd), color, m.clone().multiply(place([x, y, z])), 0.08);
    const b = 0.03;
    for (const s of [-1, 1]) {
      part(b, h + b, 0.05, (s * w) / 2, 0, 0.004, wood, FRAME);
      part(w + b, b, 0.05, 0, (s * h) / 2, 0.004, wood, FRAME);
    }
    part(0.012, h, 0.02, 0, 0, -0.02, wood, FRAME);
    for (const y of [-h / 6, h / 6]) part(w, 0.009, 0.016, 0, y, -0.02, wood, FRAME);
    part(w, h, 0.006, 0, 0, -0.03, glass, 0xdfeaf0);
    for (const s of [-1, 1]) solid.add(curtain(w * 0.36, h, 4), 0xf3e9d8, m.clone().multiply(place([s * w * 0.31, 0, -0.075])));
  };
  left(-0.82, -0.18, -0.77, [0.15, 0.28, 0.29, 0.48]);
  left(-0.18, 0.6, -0.85, [0.3, 0.26, 0.34, 0.49]);
  solid.box(0.08, H, 0.07, [-0.81, H / 2, -0.145], WALL); // 단차 마감

  const front = 0.6;
  solid.add(wall(0.36, H, []), WALL, place([-0.85, 0, front]));
  solid.add(wall(0.37, H, []), WALL, place([0.48, 0, front]));
  solid.add(wall(0.97, 0.2, []), WALL, place([-0.49, H - 0.2, front]));
  // 오른쪽 면과 뒷면
  solid.add(wall(1.42, H, [[0.5, 0.27, 0.36, 0.45]]), WALL, place([0.85, 0, 0.6], [0, HALF_PI, 0]));
  windowFrame([0.85, 0.495, -0.08], HALF_PI, 0.36, 0.45);
  solid.add(wall(1.65, H, [[0.55, 0.27, 0.5, 0.45]]), WALL, place([0.85, 0, -0.82], [0, Math.PI, 0]));
  windowFrame([0.05, 0.495, -0.82], Math.PI, 0.5, 0.45);

  // ── 유리문 ──
  const top = H - 0.2;
  wood.box(0.045, top, 0.09, [-0.45, top / 2, front - 0.02], FRAME, 0.05);
  wood.box(0.07, top, 0.1, [0.45, top / 2, front - 0.02], 0x9a5638, 0.05);
  wood.box(0.95, 0.04, 0.09, [0, top - 0.01, front - 0.02], FRAME, 0.05);
  wood.box(0.95, 0.015, 0.09, [0, 0.008, front - 0.02], FRAME, 0.05);
  for (const [x0, x1, z] of [[-0.2, 0.12, front - 0.03], [0.1, 0.42, front - 0.06]]) {
    for (const x of [x0, x1]) wood.box(0.024, top - 0.04, 0.02, [x, top / 2, z], FRAME, 0.05);
    for (const y of [0.03, top - 0.04]) wood.box(x1 - x0, 0.024, 0.02, [(x0 + x1) / 2, y, z], FRAME, 0.05);
    glass.box(x1 - x0, top - 0.06, 0.005, [(x0 + x1) / 2, top / 2, z], 0xdfeaf0);
  }
  solid.add(curtain(0.23, top - 0.05, 6), 0xf1e6d6, place([-0.32, top / 2, front - 0.05]));
  solid.add(curtain(0.1, top - 0.05, 3), 0xf1e6d6, place([0.36, top / 2, front - 0.13]));

  // ── 실내 ── 유리 너머로 보이는 침대와 등
  wood.box(1.6, 0.012, 1.36, [0, 0.004, -0.11], 0xb98a5c);
  solid.box(0.62, 0.13, 0.62, [0.12, 0.11, -0.12], 0xfbf7ef);
  wood.box(0.66, 0.07, 0.68, [0.12, 0.04, -0.12], 0x8a5636);
  wood.box(0.68, 0.3, 0.035, [0.12, 0.2, -0.45], 0x8a5636);
  for (const x of [-0.03, 0.27]) solid.box(0.22, 0.07, 0.13, [x, 0.2, -0.36], 0xffffff, 0, [-0.35, 0, 0]);
  wood.box(1.5, 0.95, 0.02, [0, 0.48, -0.72], 0xd89a5a); // 침대 뒤 나무 벽
  for (let i = 0; i < 9; i++) wood.box(0.02, 0.95, 0.03, [-0.6 + i * 0.15, 0.48, -0.7], 0xa8693a);
  for (const x of [-0.12, 0.08, 0.28]) solid.add(new THREE.SphereGeometry(0.075, 18, 12), 0xfff6e6, place([x, 0.7, 0.3]));

  // ── 처마 기둥과 보 ──
  const posts: [number, number][] = [[-0.82, 1.3], [1.12, 1.3], [1.12, 0.1], [1.12, -0.95]];
  for (const [x, z] of posts) wood.rod([x, 0, z], [x + 0.008, 0.95, z], 0.028, 0.024, 0xb98060, 0.08);
  solid.add(new THREE.CylinderGeometry(0.052, 0.075, 0.2, 4, 1).rotateY(Math.PI / 4), 0xfaf6ee, place([-0.82, 0.1, 1.3]));
  wood.beam([-0.95, 0.88, 1.3], [1.2, 0.88, 1.3], 0.035, 0.045, BEAM);
  wood.beam([1.12, 0.88, 1.34], [1.12, 0.88, -1.05], 0.035, 0.045, BEAM);
  wood.beam([-0.82, 0.88, 1.32], [-0.82, 0.88, 0.55], 0.035, 0.045, BEAM);
  for (let i = 0; i < 9; i++) wood.beam([-0.8 + i * 0.235, 1.06, 0.6], [-0.98 + i * 0.275, 0.79, 1.4], 0.016, 0.024, BEAM, 0.1);

  // ── 데크 ──
  const D = { x0: -1.02, x1: 1.66, z0: -1.05, z1: 1.76 };
  const planks = 32, step = (D.z1 - D.z0) / planks;
  for (let i = 0; i < planks; i++) {
    wood.box(D.x1 - D.x0, 0.026, step - 0.007, [(D.x0 + D.x1) / 2, -0.013, D.z0 + (i + 0.5) * step], DECK, 0.14);
  }
  for (const z of [D.z0 + 0.03, 0.35, D.z1 - 0.03]) wood.beam([D.x0, -0.05, z], [D.x1, -0.05, z], 0.03, 0.05, BEAM, 0.06);
  for (const x of [D.x0 + 0.02, 0.2, D.x1 - 0.02]) wood.beam([x, -0.052, D.z0], [x, -0.052, D.z1], 0.03, 0.052, BEAM, 0.06);
  for (const x of [D.x0 + 0.06, -0.15, 0.75, D.x1 - 0.06]) for (const z of [D.z0 + 0.06, -0.1, 0.85, D.z1 - 0.06]) {
    const w = houseToWorld(x, 0, z);
    wood.rod([x, terrainHeight(w.x, w.z) - HOUSE.deck - 0.12, z], [x, -0.03, z], 0.034, 0.031, LEG, 0.1);
  }

  // ── 계단 ── 선착장 높이까지 내려간다
  for (let i = 0; i < 3; i++) wood.box(0.5, 0.024, 0.15, [0.55, -0.088 - i * 0.088, D.z1 + 0.07 + i * 0.125], DECK, 0.12);
  for (const x of [0.33, 0.77]) wood.beam([x, -0.06, D.z1 - 0.02], [x, -0.36, D.z1 + 0.42], 0.022, 0.05, BEAM);

  // ── 선베드 ──
  const lounger = (at: [number, number, number], yaw: number, frame: number, slat: number, kit: Kit) => {
    const base = place(at, [0, yaw, 0]);
    const put = (w: number, h: number, d: number, p: [number, number, number], c: number, r: [number, number, number] = [0, 0, 0]) =>
      kit.add(new THREE.BoxGeometry(w, h, d), c, base.clone().multiply(place(p, r)), 0.08);
    for (const z of [-0.105, 0.105]) {
      put(0.62, 0.022, 0.018, [0.02, 0.105, z], frame);
      for (const x of [-0.2, 0.27]) put(0.024, 0.1, 0.02, [x, 0.05, z], frame);
    }
    for (let i = 0; i < 12; i++) put(0.028, 0.012, 0.21, [-0.04 + i * 0.0335, 0.12, 0], slat);
    const back = base.clone().multiply(place([-0.05, 0.12, 0], [0, 0, -0.95]));
    for (let i = 0; i < 9; i++) kit.add(new THREE.BoxGeometry(0.028, 0.012, 0.21), slat, back.clone().multiply(place([-0.02 - i * 0.0335, 0, 0])), 0.08);
    for (const z of [-0.1, 0.1]) kit.add(new THREE.BoxGeometry(0.31, 0.02, 0.016), frame, back.clone().multiply(place([-0.155, -0.012, z])), 0.05);
  };
  lounger([0.02, 0, 1.2], -0.5, 0xc98a56, 0xdc9c64, wood);
  lounger([0.66, 0, 1.12], -0.42, 0xf4efe6, 0xffffff, solid);
  const cushion = place([0.66, 0, 1.12], [0, -0.42, 0]);
  solid.add(new THREE.BoxGeometry(0.4, 0.028, 0.2), 0xffffff, cushion.clone().multiply(place([0.13, 0.138, 0])));
  solid.add(new THREE.BoxGeometry(0.3, 0.028, 0.2), 0xffffff, cushion.clone().multiply(place([-0.05, 0.12, 0], [0, 0, -0.95])).multiply(place([-0.16, 0.02, 0])));

  // ── 화분 ── 잎은 foliage.ts에서 심는다
  solid.add(new THREE.CylinderGeometry(0.055, 0.04, 0.12, 20), 0xfaf6ee, place([-0.95, 0.06, 0]));
  solid.add(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 16), 0x4a3526, place([-0.95, 0.118, 0]));
  wood.rod([-0.95, 0.1, 0], [-0.95, 0.36, 0], 0.009, 0.007, 0x6b4a30);
  solid.add(new THREE.CylinderGeometry(0.07, 0.05, 0.15, 20), 0xfaf6ee, place([0.74, 0.075, 0.74]));

  group.add(solid.mesh(matte(THREE.DoubleSide)), wood.mesh(woodMaterial()), thatch());
  const panes = glass.mesh(new THREE.MeshStandardMaterial({
    color: 0xcfe0e6, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false,
  }));
  panes.castShadow = false;
  group.add(panes);
  // 실내 등: 그늘진 방 안이 은은하게 밝다
  const lamp = new THREE.PointLight(0xffd9a0, 0.7, 1.8, 1.6);
  lamp.position.copy(houseToWorld(0.05, 0.55, 0.1));
  group.add(lamp);
  return group;
}

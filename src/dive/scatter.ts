import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { breathe } from '../core/breathe';
import { Kit, Strands } from '../props/kit';
import { leafMaterial } from '../props/materials';
import { PALETTE, coral } from '../props/reef';
import { fbm, random } from '../world/noise';
import { ROCKS, type Rock, TILE, grassy, reseed, rocksOf, seabedHeight, tileRandom, within, zoneAt } from './land';
import { relief } from '../core/surface';
import { seabedLight } from './seabed';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = THREE.MathUtils.smoothstep;
const LOAD = 48, DROP = 62; // 이 안의 칸을 불러오고, 이보다 멀면 버린다
const NEAR = 15; // 그림자를 드리우고 자세한 모양으로 그리는 거리
const CLOSE = 4.6; // 눈앞에 붙은 것은 비쳐 보이는 재질로 그린다

// ── 모양 창고: 몇 가지만 만들어 두고 자리마다 돌리고 키워서 쓴다

function rock(i: number, detail: number): THREE.BufferGeometry {
  const shell = new THREE.IcosahedronGeometry(1, detail);
  shell.deleteAttribute('normal');
  shell.deleteAttribute('uv');
  const geo = mergeVertices(shell), pos = geo.attributes.position as THREE.BufferAttribute, colors = new Float32Array(pos.count * 3);
  const p = V(), stone = new THREE.Color(0x8c8478), moss = new THREE.Color(0x6f9a6a), pink = new THREE.Color(0xc79aa0), c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) { // 밑동은 어둡게 해서 멀리서도 바닥에 묻혀 보이게 한다
    p.fromBufferAttribute(pos, k);
    const lump = fbm(p.x * 1.6 + i * 9 + p.y, p.z * 1.6 - p.y + i * 5), fine = fbm(p.x * 6 + p.y * 4, p.z * 6 - p.y * 4 + i);
    p.multiplyScalar(0.62 + 0.62 * lump + 0.12 * (fine - 0.5));
    c.lerpColors(stone, moss, smooth(p.y + (fine - 0.5) * 1.4, 0.1, 0.75)).lerp(pink, smooth(lump, 0.55, 0.75) * 0.6).multiplyScalar((0.72 + 0.5 * fine) * (0.5 + 0.5 * smooth(p.y, -0.25, 0.4))).toArray(colors, k * 3);
    pos.setXYZ(k, p.x, p.y, p.z);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function coralShape(kind: number, tint: number): THREE.BufferGeometry {
  const kit = new Kit(201 + kind * 7 + tint), rnd = random(230 + kind * 9 + tint);
  for (const p of coral(kind, rnd, new THREE.Color(PALETTE[(kind * 2 + tint * 3) % PALETTE.length]))) kit.add(p.geo, p.color, p.matrix, 0.05);
  const geo = kit.mesh(new THREE.Material()).geometry;
  geo.deleteAttribute('uv');
  return geo;
}

const ROOT = new THREE.Color(0x2b6b3c), TIP = new THREE.Color(0xb4c74a);
/** 넓은 잎의 키 큰 해초 한 다발 */
function kelp(i: number): THREE.BufferGeometry {
  const weeds = new Strands(), rnd = random(300 + i);
  for (let n = 0; n < 9; n++) {
    const a = rnd() * 6.28, d = 0.75 * Math.sqrt(rnd()), x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = 1.4 + rnd() * 2.6, t = rnd() * 6.28, side = V(Math.cos(t), 0, Math.sin(t)), lean = V(Math.sin(t), 0, -Math.cos(t));
    const s = Array.from({ length: 10 }, (_, k) => k / 9);
    weeds.ribbon(
      s.map((u) => V(x, h * u, z).addScaledVector(lean, 0.3 * u * u * h * 0.4 + 0.07 * Math.sin(u * 14 + t))),
      side, s.map((u) => 0.075 * Math.sin(Math.PI * (0.12 + 0.88 * u)) + (u < 1 ? 0.01 : 0)), V(lean.x * 0.5, 0.85, lean.z * 0.5).normalize(),
      s.map((u) => ROOT.clone().lerp(TIP, u * (0.6 + 0.4 * rnd()))), s.map((u) => [t, u * u * 5, u * 2.6]),
    );
  }
  return weeds.geometry();
}
/** 바닥의 바다풀 한 줌 */
function grass(i: number): THREE.BufferGeometry {
  const weeds = new Strands(), rnd = random(340 + i);
  for (let n = 0; n < 15; n++) {
    const a = rnd() * 6.28, d = 1.5 * Math.sqrt(rnd()), h = 0.2 + rnd() * 0.45, t = rnd() * 6.28;
    const side = V(Math.cos(t), 0, Math.sin(t)), lean = V(Math.sin(t), 0, -Math.cos(t)).multiplyScalar(h * 0.3);
    weeds.ribbon([0, 0.5, 1].map((u) => V(Math.cos(a) * d, h * u, Math.sin(a) * d).addScaledVector(lean, u * u)), side, [0.02, 0.018, 0], V(0, 1, 0),
      [0.1, 0.5, 1].map((u) => ROOT.clone().lerp(TIP, u * 0.8)), [0, 0.5, 1.6].map((s) => [t, 0, s]));
  }
  return weeds.geometry();
}

/** 같은 모양을 한 번의 명령으로 그리는 묶음. 자리가 정해져 있어 멀리 가도 메모리가 늘지 않는다 */
class Batch {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(geo: THREE.BufferGeometry, material: THREE.Material, private size: number, casts: boolean) {
    this.mesh = new THREE.InstancedMesh(geo, material, size);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = casts;
    this.mesh.receiveShadow = true;
  }
  clear(): void { this.n = 0; }
  add(m: Float32Array, grow: number): void {
    if (this.n >= this.size) return;
    const to = this.mesh.instanceMatrix.array as Float32Array, at = this.n++ * 16;
    to.set(m, at);
    if (grow < 1) for (let i = 0; i < 12; i++) to[at + i] *= grow;
  }
  flush(): void {
    const { mesh } = this;
    mesh.count = this.n;
    mesh.visible = this.n > 0;
    if (!this.n) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }
}

interface Item { kind: number; m: Float32Array; x: number; y: number; z: number; r: number }
interface Tile { i: number; j: number; ground: THREE.Mesh; items: Item[]; rocks: Rock[]; ball: THREE.Sphere }

const KELP: [number, number, number][] = [[-8.2, 0.8, 1], [8.6, -0.4, 1], [-1.6, -8.8, 1], [11.5, 3.2, 1], [17, 7, 1]]; // 처음 들어가는 자리의 해초

/** 사람 둘레의 칸만 만들고, 멀어진 칸은 버린다 */
export async function createScatter(scene: THREE.Scene, sand: THREE.Material) {
  // [자세한 모양, 먼 모양, 재질, 비치는 재질, 한꺼번에 그릴 수 있는 수, 그림자]
  const kinds: { close: Batch; near: Batch; far: Batch }[] = [];
  const add = (geo: THREE.BufferGeometry, low: THREE.BufferGeometry, solid: THREE.Material, faded: THREE.Material, size: number, casts: boolean) => {
    const kind = { close: new Batch(geo, faded, Math.min(size, 60), casts), near: new Batch(geo, solid, size, casts), far: new Batch(low, solid, size, false) };
    for (const b of [kind.close, kind.near, kind.far]) scene.add(b.mesh);
    kinds.push(kind);
  };
  const pair = (make: () => THREE.MeshStandardMaterial, glow: number) => [seabedLight(make(), glow), seabedLight(make(), glow, true)] as const;
  // 바위와 산호의 요철
  const stone = pair(() => relief(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }), 'rock'), 0.05);
  const hard = pair(() => relief(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), 'coral'), 0.14);
  const leaf = pair(() => leafMaterial(), 0.1);
  const ROCK = 8, TINT = 3, CORAL = 5 * TINT, WEED = 4, GRASS = 3;
  for (let i = 0; i < ROCK; i++) { await breathe(); add(rock(i, 18), rock(i, 6), ...stone, 60, true); }
  for (let i = 0; i < CORAL; i++) { await breathe(); const geo = coralShape(Math.floor(i / TINT), i % TINT); add(geo, geo, ...hard, 170, true); }
  for (let i = 0; i < WEED; i++) { const geo = kelp(i); add(geo, geo, ...leaf, 240, false); }
  for (let i = 0; i < GRASS; i++) { const geo = grass(i); add(geo, geo, ...leaf, 200, false); }

  // ── 바닥: 칸마다 같은 격자를 쓰고 높이만 바꾼다. 버린 칸의 것을 다시 쓴다
  const SEG = 28, SIDE = SEG + 1, STEP = TILE / SEG, index: number[] = [], heights = new Float32Array((SIDE + 2) ** 2);
  for (let b = 0; b < SEG; b++) for (let a = 0; a < SEG; a++) { const k = b * SIDE + a; index.push(k, k + SIDE, k + 1, k + 1, k + SIDE, k + SIDE + 1); }
  const shared = new THREE.BufferAttribute(new Uint16Array(index), 1), spare: THREE.Mesh[] = [];
  const ground = (i: number, j: number): THREE.Mesh => {
    let mesh = spare.pop();
    if (!mesh) {
      const geo = new THREE.BufferGeometry();
      geo.setIndex(shared);
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3));
      geo.boundingSphere = new THREE.Sphere(V(0, -3, 0), 15);
      mesh = new THREE.Mesh(geo, sand);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    const W = SIDE + 2, x0 = i * TILE - TILE / 2, z0 = j * TILE - TILE / 2;
    for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) heights[b * W + a] = seabedHeight(x0 + (a - 1) * STEP, z0 + (b - 1) * STEP);
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute, normal = mesh.geometry.attributes.normal as THREE.BufferAttribute, n = V();
    for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) {
      const k = (b + 1) * W + a + 1, v = b * SIDE + a;
      pos.setXYZ(v, a * STEP - TILE / 2, heights[k], b * STEP - TILE / 2);
      n.set(heights[k - 1] - heights[k + 1], 2 * STEP, heights[k - W] - heights[k + W]).normalize();
      normal.setXYZ(v, n.x, n.y, n.z);
    }
    pos.needsUpdate = normal.needsUpdate = true;
    mesh.position.set(i * TILE, 0, j * TILE);
    mesh.visible = true;
    return mesh;
  };

  const o = new THREE.Object3D(), up = V(0, 1, 0), slope = V(), tilt = new THREE.Quaternion();
  const build = (i: number, j: number): Tile => {
    const rnd = tileRandom(i, j), rocks = rocksOf(i, j, rnd), items: Item[] = [], cx = i * TILE, cz = j * TILE;
    const put = (kind: number, x: number, y: number, z: number, sx: number, sy: number, r: number, lie = false) => {
      o.position.set(x, y, z);
      o.quaternion.setFromAxisAngle(up, rnd() * 6.28);
      if (lie) { // 비탈을 따라 눕힌다
        slope.set(seabedHeight(x - 0.6, z) - seabedHeight(x + 0.6, z), 1.2, seabedHeight(x, z - 0.6) - seabedHeight(x, z + 0.6)).normalize();
        o.quaternion.premultiply(tilt.setFromUnitVectors(up, slope));
      }
      o.scale.set(sx, sy, sx);
      o.updateMatrix();
      items.push({ kind, m: new Float32Array(o.matrix.elements), x, y, z, r });
    };
    for (const [x, z, r, h] of rocks) {
      const top = seabedHeight(x, z), foot = Math.min(...[0, 1, 2, 3].map((k) => seabedHeight(x + Math.cos(k * 1.57) * r * 0.8, z + Math.sin(k * 1.57) * r * 0.8)), top);
      put(Math.floor(rnd() * ROCK), x, foot + h * 0.12, z, r, h + top - foot, Math.max(r, h) + top - foot); // 비탈에서는 낮은 쪽까지 묻는다
      const zone = zoneAt(x, z), rich = zone === 'reef' || zone === 'garden', turn = rnd() * 6.28, first = Math.floor(rnd() * CORAL);
      const count = Math.min(16, Math.round((rich ? 6 : 2) + r * (rich ? 3 : 1.4)));
      for (let k = 0; k < count; k++) {
        const a = turn + k * 2.39996, d = r * (0.85 + 0.6 * rnd()), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, s = 0.75 + rnd() * 0.75;
        put(ROCK + (first + k * 4) % CORAL, px, seabedHeight(px, pz) - 0.04, pz, s, s, s * 0.8);
      }
    }
    const grove = (x: number, z: number, tall: number) => {
      for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + rnd(), d = 0.5 + 0.7 * rnd(), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        put(ROCK + CORAL + Math.floor(rnd() * WEED), px, seabedHeight(px, pz) - 0.25, pz, 1, tall * (0.85 + 0.3 * rnd()), 2.2 * tall);
      }
    };
    for (const [x, z, tall] of KELP) if (Math.round(x / TILE) === i && Math.round(z / TILE) === j) grove(x, z, tall);
    const forest = within(cx, cz, 'kelp') < 1.05, groves = forest ? 5 : rnd() < 0.24 ? 1 : 0;
    for (let k = 0; k < groves; k++) {
      const x = cx + (rnd() - 0.5) * TILE, z = cz + (rnd() - 0.5) * TILE;
      if (Math.hypot(x, z) > 14 && !rocks.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 0.8)) grove(x, z, forest ? 1.5 : 1.1);
    }
    for (let k = 0; k < 30; k++) {
      const x = cx + (rnd() - 0.5) * TILE, z = cz + (rnd() - 0.5) * TILE;
      if (grassy(x, z)) put(ROCK + CORAL + WEED + Math.floor(rnd() * GRASS), x, seabedHeight(x, z) - 0.03, z, 1, 1, 1.6, true);
    }
    ROCKS.push(...rocks);
    return { i, j, ground: ground(i, j), items, rocks, ball: new THREE.Sphere(V(cx, seabedHeight(cx, cz) + 2, cz), 13) };
  };

  const tiles = new Map<string, Tile>();
  const drop = (id: string, t: Tile) => {
    t.ground.visible = false;
    spare.push(t.ground);
    for (const r of t.rocks) ROCKS.splice(ROCKS.indexOf(r), 1);
    tiles.delete(id);
  };
  /** 가장 가까운 빈 칸 하나를 채운다. 채울 것이 없으면 false */
  const step = (eye: THREE.Vector3): boolean => {
    const ci = Math.round(eye.x / TILE), cj = Math.round(eye.z / TILE), n = Math.ceil(LOAD / TILE);
    let near = LOAD, pick: [number, number] | null = null;
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const d = Math.hypot(i * TILE - eye.x, j * TILE - eye.z);
      if (d < near && !tiles.has(`${i},${j}`)) { near = d; pick = [i, j]; }
    }
    if (!pick) return false;
    tiles.set(pick.join(), build(...pick));
    return true;
  };

  let range = 40, stale = true;
  const last = new THREE.Matrix4(), view = new THREE.Matrix4(), frustum = new THREE.Frustum();
  return {
    tiles,
    /** 바위와 산호를 그리는 거리 */
    setRange(v: number): void { range = v; stale = true; },
    /** 새 바다를 펼친다. 화면이 가려져 있을 때 부른다 */
    async renew(seed: number, eye: THREE.Vector3): Promise<void> {
      for (const [id, t] of tiles) drop(id, t);
      reseed(seed);
      while (step(eye)) await breathe();
      stale = true;
    },
    update(camera: THREE.PerspectiveCamera): void {
      const eye = camera.position;
      if (step(eye)) stale = true; // 한 프레임에 한 칸만 만들어 끊기지 않게 한다
      for (const [id, t] of tiles) if (Math.hypot(t.i * TILE - eye.x, t.j * TILE - eye.z) > DROP) drop(id, t);
      if (!stale && last.elements.every((v, k) => Math.abs(v - camera.matrixWorld.elements[k]) < 1e-4)) return; // 가만히 있으면 할 일이 없다
      last.copy(camera.matrixWorld);
      stale = false;
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
      for (const { close, near, far } of kinds) { close.clear(); near.clear(); far.clear(); }
      for (const t of tiles.values()) {
        const away = Math.hypot(t.ball.center.x - eye.x, t.ball.center.z - eye.z);
        if (away > range + 11 || (away > NEAR + 11 && !frustum.intersectsSphere(t.ball))) continue; // 가까운 칸은 화면 밖이어도 그림자를 드리운다
        for (const { kind, m, x, y, z, r } of t.items) {
          const d = Math.hypot(x - eye.x, z - eye.z);
          if (d > range) continue;
          const batch = kinds[kind], grow = Math.min(1, (range - d) / 5 + 0.02); // 먼 곳의 것은 물빛 속에서 서서히 자라나듯 나타난다
          (d < NEAR ? (Math.hypot(d, Math.max(0, Math.abs(y - eye.y) - r)) - r < CLOSE ? batch.close : batch.near) : batch.far).add(m, grow);
        }
      }
      for (const { close, near, far } of kinds) { close.flush(); near.flush(); far.flush(); }
    },
  };
}

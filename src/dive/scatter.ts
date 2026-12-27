import * as THREE from 'three';
import { breathe } from '../core/breathe';
import { leafMaterial } from '../props/materials';
import { CORALS, GOLD, GREEN, KIND, LEAFY, SHRUB, WEEDS, coralShape, grassShape, weedShape } from './flora';
import { coralMaterial, sandMaterial, seabedLight, stoneMaterial } from './haze';
import { type Den, type Open, ROCKS, type Rock, TILE, type Whale, denOf, grassy, onDen, onWhale, openAt, reseed, rocksOf, seabedHeight, taken, tileRandom, towerOf, whaleOf, within } from './land';
import { denGlow, denGlowMaterial, denLightMaterial, denLights, denMaterial, denShape } from './den';
import { STONES, type Seats, isTower, stoneShape } from './stone';
import { opalMaterial, whaleShape } from './whale';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LOAD = 48, DROP = 62; // 이 안의 칸을 불러오고, 이보다 멀면 버린다
const NEAR = 15; // 그림자를 드리우고 자세한 모양으로 그리는 거리
const FAR = 96; // 기둥 바위의 실루엣은 이만큼 멀리서도 보인다
const CLOSE = 3.1; // 눈앞에 붙은 것은 비쳐 보이는 재질로 그린다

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

/** tall: 멀리서도 줄어들지 않는 큰 것 */
interface Item { kind: number; m: Float32Array; x: number; y: number; z: number; r: number; tall?: boolean }
interface Tile { i: number; j: number; ground: THREE.Mesh; items: Item[]; rocks: Rock[]; ball: THREE.Sphere }

/** 처음 들어가는 자리의 해초 [x, z, 키, 모양] */
const KELP: [number, number, number, number][] = [[-6.6, -9.4, 1.25, GOLD[0]], [6.2, -10.6, 1.3, GOLD[1]], [12.4, -3.4, 1.2, GREEN[0]], [-13, -3.6, 1.3, LEAFY], [-7.2, 2.2, 0.9, SHRUB], [7.4, 2.8, 0.85, SHRUB], [3.4, -7.6, 0.8, SHRUB], [-12, 8, 1.2, GOLD[1]], [15, 6, 1.2, LEAFY]];
/** 구역마다 자라는 산호. 뒤에 여러 번 적은 것이 더 흔하다 */
const { finger, bush, agave, shelf, lily, brain, fan } = KIND;
const GROWS: Record<Open, number[]> = {
  reef: [...finger, finger[0], finger[0], finger[1], finger[1], bush[0], bush[1], ...agave, agave[0], brain[0], fan[0]],
  garden: [finger[3], finger[2], bush[1], bush[0], ...lily, ...lily, ...brain, fan[1], agave[2]],
  kelp: [...agave, ...lily, bush[1], brain[0], finger[3]],
  sand: [...lily, finger[3], brain[0], agave[2]],
  deep: [...bush, ...agave, agave[1], fan[1], finger[2]],
};

/** 사람 둘레의 칸만 만들고, 멀어진 칸은 버린다 */
export async function createScatter(scene: THREE.Object3D) {
  // [자세한 모양, 먼 모양, 재질, 비치는 재질, 한꺼번에 그릴 수 있는 수, 그림자, 자세히 그리는 거리]
  const kinds: { close: Batch; near: Batch; far: Batch; reach: number }[] = [];
  const add = (geo: THREE.BufferGeometry, low: THREE.BufferGeometry, [solid, faded]: readonly [THREE.Material, THREE.Material], size: number, casts: boolean, reach = NEAR) => {
    const kind = { close: new Batch(geo, faded, Math.min(size, 60), casts), near: new Batch(geo, solid, size, casts), far: new Batch(low, solid, size, casts && low !== geo), reach };
    for (const b of [kind.close, kind.near, kind.far]) scene.add(b.mesh);
    kinds.push(kind);
  };
  const pair = (make: () => THREE.MeshStandardMaterial, glow: number) => [seabedLight(make(), glow), seabedLight(make(), glow, true)] as const;
  const stone = [stoneMaterial(false), stoneMaterial(true)] as const, opal = [opalMaterial(false), opalMaterial(true)] as const, sand = sandMaterial();
  const hard = [coralMaterial(false), coralMaterial(true)] as const;
  const leaf = pair(() => leafMaterial(), 0.16);
  const CORAL = STONES, WEED = CORAL + CORALS, GRASS = 3, LAWN = WEED + WEEDS, WHALE = LAWN + GRASS, DEN = WHALE + 1, seats: Seats[] = [];
  for (let i = 0; i < STONES; i++) { await breathe(); const s = stoneShape(i); seats.push(s.seats); add(s.fine, s.plain, stone, isTower(i) ? 90 : 60, true, isTower(i) ? 22 : 15); }
  for (let i = 0; i < CORALS; i++) { await breathe(); add(coralShape(i), coralShape(i, true), hard, 240, true, 7.5); }
  for (let i = 0; i < WEEDS; i++) { await breathe(); const geo = weedShape(i); add(geo, geo, leaf, 200, false); }
  for (let i = 0; i < GRASS; i++) { const geo = grassShape(i); add(geo, geo, leaf, 200, false); }
  await breathe();
  { const geo = whaleShape(); add(geo, geo, opal, 4, true, 30); }
  { const geo = await denShape(); add(geo, geo, [denMaterial(false), denMaterial(true)], 4, true, 40); }
  { const geo = denLights(), m = denLightMaterial(); add(geo, geo, [m, m], 4, false, 40); }
  { const geo = denGlow(), m = denGlowMaterial(); add(geo, geo, [m, m], 4, false, 40); }

  // ── 바닥: 칸마다 같은 격자를 쓰고 높이만 바꾼다. 버린 칸의 것을 다시 쓴다
  const SEG = 28, SIDE = SEG + 1, STEP = TILE / SEG, index: number[] = [], heights = new Float32Array((SIDE + 2) ** 2);
  for (let b = 0; b < SEG; b++) for (let a = 0; a < SEG; a++) { const k = b * SIDE + a; index.push(k, k + SIDE, k + 1, k + 1, k + SIDE, k + SIDE + 1); }
  const shared = new THREE.BufferAttribute(new Uint16Array(index), 1), spare: THREE.Mesh[] = [];
  const ground = (i: number, j: number, rocks: Rock[]): THREE.Mesh => {
    let mesh = spare.pop();
    if (!mesh) {
      const geo = new THREE.BufferGeometry();
      geo.setIndex(shared);
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3));
      geo.boundingSphere = new THREE.Sphere(V(0, -3, 0), 15);
      mesh = new THREE.Mesh(geo, sand);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    const W = SIDE + 2, x0 = i * TILE - TILE / 2, z0 = j * TILE - TILE / 2;
    for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) heights[b * W + a] = seabedHeight(x0 + (a - 1) * STEP, z0 + (b - 1) * STEP);
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute, normal = mesh.geometry.attributes.normal as THREE.BufferAttribute, shade = mesh.geometry.attributes.color as THREE.BufferAttribute, n = V();
    for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) {
      const k = (b + 1) * W + a + 1, v = b * SIDE + a;
      pos.setXYZ(v, a * STEP - TILE / 2, heights[k], b * STEP - TILE / 2);
      n.set(heights[k - 1] - heights[k + 1], 2 * STEP, heights[k - W] - heights[k + W]).normalize();
      normal.setXYZ(v, n.x, n.y, n.z);
      let open = 1; // 바위 밑동으로 갈수록 그늘진다
      for (const [x, z, r, , kind] of rocks) if (kind >= 0) open = Math.min(open, THREE.MathUtils.smoothstep(Math.hypot(x0 + a * STEP - x, z0 + b * STEP - z), r * 0.7, r + 1.1));
      shade.setXYZ(v, 0.26 + 0.74 * open, 0.42 + 0.58 * open, 0.56 + 0.44 * open);
    }
    pos.needsUpdate = normal.needsUpdate = shade.needsUpdate = true;
    mesh.position.set(i * TILE, 0, j * TILE);
    mesh.visible = true;
    return mesh;
  };

  const o = new THREE.Object3D(), up = V(0, 1, 0), slope = V(), tilt = new THREE.Quaternion();
  /** 바위가 서는 모습. 자리만으로 정해져, 멀리 실루엣으로 볼 때와 가까이서 볼 때가 같다 */
  const stand = ([x, z, r, h, kind]: Rock): Item => {
    const top = seabedHeight(x, z), foot = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => seabedHeight(x + Math.cos(k * 0.785) * r * 1.05, z + Math.sin(k * 0.785) * r * 1.05)), top) - 0.12; // 비탈에서는 낮은 쪽까지 묻는다
    o.position.set(x, foot, z);
    o.quaternion.setFromAxisAngle(up, (x * 12.9898 + z * 78.233) % 6.28);
    o.scale.set(r, h + top - foot, r);
    o.updateMatrix();
    return { kind, m: new Float32Array(o.matrix.elements), x, y: foot, z, r: Math.max(r, h), tall: isTower(kind) };
  };
  /** 고래 뼈가 눕는 모습. DEN이면 동굴 입구의 아치가 선 모습 */
  const lay = ([x, z, a]: Whale | Den, kind = WHALE): Item => {
    const y = seabedHeight(x, z) - 0.05;
    o.position.set(x, y, z);
    o.quaternion.setFromAxisAngle(up, a);
    o.scale.setScalar(1);
    o.updateMatrix();
    return { kind, m: new Float32Array(o.matrix.elements), x, y, z, r: kind >= DEN ? 17 : 11, tall: true };
  };
  const spin = new THREE.Quaternion(), face = V();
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
    /** 바위 겉의 한 자리에 붙인다. 윗면에서는 곧게, 옆면에서는 바깥을 보고 자란다 */
    const cling = (rock: Item, seat: Float32Array, kind: number, size: number, wall: boolean) => {
      const m = rock.m, [px, py, pz, nx, ny, nz] = seat, sx = Math.hypot(m[0], m[1], m[2]), sy = m[5];
      o.position.set(m[0] * px + m[8] * pz + m[12], sy * py + m[13], m[2] * px + m[10] * pz + m[14]);
      face.set((m[0] * nx + m[8] * nz) / (sx * sx), ny / sy, (m[2] * nx + m[10] * nz) / (sx * sx)).normalize();
      if (wall) { // 선반은 앞(+y)이 바깥, 위(-z)가 위를 본다
        const out = face.setY(0).normalize(), side = V().crossVectors(out, up);
        o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side.negate(), out, V(0, -1, 0)));
        o.quaternion.multiply(spin.setFromAxisAngle(up, (rnd() - 0.5) * 0.5));
      } else o.quaternion.setFromUnitVectors(up, face.lerp(up, 0.55).normalize()).multiply(spin.setFromAxisAngle(up, rnd() * 6.28));
      o.scale.setScalar(size);
      o.updateMatrix();
      items.push({ kind: CORAL + kind, m: new Float32Array(o.matrix.elements), x: o.position.x, y: o.position.y, z: o.position.z, r: size * 0.8 });
    };
    const any = <A>(list: A[]) => list[Math.floor(rnd() * list.length)];
    for (const r of rocks) {
      const [x, z, wide, high, kind] = r;
      if (kind < 0) continue;
      const rock = stand(r), zone = openAt(x, z), rich = zone === 'reef' || zone === 'garden' || Math.hypot(x, z) < 14, tall = isTower(kind), { top, wall } = seats[kind], main = any(GROWS[zone]), next = any(GROWS[zone]);
      items.push(rock);
      const kindOf = () => { const k = rnd(); return k < 0.42 ? main : k < 0.7 ? next : any(GROWS[zone]); }; // 같은 산호가 무리 지어 난다
      if (kind >= 4) for (let k = Math.round((rich ? 5 : 2.4) + wide * (rich ? 3 : 1.6)); k > 0; k--) cling(rock, any(top), kindOf(), (0.75 + rnd() * 0.75) * (tall ? 1.1 : 0.85), false);
      else if (rich && rnd() < 0.7) cling(rock, any(top), kindOf(), 0.6 + rnd() * 0.4, false);
      if (tall && rich) for (let k = Math.round(2 + high * 0.55); k > 0; k--) cling(rock, any(wall), any(shelf), 0.8 + rnd() * 0.7, true);
      const count = Math.min(15, Math.round((rich ? 5 : 1.5) + wide * (rich ? 2.6 : 1.1))), turn = rnd() * 6.28;
      for (let k = 0; k < count; k++) { // 밑동 둘레. 두세 무리로 모인다
        const a = turn + Math.floor(rnd() * 3) * 2.1 + (rnd() - 0.5) * 1.1, d = wide * (0.98 + 0.42 * rnd()), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, s = 0.7 + rnd() * 0.85;
        put(CORAL + kindOf(), px, seabedHeight(px, pz) - 0.04, pz, s, s, s * 0.8);
      }
    }
    const whale = whaleOf(i, j);
    if (whale) {
      items.push(lay(whale));
      for (const [px, pz, k, s] of [[-1.2, 1.1, lily[0], 0.9], [1.5, -1.0, finger[3], 0.8], [1.4, 1.2, agave[2], 0.7], [-1.4, -1.2, brain[1], 0.8], [-3.6, 2.6, lily[0], 1.2], [3.8, 2.2, lily[1], 1.1], [-7.6, 2.6, finger[0], 0.9], [5.6, -1.9, bush[1], 0.9], [8.4, 1.0, lily[0], 1]]) {
        const [gx, gz] = onWhale(whale, px, pz);
        put(CORAL + k, gx, seabedHeight(gx, gz) - 0.04, gz, s, s, s);
      }
    }
    const den = denOf(i, j);
    if (den) {
      for (const part of [0, 1, 2]) items.push(lay(den, DEN + part)); // 바위, 빛나는 수정, 새어 나오는 빛
      for (const [px, pz, k, s] of [[-8.4, 5.2, bush[0], 1.6], [8.6, 5.4, fan[1], 1.8], [-6.6, 7, lily[1], 1.3], [6.4, 7.4, agave[1], 1.3], [12, 3.4, agave[1], 1.5], [-12.6, 3.2, finger[2], 1.6], [-7.6, 9.6, brain[1], 1], [7.4, 10, lily[1], 1], [-10.6, 6.8, fan[1], 1.4], [10.4, 7.6, bush[0], 1.3]]) {
        const [gx, gz] = onDen(den, px, pz);
        put(CORAL + k, gx, seabedHeight(gx, gz) - 0.04, gz, s, s, s);
      }
    }
    const grove = (x: number, z: number, tall: number, kind: number) => {
      for (let k = 0; k < (kind === SHRUB ? 3 : 4); k++) {
        const a = k * 1.57 + rnd(), d = 0.5 + 0.7 * rnd(), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        put(WEED + kind, px, seabedHeight(px, pz) - 0.12, pz, kind === SHRUB ? tall : 1, tall * (0.85 + 0.3 * rnd()), 2.2 * tall);
      }
    };
    for (const [x, z, tall, kind] of KELP) if (Math.round(x / TILE) === i && Math.round(z / TILE) === j && !taken(x, z, 2)) grove(x, z, tall, kind);
    const zone = openAt(cx, cz), forest = within(cx, cz, 'kelp') < 1.05, groves = forest ? 5 : rnd() < 0.55 ? 1 + Math.floor(rnd() * 2) : 0;
    for (let k = 0; k < groves; k++) {
      const x = cx + (rnd() - 0.5) * TILE, z = cz + (rnd() - 0.5) * TILE, pick = rnd();
      const kind = forest ? (pick < 0.42 ? any(GOLD) : pick < 0.66 ? any(GREEN) : pick < 0.86 ? LEAFY : SHRUB) : pick < 0.62 ? SHRUB : pick < 0.8 ? any(GOLD) : LEAFY;
      if (Math.hypot(x, z) > 14 && !taken(x, z, 2) && !rocks.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 0.8)) grove(x, z, forest ? 1.5 : 1.05, kind);
    }
    for (let k = 0; k < (zone === 'garden' || zone === 'sand' ? 4 : 1); k++) { // 모래밭의 연잎 산호
      const x = cx + (rnd() - 0.5) * TILE, z = cz + (rnd() - 0.5) * TILE, s = 0.8 + 0.7 * rnd();
      if (rnd() < 0.6 && Math.hypot(x, z) > 5 && !taken(x, z, 0.4) && !rocks.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 0.6)) put(CORAL + any(lily), x, seabedHeight(x, z) - 0.04, z, s, s, s);
    }
    for (let k = 0; k < 30; k++) {
      const x = cx + (rnd() - 0.5) * TILE, z = cz + (rnd() - 0.5) * TILE;
      if (grassy(x, z)) put(LAWN + Math.floor(rnd() * GRASS), x, seabedHeight(x, z) - 0.03, z, 1, 1, 1.6, true);
    }
    ROCKS.push(...rocks);
    return { i, j, ground: ground(i, j, rocks), items, rocks, ball: new THREE.Sphere(V(cx, seabedHeight(cx, cz) + 3, cz), 14) };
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

  // 아직 부르지 않은 먼 칸의 기둥 바위. 물빛에 잠긴 실루엣으로만 보인다
  let away: Item[] = [], spot = '';
  const horizon = (eye: THREE.Vector3) => {
    const ci = Math.round(eye.x / TILE), cj = Math.round(eye.z / TILE), n = Math.ceil(FAR / TILE);
    if (spot === `${ci},${cj}`) return;
    spot = `${ci},${cj}`;
    away = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const t = towerOf(i, j), w = whaleOf(i, j), d = denOf(i, j); if (t) away.push(stand(t)); if (w) away.push(lay(w)); if (d) for (const part of [0, 1, 2]) away.push(lay(d, DEN + part)); }
  };

  let range = 40, stale = true;
  const ball = new THREE.Sphere();
  const last = new THREE.Matrix4(), view = new THREE.Matrix4(), frustum = new THREE.Frustum();
  return {
    tiles, sand,
    /** 바위와 산호를 그리는 거리 */
    setRange(v: number): void { range = v; stale = true; },
    /** 새 바다를 펼친다. 화면이 가려져 있을 때 부른다 */
    async renew(seed: number, eye: THREE.Vector3): Promise<void> {
      for (const [id, t] of tiles) drop(id, t);
      reseed(seed);
      spot = '';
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
      horizon(eye);
      for (const { kind, m, x, y, z, r } of away) {
        const d = Math.hypot(x - eye.x, z - eye.z);
        if (d > range && d < FAR && frustum.intersectsSphere(ball.set(face.set(x, y + r * 0.5, z), r))) kinds[kind].far.add(m, Math.min(1, (FAR - d) / 14 + 0.02));
      }
      for (const t of tiles.values()) {
        const apart = Math.hypot(t.ball.center.x - eye.x, t.ball.center.z - eye.z);
        if (apart > range + 11 || (apart > 24 && !frustum.intersectsSphere(t.ball))) continue; // 가까운 칸은 화면 밖이어도 그림자를 드리운다
        for (const { kind, m, x, y, z, r, tall } of t.items) {
          const d = Math.hypot(x - eye.x, z - eye.z);
          if (d > range) continue;
          const batch = kinds[kind], grow = tall ? 1 : Math.min(1, (range - d) / 5 + 0.02); // 먼 곳의 것은 물빛 속에서 서서히 자라나듯 나타난다
          (d < batch.reach ? ((tall ? d - r * 0.55 : Math.hypot(d, Math.max(0, Math.abs(y - eye.y) - r)) - r) < CLOSE ? batch.close : batch.near) : batch.far).add(m, grow);
        }
      }
      for (const { close, near, far } of kinds) { close.flush(); near.flush(); far.flush(); }
    },
  };
}

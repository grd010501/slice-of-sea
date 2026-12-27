import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { breathe } from '../core/breathe';
import { patch } from '../props/patch';
import { noise, random } from '../world/noise';
import { seaUniforms } from '../world/underwater';
import { blend, carve, ease as smooth, tint } from './carve';
import { KIND, coralShape } from './flora';
import { BOUNDS, CAPS, CAVE_ROCKS, CRACKS, HEART, MOUTH, STATIONS, WINDOW, bed, bridge, caveFloor, caveRoof, drips, pathEdge, rooms, wall } from './grotto';
import { caveStone, coralMaterial, grottoLight, sandMaterial, seabedLight } from './haze';
import { JELLY, jellyMaterial, sparks } from './jelly';
import { type Glow, onPath, sandPath, seat, shelfRock } from './shelves';
import { SLOPE, beams, outside, pools } from './skylight';
import { STONES, stoneShape } from './stone';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** 물결에 흔들리는 것. 정점의 y가 0에서 멀수록 크게 흔들린다 */
const swaying = <T extends THREE.Material>(material: T, much: number): T => patch(material, `dangle${much}`, (shader) => {
  shader.uniforms.uTime = seaUniforms.uTime;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
    { float a = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z, w = position.y * position.y * ${much.toFixed(3)};
      transformed.xz += w * vec2(sin(uTime * 0.6 + a + position.y * 2.0), cos(uTime * 0.47 + a * 1.3 + position.y * 1.6)); }`);
});

/** 천장에서 자란 돌. 바닥이 y=0이고 끝이 y=1이다. 끝은 뾰족하지 않고 둥글다 */
function drip(seed: number): THREE.BufferGeometry {
  const rnd = random(60 + seed), a = rnd() * 9, b = rnd() * 9;
  const line = Array.from({ length: 19 }, (_, i) => { const t = i / 18, r = (1 - t) ** 1.25 * 0.86 + 0.16 * Math.sqrt(Math.max(0, 1 - t ** 6)); return new THREE.Vector2(Math.max(0.001, r * (1 + 0.09 * Math.sin(t * 24 + a) + 0.05 * Math.sin(t * 47 + b))), t); });
  const geo = new THREE.LatheGeometry(line, 14);
  geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  return tint(geo, (p) => [0.3, 0.6 + 0.4 * p.y, 0.5 * smooth(p.y, 0.55, 0.05)]);
}
/** 천장과 바닥을 잇는 돌기둥 */
function pillar(): THREE.BufferGeometry {
  const line = Array.from({ length: 41 }, (_, i) => { const t = i / 40, e = Math.abs(t * 2 - 1); return new THREE.Vector2(0.72 + 1.5 * e ** 5 + 0.1 * Math.sin(t * 31) + 0.05 * Math.sin(t * 70), t); });
  const geo = new THREE.LatheGeometry(line, 22), pos = geo.attributes.position;
  geo.deleteAttribute('uv');
  for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)), k = 1 + 0.12 * Math.sin(a * 3 + pos.getY(i) * 7) + 0.07 * Math.cos(a * 7); pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); }
  geo.computeVertexNormals();
  return tint(geo, (p) => [0.4, 0.65 + 0.35 * Math.sin(Math.PI * p.y), 0.75 * smooth(p.y, 0.45, 0.05)]);
}

/** 삼각형을 색과 함께 그대로 쌓는다 */
class Pile {
  private position: number[] = [];
  private color: number[] = [];
  tri(points: THREE.Vector3[], colors: THREE.Color[]): void { points.forEach((p, i) => { this.position.push(p.x, p.y, p.z); this.color.push(...colors[i].toArray()); }); }
  done(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geo.computeVertexNormals();
    return geo;
  }
}
const hue = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
/** 이끼 한 줌: 바깥으로 벌어진 작은 잎들. 면을 아주 적게 쓰고, 법선을 위로 세워 부드러운 방석처럼 빛을 받는다 */
function tuft(seed: number): THREE.BufferGeometry {
  const pile = new Pile(), rnd = random(77 + seed);
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, d = 0.4 * Math.sqrt(i / 40), h = (0.1 + 0.1 * rnd()) * (1.25 - d), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x).applyAxisAngle(V(0, 1, 0), rnd() - 0.5).multiplyScalar(0.022 + 0.016 * rnd()), foot = out.clone().multiplyScalar(d), t = rnd();
    const low = hue(0x0a4038, 0x12664c, t), tip = hue(seed ? 0x2a9a78 : 0x3aa868, seed ? 0x8ee0b4 : 0xc2de78, t * t), end = foot.clone().addScaledVector(out, 0.05 + 0.07 * rnd()).setY(h);
    pile.tri([foot.clone().sub(side), end, foot.clone().add(side)], [low, tip, low]);
  }
  const geo = pile.done(), n = geo.attributes.normal, p = geo.attributes.position, q = V();
  for (let i = 0; i < n.count; i++) n.setXYZ(i, ...q.set(p.getX(i) * 1.1, 0.8, p.getZ(i) * 1.1).normalize().toArray());
  return geo;
}
/** 선반 가장자리에서 늘어진 이끼. 아래로 자란다 */
function fringe(seed: number): THREE.BufferGeometry {
  const pile = new Pile(), rnd = random(95 + seed);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.1, x = (i - 5.5) * 0.075, z = 0.05 * Math.sin(a * 3), long = 0.25 + 0.95 * rnd() ** 2.2, w = 0.011 + 0.011 * rnd(), c = hue(0x0a3d36, 0x1c7058, rnd()), e = hue(0x2f8f74, 0x7fd0a4, rnd());
    const p = (s: number, t: number) => V(x + s * w * (1 - t * 0.9) + 0.03 * Math.sin(t * 5 + a), -long * t + 0.03, z + 0.03 * Math.cos(t * 4 + a));
    for (const [t0, t1] of [[0, 0.5], [0.5, 1]]) { const k0 = c.clone().lerp(e, t0), k1 = c.clone().lerp(e, t1); pile.tri([p(-1, t0), p(1, t0), p(1, t1)], [k0, k0, k1]); pile.tri([p(-1, t0), p(1, t1), p(-1, t1)], [k0, k1, k1]); }
  }
  return pile.done();
}
/** 붉은 가지: 바위에서 나와 물살을 따라 길게 뻗는다. 뿌리가 원점이고 +x로 자란다 */
function streamer(seed: number): THREE.BufferGeometry {
  const rnd = random(140 + seed), parts: THREE.BufferGeometry[] = [], from = new THREE.Color(0x7a2f5c), to = new THREE.Color(0xe88a96);
  const grow = (base: THREE.Vector3, long: number, r: number, turn: number, start: number, branches: number) => {
    const s = rnd() * 6, at = (t: number) => base.clone().add(V(Math.cos(turn) * long * t, 0.5 * Math.sin(t * 5 + s) * long * 0.1 + 0.12 * long * t - 0.16 * long * t * t, Math.sin(turn) * long * t + 0.07 * long * Math.sin(t * 6.5 + s)));
    const path = new THREE.CatmullRomCurve3([0, 0.17, 0.34, 0.5, 0.67, 0.84, 1].map(at)), geo = new THREE.TubeGeometry(path, 26, r, 6), pos = geo.attributes.position, color = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const row = Math.floor(i / 7), t = row / 26, c = path.getPointAt(t), k = (1 - 0.86 * t) * (1 + 0.16 * Math.sin(t * 40 + s)); pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * k, c.y + (pos.getY(i) - c.y) * k, c.z + (pos.getZ(i) - c.z) * k); from.clone().lerp(to, Math.min(1, start + t * (1 - start))).toArray(color, i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.deleteAttribute('uv');
    geo.computeVertexNormals();
    parts.push(geo);
    for (let i = 0; i < branches; i++) { const t = 0.25 + 0.5 * (i + rnd()) / branches; grow(path.getPointAt(t), long * (0.36 + 0.2 * rnd()), r * 0.6, turn + (i % 2 ? 0.35 : -0.35), t * 0.7, 0); }
  };
  grow(V(), 7.5, 0.17, 0, 0, 3);
  return mergeGeometries(parts);
}

/** 천장에서 빛이 지나는 굴 */
const shafts = CRACKS.map(([x, z, r]) => {
  let y = caveFloor(x, z), t = 0;
  while (t < 22 && rooms(x + SLOPE.x * t, y + t, z + SLOPE.z * t) < -1.1) t += 0.25;
  return { x: x + SLOPE.x * t, y: y + t, z: z + SLOPE.z * t, r: r * 1.12 };
});
/** 하트 모양까지의 거리. 두 봉우리 사이로 바위 끝이 내려온다 */
const heart = (x: number, y: number, z: number): number => {
  const { at, out, side, up } = HEART, dx = x - at.x, dy = y - at.y, dz = z - at.z, far = dx * out.x + dy * out.y + dz * out.z;
  if (far < -5) return 9;
  const u = dx * side.x + dy * side.y + dz * side.z, v = dx * up.x + dy * up.y + dz * up.z, w = 1 + 0.02 * Math.max(far, 0);
  const lobes = Math.min(Math.hypot(u + 4.2, v - 1.7) - 4.3, Math.hypot(u - 4, v - 2.3) - 4.5), low = (Math.hypot(u / 7.6, (v + 2.2) / 4.3) - 1) * 4.3;
  const spike = Math.max(Math.abs(u + 0.2) * 0.9 - 0.34 * (v - 0.8), 0.6 - v) + 0.5;
  return Math.max(blend(lobes, low, 1.6) / w, -spike);
};
/** 방에 천장 구멍과 창을 더한 빈 곳 */
const open = (px: number, py: number, pz: number): number => {
  let d = rooms(px, py, pz);
  for (const { x, y, z, r } of shafts) {
    const t = Math.max(0, py - y), dx = px - x - SLOPE.x * t, dz = pz - z - SLOPE.z * t, a = Math.atan2(dz, dx), gap = Math.hypot(dx, py - y - t, dz) * 0.86 - r * (r > 5 ? 1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5) : 1);
    if (gap < d + 1.2) d = blend(d, gap, 1.1);
  }
  if (pz < -50) {
    if (py > 3) d = blend(d, heart(px, py, pz), 1);
    if (pz < -62) { const [x, y, w, h] = WINDOW, u = (px - x) / w, v = (py - y) / h; d = Math.min(d, (Math.hypot(u, v) - 1 + 0.11 * Math.sin(u * 5 + 1) + 0.09 * Math.sin(u * 11)) * h * 0.8); }
  }
  return d;
};

/** 해저동굴의 모습. 처음 들어갈 때 한 번 만든다 */
export async function createCave() {
  const group = new THREE.Group(), rnd = random(512), o = new THREE.Object3D();
  const spots: [number, number, number, number, number][] = [
    ...CRACKS.map(([x, z, r]): [number, number, number, number, number] => [x + 0.8, caveFloor(x, z) + 2 + r * 0.3, z - 0.9, 3.4 + 1.1 * r, 0x9fded2]),
    [shafts[0].x, shafts[0].y - 1, shafts[0].z, 10, 0x9ff4ec], [HEART.at.x, HEART.at.y - 2, HEART.at.z + 4, 9, 0x8fe6ff], [WINDOW[0], WINDOW[1], -70, 7, 0x35d0d8], [MOUTH.x, MOUTH.y, MOUTH.z - 2.4, 7, 0x8fe0ff],
    [-25, 8, -42, 7, 0x7a4cf0], [17, 8, -42, 7, 0x5a50f0], [-5, 11, -58.5, 5.5, 0xa8f4ff], [-7, 1, -47, 7, 0x4fd8f0], [-54, 2, -32, 10, 0x7a45e8]];
  const stone = grottoLight(caveStone(false), spots, false), soft = grottoLight(caveStone(true), spots, false), sand = shimmer(grottoLight(sandMaterial(), spots, false)), coral = grottoLight(coralMaterial(false), spots, false);

  // 벽과 천장: 빈 곳을 바위에서 깎아 낸다. 바닥은 모래 아래로 조금 묻는다
  const rough = (x: number, y: number, z: number) => { const d = Math.max(open(x, y, z), bed(x, z) - 0.8 - y); return z < -48 ? Math.max(d, -bridge(x, y, z)) : d; };
  const shell = await carve((x, y, z) => { const w = wall(x, y, z) * (z < -50 && y > 3 ? 0.3 + 0.7 * smooth(Math.abs(heart(x, y, z)), 0.5, 4) : 1), d = Math.max(open(x, y, z) + w, bed(x, z) - 0.8 - y); return z < -48 ? Math.max(d, w * 0.75 + 0.5 * Math.sin(x * 1.3 + 2 * noise(x * 0.4, z)) * Math.cos(z * 1.1) - bridge(x, y, z)) : d; }, rough, 6.5, BOUNDS, 0.8);
  await breathe();
  tint(shell, (p, n) => {
    const low = p.y - bed(p.x, p.z), over = z0(p) && bridge(p.x, p.y, p.z) < 1.2;
    return [0.1 + 0.3 * smooth(low, 7, 18) + (over ? 1.1 : 0), (0.5 + 0.5 * smooth(low, -0.2, 2)) * (n.y < -0.4 ? 0.7 : 1), over ? 0.35 : n.y > 0.1 ? 1 : 0.55 * smooth(low, 9, 0.8)];
  });
  const rock = new THREE.Mesh(shell, stone);
  rock.castShadow = rock.receiveShadow = true;

  // 모래 바닥: 벽 속으로 조금 들어간 데까지 깐다. 선반과 길의 아래는 그늘진다
  const STEP = 0.9, nx = Math.ceil((BOUNDS.max.x - BOUNDS.min.x) / STEP), nz = Math.ceil((BOUNDS.max.z - BOUNDS.min.z) / STEP), position: number[] = [], color: number[] = [], index: number[] = [], near = new Float32Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) {
    if (k % 10 === 0) await breathe();
    for (let i = 0; i <= nx; i++) {
      const x = BOUNDS.min.x + i * STEP, z = BOUNDS.min.z + k * STEP, y = bed(x, z), d = (near[k * (nx + 1) + i] = rooms(x, y + 0.3, z));
      let light = smooth(-d, -0.6, 1.8) * (0.5 + 0.5 * smooth(pathEdge(x, z), -1, 2.5));
      if (d < 3) { for (const [a, b, r] of CAVE_ROCKS) light = Math.min(light, smooth(Math.hypot(x - a, z - b), r * 0.7, r + 1)); for (const c of CAPS) light *= 1 - 0.45 * smooth(Math.hypot(x - c.x, z - c.z), c.trunk + 2.4, c.trunk); }
      position.push(x, y, z);
      color.push(0.2 + 0.62 * light, 0.32 + 0.6 * light, 0.42 + 0.5 * light);
      if (i && k) { const a = (k - 1) * (nx + 1) + i - 1, b = a + nx + 1; if (Math.min(near[a], near[a + 1], near[b], near[b + 1]) < 3.4) index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  ground.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  ground.setIndex(index);
  ground.computeVertexNormals();
  const floor = new THREE.Mesh(ground, sand);
  floor.receiveShadow = true;
  group.add(rock, floor);

  /** 같은 모양을 여러 자리에 한 번에 그린다 */
  const many = (geo: THREE.BufferGeometry, material: THREE.Material, places: THREE.Matrix4[], casts = true, lit = casts) => {
    const parts: THREE.Matrix4[][] = [[], [], [], []]; // 방마다 나누어, 보이지 않는 방의 것은 그리지 않는다
    for (const m of places) { const x = m.elements[12], z = m.elements[14]; parts[x > 27 ? 2 : x < -31 ? 3 : z < -27 ? 1 : 0].push(m); }
    for (const part of parts) {
      if (!part.length) continue;
      const mesh = new THREE.InstancedMesh(geo, material, part.length);
      part.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = casts;
      mesh.receiveShadow = lit;
      group.add(mesh);
    }
  };
  const set = (x: number, y: number, z: number, sx: number, sy: number, turn = rnd() * 6.28, flip = false, lean = 0) => {
    o.position.set(x, y, z);
    o.rotation.set(flip ? Math.PI : lean, turn, 0);
    o.scale.set(sx, sy, sx);
    o.updateMatrix();
    return o.matrix.clone();
  };

  // 산호와 이끼의 자리. 앞쪽 방은 빛나는 흰 산호, 남보랏빛 방은 보라·주황·연둣빛 산호가 주로 자란다
  const jelly: THREE.Matrix4[][] = JELLY.map(() => []), glows: Glow[] = [], tufts: THREE.Matrix4[][] = [[], []], hems: THREE.Matrix4[][] = [[], []], grows = new Map<number, THREE.Matrix4[]>(), lights: [number, number, number, number][] = [];
  const violet = (p: THREE.Vector3) => (p.z < -30 && p.x < 26) || p.x < -42;
  const { finger, bush, agave, fan } = KIND, MIX = [bush[0], finger[2], finger[1], fan[0], bush[1], agave[2], finger[1], fan[1]];
  const plant = (p: THREE.Vector3, size: number) => {
    if (violet(p) && rnd() < 0.72) { const kind = MIX[Math.floor(rnd() * MIX.length)], s = size * (0.75 + 0.5 * rnd()); grows.set(kind, [...(grows.get(kind) ?? []), set(p.x, p.y - 0.05, p.z, s, s)]); return; }
    const pick = rnd(), kind = pick < 0.24 ? 0 : pick < 0.45 ? 1 : pick < 0.64 ? 2 : pick < 0.74 ? 3 : pick < 0.79 ? 4 : 5, s = size * (kind === 1 ? 1.15 : kind === 4 ? 1 : 0.9) * (0.65 + 0.75 * rnd() ** 1.6);
    jelly[kind].push(set(p.x, p.y - 0.03, p.z, s, s * (0.9 + 0.25 * rnd()), undefined, false, 0.16 * (rnd() - 0.5)));
    glows.push([p.x, p.y, p.z, 0.7 + 0.75 * s]);
    if (rnd() < 0.6) lights.push([p.x, p.y + 0.16 * s, p.z, 0.7 + 1.1 * s * rnd()]);
  };
  const clear = (p: THREE.Vector3) => !CAPS.some((c) => p.y > c.y - c.r * 0.6 - c.lip && p.y < c.y + 0.1 && Math.hypot(p.x - c.x, p.z - c.z) < c.r * 0.75) && !CAPS.some((c) => p.y < c.y && Math.hypot(p.x - c.x, p.z - c.z) < c.trunk * 1.35 + 0.25);
  for (const c of CAPS) {
    const area = c.r * c.r, free = (p: THREE.Vector3) => clear(p.clone().setY(p.y + 0.15)) && rooms(p.x, p.y + 0.8, p.z) < -0.3, turn = rnd() * 6.28;
    for (let i = 0; i < 5 + area * 0.44; i++) { // 무리 지어, 가장자리 쪽에
      const a = turn + 6.28 * noise(i * 0.31 + c.x, c.z) * 1.6 + rnd() * 1.1, p = seat(c, a, Math.sqrt(0.3 + 0.6 * rnd()));
      if (free(p)) plant(p, 0.7 + 0.055 * c.r + (rnd() < 0.16 ? 0.7 : 0));
    }
    for (let i = 0; i < area * 1.5; i++) { const p = seat(c, rnd() * 6.28, rnd() < 0.5 ? 0.86 + 0.13 * rnd() : Math.sqrt(rnd())); if (free(p)) tufts[i % 2].push(set(p.x, p.y - 0.05, p.z, 0.5 + 0.6 * rnd(), 0.45 + 0.5 * rnd())); }
    for (let i = 0; i < c.r * 3.4; i++) { const a = rnd() * 6.28, p = seat(c, a, 1.0), s = 0.6 + 0.8 * rnd(); if (rooms(p.x, p.y - 1, p.z) < 0) hems[i % 2].push(set(p.x, p.y - c.lip * 0.5, p.z, s, s, Math.PI / 2 - a)); }
  }
  for (let i = 12; i < STATIONS; i++) for (const side of [-1, 1]) {
    const w = 0.7 + 0.24 * rnd(), p = onPath(i, side * w);
    if (rnd() < 0.62 && noise(i * 0.16, side * 7) > 0.36 && clear(p)) plant(p, 0.75 + (rnd() < 0.12 ? 0.8 : 0));
    for (let k = 0; k < 5; k++) { const q = onPath(i, side * (0.8 + 0.2 * rnd())); tufts[k % 2].push(set(q.x, q.y - 0.05, q.z, 0.45 + 0.6 * rnd(), 0.4 + 0.5 * rnd())); }
    if (rnd() < 0.8) { const q = onPath(i, side * 1.02), s = 0.6 + 0.7 * rnd(); hems[i % 2].push(set(q.x, q.y - 0.25, q.z, s, s, rnd() * 6.28)); }
  }

  const towers = new Map<string, THREE.BufferGeometry[]>(); // 가까이 선 선반은 한 덩어리로 묶는다
  for (const c of CAPS) { await breathe(); const id = `${Math.round(c.x / 15)} ${Math.round((c.z - 3) / 17)}`; towers.set(id, [...(towers.get(id) ?? []), shelfRock(c, glows)]); }
  for (const parts of towers.values()) { const mesh = new THREE.Mesh(mergeGeometries(parts), stone); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  const way = new THREE.Mesh(sandPath(glows), stone);
  way.castShadow = way.receiveShadow = true;
  group.add(way);

  // 하트 천장의 방은 바위 턱과 다리에 모난 바위를 덧대어 울퉁불퉁하게 쌓는다 (참고 사진 2)
  const heaps: THREE.Matrix4[][] = Array.from({ length: STONES }, () => []);
  for (const c of CAPS) if (c.trunk > c.r * 0.6) for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(), r = c.r * (0.22 + 0.16 * rnd()), d = c.r * (i % 2 ? 0.86 : 0.7) - r * 0.35, h = c.r * (0.3 + 0.25 * rnd()); heaps[[0, 1, 4, 5][Math.floor(rnd() * 4)]].push(set(c.x + Math.cos(a) * d, c.y - h * (i % 2 ? 0.95 : 0.88) - 0.12, c.z + Math.sin(a) * d, r, h)); }
  for (let x = -26; x < 16; x += 2.3 + 1.4 * rnd()) { const r = 1 + 0.9 * rnd(), u = (x + 5) / 24; heaps[[0, 1, 5][Math.floor(rnd() * 3)]].push(set(x, 6.6 + 1.5 * (1 - u * u) - 0.4 * rnd(), -61 - 1.6 * u * u + (rnd() - 0.5) * 2.6, r, 1.5 + 0.9 * rnd())); }
  for (let kind = 0; kind < STONES; kind++) {
    const here = CAVE_ROCKS.filter((r) => r[4] === kind);
    if (!here.length && !heaps[kind].length) continue;
    await breathe();
    const s = stoneShape(kind), places = [...here.map(([x, z, r, h]) => set(x, bed(x, z) - 0.2, z, r, h + 0.2)), ...heaps[kind]];
    for (const [at, m] of places.entries()) for (let k = 0; k < (at < here.length ? 14 : 4); k++) { const [px, py, pz] = s.seats.top[Math.floor(rnd() * s.seats.top.length)], q = V(px, py, pz).applyMatrix4(m); if (k < (at < here.length ? 3 : 1)) plant(q, 0.6); else tufts[k % 2].push(set(q.x, q.y - 0.04, q.z, 0.8 + 0.8 * rnd(), 0.9)); }
    const close = here.map(([x, z]) => pathEdge(x, z) < 7 || (z < -28 && Math.abs(x + 4) < 24)); // 가까이서 볼 일이 많은 것만 곱게
    many(s.fine, stone, places.filter((_, i) => close[i]), false, true);
    many(s.plain, stone, places.filter((_, i) => i < here.length && !close[i]), false, true);
    many(s.plain, stone, heaps[kind], false, true);
  }
  many(pillar(), stone, CAVE_ROCKS.filter((r) => r[4] === -2).map(([x, z, r]) => { const y = bed(x, z) - 0.5; return set(x, y, z, r, caveRoof(x, z) + 1 - y); }));
  const hung = drips();
  for (const seed of [0, 1, 2]) many(drip(seed), soft, hung.filter((_, i) => i % 3 === seed).map(([x, y, z, wide, long]) => set(x, y, z, wide, Math.abs(long), undefined, long < 0)), false, true);

  // 낮은 바닥에도 드문드문, 빛이 드는 자리 둘레에는 더 많이 자란다
  for (let i = 0, n = 0; i < 2600 && n < 330; i++) {
    const lit = i % 3 === 0 ? CRACKS[i % CRACKS.length] : null, a = rnd() * 6.28, far = lit ? lit[2] + 6 * rnd() : 0;
    const x = lit ? lit[0] + Math.cos(a) * far : THREE.MathUtils.lerp(BOUNDS.min.x, BOUNDS.max.x, rnd()), z = lit ? lit[1] + Math.sin(a) * far : THREE.MathUtils.lerp(BOUNDS.min.z, 24, rnd()), p = V(x, bed(x, z), z);
    if (rooms(x, p.y + 0.6, z) > -0.8 || pathEdge(x, z) < 0.6 || (!lit && noise(x * 0.16, z * 0.16) < 0.5) || !clear(p) || CAVE_ROCKS.some(([u, v, w]) => Math.hypot(x - u, z - v) < w + 0.3)) continue;
    plant(p, 0.85 + (rnd() < 0.1 ? 0.8 : 0));
    for (let k = 0; k < 4; k++) { const u = x + (rnd() - 0.5) * 2.4, w = z + (rnd() - 0.5) * 2.4; tufts[k % 2].push(set(u, bed(u, w) - 0.05, w, 0.8 + rnd(), 0.8 + 0.8 * rnd())); }
    n++;
  }
  for (let i = 0; i < 26; i++) {
    const x = -24 + 38 * rnd(), z = -61 + 2.4 * (rnd() - 0.5);
    let y = 12;
    while (y > 5 && bridge(x, y, z) > -0.25) y -= 0.1;
    if (y > 5 && rooms(x, y + 0.6, z) < -0.4) { if (i < 13) plant(V(x, y, z), 0.8); else tufts[i % 2].push(set(x, y, z, 1.4, 1)); }
  }
  const clearly = jellyMaterial();
  for (let i = 0; i < JELLY.length; i++) { await breathe(); many(JELLY[i](), clearly, jelly[i], false, true); }
  // 원래 산호를 주황과 연둣빛, 보랏빛으로 물들여 쓴다
  const DYE = new Map<number, [number, number, number]>([[finger[1], [0x7a2410, 0xff7a34, 0xffd07a]], [agave[2], [0x2c5a1c, 0xa4c83a, 0xf0f49a]], [bush[0], [0x2c1470, 0x8a4ae0, 0xd8a8ff]]]);
  for (const [kind, places] of grows) {
    await breathe();
    const geo = coralShape(kind, true), dye = DYE.get(kind);
    if (dye) { const c = geo.attributes.color, [a, b, d] = dye.map((h) => new THREE.Color(h)), q = new THREE.Color(); let top = 0; for (let i = 0; i < c.count; i++) top = Math.max(top, q.fromBufferAttribute(c, i).getHSL({ h: 0, s: 0, l: 0 }).l); for (let i = 0; i < c.count; i++) { const t = q.fromBufferAttribute(c, i).getHSL({ h: 0, s: 0, l: 0 }).l / top; (t < 0.5 ? q.copy(a).lerp(b, t * 2) : q.copy(b).lerp(d, t * 2 - 1)).toArray(c.array as Float32Array, i * 3); } }
    many(geo, coral, places, false, true);
  }
  const leafy = () => patch(grottoLight(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 0.16), spots, false), 'leafy', (shader) => { // 뒷면도 앞면처럼 밝다
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(vNormal);');
  });
  const green = leafy(), loose = swaying(leafy(), 0.12);
  tufts.forEach((places, i) => many(tuft(i), green, places, false, true));
  hems.forEach((places, i) => many(fringe(i), loose, places, false));
  // 하트 천장의 방에 길게 뻗은 붉은 가지
  const red = swayingOut(grottoLight(seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 0.2), spots, false));
  const twigs = [[13.4, 5.2, -51, 2.9, 1], [15.4, 3.2, -47, 3.4, 0.85], [-20.5, 3, -51, -0.5, 0.8], [7, 1.8, -59, 2.7, 0.8]].map(([x, y, z, turn, s]) => set(x, y, z, s, s, turn));
  [0, 1].forEach((i) => many(streamer(i), red, twigs.filter((_, k) => k % 2 === i), false));

  // 구멍 너머의 바다빛
  const round = new THREE.CircleGeometry(1, 40), rim = new THREE.Color(0x3aa6cc), middle = new THREE.Color(0xd8fbff);
  round.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: round.attributes.position.count }, (_, i) => (i ? rim : middle).toArray()).flat(), 3));
  const gate = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), exit = new THREE.Mesh(round, gate);
  exit.position.set(MOUTH.x, MOUTH.y, MOUTH.z + 2);
  exit.rotation.y = Math.PI;
  exit.scale.setScalar(8.4);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.ShaderMaterial({
    uniforms: { uNight: seaUniforms.uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vAt; uniform float uNight; void main() { float k = max(0.0, 1.0 - length(vAt)); gl_FragColor = vec4(mix(vec3(0.45, 0.9, 1.0), vec3(0.2, 0.36, 0.8), uNight), 0.5 * k * k * mix(1.0, 0.6, uNight)); }',
  }));
  halo.position.set(MOUTH.x, MOUTH.y, MOUTH.z - 4.6);
  halo.scale.setScalar(9.4);
  halo.renderOrder = 2;
  group.add(exit, ...pools(shafts), ...outside(), sparks(lights), beams(), halo);
  const DAY = new THREE.Color(1, 1, 1), DARK = new THREE.Color(0.1, 0.2, 0.42), DUSK = new THREE.Color(1, 0.72, 0.66);
  return {
    group,
    update(night: number, dusk: number): void { gate.color.copy(DAY).lerp(DUSK, dusk * 0.6).lerp(DARK, night); },
  };
}
/** 하트 천장 아래의 바닥에 어리는 물빛 */
const shimmer = <T extends THREE.Material>(material: T): T => patch(material, 'shimmer', (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
    { vec2 p = (vBed.xz - vec2(-6.5, -46.0)) / vec2(10.0, 12.0); float k = exp(-dot(p, p) * 1.6);
      vec3 a = texture2D(uNet, vBed.xz * vec2(0.075, 0.13)).rgb, b = texture2D(uNet, vBed.xz * 0.03 + 0.4).rgb;
      totalEmissiveRadiance += k * (a * a * 1.1 + b * 0.35 + 0.07) * mix(vec3(0.25, 0.9, 1.0), vec3(0.1, 0.22, 0.6), uNight); }`);
});
const z0 = (p: THREE.Vector3) => p.z < -50;
/** 뿌리에서 멀수록 천천히 일렁이는 긴 가지 */
const swayingOut = <T extends THREE.Material>(material: T): T => patch(material, 'stream', (shader) => {
  shader.uniforms.uTime = seaUniforms.uTime;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
    { float x = position.x, a = instanceMatrix[3].z; transformed.yz += 0.045 * x * vec2(sin(uTime * 0.55 - x * 0.7 + a), 1.2 * cos(uTime * 0.42 - x * 0.6 + a)); }`);
});

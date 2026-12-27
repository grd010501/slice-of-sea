import * as THREE from 'three';
import { breathe } from '../core/breathe';
import { patch } from '../props/patch';
import { random } from '../world/noise';
import { seaUniforms } from '../world/underwater';
import { blend, carve, ease as smooth, tint } from './carve';
import { KIND, coralShape } from './flora';
import { BOUNDS, CAVE_ROCKS, CRACKS, MOUTH, caveFloor, caveRoof, drips, hollow, wall } from './grotto';
import { SUN, coralMaterial, grottoLight, sandMaterial, stoneMaterial } from './haze';
import { STONES, stoneShape } from './stone';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GLSL = (v: THREE.Vector3) => `vec3(${v.toArray().map((n) => n.toFixed(4)).join(', ')})`;
const SLOPE = SUN.clone().divideScalar(SUN.y); // 한 층 올라갈 때 해 쪽으로 옮겨 가는 거리

/** 스스로 빛나는 것(이끼, 늘어진 실, 구멍의 빛)의 재질. sway면 물결에 흔들린다 */
const glowing = (sway: boolean, options: THREE.MeshBasicMaterialParameters = {}) => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, ...options });
  return sway ? patch(m, 'dangle', (shader) => {
    shader.uniforms.uTime = seaUniforms.uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      { float a = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z, w = position.y * position.y * 0.16;
        transformed.xz += w * vec2(sin(uTime * 0.6 + a + position.y * 2.0), cos(uTime * 0.47 + a * 1.3 + position.y * 1.6)); }`);
  }) : m;
};

/** 천장에서 자란 돌. 바닥이 y=0이고 끝이 y=1이다. 끝은 뾰족하지 않고 둥글다 */
function drip(seed: number): THREE.BufferGeometry {
  const rnd = random(60 + seed), a = rnd() * 9, b = rnd() * 9;
  const line = Array.from({ length: 19 }, (_, i) => { const t = i / 18, r = (1 - t) ** 1.25 * 0.86 + 0.16 * Math.sqrt(Math.max(0, 1 - t ** 6)); return new THREE.Vector2(Math.max(0.001, r * (1 + 0.09 * Math.sin(t * 24 + a) + 0.05 * Math.sin(t * 47 + b))), t); });
  const geo = new THREE.LatheGeometry(line, 14);
  geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  return tint(geo, (p) => [0.55, 0.7 + 0.35 * p.y, 0.5 * smooth(p.y, 0.55, 0.05)]);
}
/** 천장과 바닥을 잇는 돌기둥 */
function pillar(): THREE.BufferGeometry {
  const line = Array.from({ length: 41 }, (_, i) => { const t = i / 40, e = Math.abs(t * 2 - 1); return new THREE.Vector2(0.72 + 1.5 * e ** 5 + 0.1 * Math.sin(t * 31) + 0.05 * Math.sin(t * 70), t); });
  const geo = new THREE.LatheGeometry(line, 22), pos = geo.attributes.position;
  geo.deleteAttribute('uv');
  for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)), k = 1 + 0.12 * Math.sin(a * 3 + pos.getY(i) * 7) + 0.07 * Math.cos(a * 7); pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); }
  geo.computeVertexNormals();
  return tint(geo, (p) => [0.5, 0.65 + 0.35 * Math.sin(Math.PI * p.y), 0.75 * smooth(p.y, 0.45, 0.05)]);
}
/** 빛나는 이끼 한 줌: 동글동글한 알이 모인 방석 */
function cushion(): THREE.BufferGeometry {
  const rnd = random(77), base = new THREE.IcosahedronGeometry(1, 0), dark = new THREE.Color(0x06463f), light = new THREE.Color(0xa8ffe0), position: number[] = [], color: number[] = [], c = new THREE.Color();
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4, d = 0.44 * Math.sqrt(i / 48), r = 0.026 + 0.04 * rnd() * (1.2 - d), y = 0.1 * (1 - (d / 0.45) ** 2), shine = 0.3 + 0.7 * rnd() ** 2;
    for (let k = 0; k < base.attributes.position.count; k++) {
      const [x, h, z] = [0, 1, 2].map((n) => base.attributes.position.array[k * 3 + n]);
      position.push(Math.cos(a) * d + x * r, y + h * r, Math.sin(a) * d + z * r);
      c.copy(dark).lerp(light, shine * smooth(h, -0.6, 1)).toArray(color, color.length);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geo;
}
/** 천장에서 늘어진 이끼 실. 아래로 자라고(y는 아래쪽), 끝으로 갈수록 이슬 같은 빛이 맺힌다 */
function strand(seed: number): THREE.BufferGeometry {
  const rnd = random(90 + seed), bead = new THREE.OctahedronGeometry(1, 0), position: number[] = [], color: number[] = [], c = new THREE.Color(), dark = new THREE.Color(0x0d4b50), light = new THREE.Color(seed % 2 ? 0x8fd8ff : 0x86ffd6);
  for (let n = 0; n < 5; n++) {
    const a = n * 1.9, d = 0.16 * Math.sqrt(n), x = Math.cos(a) * d, z = Math.sin(a) * d, long = 0.7 + 0.9 * rnd(), w = 0.006;
    for (const [dx, dz] of [[w, 0], [0, w]]) for (const [s, y] of [[-1, 0], [1, 0], [1, long], [-1, 0], [1, long], [-1, long]]) { position.push(x + dx * s, -y, z + dz * s); c.copy(dark).lerp(light, 0.5 * y / long).toArray(color, color.length); }
    for (let i = 1; i <= 7; i++) {
      const t = i / 7, r = 0.008 + 0.011 * t;
      for (let k = 0; k < bead.attributes.position.count; k++) { const q = bead.attributes.position.array; position.push(x + q[k * 3] * r, -long * t + q[k * 3 + 1] * r * 1.3, z + q[k * 3 + 2] * r); c.copy(dark).lerp(light, 0.25 + 0.75 * t).toArray(color, color.length); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

/** 천장 틈에서 내려오는 빛줄기 */
function beams(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const position: number[] = [], shape: number[] = [], look: number[] = [], rnd = random(33);
  for (const [x, z, r] of CRACKS) for (let i = 0; i < 6 + r * 4; i++) {
    const broad = i < 3, a = rnd() * 6.28, d = broad ? 0.2 * r : r * 0.85 * Math.sqrt(rnd()), w = broad ? r * (0.7 + 0.3 * rnd()) : 0.1 + 0.3 * rnd(), y = caveFloor(x, z) - 0.2, s = rnd() * 9;
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { position.push(x + Math.cos(a) * d, y, z + Math.sin(a) * d); shape.push(u * w, v * (22.6 - y), v); look.push(s, broad ? 0.13 : 0.22, u); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 3));
  geo.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 3));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uTime: seaUniforms.uTime, uNight: seaUniforms.uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aShape, aLook;
      varying vec3 vLook, vAt;
      varying float vUp;
      void main() {
        vec3 along = ${GLSL(SLOPE)}, p = position + along * aShape.y;
        p += normalize(cross(along, cameraPosition - p)) * aShape.x * (1.25 - 0.35 * aShape.z);
        vLook = aLook; vUp = aShape.z; vAt = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight;
      varying vec3 vLook, vAt;
      varying float vUp;
      void main() {
        float x = vLook.z, s = vLook.x, streak = 0.6 + 0.4 * sin(x * 5.0 + s * 3.0 + uTime * 0.33) * sin(x * 2.3 - uTime * 0.2 + s);
        float pulse = 0.55 + 0.45 * sin(uTime * (0.22 + 0.03 * s) + s * 7.0), d = distance(vAt, cameraPosition);
        float a = pow(1.0 - x * x, 1.5) * smoothstep(0.0, 0.16, vUp) * (0.45 + 0.55 * vUp) * streak * pulse * vLook.y * smoothstep(0.8, 4.0, d) * exp(-d * 0.018);
        gl_FragColor = vec4(mix(vec3(0.86, 1.0, 0.94), vec3(0.34, 0.52, 0.95), uNight), a * mix(1.0, 0.5, uNight));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/** 천장 틈에서 빛이 지나는 굴까지의 거리 */
const shafts = CRACKS.map(([x, z, r]) => {
  let y = caveFloor(x, z), t = 0;
  while (t < 22 && hollow(x + SLOPE.x * t, y + t, z + SLOPE.z * t) < -1.1) t += 0.25;
  return { x: x + SLOPE.x * t, y: y + t, z: z + SLOPE.z * t, r: r * 1.12 };
});
const open = (px: number, py: number, pz: number): number => {
  let d = hollow(px, py, pz);
  for (const { x, y, z, r } of shafts) {
    const t = Math.max(0, py - y), gap = Math.hypot(px - x - SLOPE.x * t, py - y - t, pz - z - SLOPE.z * t) * 0.86 - r;
    if (gap < d + 1.2) d = blend(d, gap, 1.1);
  }
  return d;
};

/** 해저동굴의 모습. 처음 들어갈 때 한 번 만든다 */
export async function createCave() {
  const group = new THREE.Group(), rnd = random(512), o = new THREE.Object3D(), up = V(0, 1, 0);
  const spots: [number, number, number, number, number][] = [...CRACKS.map(([x, z, r]): [number, number, number, number, number] => [x + 0.8, caveFloor(x, z) + 1.6, z - 0.9, 3.6 + 2.8 * r, 0xbfe8dc]), [MOUTH.x, MOUTH.y, MOUTH.z - 2.4, 9.5, 0x8fe0ff]];
  const stone = grottoLight(stoneMaterial(false), spots, true), soft = grottoLight(stoneMaterial(true), spots, true), sand = grottoLight(sandMaterial(), spots, false), coral = grottoLight(coralMaterial(false), spots, false);

  // 벽과 천장: 빈 곳을 바위에서 깎아 낸다. 바닥은 모래 아래로 조금 묻는다
  const shell = await carve((x, y, z) => Math.max(open(x, y, z) + wall(x, y, z), caveFloor(x, z) - 0.8 - y), (x, y, z) => Math.max(open(x, y, z), caveFloor(x, z) - 0.8 - y), 3, BOUNDS, 0.8);
  await breathe();
  tint(shell, (p, n) => {
    const low = p.y - caveFloor(p.x, p.z), deep = smooth(p.x, -21, -42) + smooth(p.x, 24, 35) * 0.9 + 0.6 * smooth(p.z, -44, -54) + 0.55;
    return [0.16 + 0.3 * smooth(low, 7, 16), (0.55 + 0.45 * smooth(low, -0.2, 1.4)) * (n.y < -0.4 ? 0.85 : 1), deep * (0.35 + 0.65 * smooth(low, 10, 0.8)) * (n.y < -0.6 ? 0.5 : 1)];
  });
  const rock = new THREE.Mesh(shell, stone);
  rock.castShadow = rock.receiveShadow = true;

  // 모래 바닥: 벽 속으로 조금 들어간 데까지 깐다
  const STEP = 0.9, nx = Math.ceil((BOUNDS.max.x - BOUNDS.min.x) / STEP), nz = Math.ceil((BOUNDS.max.z - BOUNDS.min.z) / STEP), position: number[] = [], color: number[] = [], index: number[] = [], near = new Float32Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) {
    if (k % 10 === 0) await breathe();
    for (let i = 0; i <= nx; i++) {
      const x = BOUNDS.min.x + i * STEP, z = BOUNDS.min.z + k * STEP, y = caveFloor(x, z), d = (near[k * (nx + 1) + i] = hollow(x, y + 0.3, z));
      let light = smooth(-d, -0.6, 1.8);
      for (const [a, b, r] of CAVE_ROCKS) light = Math.min(light, smooth(Math.hypot(x - a, z - b), r * 0.7, r + 1));
      position.push(x, y, z);
      color.push(0.3 + 0.7 * light, 0.4 + 0.6 * light, 0.5 + 0.5 * light);
      if (i && k) { const a = (k - 1) * (nx + 1) + i - 1, b = a + nx + 1; if (Math.min(near[a], near[a + 1], near[b], near[b + 1]) < 2.6) index.push(a, b, a + 1, a + 1, b, b + 1); }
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
    const mesh = new THREE.InstancedMesh(geo, material, places.length);
    places.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = casts;
    mesh.receiveShadow = lit;
    group.add(mesh);
  };
  const set = (x: number, y: number, z: number, sx: number, sy: number, turn = rnd() * 6.28, flip = false) => {
    o.position.set(x, y, z);
    o.rotation.set(flip ? Math.PI : 0, turn, 0);
    o.scale.set(sx, sy, sx);
    o.updateMatrix();
    return o.matrix.clone();
  };

  const seats: { x: number; y: number; z: number; s: number }[] = [];
  for (let kind = 0; kind < STONES; kind++) {
    const here = CAVE_ROCKS.filter((r) => r[4] === kind);
    if (!here.length) continue;
    await breathe();
    const s = stoneShape(kind), places = here.map(([x, z, r, h]) => set(x, caveFloor(x, z) - 0.2, z, r, h + 0.2));
    for (const m of places) for (let k = 0; k < 5; k++) { const [px, py, pz] = s.seats.top[Math.floor(rnd() * s.seats.top.length)], q = V(px, py, pz).applyMatrix4(m); seats.push({ x: q.x, y: q.y, z: q.z, s: 0.55 + 0.6 * rnd() }); }
    many(s.fine, stone, places);
  }
  many(pillar(), stone, CAVE_ROCKS.filter((r) => r[4] === -2).map(([x, z, r]) => { const y = caveFloor(x, z) - 0.5; return set(x, y, z, r, caveRoof(x, z) + 1 - y); }));
  const hung = drips();
  for (const seed of [0, 1, 2]) many(drip(seed), soft, hung.filter((_, i) => i % 3 === seed).map(([x, y, z, wide, long]) => set(x, y, z, wide, Math.abs(long), undefined, long < 0)));

  // 빛이 드는 자리 둘레에는 산호가, 어두운 곳에는 빛나는 이끼가 자란다
  const grows = new Map<number, THREE.Matrix4[]>(), { finger, lily, brain, agave, bush } = KIND, kinds = [lily[0], brain[1], finger[3], agave[2], lily[1], bush[0], agave[0]];
  for (const [x, z, r] of CRACKS) for (let i = 0; i < 10 + r * 11; i++) {
    const a = rnd() * 6.28, d = r * 1.2 + 0.8 + 5.4 * rnd(), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, y = caveFloor(px, pz), s = 0.55 + 0.85 * rnd(), kind = kinds[Math.floor(rnd() * kinds.length)];
    if (hollow(px, y + 0.6, pz) > -0.9 || CAVE_ROCKS.some(([u, v, w]) => Math.hypot(px - u, pz - v) < w + 0.3)) continue;
    grows.set(kind, [...(grows.get(kind) ?? []), set(px, y - 0.04, pz, s, s)]);
  }
  for (const [kind, places] of grows) { await breathe(); many(coralShape(kind), coral, places, false, true); }
  const tufts = seats.map(({ x, y, z, s }) => set(x, y - 0.02, z, s, s)), threads: THREE.Matrix4[][] = [[], []];
  for (let i = 0; i < 7000 && (tufts.length < 760 || threads[0].length + threads[1].length < 340); i++) {
    const x = THREE.MathUtils.lerp(BOUNDS.min.x, BOUNDS.max.x, rnd()), z = THREE.MathUtils.lerp(BOUNDS.min.z, 32, rnd()), y = caveFloor(x, z), d = hollow(x, y + 0.4, z);
    if (d > -0.2) continue;
    if (d > -2.4 && tufts.length < 760) tufts.push(set(x, y - 0.03, z, 0.6 + 1.2 * rnd(), 0.6 + 0.9 * rnd()));
    if (d < -1.6 && threads[0].length + threads[1].length < 340 && (x > 24 || x < -26 || z > 0 || z < -44 || rnd() < 0.25)) {
      const top = caveRoof(x, z), s = Math.min(2.6, (top - y - 3.4) / 1.7) * (0.6 + 0.5 * rnd());
      if (s > 0.3) threads[i % 2].push(set(x, top + 0.1, z, s, s));
    }
  }
  many(cushion(), glowing(false), tufts, false);
  threads.forEach((places, i) => many(strand(i), glowing(true, { side: THREE.DoubleSide }), places, false));

  // 구멍 너머의 바다빛
  const round = new THREE.CircleGeometry(1, 40), rim = new THREE.Color(0x3aa6cc), middle = new THREE.Color(0xd8fbff);
  round.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: round.attributes.position.count }, (_, i) => (i ? rim : middle).toArray()).flat(), 3));
  const outside = glowing(false, { side: THREE.DoubleSide }), face = V();
  const window = (at: THREE.Vector3, normal: THREE.Vector3, r: number) => { const mesh = new THREE.Mesh(round, outside); mesh.position.copy(at); mesh.quaternion.setFromUnitVectors(V(0, 0, 1), normal); mesh.scale.setScalar(r); group.add(mesh); };
  window(MOUTH.clone().setZ(MOUTH.z + 2), V(0, 0, -1), 8.4);
  for (const { x, y, z, r } of shafts) window(face.set(x + SLOPE.x * (22.4 - y), 22.4, z + SLOPE.z * (22.4 - y)).clone(), up.clone().negate(), r * 2.2);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.ShaderMaterial({
    uniforms: { uNight: seaUniforms.uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vAt; uniform float uNight; void main() { float k = max(0.0, 1.0 - length(vAt)); gl_FragColor = vec4(mix(vec3(0.45, 0.9, 1.0), vec3(0.2, 0.36, 0.8), uNight), 0.5 * k * k * mix(1.0, 0.6, uNight)); }',
  }));
  halo.position.set(MOUTH.x, MOUTH.y, MOUTH.z - 4.6);
  halo.scale.setScalar(9.4);
  halo.renderOrder = 2;
  group.add(beams(), halo);
  const DAY = new THREE.Color(1, 1, 1), DARK = new THREE.Color(0.1, 0.2, 0.42), DUSK = new THREE.Color(1, 0.72, 0.66);
  return {
    group,
    update(night: number, dusk: number): void { outside.color.copy(DAY).lerp(DUSK, dusk * 0.6).lerp(DARK, night); },
  };
}

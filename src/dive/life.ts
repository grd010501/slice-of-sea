import * as THREE from 'three';
import { breathe } from '../core/breathe';
import { type Scan, scanMaterial } from '../core/seafood';
import { stage } from '../core/stage';
import { Glow } from '../props/glow';
import { random } from '../world/noise';
import { createHarpoon } from './harpoon';
import { ROCKS, SURFACE, isColumn, seabedHeight, zoneAt } from './land';
import { caveFloor, confine, hollow, roomFor } from './grotto';
import { lampLight, nightGlow, seabedLight } from './haze';
import { creatureMaterial } from './shape';
import { turtleMaterial, turtleShadow } from './turtle';
import { RANKS, SPECIES, type Species, inCave, shapesOf } from './species';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const REGROW = 45; // 잡힌 생물이 다른 곳에 다시 나타나기까지(초)
/** 작살이 닿는 거리. 손으로 줍는 것도 이 안에서만 된다 */
export const REACH = 9;
const SIGHT = 30; // 이보다 먼 생물은 물빛에 가려 그리지 않는다

interface Shoal { s: Species; mates: Unit[]; home: THREE.Vector3; center: THREE.Vector3; drift: THREE.Vector3; seed: number; roam: number; lift: number }
export interface Unit {
  s: Species; shoal: Shoal; mates: Unit[]; mesh: THREE.InstancedMesh; beat: THREE.InstancedBufferAttribute;
  pos: THREE.Vector3; vel: THREE.Vector3; slot: THREE.Vector3; flee: THREE.Vector3; threat: THREE.Vector3;
  yaw: number; pitch: number; roll: number; size: number; seed: number; phase: number;
  hp: number; panic: number; alarm: number; hurt: number; grow: number; t: number;
  state: 'live' | 'hooked' | 'rising' | 'gone';
}
export interface LifeEvents {
  caught: (s: Species) => void;
  shot: () => void;
  hit: (last: boolean) => void;
  warned: () => void;
  /** 덤벼들다가 작살에 맞아 깨갱함 */
  yelped: (size: number) => void;
  /** power 1: 큰 동물이 부딪힘, 0.5: 쏘이거나 집힘 */
  bitten: (power: number) => void;
}

/** 무리가 바닥에서 떠 있는 높이. 일부는 수면 쪽까지 천천히 오르내린다 */
const level = (s: Species, g: Shoal, time: number) => s.height + g.lift * (0.65 + 0.35 * Math.sin(time * 0.06 + g.seed * 3));

/** 손전등고기는 저마다 다른 때에 눈 밑의 불을 깜빡이고, 진주는 천천히 밝아졌다 어두워진다 */
const lampOf = (u: Unit, time: number) => {
  if (u.s.lamp === 'pearl') return 0.62 + 0.3 * Math.sin(time * 0.9 + u.seed);
  const t = (time * 0.42 + u.seed) % 1;
  return 1.35 * smoothstep(t, 0.12, 0.17) * (1 - smoothstep(t, 0.86, 0.91)) + 0.05;
};

const caveHollow = (p: THREE.Vector3, lift: number) => hollow(p.x, caveFloor(p.x, p.z) + lift, p.z);

const AROUND = 46; // 사람 둘레 이 안에 생물이 산다. 멀어진 무리는 앞쪽에서 다시 나타난다

export async function createLife(scene: THREE.Scene, on: LifeEvents) {
  const high = random(77);
  const rnd = Math.random, solid = seabedLight(creatureMaterial(), 0.14);
  const clear = seabedLight(creatureMaterial({ transparent: true, opacity: 0.78, roughness: 0.25 }), 0.32), shelled = seabedLight(turtleMaterial(), 0.12), lit = nightGlow(seabedLight(creatureMaterial(), 0.14)), dim = seabedLight(creatureMaterial(), 0.42), lamped = lampLight(seabedLight(creatureMaterial(), 0.42)); // 동굴은 어두워 몸이 스스로 조금 밝다
  // 바깥 바다와 해저동굴의 생물은 따로 산다. 지금 있는 곳의 것만 움직이고, 다른 쪽은 그대로 멈춰 있다
  const sea = { units: [] as Unit[], shoals: [] as Shoal[] }, cave: typeof sea = { units: [], shoals: [] };
  let here = sea;
  const meshes: { mesh: THREE.InstancedMesh; beat: THREE.InstancedBufferAttribute }[] = [];

  /** 눈에서 near~far 떨어진, 습성에 맞는 구역의 바위에 묻히지 않는 자리. heading이 있으면 그 방향 쪽에서 찾는다 */
  const spot = (s: Species, out: THREE.Vector3, eye: THREE.Vector3, near: number, far: number, heading?: number) => {
    const swims = s.habit === 'school' || s.habit === 'swim' || s.habit === 'giant';
    if (here === cave) { // 동굴의 생물은 동굴 안에만. 알맞은 자리가 없으면 있던 자리에 둔다
      const lift = floats(s) ? s.height : 0.4, room = floats(s) ? 0.9 + s.size * 0.45 : 0.7 + s.size * 0.4;
      if (!roomFor(out, eye, near, far, lift, room, rnd) && caveHollow(out, lift) > -room) roomFor(out, eye, 5, 999, lift, room, rnd);
      return out;
    }
    for (let i = 0; i < 40; i++) {
      const a = heading === undefined ? rnd() * 6.28 : heading + (rnd() - 0.5) * 3.4, d = Math.sqrt(near * near + (far * far - near * near) * rnd());
      out.set(eye.x + Math.sin(a) * d, 0, eye.z + Math.cos(a) * d);
      if (i < 28 && !s.zones.includes(zoneAt(out.x, out.z))) continue;
      if (swims || !ROCKS.some(([x, z, rr]) => Math.hypot(out.x - x, out.z - z) < rr * 1.3 + 0.2)) break;
    }
    out.y = seabedHeight(out.x, out.z);
    return out;
  };
  const floats = (s: Species) => s.habit !== 'bed' && s.habit !== 'crawl';
  /** 급이 높을수록 드물게 나타난다. 나타나지 않은 무리는 자리만 옮겨 다니다가, 옮길 때마다 다시 정한다 */
  let dark = false; // 밤인지. 밤에만 나오는 생물은 이때만 있다
  const asleep = (s: Species) => s.when === 'night' && !dark;
  const absent = (s: Species) => asleep(s) || rnd() > RANKS[s.rank][inCave(s) ? 'cave' : 'chance'];
  const hide = (u: Unit) => { u.state = 'gone'; u.t = -Infinity; };
  /** 무리를 통째로 새 자리에 놓는다. sure면 반드시 나타난다 */
  const settle = (g: Shoal, time: number, eye: THREE.Vector3, near: number, far: number, heading?: number, sure = false) => {
    const none = !sure && absent(g.s);
    spot(g.s, g.home, eye, near, far, heading);
    g.center.copy(g.home);
    for (const u of g.mates) {
      u.pos.copy(g.home).add(u.slot);
      u.pos.y += floats(g.s) ? level(g.s, g, time) : 0;
      u.vel.set(0, 0, 0);
      u.state = 'live';
      u.hp = g.s.hp;
      u.hurt = 99;
      u.alarm = -1;
      u.grow = 1;
      u.panic = u.roll = u.pitch = 0;
      if (none) hide(u);
    }
  };

  /** 바다에서 밤을 맞으면 밤 생물이 보이지 않는 먼 곳에서 나타난다. 헤엄치는 것은 가까운 제자리로 헤엄쳐 온다 */
  const nightfall = (time: number, eye: THREE.Vector3) => {
    for (const g of sea.shoals) {
      if (!g.s.when) continue;
      const edge = SIGHT + g.s.size * 1.5 + 2, swims = floats(g.s) && g.s.habit !== 'drift';
      settle(g, time, eye, swims ? 12 : edge, Math.max(AROUND, edge + 4));
      const dx = g.home.x - eye.x, dz = g.home.z - eye.z, d = Math.hypot(dx, dz), start = edge + 0.62 * g.s.size * Math.cbrt(g.s.each) * 1.8; // 무리의 폭까지 화면 밖에
      if (d < start) for (const u of g.mates) {
        u.pos.x += (dx / d) * (start - d);
        u.pos.z += (dz / d) * (start - d);
        u.pos.y = Math.max(u.pos.y, seabedHeight(u.pos.x, u.pos.z) + 0.3);
        u.yaw = Math.atan2(-dx, -dz);
      }
    }
  };

  for (const s of SPECIES) {
    await breathe();
    const { units, shoals } = inCave(s) ? cave : sea;
    const kinds = shapesOf(s).map((shape) => {
      const geo = new THREE.InstancedBufferGeometry().copy(shape as THREE.InstancedBufferGeometry);
      const total = s.groups * s.each, beat = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3);
      geo.setAttribute('aBeat', beat);
      const scan = shape.userData.scan as Scan | undefined;
      const mesh = new THREE.InstancedMesh(geo, scan ? seabedLight(scanMaterial(scan, true), 0.14) : s.strokes ? shelled : s.clear ? clear : s.glow ? lit : s.lamp ? lamped : inCave(s) ? dim : solid, total);
      if (s.strokes) mesh.customDepthMaterial = turtleShadow();
      mesh.frustumCulled = false;
      mesh.castShadow = !s.clear;
      mesh.receiveShadow = true;
      scene.add(mesh);
      meshes.push({ mesh, beat });
      return { mesh, beat };
    });
    for (let g = 0; g < s.groups; g++) {
      const mates: Unit[] = [];
      const shoal: Shoal = { s, mates, home: V(), center: V(), drift: V(), seed: rnd() * 6.28, roam: inCave(s) ? 5 : s.habit === 'giant' ? 15 : s.habit === 'school' ? 6 : 4,
        lift: !inCave(s) && s.height >= 1.8 && s.habit !== 'crawl' && s.habit !== 'bed' && (g % 3 || s.groups === 1) ? 5 + (s.groups === 1 ? 4 : 13) * high() : 0 };
      shoals.push(shoal);
      const spread = 0.62 * s.size * Math.cbrt(s.each);
      for (let i = 0; i < s.each; i++) {
        const slot = s.each > 1 ? V(rnd() * 2 - 1, (rnd() * 2 - 1) * 0.6, rnd() * 2 - 1).multiplyScalar(spread * 1.25) : V();
        const u: Unit = {
          s, shoal, mates, ...kinds[(g + i) % kinds.length], pos: V(), vel: V(), slot, flee: V(), threat: V(),
          yaw: rnd() * 6.28, pitch: 0, roll: 0, size: s.size * (0.85 + rnd() * 0.3), seed: rnd() * 6.28, phase: rnd() * 6.28,
          hp: s.hp, panic: 0, alarm: -1, hurt: 99, grow: 1, t: 0, state: 'live',
        };
        mates.push(u);
        units.push(u);
      }
    }
  }

  // ── 놀람: 작살이 꽂힌 자리에서 가까운 물고기부터 차례로 퍼진다
  const frighten = (at: THREE.Vector3, reach: number, victim?: Unit) => {
    for (const u of here.units) {
      if (u.state !== 'live' || u.s.habit === 'bed' || u.s.habit === 'drift' || u === attack?.u) continue;
      if (u.s.habit === 'giant' && u !== victim) continue;
      const d = u.pos.distanceTo(at), kin = victim && u.mates === victim.mates;
      if (d > reach * (kin ? 2 : 1)) continue;
      u.alarm = u === victim ? 0 : d / 17 + rnd() * 0.05;
      u.threat.copy(at);
    }
  };

  // ── 덤벼드는 생물: 노려본 뒤 돌진한다. 그 사이에 맞히면 깨갱하고 물러난다
  let attack: { u: Unit; phase: 'warn' | 'charge' | 'yelp' | 'leave'; t: number } | null = null;
  let calm = 25; // 다음에 먼저 덤벼들기까지 남은 시간
  let stun = 0;
  const provoke = (u: Unit) => {
    if (attack || u.state !== 'live') return;
    attack = { u, phase: 'warn', t: 0 };
    on.warned();
  };
  const YELP = 1.25; // 깨갱하는 시간(초)
  const bite = (power: number) => {
    stun = 0.8 + power * 0.9;
    on.bitten(power);
  };

  const harpoon = createHarpoon(scene);
  const burst = new Glow(140), twinkle = new Glow(70, true);
  scene.add(burst.points, twinkle.points);
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.5 : 1, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  }));
  const dizzy = new THREE.InstancedMesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: 0xffc93c, toneMapped: false, fog: false }), 5);
  dizzy.frustumCulled = dizzy.visible = false;
  scene.add(dizzy);
  const bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; gold: boolean }[] = [];
  const splash = (at: THREE.Vector3, n: number, power: number, gold = false) => {
    for (let i = 0; i < n && bits.length < burst.count; i++) bits.push({ p: at.clone(), v: V(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(power), life: 1, gold });
  };

  const strikeAt = (u: Unit) => {
    const countered = attack?.u === u && (attack.phase === 'warn' || attack.phase === 'charge');
    u.hp -= countered ? 2 : 1;
    u.hurt = 0;
    splash(u.pos, 12, 2.6);
    on.hit(u.hp <= 0);
    frighten(u.pos, u.s.habit === 'crawl' ? 3 : 5.5, u);
    if (u.hp <= 0) {
      if (attack?.u === u) attack = null;
      u.state = 'hooked';
      u.t = 0;
      return u.size;
    }
    if (countered) { attack!.phase = 'yelp'; attack!.t = 0; splash(u.pos, 16, 3.4); on.yelped(u.size); }
    else if (u.s.temper !== 'calm') {
      if (u.s.habit === 'drift' || u.s.habit === 'crawl') bite(0.4); // 쏘이거나 집힌다
      else provoke(u);
    }
    return 0;
  };

  const a = V(), b = V(), want = V(), tmp = V(), tmp2 = new THREE.Euler(0, 0, 0, 'YXZ'), tmp3 = new THREE.Vector2(), view = new THREE.Matrix4(), frustum = new THREE.Frustum(), ball = new THREE.Sphere();
  const dummy = new THREE.Object3D(), color = new THREE.Color(), NONE = new THREE.Color(0);
  dummy.rotation.order = 'YXZ';
  const rayHit = (ray: THREE.Ray) => {
    for (let d = 1; d <= REACH; d += 0.25) { ray.at(d, a); if (a.y < seabedHeight(a.x, a.z) || (here === cave && hollow(a.x, a.y, a.z) > 0)) break; }
    return a.clone();
  };
  /** 눈과 생물 사이를 바위가 가리는지 */
  const hiding = (eye: THREE.Vector3, u: Unit) => ROCKS.some(([x, z, r, h, kind]) => {
    const w = r * 0.85, t = h * 0.85, y = seabedHeight(x, z);
    a.set((eye.x - x) / w, (eye.y - y) / t, (eye.z - z) / w);
    b.set((u.pos.x - x) / w, (u.pos.y - y) / t, (u.pos.z - z) / w).sub(a); // 바위를 둥근 공으로 펴서 잰다
    if (isColumn(kind)) { // 기둥은 곧게 선 통이다
      const k = -(a.x * b.x + a.z * b.z) / Math.max(b.x * b.x + b.z * b.z, 1e-6);
      return k > 0 && k < 1 && Math.hypot(a.x + b.x * k, a.z + b.z * k) < 1 && a.y + b.y * k < 1.1;
    }
    const k = -a.dot(b) / b.lengthSq();
    return k > 0 && k < 1 && a.addScaledVector(b, k).lengthSq() < 1;
  });
  let shown: Unit[] = [];
  const before = V(), heading = new THREE.Vector2();

  /** 거북이 젓는 세기: 몇 번 젓고 나면 지느러미를 펴고 미끄러진다. 놀라면 쉬지 않고 세게 젓는다 */
  const stroke = (u: Unit, time: number) => Math.max(0.12 + 0.68 * smoothstep(Math.sin(time * 0.38 + u.seed), -0.62, -0.1), Math.min(1.15, u.panic * 1.4), u.hurt < 2 ? 1 : 0);

  /** 헤엄치는 생물의 한 순간 */
  const swim = (u: Unit, time: number, dt: number, eye: THREE.Vector3) => {
    const { s, shoal } = u, fast = u.panic;
    if (attack?.u === u) {
      a.copy(eye).sub(u.pos);
      const far = a.length();
      a.normalize();
      attack.t += dt;
      if (attack.phase === 'warn') {
        want.copy(a).multiplyScalar(0.5);
        if (attack.t > 1.1 - 0.08 * s.level) { attack.phase = 'charge'; attack.t = 0; }
      } else if (attack.phase === 'charge') {
        want.copy(a).multiplyScalar(5 + s.level * 1.3);
        if (far < 1.1 + u.size * 0.55) { bite(1); attack.phase = 'leave'; attack.t = 0; }
        else if (attack.t > 5) { attack.phase = 'leave'; attack.t = 0; }
      } else if (attack.phase === 'yelp') { // 뒤로 튕겨 나가 움찔거린다
        want.copy(a).multiplyScalar(-0.5);
        if (attack.t <= dt) u.vel.copy(a).multiplyScalar(-7);
        if (attack.t > YELP) { attack.phase = 'leave'; attack.t = 0; }
      } else {
        want.copy(a).multiplyScalar(-6).setY(1.2);
        if (attack.t > 2.2) { attack = null; calm = 40 + rnd() * 20; }
      }
      u.vel.lerp(want, 1 - Math.exp(-dt * 4));
    } else {
      want.copy(shoal.center).add(u.slot).sub(u.pos);
      const gap = want.length();
      want.multiplyScalar(Math.min(1, gap * 0.7) * s.speed / Math.max(gap, 0.01)).add(shoal.drift);
      if (u.mates.length === 1) want.add(a.set(Math.sin(time * 0.4 + u.seed), 0.15 * Math.sin(time * 0.7 + u.seed), Math.cos(time * 0.31 + u.seed)).multiplyScalar(s.speed * 0.6));
      if (fast > 0.02) {
        // 흩어져 달아난다: 갈지자로 방향을 바꾸고, 놀람이 가라앉으면 다시 모인다
        a.copy(u.flee).applyAxisAngle(tmp.set(0, 1, 0), 0.5 * Math.sin(time * 6 + u.seed * 3)).multiplyScalar(s.habit === 'school' ? 5.2 + s.speed : 2.4 + s.speed * 1.4);
        want.lerp(a, Math.min(1, fast * 1.4));
      }
      if (u.mates.length > 1) for (const o of u.mates) {
        if (o === u || o.state !== 'live') continue;
        a.copy(u.pos).sub(o.pos);
        const d = a.lengthSq(), near = (0.6 * u.size) ** 2;
        if (d < near && d > 1e-6) want.addScaledVector(a, (1 - d / near) * 2.2 / u.size);
      }
      if (s.habit === 'giant') { // 큰 동물은 화면을 가로막지 않게 비켜 간다
        a.copy(u.pos).sub(eye);
        const d = a.length(), keep = 3 + u.size * 0.65;
        if (d < keep) want.addScaledVector(a.setY(a.y * 0.3).normalize(), (1 - d / keep) * 6);
      }
      u.vel.lerp(want, 1 - Math.exp(-dt * (fast > 0.3 ? 9 : 1.7)));
    }

    u.pos.addScaledVector(u.vel, s.strokes ? dt * (1 - 0.42 * stroke(u, time) * Math.cos(u.phase + 0.4)) : dt); // 거북은 내리칠 때마다 앞으로 나아간다
    for (const [x, z, r, h] of ROCKS) { // 바위를 돌아간다
      const dx = u.pos.x - x, dz = u.pos.z - z, keep = r * 0.95 + u.size * 0.25;
      if (dx * dx + dz * dz >= keep * keep) continue; // 거의 모두 여기서 끝난다
      const d = Math.hypot(dx, dz);
      if (u.pos.y < seabedHeight(x, z) + h * 0.85 + u.size * 0.2) { const k = ((keep - d) / Math.max(d, 0.05)) * Math.min(1, dt * 6); u.pos.x += dx * k; u.pos.z += dz * k; u.pos.y += dt * 0.8; }
    }
    if (here === cave) confine(u.pos, 0.7 + u.size * 0.3); // 벽과 천장
    const floor = seabedHeight(u.pos.x, u.pos.z) + 0.12 + u.size * 0.16;
    if (u.pos.y < floor) { u.pos.y = floor; u.vel.y = Math.max(u.vel.y, 0); }
    const roof = SURFACE - 0.5 - u.size * 0.2;
    if (u.pos.y > roof) { u.pos.y = roof; u.vel.y = Math.min(u.vel.y, 0); }
    const pace = u.vel.length();
    if (attack?.u === u && attack.phase === 'yelp') { // 돌아서지 않고 고개를 젖혔다가 떨군다
      const { t } = attack;
      u.pitch = lerp(u.pitch, t < 0.25 ? -0.75 : 0.4, 1 - Math.exp(-dt * 11));
      u.roll = 0.75 * Math.sin(t * 9) * Math.exp(-t * 1.7);
      u.phase += dt * 16;
    } else if (pace > 0.03) {
      const turn = Math.atan2(Math.sin(Math.atan2(u.vel.x, u.vel.z) - u.yaw), Math.cos(Math.atan2(u.vel.x, u.vel.z) - u.yaw));
      const step = turn * (1 - Math.exp(-dt * (fast > 0.3 || attack?.u === u ? 12 : s.strokes ? 1.1 : 4)));
      u.yaw += step;
      u.roll = lerp(u.roll, clamp(-step / Math.max(dt, 0.001) * (s.strokes ? 0.5 : 0.12), -0.5, 0.5), 1 - Math.exp(-dt * (s.strokes ? 1.6 : 5)));
      u.pitch = lerp(u.pitch, clamp(-Math.asin(clamp(u.vel.y / pace, -1, 1)), -0.7, 0.7), 1 - Math.exp(-dt * (s.strokes ? 1.4 : 5)));
    }
    if (s.strokes) u.phase += dt * (0.7 + 2.1 * stroke(u, time) + 2 * fast); // 한 번 젓는 데 2~3초
    else u.phase += dt * (2.5 + pace * 4.2 / Math.sqrt(u.size)) * (s.habit === 'giant' ? 0.55 : 1);
  };

  const HOPS = new Set(['shrimp', 'caveShrimp']);
  const crawl = (u: Unit, time: number, dt: number) => {
    const { s } = u, scared = u.panic > 0.1, walking = scared || Math.sin(time * 0.35 + u.seed) > 0.1;
    if (scared) u.yaw = Math.atan2(u.flee.x, u.flee.z) + (HOPS.has(s.id) ? Math.PI : 0); // 새우는 뒤로 튄다
    else u.yaw += Math.sin(time * 0.23 + u.seed * 2) * dt * 0.5;
    const sideways = s.id === 'blueCrab' || s.id === 'snowCrab' ? Math.PI / 2 : 0;
    if (walking) {
      const pace = scared ? 2.4 * u.panic : s.speed, way = scared ? Math.atan2(u.flee.x, u.flee.z) : u.yaw + sideways;
      if (scared && sideways) u.yaw = way - sideways; // 게는 옆으로 달아난다
      const x = u.pos.x, z = u.pos.z;
      u.pos.x += Math.sin(way) * pace * dt;
      u.pos.z += Math.cos(way) * pace * dt;
      if (here === cave && Math.abs(caveFloor(u.pos.x, u.pos.z) - caveFloor(x, z)) > 0.5) { u.pos.x = x; u.pos.z = z; u.yaw += dt * 4; } // 동굴의 길 가장자리에서는 돌아선다
      u.phase += dt * (scared ? 26 : 7);
    }
    for (const [x, z, r] of ROCKS) {
      const dx = u.pos.x - x, dz = u.pos.z - z, d = Math.hypot(dx, dz);
      if (d < r * 1.1 + 0.15) { const k = (r * 1.1 + 0.15) / Math.max(d, 0.05); u.pos.x = x + dx * k; u.pos.z = z + dz * k; }
    }
    if (u.pos.distanceTo(u.shoal.home) > 6 && !scared) u.yaw = Math.atan2(u.shoal.home.x - u.pos.x, u.shoal.home.z - u.pos.z) - sideways;
    if (here === cave) { u.pos.y = caveFloor(u.pos.x, u.pos.z) + 0.4; confine(u.pos, 0.7 + u.size * 0.3); }
    const hop = HOPS.has(s.id) ? (scared ? 0.35 * u.panic : 0.12 * Math.max(0, Math.sin(time * 1.3 + u.seed)) ** 6) : 0;
    u.pos.y = seabedHeight(u.pos.x, u.pos.z) + hop + (s.id === 'flounder' ? 0.06 : 0);
    u.phase += dt * 1.4;
  };

  return {
    units: sea.units, cave: cave.units,
    /** 동굴로 들어가거나 바다로 나온다. 동굴의 생물은 들어갈 때마다 새로 놓고, 바다의 생물은 나올 때까지 그대로 있다. `goInside`를 먼저 부른다 */
    visit(into: boolean, eye: THREE.Vector3): void {
      attack = null;
      stun = 0;
      calm = Math.max(calm, 10);
      here = into ? cave : sea;
      before.copy(eye);
      heading.set(0, 0);
      if (into) for (const g of cave.shoals) settle(g, 0, eye, 9, 60);
    },
    get stunned() { return stun > 0; },
    get attacker() { return attack; },
    /** 작살이 날아가거나 감겨 오는 중 */
    get reeling() { return harpoon.busy; },
    /** 다음에 들어올 때는 조용히 시작한다 */
    rest(): void { attack = null; calm = 25; stun = 0; },
    /** 튜토리얼: 바라보는 쪽 가까이에 정어리 떼와, 양념 없이 회를 뜰 수 있는 광어를 놓는다 */
    greet(eye: THREE.Vector3, target: THREE.Vector3): void {
      const ahead = Math.atan2(target.x - eye.x, target.z - eye.z), dir = [Math.sin(ahead), Math.cos(ahead)];
      a.set(eye.x + dir[0] * 13, 0, eye.z + dir[1] * 13);
      for (const [id, n, reach] of [['sardine', 1, 2], ['flounder', 3, 5]] as const) for (const g of sea.shoals.filter((o) => o.s.id === id).slice(0, n)) settle(g, 0, b.copy(a), 0, reach, undefined, true);
    },
    /** 새 바다에 생물을 새로 흩어 놓는다 */
    async renew(eye: THREE.Vector3, night: boolean): Promise<void> {
      this.rest();
      here = sea;
      dark = night;
      heading.set(0, 0);
      before.copy(eye);
      for (const g of sea.shoals) { await breathe(); settle(g, 0, eye, g.s.size > 1.2 ? 14 : 3, AROUND); }
    },
    /** 화면 좌표 근처에서 잡을 수 있는 생물. reach를 늘리면 작살이 닿지 않는 먼 생물도 찾는다 */
    pick(x: number, y: number, camera: THREE.PerspectiveCamera, reach = REACH): Unit | null {
      let best: Unit | null = null, near = 1;
      const scale = (camera.projectionMatrix.elements[5] * stage.h) / 2;
      for (const u of shown) {
        if (u.state !== 'live' || u.grow < 0.6) continue;
        a.copy(u.pos).project(camera);
        if (a.z > 1) continue;
        const far = camera.position.distanceTo(u.pos);
        if (far - u.size * 0.4 > reach) continue; // 큰 생물은 몸 가까운 쪽까지의 거리로 잰다
        const wide = Math.max(17, (0.46 * u.size * scale) / far);
        const d = Math.hypot(((a.x + 1) / 2) * stage.w - x, ((1 - a.y) / 2) * stage.h - y) / wide;
        if (d < near && !hiding(camera.position, u)) [best, near] = [u, d];
      }
      return best;
    },
    /** 누른 곳에 작살을 쏘거나, 바닥의 조개를 줍는다 */
    strike(x: number, y: number, camera: THREE.PerspectiveCamera, ray: THREE.Ray): void {
      if (stun > 0) return;
      const u = this.pick(x, y, camera);
      if (u?.s.habit === 'bed') {
        u.state = 'rising';
        u.t = 0;
        on.caught(u.s);
        return;
      }
      if (harpoon.busy) return;
      on.shot();
      let dodged = false;
      const still = u ? u.pos.clone() : rayHit(ray);
      if (u && attack?.u !== u && Math.random() < u.s.dodge * (u.panic > 0.3 ? 1.5 : 1)) { // 몸을 틀어 피한다
        dodged = true;
        u.threat.copy(still);
        u.alarm = 0;
      }
      harpoon.shoot(camera, () => (u && !dodged && u.state === 'live' ? u.pos : still), () => {
        if (u && !dodged && u.state === 'live') return strikeAt(u);
        splash(harpoon.tip, 5, 1.4);
        frighten(harpoon.tip, 2.6);
        return 0;
      }, (k) => {
        if (u?.state !== 'hooked') return;
        u.pos.copy(harpoon.tip);
        u.grow = 1 - 0.85 * smoothstep(k, 0.35, 1);
        u.roll += 0.12;
        u.phase += 0.6;
      }, () => {
        if (u?.state !== 'hooked') return;
        u.state = 'gone';
        u.t = 0;
        splash(harpoon.tip, 14, 1.6, true);
        on.caught(u.s);
      });
    },
    /** 다쳐서 체력을 보여 줄 생물 */
    get wounded() { return here.units.filter((u) => u.state === 'live' && u.hurt < 14 && u.s.hp > 1 && u.hp < u.s.hp); },
    update(time: number, dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, night: boolean): void {
      stun = Math.max(0, stun - dt);
      calm -= dt;
      const eye = camera.position;
      heading.lerp(tmp3.set(eye.x - before.x, eye.z - before.z), 0.05);
      before.copy(eye);
      const { units, shoals } = here;
      if (here === sea && night !== dark) { dark = night; if (dark) nightfall(time, eye); } // 동굴에 있는 동안 밤이 되었으면 바다로 나왔을 때 나타난다
      const ahead = heading.length() > 0.002 ? Math.atan2(heading.x, heading.y) : undefined;
      for (const g of shoals) {
        if (Math.hypot(g.home.x - eye.x, g.home.z - eye.z) > AROUND + 6 && g.mates.every((u) => u !== attack?.u && u.state !== 'hooked' && Math.hypot(u.pos.x - eye.x, u.pos.z - eye.z) > SIGHT + u.size * 1.5)) settle(g, time, eye, AROUND - 8, AROUND, ahead);
        const t = time * (0.9 / g.roam) + g.seed;
        b.copy(g.center);
        g.center.set(g.home.x + g.roam * Math.sin(t), 0, g.home.z + g.roam * Math.sin(t * 1.37 + g.seed));
        if (here === cave) { g.center.y = caveFloor(g.center.x, g.center.z) + Math.max(0.5, g.s.height); confine(g.center, 1.4 + g.s.size * 0.5); g.center.y = 0; }
        g.drift.copy(g.center).sub(b).setY(0).divideScalar(Math.max(dt, 0.001)).clampLength(0, 2);
      }
      harpoon.update(dt, camera);

      for (const u of units) {
        const { s } = u;
        u.t += dt;
        u.hurt += dt;
        if (u.state === 'gone') {
          if (u.t > REGROW) {
            spot(s, tmp, target, 17, AROUND - 4);
            const joined = u.mates.length > 1 && u.mates.some((o) => o.state === 'live');
            if (asleep(s) || (!joined && absent(s))) { hide(u); continue; }
            if (joined) tmp.copy(u.shoal.center).add(u.slot); // 무리로 돌아온다
            else { u.shoal.home.copy(tmp); u.shoal.center.copy(tmp); }
            u.pos.copy(tmp).y = seabedHeight(tmp.x, tmp.z) + (s.habit === 'bed' || s.habit === 'crawl' ? 0 : level(s, u.shoal, time));
            u.state = 'live';
            u.hp = s.hp;
            u.hurt = 99;
            u.grow = u.panic = u.roll = 0;
          }
          continue;
        }
        if (u.state === 'rising') {
          u.pos.y += dt * 1.3;
          u.yaw += dt * 7;
          u.grow = 1 - smoothstep(u.t, 0.55, 1);
          if (u.t > 1) { u.state = 'gone'; u.t = 0; splash(u.pos, 12, 1.5, true); }
          continue;
        }
        if (u.state !== 'live') continue;
        u.grow = Math.min(1, u.grow + dt);
        if (u.hp < s.hp && u.hurt > 14) { u.hp++; u.hurt = 11; } // 내버려 두면 기운을 되찾는다
        if (u.alarm >= 0 && (u.alarm -= dt) <= 0) {
          u.alarm = -1;
          u.panic = 1;
          u.flee.copy(u.pos).sub(u.threat);
          u.flee.y *= 0.4;
          if (u.flee.lengthSq() < 0.05) u.flee.set(Math.sin(u.yaw), 0, Math.cos(u.yaw)); // 맞은 물고기는 앞으로 튀어 나간다
          u.flee.normalize().add(a.set(rnd() - 0.5, (rnd() - 0.3) * 0.7, rnd() - 0.5)).normalize();
        }
        u.panic = Math.max(0, u.panic - dt / (s.habit === 'school' ? 3.4 : 2.2));
        if (s.habit === 'crawl') crawl(u, time, dt);
        else if (s.habit === 'drift') {
          u.phase += dt * 2.1;
          const y = u.pos.y;
          u.pos.set(u.shoal.center.x, 0, u.shoal.center.z).lerp(u.shoal.home, 0.6);
          u.pos.y = seabedHeight(u.pos.x, u.pos.z) + level(s, u.shoal, time) + 0.35 * Math.sin(time * 0.5 + u.seed);
          if (here === cave && u.t > 1) u.pos.y = lerp(y, u.pos.y, 1 - Math.exp(-dt * 0.8)); // 길 위로 떠오를 때 튀지 않게
          if (here === cave) confine(u.pos, 0.6 + u.size * 0.4);
          u.yaw += dt * 0.15;
        } else if (s.habit === 'bed') {
          u.phase += dt * 1.2;
        } else {
          // 깊이는 바닥을 따라간다
          u.shoal.center.y = seabedHeight(u.shoal.center.x, u.shoal.center.z) + level(s, u.shoal, time) + 0.3 * Math.sin(time * 0.3 + u.shoal.seed);
          swim(u, time, dt, camera.position);
          if (s.temper === 'hunt' && calm <= 0 && !attack && stun <= 0 && u.pos.distanceTo(target) < 9) provoke(u);
        }
      }

      // ── 화면에 보이는 것만 그린다
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
      for (const m of meshes) m.mesh.count = 0;
      shown = [];
      for (const u of units) {
        if (u.state === 'gone' || u.grow <= 0.001) continue;
        ball.set(u.pos, u.size + 1.5);
        if (Math.hypot(camera.position.x - u.pos.x, camera.position.z - u.pos.z) > SIGHT + u.size * 1.5 || !frustum.intersectsSphere(ball)) continue;
        shown.push(u);
        const { mesh, beat } = u, i = mesh.count++;
        dummy.position.copy(u.pos);
        const shake = u.hurt < 0.35 ? Math.sin(u.hurt * 60) * 0.18 : 0;
        dummy.rotation.set(u.pitch, u.yaw + shake, u.roll);
        dummy.scale.setScalar(u.size * u.grow);
        if (attack?.u === u && attack.phase === 'yelp') { // 몸이 움츠러들었다 펴지고 바르르 떤다
          const { t } = attack, squash = 0.34 * Math.exp(-t * 3.6) * Math.cos(t * 15);
          dummy.scale.multiply(tmp.set(1 + squash * 0.7, 1 + squash * 0.7, 1 - squash));
          dummy.rotation.y += 0.13 * Math.sin(t * 42) * (1 - t / YELP);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (u.s.strokes) beat.setXYZ(i, u.phase, stroke(u, time), clamp(-u.roll * 1.4, -0.6, 0.6)); // 도는 쪽도 함께
        else beat.setXYZ(i, u.phase, u.s.habit === 'bed' || u.s.habit === 'drift' ? 1 : 0.55 + Math.min(1.1, u.vel.length() * 0.2) + u.panic * 0.4, u.s.lamp ? lampOf(u, time) : 0);
      }
      for (const { mesh, beat } of meshes) {
        mesh.visible = mesh.count > 0;
        if (mesh.visible) { mesh.instanceMatrix.needsUpdate = true; beat.needsUpdate = true; }
      }

      // 줍는 것들은 가끔 반짝인다
      let n = 0;
      for (const u of shown) {
        if (u.s.habit !== 'bed' || n >= twinkle.count) continue;
        const shine = Math.max(0, Math.sin(time * 1.1 + u.seed)) ** 14 * 0.8;
        if (shine > 0.02) twinkle.set(n++, a.copy(u.pos).setY(u.pos.y + 0.3 * u.size), color.setRGB(1, 0.9, 0.62).multiplyScalar(shine), 0.9);
      }
      for (; n < twinkle.count; n++) twinkle.set(n, a.set(0, -99, 0), NONE, 0);
      twinkle.refresh();

      dizzy.visible = attack?.phase === 'yelp';
      if (attack && dizzy.visible) { // 머리 위를 도는 별
        const { u, t } = attack, wide = 0.17 * u.size + 0.1, grow = clamp(Math.min(t * 8, (YELP - t) * 5), 0, 1);
        b.set(0, 0, 0.3 * u.size).applyEuler(tmp2.set(u.pitch, u.yaw, 0)).add(u.pos).y += 0.2 * u.size + 0.12;
        for (let i = 0; i < dizzy.count; i++) {
          const turn = t * 7 + (i / dizzy.count) * Math.PI * 2;
          dummy.position.set(Math.cos(turn) * wide, 0.05 * Math.sin(turn * 2), Math.sin(turn) * wide).add(b);
          dummy.quaternion.copy(camera.quaternion);
          dummy.rotateZ(turn * 0.6);
          dummy.scale.setScalar((0.045 + 0.03 * u.size) * grow);
          dummy.updateMatrix();
          dizzy.setMatrixAt(i, dummy.matrix);
        }
        dizzy.instanceMatrix.needsUpdate = true;
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const p = bits[i];
        if ((p.life -= dt / 0.9) <= 0) { bits.splice(i, 1); continue; }
        p.v.multiplyScalar(Math.exp(-dt * 2.4)).y += dt * 1.2; // 공기 방울은 떠오른다
        p.p.addScaledVector(p.v, dt);
      }
      burst.points.visible = bits.length > 0;
      for (let i = 0; i < burst.count; i++) {
        const p = bits[i];
        if (p) burst.set(i, p.p, p.gold ? color.setRGB(1, 0.85, 0.5).multiplyScalar(p.life) : color.setRGB(0.75, 0.95, 1).multiplyScalar(p.life * 0.8), 0.2 * p.life + 0.06);
        else burst.set(i, a.set(0, -99, 0), NONE, 0);
      }
      burst.refresh();
    },
  };
}

import * as THREE from 'three';
import { breathe } from '../core/breathe';
import { stage } from '../core/stage';
import { Glow } from '../props/glow';
import { random } from '../world/noise';
import { createHarpoon } from './harpoon';
import { FIELD, ROCKS, ZONES, seabedHeight, seabedLight } from './seabed';
import { creatureMaterial } from './shape';
import { SPECIES, type Species, shapesOf } from './species';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const REGROW = 45; // 잡힌 생물이 다른 곳에 다시 나타나기까지(초)
const SIGHT = 30; // 이보다 먼 생물은 물빛에 가려 그리지 않는다

interface Shoal { home: THREE.Vector3; center: THREE.Vector3; drift: THREE.Vector3; seed: number; roam: number }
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
  /** power 1: 큰 동물이 부딪힘, 0.5: 쏘이거나 집힘 */
  bitten: (power: number) => void;
}

export async function createLife(scene: THREE.Scene, on: LifeEvents) {
  const rnd = random(501), solid = seabedLight(creatureMaterial(), 0.14);
  const clear = seabedLight(creatureMaterial({ transparent: true, opacity: 0.78, roughness: 0.25 }), 0.32);
  const units: Unit[] = [], shoals: Shoal[] = [];
  const meshes: { mesh: THREE.InstancedMesh; beat: THREE.InstancedBufferAttribute }[] = [];

  /** 구역 안에서 바위에 묻히지 않는 자리 */
  const spot = (s: Species, zone: keyof typeof ZONES, out: THREE.Vector3, avoid?: THREE.Vector3) => {
    const [cx, cz, r] = ZONES[zone], swims = s.habit === 'school' || s.habit === 'swim' || s.habit === 'giant';
    for (let i = 0; i < 60; i++) {
      const a = rnd() * 6.28, d = r * Math.sqrt(rnd());
      out.set(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d);
      if (avoid && i < 40 && out.distanceTo(avoid) < 17) continue;
      if (swims || !ROCKS.some(([x, z, rr]) => Math.hypot(out.x - x, out.z - z) < rr * 1.3 + 0.2)) break;
    }
    out.y = seabedHeight(out.x, out.z);
    return out;
  };

  for (const s of SPECIES) {
    await breathe();
    const kinds = shapesOf(s).map((shape) => {
      const geo = new THREE.InstancedBufferGeometry().copy(shape as THREE.InstancedBufferGeometry);
      const total = s.groups * s.each, beat = new THREE.InstancedBufferAttribute(new Float32Array(total * 2), 2);
      geo.setAttribute('aBeat', beat);
      const mesh = new THREE.InstancedMesh(geo, s.clear ? clear : solid, total);
      mesh.frustumCulled = false;
      mesh.castShadow = !s.clear;
      mesh.receiveShadow = true;
      scene.add(mesh);
      meshes.push({ mesh, beat });
      return { mesh, beat };
    });
    for (let g = 0; g < s.groups; g++) {
      const home = spot(s, s.zones[g % s.zones.length], V());
      const shoal: Shoal = { home, center: home.clone(), drift: V(), seed: rnd() * 6.28, roam: s.habit === 'giant' ? 15 : s.habit === 'school' ? 6 : 4 };
      shoals.push(shoal);
      const mates: Unit[] = [];
      const spread = 0.62 * s.size * Math.cbrt(s.each);
      for (let i = 0; i < s.each; i++) {
        const slot = s.each > 1 ? V(rnd() * 2 - 1, (rnd() * 2 - 1) * 0.6, rnd() * 2 - 1).multiplyScalar(spread * 1.25) : V();
        const u: Unit = {
          s, shoal, mates, ...kinds[(g + i) % kinds.length], pos: home.clone().add(slot), vel: V(), slot, flee: V(), threat: V(),
          yaw: rnd() * 6.28, pitch: 0, roll: 0, size: s.size * (0.85 + rnd() * 0.3), seed: rnd() * 6.28, phase: rnd() * 6.28,
          hp: s.hp, panic: 0, alarm: -1, hurt: 99, grow: 1, t: 0, state: 'live',
        };
        u.pos.y += s.habit === 'bed' || s.habit === 'crawl' ? 0 : s.height;
        mates.push(u);
        units.push(u);
      }
    }
  }

  // ── 놀람: 작살이 꽂힌 자리에서 가까운 물고기부터 차례로 퍼진다
  const frighten = (at: THREE.Vector3, reach: number, victim?: Unit) => {
    for (const u of units) {
      if (u.state !== 'live' || u.s.habit === 'bed' || u.s.habit === 'drift' || u === attack?.u) continue;
      if (u.s.habit === 'giant' && u !== victim) continue;
      const d = u.pos.distanceTo(at), kin = victim && u.mates === victim.mates;
      if (d > reach * (kin ? 2 : 1)) continue;
      u.alarm = u === victim ? 0 : d / 17 + rnd() * 0.05;
      u.threat.copy(at);
    }
  };

  // ── 덤벼드는 생물: 노려본 뒤 돌진한다. 그 사이에 맞히면 물러난다
  let attack: { u: Unit; phase: 'warn' | 'charge' | 'leave'; t: number } | null = null;
  let calm = 25; // 다음에 먼저 덤벼들기까지 남은 시간
  let stun = 0;
  const provoke = (u: Unit) => {
    if (attack || u.state !== 'live') return;
    attack = { u, phase: 'warn', t: 0 };
    on.warned();
  };
  const bite = (power: number) => {
    stun = 0.8 + power * 0.9;
    on.bitten(power);
  };

  const harpoon = createHarpoon(scene);
  const burst = new Glow(140), twinkle = new Glow(70, true);
  scene.add(burst.points, twinkle.points);
  const bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; gold: boolean }[] = [];
  const splash = (at: THREE.Vector3, n: number, power: number, gold = false) => {
    for (let i = 0; i < n && bits.length < burst.count; i++) bits.push({ p: at.clone(), v: V(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(power), life: 1, gold });
  };

  const strikeAt = (u: Unit) => {
    const countered = attack?.u === u && attack.phase !== 'leave';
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
    if (countered) { attack!.phase = 'leave'; attack!.t = 0; }
    else if (u.s.temper !== 'calm') {
      if (u.s.habit === 'drift' || u.s.habit === 'crawl') bite(0.4); // 쏘이거나 집힌다
      else provoke(u);
    }
    return 0;
  };

  const a = V(), b = V(), want = V(), tmp = V(), view = new THREE.Matrix4(), frustum = new THREE.Frustum(), ball = new THREE.Sphere();
  const dummy = new THREE.Object3D(), color = new THREE.Color(), NONE = new THREE.Color(0);
  dummy.rotation.order = 'YXZ';
  const rayHit = (ray: THREE.Ray) => {
    for (let d = 1; d < 24; d += 0.25) { ray.at(d, a); if (a.y < seabedHeight(a.x, a.z)) break; }
    return a.clone();
  };
  let shown: Unit[] = [];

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

    u.pos.addScaledVector(u.vel, dt);
    for (const [x, z, r, h] of ROCKS) { // 바위를 돌아간다
      const dx = u.pos.x - x, dz = u.pos.z - z, d = Math.hypot(dx, dz), keep = r * 0.95 + u.size * 0.25;
      if (d < keep && u.pos.y < seabedHeight(x, z) + h * 0.85 + u.size * 0.2) { const k = ((keep - d) / Math.max(d, 0.05)) * Math.min(1, dt * 6); u.pos.x += dx * k; u.pos.z += dz * k; u.pos.y += dt * 0.8; }
    }
    const floor = seabedHeight(u.pos.x, u.pos.z) + 0.12 + u.size * 0.16;
    if (u.pos.y < floor) { u.pos.y = floor; u.vel.y = Math.max(u.vel.y, 0); }
    const pace = u.vel.length();
    if (pace > 0.03) {
      const turn = Math.atan2(Math.sin(Math.atan2(u.vel.x, u.vel.z) - u.yaw), Math.cos(Math.atan2(u.vel.x, u.vel.z) - u.yaw));
      const step = turn * (1 - Math.exp(-dt * (fast > 0.3 || attack?.u === u ? 12 : 4)));
      u.yaw += step;
      u.roll = lerp(u.roll, clamp(-step / Math.max(dt, 0.001) * 0.12, -0.5, 0.5), 1 - Math.exp(-dt * 5));
      u.pitch = lerp(u.pitch, clamp(-Math.asin(clamp(u.vel.y / pace, -1, 1)), -0.7, 0.7), 1 - Math.exp(-dt * 5));
    }
    u.phase += dt * (2.5 + pace * 4.2 / Math.sqrt(u.size)) * (s.habit === 'giant' ? 0.55 : 1);
  };

  const crawl = (u: Unit, time: number, dt: number) => {
    const { s } = u, scared = u.panic > 0.1, walking = scared || Math.sin(time * 0.35 + u.seed) > 0.1;
    if (scared) u.yaw = Math.atan2(u.flee.x, u.flee.z) + (s.id === 'shrimp' ? Math.PI : 0); // 새우는 뒤로 튄다
    else u.yaw += Math.sin(time * 0.23 + u.seed * 2) * dt * 0.5;
    const sideways = s.id === 'blueCrab' || s.id === 'snowCrab' ? Math.PI / 2 : 0;
    if (walking) {
      const pace = scared ? 2.4 * u.panic : s.speed, way = scared ? Math.atan2(u.flee.x, u.flee.z) : u.yaw + sideways;
      if (scared && sideways) u.yaw = way - sideways; // 게는 옆으로 달아난다
      u.pos.x += Math.sin(way) * pace * dt;
      u.pos.z += Math.cos(way) * pace * dt;
      u.phase += dt * (scared ? 26 : 7);
    }
    for (const [x, z, r] of ROCKS) {
      const dx = u.pos.x - x, dz = u.pos.z - z, d = Math.hypot(dx, dz);
      if (d < r * 1.1 + 0.15) { const k = (r * 1.1 + 0.15) / Math.max(d, 0.05); u.pos.x = x + dx * k; u.pos.z = z + dz * k; }
    }
    if (u.pos.distanceTo(u.shoal.home) > 6 && !scared) u.yaw = Math.atan2(u.shoal.home.x - u.pos.x, u.shoal.home.z - u.pos.z) - sideways;
    const hop = s.id === 'shrimp' ? (scared ? 0.35 * u.panic : 0.12 * Math.max(0, Math.sin(time * 1.3 + u.seed)) ** 6) : 0;
    u.pos.y = seabedHeight(u.pos.x, u.pos.z) + hop + (s.id === 'flounder' ? 0.06 : 0);
    u.phase += dt * 1.4;
  };

  return {
    units,
    get stunned() { return stun > 0; },
    get attacker() { return attack; },
    /** 화면 좌표 근처에서 잡을 수 있는 생물 */
    pick(x: number, y: number, camera: THREE.PerspectiveCamera): Unit | null {
      let best: Unit | null = null, near = 1;
      const scale = (camera.projectionMatrix.elements[5] * stage.h) / 2;
      for (const u of shown) {
        if (u.state !== 'live' || u.grow < 0.6) continue;
        a.copy(u.pos).project(camera);
        if (a.z > 1) continue;
        const reach = Math.max(17, (0.46 * u.size * scale) / camera.position.distanceTo(u.pos));
        const d = Math.hypot(((a.x + 1) / 2) * stage.w - x, ((1 - a.y) / 2) * stage.h - y) / reach;
        if (d < near) [best, near] = [u, d];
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
    get wounded() { return units.filter((u) => u.state === 'live' && u.hurt < 14 && u.s.hp > 1 && u.hp < u.s.hp); },
    update(time: number, dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3): void {
      stun = Math.max(0, stun - dt);
      calm -= dt;
      for (const g of shoals) {
        const t = time * (0.9 / g.roam) + g.seed;
        b.copy(g.center);
        g.center.set(g.home.x + g.roam * Math.sin(t), 0, g.home.z + g.roam * Math.sin(t * 1.37 + g.seed));
        const r = Math.hypot(g.center.x, g.center.z);
        if (r > FIELD) g.center.multiplyScalar(FIELD / r);
        g.drift.copy(g.center).sub(b).setY(0).divideScalar(Math.max(dt, 0.001)).clampLength(0, 2);
      }
      harpoon.update(dt, camera);

      for (const u of units) {
        const { s } = u;
        u.t += dt;
        u.hurt += dt;
        if (u.state === 'gone') {
          if (u.t > REGROW) {
            spot(s, s.zones[Math.floor(rnd() * s.zones.length)], tmp, target);
            if (u.mates.length > 1 && u.mates.some((o) => o.state === 'live')) tmp.copy(u.shoal.center).add(u.slot); // 무리로 돌아온다
            else { u.shoal.home.copy(tmp); u.shoal.center.copy(tmp); }
            u.pos.copy(tmp).y = seabedHeight(tmp.x, tmp.z) + (s.habit === 'bed' || s.habit === 'crawl' ? 0 : s.height);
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
          u.pos.set(u.shoal.center.x, 0, u.shoal.center.z).lerp(u.shoal.home, 0.6);
          u.pos.y = seabedHeight(u.pos.x, u.pos.z) + s.height + 0.35 * Math.sin(time * 0.5 + u.seed);
          u.yaw += dt * 0.15;
        } else if (s.habit === 'bed') {
          u.phase += dt * 1.2;
        } else {
          // 깊이는 바닥을 따라간다
          u.shoal.center.y = seabedHeight(u.shoal.center.x, u.shoal.center.z) + s.height + 0.3 * Math.sin(time * 0.3 + u.shoal.seed);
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
        if (camera.position.distanceTo(u.pos) > SIGHT + u.size * 1.5 || !frustum.intersectsSphere(ball)) continue;
        shown.push(u);
        const { mesh, beat } = u, i = mesh.count++;
        dummy.position.copy(u.pos);
        const shake = u.hurt < 0.35 ? Math.sin(u.hurt * 60) * 0.18 : 0;
        dummy.rotation.set(u.pitch, u.yaw + shake, u.roll);
        dummy.scale.setScalar(u.size * u.grow);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        beat.setXY(i, u.phase, u.s.habit === 'bed' || u.s.habit === 'drift' ? 1 : 0.55 + Math.min(1.1, u.vel.length() * 0.2) + u.panic * 0.4);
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

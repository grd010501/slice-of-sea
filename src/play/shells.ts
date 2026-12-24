import * as THREE from 'three';
import { BLOCK } from '../config';
import { Glow } from '../props/glow';
import { Kit, loft, place } from '../props/kit';
import { houseFrame, waterlineDistance } from '../props/layout';
import { vivid } from '../props/materials';
import { random } from '../world/noise';
import type { Ripples } from '../world/ripples';
import { CLUSTERS } from '../world/rocks';
import { terrainHeight } from '../world/terrain';

export const SHELL_COUNT = 12;
const ON_BEACH = 4;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const tint = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));

/** 부채꼴 가리비 */
function scallop(kit: Kit): void {
  const rows = 22, cols = 90;
  const grid = (k: number) => Array.from({ length: rows + 1 }, (_, i) => {
    const r = i / rows;
    return Array.from({ length: cols + 1 }, (_, j) => {
      const a = (j / cols - 0.5) * 2.5, rib = Math.cos(a * 22);
      const R = r * (0.62 + 0.38 * Math.cos(a * 0.8)) * (1 + 0.025 * rib * r);
      return V(Math.sin(a) * R, k * (0.34 * Math.sin(Math.PI * (0.06 + 0.9 * r)) * Math.cos(a * 1.05) ** 0.6 + 0.022 * rib * r), Math.cos(a) * R - 0.45);
    });
  });
  const paint = (p: THREE.Vector3) => tint(0xff8f78, 0xffe9d8, 0.5 + 0.5 * Math.sin(Math.hypot(p.x, p.z + 0.45) * 17));
  kit.add(loft(grid(1), false), paint).add(loft(grid(-0.35), false), 0xffe3d2);
  kit.box(0.44, 0.07, 0.13, [0, 0.03, -0.42], 0xffc2ac);
}

/** 돌돌 말린 소라 */
function spiral(kit: Kit): void {
  const n = 150, sides = 18;
  kit.add(loft(Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, a = t * Math.PI * 2 * 4.2, s = Math.exp(-2.6 * t);
    const c = V(Math.cos(a) * 0.3 * s, 1.0 * (1 - s) - 0.12, Math.sin(a) * 0.3 * s), out = V(Math.cos(a), 0, Math.sin(a));
    const r = 0.3 * s * (1 + 0.05 * Math.cos(a * 9)) * (i === 0 ? 0.75 : 1);
    return Array.from({ length: sides }, (_, k) => {
      const b = (k / sides) * Math.PI * 2;
      return c.clone().addScaledVector(out, Math.cos(b) * r).add(V(0, Math.sin(b) * r * 1.15, 0));
    });
  })), (p) => tint(0xf0a24a, 0xfff2d6, 0.5 + 0.5 * Math.sin(p.y * 26 + Math.atan2(p.z, p.x) * 2)), place([0, 0.1, -0.3], [1.15, 0, 0.2]));
}

/** 매끈한 점박이 개오지 */
function cowrie(kit: Kit): void {
  const rows = 40, sides = 48;
  kit.add(loft(Array.from({ length: rows + 1 }, (_, i) => {
    const b = (i / rows) * Math.PI;
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2, y = Math.sin(a);
      return V(Math.cos(a) * Math.sin(b) * 0.36, (y > 0 ? 0.38 : 0.12) * y * Math.sin(b) + 0.1, -Math.cos(b) * 0.52 * (1 + 0.05 * Math.cos(a)));
    });
  })), (p) => {
    const spot = Math.sin(p.x * 23) * Math.sin(p.z * 21 + 1) * Math.sin(p.x * 9 - p.z * 13);
    return p.y < 0.1 ? 0xfff4e6 : tint(0xb79be8, 0xfff0ff, spot > 0.28 ? 1 : 0.12 + p.y * 0.4);
  });
}

interface Shell { mesh: THREE.Mesh; home: THREE.Vector3; yaw: number; state: 'lying' | 'rising' | 'gone'; t: number; wet: boolean; phase: number }
interface Spark { p: THREE.Vector3; v: THREE.Vector3; life: number; color: THREE.Color }

/** 바닷속과 해변에 숨은 조개 12개. 누르면 떠올라 반짝이며 사라진다. */
export function createShells(ripples: Ripples, onCollect: (found: number) => void) {
  const group = new THREE.Group();
  const material = vivid(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }), 0.85);
  const shapes = [scallop, spiral, cowrie].map((build, i) => {
    const kit = new Kit(100 + i);
    build(kit);
    return kit.mesh(material).geometry;
  });
  const shells: Shell[] = Array.from({ length: SHELL_COUNT }, (_, i) => {
    const mesh = new THREE.Mesh(shapes[i % 3], material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.rotation.order = 'YXZ';
    mesh.scale.setScalar(1e-4);
    group.add(mesh);
    return { mesh, home: V(0, 0, 0), yaw: 0, state: 'lying', t: 0, wet: false, phase: i * 1.9 };
  });
  const toHouse = houseFrame.clone().invert();
  let round = 0, found = 0, again = 0, hovered: Shell | null = null;

  /** 서로 떨어지고, 집·바위·기둥에 가리지 않는 자리를 고른다. */
  const scatter = () => {
    const rnd = random(301 + round++ * 17), limit = BLOCK.size / 2 - 0.45, q = V(0, 0, 0);
    shells.forEach((s, i) => {
      for (let tries = 0; tries < 4000; tries++) {
        const x = (rnd() * 2 - 1) * limit, z = (rnd() * 2 - 1) * limit, h = terrainHeight(x, z);
        if (i < ON_BEACH ? h < 0.09 || h > 0.36 : h > -0.25) continue;
        q.set(x, h, z).applyMatrix4(toHouse);
        if (q.x > -1.5 && q.x < 2.1 && q.z > -1.5 && q.z < 2.3) continue;
        if (waterlineDistance(x, z) < 0.3 || CLUSTERS.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 0.75)) continue;
        const gap = i < ON_BEACH ? 0.8 : 1.5;
        if (shells.slice(0, i).some((o) => Math.hypot(o.home.x - x, o.home.z - z) < gap) && tries < 3000) continue;
        s.home.set(x, h + 0.012, z);
        break;
      }
      s.yaw = rnd() * 6.28;
      s.state = 'lying';
      s.t = -i * 0.12; // 하나씩 차례로 나타난다
    });
    found = 0;
  };
  scatter();

  const twinkle = new Glow(SHELL_COUNT, true), burst = new Glow(120, true);
  const sparks: Spark[] = [];
  group.add(twinkle.points, burst.points);
  const NONE = new THREE.Color(0), GOLD = new THREE.Color(1, 0.86, 0.6), FAR = V(0, -50, 0), c = new THREE.Color(), p = V(0, 0, 0);

  const sparkle = (at: THREE.Vector3, count: number, speed: number) => {
    for (let i = 0; i < count && sparks.length < burst.count; i++) {
      const a = Math.random() * 6.28, y = Math.random() * 1.6 - 0.4;
      sparks.push({
        p: at.clone(), v: V(Math.cos(a), y, Math.sin(a)).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6)), life: 1,
        color: new THREE.Color().setHSL([0.1, 0.03, 0.5][i % 3], 0.9, 0.72),
      });
    }
  };

  /** 지형이나 집에 가려 보이지 않는 조개는 누를 수 없다. */
  const hidden = (camera: THREE.Camera, s: THREE.Vector3) => {
    for (let i = 0; i < 60; i++) {
      p.copy(s).lerp(camera.position, 0.004 + (i / 60) * 0.35);
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) > BLOCK.size / 2) return false;
      if (terrainHeight(p.x, p.z) > p.y + 0.05) return true;
      p.applyMatrix4(toHouse);
      if (Math.abs(p.x) < 1.0 && p.z > -0.95 && p.z < 0.9 && p.y > -0.05 && p.y < 1.45) return true;
    }
    return false;
  };

  return {
    group,
    get found() { return found; },
    /** 화면 좌표(CSS 픽셀) 근처의 조개 */
    pick(x: number, y: number, camera: THREE.PerspectiveCamera): Shell | null {
      let best: Shell | null = null, near = 1e9;
      for (const s of shells) {
        if (s.state !== 'lying' || s.t < 0.5) continue;
        p.copy(s.home).project(camera);
        const d = Math.hypot((p.x + 1) / 2 * window.innerWidth - x, (1 - p.y) / 2 * window.innerHeight - y);
        const reach = Math.max(20, 0.2 * camera.projectionMatrix.elements[5] * window.innerHeight / 2 / camera.position.distanceTo(s.home));
        if (d < reach && d < near && !hidden(camera, s.home)) [best, near] = [s, d];
      }
      return best;
    },
    hover(s: Shell | null): void { hovered = s; },
    collect(s: Shell): void {
      s.state = 'rising';
      s.t = 0;
      s.wet = s.home.y < 0;
      hovered = null;
      sparkle(s.home, 8, 0.5);
      onCollect(++found);
      if (found === SHELL_COUNT) again = 11;
    },
    update(time: number, dt: number): void {
      if (again > 0 && (again -= dt) <= 0) scatter();
      shells.forEach((s, i) => {
        const { mesh } = s;
        s.t += dt;
        mesh.visible = s.state !== 'gone' && s.t > 0;
        let glint = 0;
        if (s.state === 'lying') {
          const grow = THREE.MathUtils.smoothstep(s.t, 0, 0.6);
          const goal = 0.2 * grow * (s === hovered ? 1.35 : 1);
          mesh.scale.setScalar(THREE.MathUtils.lerp(mesh.scale.x, goal, 1 - Math.exp(-dt * 10)));
          mesh.position.copy(s.home);
          mesh.rotation.set(0.12, s.yaw, 0.08);
          glint = Math.max(0, Math.sin(time * 1.1 + s.phase)) ** 14 * grow + (s === hovered ? 0.6 : 0);
        } else if (s.state === 'rising') {
          const t = s.t / 1.5, up = 1 - (1 - Math.min(t, 1)) ** 3;
          const top = Math.max(s.home.y, 0) + 0.85;
          mesh.position.set(s.home.x, THREE.MathUtils.lerp(s.home.y, top, up), s.home.z);
          mesh.rotation.set(0.12 + 0.5 * up, s.yaw + up * 9, 0.08);
          mesh.scale.setScalar(0.2 * (1 + 0.7 * up) * (1 - THREE.MathUtils.smoothstep(t, 0.75, 1)) + 1e-4);
          if (s.wet && mesh.position.y > -0.02) {
            s.wet = false;
            ripples.disturb(s.home.x, s.home.z, 0.24, 0.22);
          }
          if (t >= 1) {
            s.state = 'gone';
            sparkle(mesh.position, found === SHELL_COUNT ? 60 : 22, 0.9);
          }
        }
        p.copy(mesh.position).y += 0.09;
        twinkle.set(i, p, glint > 0.01 ? c.copy(GOLD).multiplyScalar(glint) : NONE, 0.5);
      });
      twinkle.refresh();

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt / 1.3;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.v.multiplyScalar(Math.exp(-dt * 2.2)).y -= dt * 0.12;
        s.p.addScaledVector(s.v, dt);
      }
      burst.points.visible = sparks.length > 0;
      for (let i = 0; i < burst.count; i++) {
        const s = sparks[i];
        if (s) burst.set(i, s.p, c.copy(s.color).multiplyScalar(s.life), 0.22 * s.life + 0.05);
        else burst.set(i, FAR, NONE, 0);
      }
      if (sparks.length) burst.refresh();
    },
  };
}

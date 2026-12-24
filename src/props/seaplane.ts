import * as THREE from 'three';
import type { Ripples } from '../world/ripples';
import { Floating } from './floating';
import { Kit, loft, place } from './kit';
import { matte } from './materials';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const BODY = 0xfffaf0, STRIPE = 0xf2705c, ACCENT = 0x3fb7b0, GLASS = 0x2f4550, METAL = 0xc9ccce;

/** 동체 단면: [앞뒤 위치, 반폭, 반높이, 중심 높이] */
const FUSELAGE = [
  [-0.66, 0.008, 0.024, 0.415], [-0.5, 0.026, 0.044, 0.4], [-0.3, 0.052, 0.074, 0.378], [-0.12, 0.08, 0.104, 0.36],
  [0.05, 0.094, 0.122, 0.352], [0.2, 0.096, 0.122, 0.348], [0.29, 0.09, 0.098, 0.33], [0.36, 0.082, 0.078, 0.318],
  [0.46, 0.074, 0.07, 0.314], [0.51, 0.052, 0.05, 0.314], [0.522, 0.012, 0.012, 0.314],
];

function buildBody(): THREE.Group {
  const kit = new Kit(81);
  const curve = new THREE.CatmullRomCurve3(FUSELAGE.map(([z, w, h]) => V(w, h, z)));
  const center = new THREE.CatmullRomCurve3(FUSELAGE.map(([z, , , y]) => V(0, y, z)));
  const rows = 110, sides = 56;
  const rings = Array.from({ length: rows + 1 }, (_, i) => {
    const p = curve.getPoint(i / rows), y = center.getPoint(i / rows).y;
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      return V(Math.sign(c) * Math.abs(c) ** 0.78 * p.x, y + Math.sign(s) * Math.abs(s) ** 0.78 * p.y, p.z);
    });
  });
  const paint = (p: THREE.Vector3): number => {
    const side = Math.abs(p.x) > 0.04;
    if (p.z > 0.235 && p.z < 0.325 && p.y > 0.388) return GLASS; // 앞유리
    if (side && p.y > 0.378 && p.y < 0.438) for (const [a, b] of [[-0.13, -0.045], [-0.02, 0.085], [0.11, 0.215]]) if (p.z > a && p.z < b) return GLASS;
    const line = 0.335 - 0.05 * THREE.MathUtils.smoothstep(p.z, 0.0, 0.5) + 0.07 * THREE.MathUtils.smoothstep(-p.z, 0.05, 0.6);
    if (Math.abs(p.y - line) < 0.02) return STRIPE;
    if (p.y > line + 0.02 && p.y < line + 0.032) return ACCENT;
    return p.z > 0.5 ? 0x5a5a5c : BODY;
  };
  kit.add(loft(rings), paint);

  // 날개: 에어포일 단면을 폭 방향으로 잇는다
  const wing = (span: number, chord: number, thick: number, y: number, z: number, rise: number, color: (p: THREE.Vector3) => number) => {
    const n = 40;
    kit.add(loft(Array.from({ length: n + 1 }, (_, i) => {
      const u = (i / n) * 2 - 1;
      const c = chord * Math.sqrt(Math.max(1 - Math.max(0, (Math.abs(u) - 0.86) / 0.14) ** 2, 0.002)) * (1 - 0.1 * Math.abs(u));
      return Array.from({ length: 22 }, (_, k) => {
        const a = (k / 22) * Math.PI * 2;
        const t = 0.5 + 0.5 * Math.cos(a); // 1 앞전 → 0 뒷전
        const h = thick * Math.sin(a) * (0.35 + 0.65 * t) * (Math.sin(a) > 0 ? 1.25 : 0.55) * (c / chord);
        return V(u * span / 2, y + rise * Math.abs(u) + h, z + (t - 0.5) * c);
      });
    })), color);
  };
  wing(1.62, 0.25, 0.02, 0.487, 0.1, 0.03, (p) => (Math.abs(p.x) > 0.68 ? STRIPE : BODY));
  wing(0.56, 0.14, 0.009, 0.43, -0.56, 0, (p) => (Math.abs(p.x) > 0.22 ? STRIPE : BODY));
  // 수직 꼬리날개
  const fin = [[-0.42, 0.43], [-0.55, 0.66], [-0.67, 0.67], [-0.68, 0.4]];
  const shape = new THREE.Shape(fin.map(([z, y]) => new THREE.Vector2(z, y)));
  kit.add(new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 4 }).translate(0, 0, -0.006).rotateY(-Math.PI / 2),
    (p) => (p.y > 0.585 ? STRIPE : p.y > 0.565 ? ACCENT : BODY));

  // 플로트
  for (const s of [-1, 1]) {
    const x = s * 0.21;
    kit.add(loft(Array.from({ length: 27 }, (_, i) => {
      const t = i / 26;
      const w = 0.052 * Math.min(1, Math.sin(Math.PI * (0.06 + 0.9 * t)) ** 0.45), keel = -0.045 + 0.075 * Math.max(0, (t - 0.72) / 0.28) ** 2 + 0.05 * Math.max(0, (0.35 - t) / 0.35) ** 1.4;
      return Array.from({ length: 18 }, (_, k) => {
        const a = (k / 18) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
        return V(x + Math.sign(c) * Math.abs(c) ** 0.7 * w, n > 0 ? 0.03 + 0.03 * n ** 0.6 : THREE.MathUtils.lerp(0.03, keel, -n), -0.5 + t * 1.08);
      });
    })), (p) => (p.y > 0.018 && p.y < 0.034 ? STRIPE : BODY));
    // 지지대
    for (const [z0, z1] of [[0.24, 0.2], [-0.12, -0.06]]) kit.rod([x, 0.055, z0], [s * 0.075, 0.262, z1], 0.009, 0.009, METAL);
    kit.rod([x, 0.055, 0.22], [s * 0.075, 0.262, -0.05], 0.006, 0.006, METAL);
    kit.rod([s * 0.085, 0.285, 0.1], [s * 0.46, 0.492, 0.12], 0.01, 0.01, BODY); // 날개 버팀대
  }
  for (const z of [0.22, -0.1]) kit.rod([-0.21, 0.055, z], [0.21, 0.055, z], 0.007, 0.007, METAL);
  for (const s of [-1, 1]) kit.rod([s * 0.05, 0.26, 0.42], [s * 0.07, 0.25, 0.36], 0.009, 0.009, 0x6b6460); // 배기관

  const group = new THREE.Group();
  group.add(kit.mesh(matte(THREE.DoubleSide, 0.32)));
  return group;
}

/** 프로펠러: 날개 세 장과, 빨리 돌 때 보이는 반투명 원판 */
function buildPropeller() {
  const kit = new Kit(82);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Matrix4().makeRotationZ((i * Math.PI * 2) / 3);
    kit.add(new THREE.BoxGeometry(0.024, 0.15, 0.006), 0x3a3a3c, m.clone().multiply(place([0, 0.08, 0], [0, 0.4, 0])));
    kit.add(new THREE.BoxGeometry(0.0245, 0.022, 0.0065), 0xffd34f, m.clone().multiply(place([0, 0.15, 0], [0, 0.4, 0])));
  }
  kit.add(new THREE.SphereGeometry(0.026, 16, 12), STRIPE, place([0, 0, 0.004], [0, 0, 0], [1, 1, 1.7]));
  const blades = kit.mesh(matte(THREE.DoubleSide, 0.4));
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(0.02, 0.158, 40),
    new THREE.MeshBasicMaterial({ color: 0xe9e6df, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  const group = new THREE.Group();
  group.add(blades, disc);
  group.position.set(0, 0.314, 0.535);
  return { group, blades, disc: disc.material as THREE.MeshBasicMaterial };
}

const CRUISE = 1.9;
const REST = 14; // 물 위에서 쉬는 시간(초)

/** 앞바다에 내려앉아 쉬다가 섬을 크게 한 바퀴 도는 수상비행기 */
export function createSeaplane(heightAt: (x: number, z: number) => number, ripples: Ripples) {
  const group = new THREE.Group();
  const propeller = buildPropeller();
  group.add(buildBody(), propeller.group);
  group.rotation.order = 'YXZ';

  const curve = new THREE.CatmullRomCurve3([
    [-3.7, 0, 3.15], [-1.2, 0, 3.2], [1.2, 0, 3.1], [3.4, 0.06, 2.9], [6.6, 1.1, 2.2], [9.6, 2.7, -0.8], [8.2, 4.1, -6.4],
    [1.0, 4.7, -9.0], [-7.2, 4.3, -7.4], [-11.0, 3.1, -1.8], [-9.4, 1.75, 2.2], [-6.2, 0.5, 3.0],
  ].map(([x, y, z]) => V(x, y, z)), true, 'centripetal');
  curve.arcLengthDivisions = 900;
  const length = curve.getLength();
  let stop = 0; // 물 위에서 멈추는 지점까지의 거리
  while (curve.getPointAt(stop / length).x < 0.9) stop += 0.02;

  let s = stop, speed = 0, rest = REST, spin = 0, wake = 0, pitch = 0, roll = 0, contact = 1;
  const floating = new Floating(heightAt, 1.0, 0.42);
  const p = V(0, 0, 0), q = V(0, 0, 0);
  const at = (d: number, out: THREE.Vector3) => {
    curve.getPointAt((((d % length) + length) % length) / length, out);
    out.y = Math.max(out.y, 0);
  };

  return {
    group,
    update(dt: number): void {
      const ahead = (((stop - s) % length) + length) % length;
      if (rest > 0) {
        rest -= dt;
        speed = 0;
      } else if (ahead < 4.4 && ahead > 0.001) {
        // 착수한 뒤 물의 저항으로 천천히 멈춘다
        speed = Math.min(speed, CRUISE * Math.sqrt(ahead / 4.4) + 0.03);
        if (ahead < 0.03) rest = REST;
      } else speed = Math.min(CRUISE, speed + 0.52 * dt);
      s += speed * dt;

      at(s, p);
      at(s + 0.25, q);
      const yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const climb = Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z));
      at(s + 0.9, q);
      const turn = Math.atan2(Math.sin(Math.atan2(q.x - p.x, q.z - p.z) - yaw), Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - yaw));
      const k = 1 - Math.exp(-dt * 2.5);
      const airborne = THREE.MathUtils.smoothstep(p.y, 0.02, 0.4);
      pitch += (-climb * 0.75 - 0.07 * (1 - airborne) * Math.min(speed, 1) - pitch) * k;
      roll += (-turn * 1.7 * airborne - roll) * k;
      contact += ((p.y < 0.06 ? 1 : 0) - contact) * (1 - Math.exp(-dt * 5));

      group.position.copy(p);
      group.rotation.set(pitch, yaw, roll);
      floating.apply(group, p.x, p.z, yaw, dt, contact);

      // 플로트가 남기는 물결
      wake -= dt;
      if (contact > 0.5 && speed > 0.12 && wake <= 0) {
        wake = 0.06;
        for (const side of [-1, 1]) {
          const cx = p.x + Math.cos(yaw) * 0.21 * side - Math.sin(yaw) * 0.25, cz = p.z - Math.sin(yaw) * 0.21 * side - Math.cos(yaw) * 0.25;
          ripples.disturb(cx, cz, 0.16, 0.018 + 0.02 * speed);
        }
      }
      const power = rest > 1.5 && rest < REST - 2 ? 0 : 1; // 쉬는 동안에는 엔진을 끈다
      spin += (power * 34 - spin) * (1 - Math.exp(-dt * 1.4));
      propeller.group.rotation.z += spin * dt;
      propeller.disc.opacity = 0.32 * THREE.MathUtils.smoothstep(spin, 10, 28);
      propeller.blades.visible = spin < 26;
    },
  };
}

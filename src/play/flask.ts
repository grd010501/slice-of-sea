import * as THREE from 'three';
import { shape } from '../food/cast';
import { batch } from '../food/stand';
import { seahorse } from '../food/soft';
import { BOTTLED, liquid, turned } from './bottles';
import { make, smooth } from './spices';

/** 술병의 빈 속 바닥과 다 찼을 때의 높이, 주둥이의 높이 */
const BASE = 0.06, FULL = 0.98, NECK = 1.32;
const AMBER = 0xe89c10;
const painted = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => { const n = g.attributes.position.count, c = new THREE.Color(color); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); return g; };

/** 해마주를 담는 유리병. 해마가 먼저 들어가고, 깔때기로 술을 채운 뒤 유리 마개를 닫는다 */
export function createFlask() {
  const group = new THREE.Group(), inside = new THREE.Group(), food = batch();
  group.visible = false;
  const outer = [[0.33, 0], [0.385, 0.018], [0.41, 0.07], [0.43, 0.3], [0.425, 0.55], [0.375, 0.77], [0.265, 0.95], [0.165, 1.07], [0.125, 1.16], [0.122, 1.26], [0.165, NECK]], wall = smooth([[0, 0.012], [0.28, 0.008], ...outer], 70), t = 0.022;
  const inner = wall.filter((p) => p.x > t * 1.5 && p.y > 0.02).map((p) => new THREE.Vector2(p.x - t, Math.max(BASE, p.y)));
  const glass = new THREE.Mesh(painted(turned([...wall, ...[...inner].reverse(), new THREE.Vector2(0, BASE)], 64), 0xf1f8f6), BOTTLED.tinted);
  const wine = new THREE.Mesh(painted(turned([new THREE.Vector2(0, BASE + 0.004), ...inner.map((p) => new THREE.Vector2(p.x - 0.003, p.y + 0.004)), new THREE.Vector2(0, NECK)], 48), AMBER), liquid(1.6, 0.58));
  const fill = new THREE.Float32BufferAttribute(new Array(wine.geometry.attributes.position.count).fill(0), 1);
  wine.geometry.setAttribute('aFill', fill);
  const steel = make({ roughness: 0.3, metalness: 0.55 }), funnel = new THREE.Mesh(painted(turned([[0.066, -0.16], [0.076, 0.01], [0.27, 0.19], [0.285, 0.195], [0.285, 0.185], [0.09, 0], [0.08, -0.16]].map(([x, y]) => new THREE.Vector2(x, y)), 48), 0xdfe6ea), steel);
  const plug = new THREE.Mesh(painted(turned(smooth([[0, -0.1], [0.085, -0.1], [0.096, 0], [0.15, 0.015], [0.15, 0.04], [0.075, 0.065], [0.085, 0.1], [0.15, 0.17], [0.155, 0.25], [0.09, 0.32], [0, 0.335]], 44), 48), 0xe6f2f4), make({ roughness: 0.04, transparent: true, opacity: 0.5, envMapIntensity: 1.8 }));
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 1, 12, 1, true).translate(0, -0.5, 0), new THREE.MeshPhysicalMaterial({ color: AMBER, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.85 }));
  wine.renderOrder = 5; glass.renderOrder = 6; plug.renderOrder = 7; thread.renderOrder = 4;
  funnel.castShadow = glass.castShadow = plug.castShadow = true;
  group.add(glass, wine, funnel, plug, thread, inside);
  let level = 0, want = 0, falling = 9, moving = 1, closing = -1, pouring = false, time = 0;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), SEATS = [[-0.17, 0.1, -0.12, 0], [0.19, -0.02, 0.1, Math.PI], [0.0, -0.2, 0.04, 0]];
  return {
    group,
    get on() { return group.visible; },
    /** 깔때기의 윗면 */
    mouth: NECK + 0.19,
    hide(): void { group.visible = false; level = want = 0; closing = -1; pouring = false; },
    /** 병을 놓고 해마를 하나씩 넣는다 */
    set(at: THREE.Vector3): void {
      if (!inside.children.length) for (let i = 0; i < SEATS.length; i++) inside.add(new THREE.Group().add(food.add(shape('seahorse', seahorse)))); // 모양은 처음 쓸 때 만든다
      group.visible = true; group.position.copy(at); from.copy(at); to.copy(at);
      falling = 0; moving = 1; level = want = 0; closing = -1;
    },
    /** 폴짝 옮겨 놓는다 */
    go(at: THREE.Vector3): void { from.copy(group.position); to.copy(at); moving = 0; },
    /** 채운 만큼 0~1. 줄어들지 않는다 */
    fill(k: number, on: boolean): void { want = Math.max(want, k); pouring = on; },
    close(): void { closing = 0; pouring = false; },
    update(dt: number): void {
      if (!group.visible) return;
      time += dt; falling += dt; moving = Math.min(1, moving + dt * 1.6);
      const m = moving * moving * (3 - 2 * moving);
      group.position.lerpVectors(from, to, m); group.position.y += 0.35 * Math.sin(moving * Math.PI);
      level += (want - level) * (1 - Math.exp(-dt * 6));
      const surface = BASE + (FULL - BASE) * level;
      wine.visible = level > 0.01;
      (fill.array as Float32Array).fill(surface); fill.needsUpdate = true;
      thread.visible = pouring;
      thread.position.y = NECK - 0.14; thread.scale.set(1 + 0.15 * Math.sin(time * 33), Math.max(0.01, NECK - 0.14 - surface), 1);
      inside.children.forEach((g, i) => { // 해마는 술에 잠기면 살짝 떠오른다
        const [x, z, tilt, face] = SEATS[i], k = THREE.MathUtils.clamp((falling - 0.35 - i * 0.22) / 0.42, 0, 1), float = level * (0.06 + 0.02 * Math.sin(time * 1.4 + i * 2));
        g.visible = k > 0;
        g.position.set(x * k, BASE + 0.29 + float + (1 - k * k) * 1.5, z * k);
        g.rotation.set(0, face + 0.12 * Math.sin(time * 0.9 + i) * level, tilt * k);
        g.children[0].rotation.x = Math.PI / 2; g.children[0].scale.setScalar(0.7);
      });
      if (closing >= 0) closing += dt;
      // 깔때기를 치우고 마개를 닫는다
      const off = THREE.MathUtils.clamp((closing - 0.15) / 0.35, 0, 1), shut = THREE.MathUtils.clamp((closing - 0.45) / 0.4, 0, 1);
      funnel.visible = falling > 1.3 && off < 1;
      funnel.position.set(0, NECK + off * off * 1.1, 0); funnel.scale.setScalar(1 - 0.6 * off);
      plug.visible = shut > 0;
      plug.position.y = NECK + (1 - shut * shut) * 0.8 - 0.012 * Math.sin(Math.min(1, shut) * Math.PI);
    },
  };
}

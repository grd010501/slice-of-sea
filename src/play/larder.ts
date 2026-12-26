import * as THREE from 'three';
import { detail, jar } from './pantry';
import type { Place, PlaceId, Room } from './room';

const { clamp, lerp } = THREE.MathUtils;
const smooth = (k: number) => { const t = clamp(k, 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** home 제자리, fly 날아가는 중, row 조리대 위, slide 조리대에서 자리를 옮기는 중, pour 넣는 중, gone 다 넣었다, back 돌아가는 중 */
type Mode = 'home' | 'fly' | 'slide' | 'row' | 'pour' | 'gone' | 'back';
type Manner = 'bottle' | 'shaker' | 'jar' | 'veg' | 'leaf' | 'show' | 'tool' | 'bowl';
export interface Goods {
  name: string; body: THREE.Object3D; place: Place; home: THREE.Vector3; turn: number; tilt: number; manner: Manner; tall: number; lip: number; mouth: number;
  box: THREE.Box3; mode: Mode; lift: number; speed: number; time: number; t: number; near: boolean; from: THREE.Vector3; to: THREE.Vector3; size: number; landed: (() => void) | null;
}
/** 양념이 아니라 도구를 넣어 둔 곳인지 */
export const isRack = (id: PlaceId): boolean => id === 'low' || id === 'side';
export type Target = { item: Goods } | { place: Place };
const MANNER: [RegExp, Manner][] = [
  [/간장|식초|식용유|올리브유|참기름|맛술|와인|콩물|우유|생크림|마요네즈/, 'bottle'], [/고춧가루|카레가루|강황|빵가루|참깨|쌀|고추장|된장|고추냉이|김치/, 'bowl'], [/소금|후추/, 'shaker'], [/허브|채소|대파/, 'leaf'],
  [/빵$|국수|또띠아|김$|버터|치즈|두부|달걀/, 'show'], [/마늘|양파|생강|고추$|무$|감자|토마토|레몬|버섯/, 'veg'],
];

/** 가리킨 물건을 두르는 빛 테두리. 모양을 스텐실에 찍고 그 바깥만 칠한다 */
function createAura(scene: THREE.Scene) {
  const grow = { value: 0 }, size = { value: new THREE.Vector2(1, 1) }, tint = { value: new THREE.Color(0xffd98a) };
  const vertex = (out: boolean) => `${out ? 'uniform float uGrow; uniform vec2 uSize;' : 'varying vec3 vN, vE;'}
    void main() { vec4 e = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * e;
      ${out ? 'vec2 d = (projectionMatrix * vec4(n, 0.0)).xy; gl_Position.xy += normalize(d + 1e-6) * uGrow * 2.0 / uSize * gl_Position.w;' : 'vN = n; vE = -e.xyz;'} }`;
  const mask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp });
  const rim = new THREE.ShaderMaterial({ uniforms: { uGrow: grow, uSize: size, uTint: tint }, vertexShader: vertex(true), fragmentShader: 'uniform vec3 uTint; void main() { gl_FragColor = vec4(uTint, 1.0); }', transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
  const sheen = new THREE.ShaderMaterial({
    uniforms: { uTint: tint, uPower: { value: 0 } }, vertexShader: vertex(false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    fragmentShader: 'uniform vec3 uTint; uniform float uPower; varying vec3 vN, vE; void main() { float k = pow(1.0 - abs(dot(normalize(vN), normalize(vE))), 2.0); gl_FragColor = vec4(uTint * uPower * (0.05 + 0.5 * k), 1.0); }',
  });
  const pool: THREE.Mesh[] = [];
  return {
    size: size.value,
    show(roots: THREE.Object3D[], power: number, scale: number): void {
      let n = 0;
      if (power > 0.02) for (const root of roots) root.traverseVisible((o) => {
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
        for (const [i, m] of [sheen, mask, rim].entries()) {
          if (!i && o.material.transparent) continue; // 유리와 액체는 겹겹이라 빛을 더하면 하얗게 탄다
          const mesh = pool[n] ?? (pool[n] = new THREE.Mesh());
          if (!mesh.parent) { mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; scene.add(mesh); }
          o.updateWorldMatrix(true, false);
          mesh.geometry = o.geometry; mesh.material = m; mesh.matrixWorld.copy(o.matrixWorld); mesh.renderOrder = 40 + i; mesh.visible = true; n++;
        }
      });
      for (let i = n; i < pool.length; i++) pool[i].visible = false;
      grow.value = 3.2 * power * scale;
      sheen.uniforms.uPower.value = power;
    },
  };
}

/** 찬장, 냉장고, 트레이, 아랫장에 든 물건들. 가리키고, 집어 오고, 돌려놓는다 */
export function createLarder(scene: THREE.Scene, room: Room) {
  const goods = new Map<string, Goods>(), aura = createAura(scene), ray = new THREE.Raycaster(), hit = V();
  let has = (_name: string) => true;
  let hot: Target | null = null, glow = 0, time = 0, shown: THREE.Object3D[] = [], shake: Goods | null = null, shaking = 0;
  const put = (name: string, body: THREE.Object3D, place: Place, home: THREE.Vector3, manner: Manner, turn = 0, tilt = 0): Goods => {
    const holder = new THREE.Group();
    holder.add(body);
    scene.add(holder);
    const g: Goods = { name, body: holder, place, home, turn, tilt, manner, tall: 1, lip: body.userData.lip ?? 0, mouth: body.userData.mouth ?? 1, box: new THREE.Box3(), mode: 'home', lift: 0, speed: 0, time: 0, t: 0, near: true, from: V(), to: V(), size: 1, landed: null };
    pose(g);
    holder.updateMatrixWorld(true);
    g.box.setFromObject(holder).expandByScalar(0.05);
    g.tall = body.userData.tall ?? g.box.max.y - g.box.min.y;
    goods.set(name, g);
    return g;
  };
  /** 제자리에서의 자세. 가리키면 물건마다 다르게 움직인다 */
  const pose = (g: Goods) => {
    const { body, home, lift: k, time: t, manner } = g, calm = Math.exp(-t * 2.2);
    let [x, y, z, rx, ry, rz, s] = [0, 0.2, 0.32, 0, 0, 0, 1 + 0.1 * k];
    if (manner === 'bottle') { rz = 0.13 * Math.sin(t * 7) * calm + 0.035 * Math.sin(t * 2.2); y = 0.22; } // 병: 찰랑이며 기우뚱
    else if (manner === 'shaker') { rz = 0.16 * Math.sin(t * 26) * Math.exp(-t * 4) + 0.04 * Math.sin(t * 2); y = 0.24 + 0.07 * Math.abs(Math.sin(t * 13)) * Math.exp(-t * 4); } // 통: 짤랑짤랑 흔든다
    else if (manner === 'jar') ry = 0.42 * Math.sin(t * 1.9); // 유리병: 좌우로 돌려 보인다
    else if (manner === 'veg') { ry = t * 1.5; y = 0.24 + 0.04 * Math.sin(t * 3.2); } // 채소와 과일: 천천히 돈다
    else if (manner === 'leaf') { rz = 0.07 * Math.sin(t * 3.1); rx = 0.1 + 0.06 * Math.sin(t * 2.3 + 1); ry = 0.25 * Math.sin(t * 1.3); s = 1 + 0.1 * k + 0.015 * Math.sin(t * 5); } // 잎: 바람에 살랑인다
    else if (manner === 'bowl') { rx = 0.26 + 0.03 * Math.sin(t * 2.4); y = 0.26; ry = 0.5 * Math.sin(t * 1.5); rz = 0.05 * Math.sin(t * 2.1 + 1); } // 그릇: 담긴 것이 보이게 앞으로 기울인다
    else if (manner === 'show') { rx = 0.34; y = 0.3 + 0.03 * Math.sin(t * 2.6); ry = 0.12 * Math.sin(t * 1.7); } // 납작한 것: 윗면이 보이게 든다
    else { z = 0.5; y = 0.08; rx = -g.tilt * 0.25; rz = 0.05 * Math.sin(t * 9) * calm; ry = 0.1 * Math.sin(t * 1.8); s = 1 + 0.06 * k; } // 도구: 앞으로 쓱 나온다
    if (shake === g) x = 0.09 * Math.sin(shaking * 42) * shaking;
    body.position.set(home.x + x, home.y + y * k, home.z + z * k);
    body.rotation.set(g.tilt + rx * k, g.turn + ry * k, rz * k);
    body.scale.setScalar(s);
  };
  // 가루병이 아닌 것은 뚜껑 덮인 유리병으로 본다
  for (const place of Object.values(room.places)) for (const [name, at] of Object.entries(place.slots)) {
    if (isRack(place.id)) continue;
    const manner = MANNER.find(([re]) => re.test(name))?.[1] ?? 'jar';
    put(name, jar(name), place, at, manner, manner === 'jar' || manner === 'bottle' ? 0.06 * Math.sin(at.x * 5 + at.y) : 0);
  }

  return {
    goods, aura,
    get hot() { return hot; },
    /** 가지고 있는 것만 찬장에 보인다 */
    set has(f: (name: string) => boolean) { has = f; },
    /** 아랫장에 도구를 넣어 둔다 */
    stock(place: 'low' | 'side', slot: string, name: string, body: THREE.Object3D, tilt: number, turn = 0): void { put(name, body, room.places[place], room.places[place].slots[slot], 'tool', turn, tilt); },
    /** 모두 제자리로 돌려놓는다 */
    reset(): void { hot = null; glow = 0; shake = null; for (const g of goods.values()) { g.body.getObjectByName('beside')?.scale.setScalar(1); const lid = g.body.getObjectByName('lid'); if (lid) lid.visible = true; g.mode = 'home'; g.lift = g.speed = g.time = 0; g.landed = null; } },
    /** 화면의 점이 가리키는 것. open이면 그 안의 물건만, 아니면 열 수 있는 곳을 찾는다 */
    find(point: THREE.Vector2, camera: THREE.Camera, open: PlaceId | null): Target | null {
      ray.setFromCamera(point, camera);
      let best: Target | null = null, near = Infinity;
      if (open) {
        for (const g of goods.values()) if (g.place.id === open && (isRack(open) || has(g.name)) && g.mode === 'home' && ray.ray.intersectBox(g.box, hit)) { const d = hit.distanceTo(ray.ray.origin); if (d < near) { near = d; best = { item: g }; } }
        return best;
      }
      for (const place of Object.values(room.places)) if (ray.ray.intersectBox(place.hit, hit)) { const d = hit.distanceTo(ray.ray.origin); if (d < near) { near = d; best = { place }; } }
      return best;
    },
    /** 가리킨 것을 바꾼다. 새로 가리켰으면 true */
    point(target: Target | null): boolean {
      const a = hot && ('item' in hot ? hot.item : hot.place), b = target && ('item' in target ? target.item : target.place);
      if (a === b) return false;
      if (hot && 'place' in hot) hot.place.ajar = 0;
      hot = target;
      glow = 0;
      if (target && 'item' in target) target.item.time = 0;
      if (target && 'place' in target) target.place.ajar = 1;
      return !!target;
    },
    /** 쓰지 않는 것을 골랐을 때 고개를 젓는다 */
    refuse(name: string): void { shake = goods.get(name) ?? null; shaking = 1; },
    /** 집어서 조리대로 가져온다 */
    take(name: string, to: THREE.Vector3, wide = 9, landed: (() => void) | null = null): void {
      const g = goods.get(name)!;
      if (hot && 'item' in hot && hot.item === g) hot = null;
      Object.assign(g, { mode: 'fly', t: 0, landed, size: Math.min(1, wide / (g.box.max.x - g.box.min.x)) });
      g.from.copy(g.body.position);
      g.to.copy(to);
    },
    /** 조리대에 꺼내 둔 것을 다른 자리로 옮긴다 */
    slide(name: string, to: THREE.Vector3, wide: number): void {
      const g = goods.get(name);
      if (!g || g.mode === 'home' || g.mode === 'gone') return;
      Object.assign(g, { mode: 'slide', t: 0, size: Math.min(1, wide / (g.box.max.x - g.box.min.x)) });
      g.from.copy(g.body.position);
      g.to.copy(to);
    },
    /** 다 쓴 것을 제자리로 보낸다. keep은 아직 쓸 것 */
    putAway(keep: ReadonlySet<string> = new Set()): void { let i = 0; for (const g of goods.values()) if (g.mode === 'row' || g.mode === 'gone') { if (isRack(g.place.id) || keep.has(g.name)) continue; if (g.mode === 'gone') { g.mode = 'home'; g.lift = 0; continue; } g.mode = 'back'; g.t = -0.06 * i++; g.from.copy(g.body.position); } },
    update(dt: number, zoom: number, open: Place['id'] | null): void {
      time += dt;
      shaking = Math.max(0, shaking - dt * 2.4);
      const item = hot && 'item' in hot ? hot.item : null, spot = hot && 'place' in hot ? hot.place : null;
      let i = 0;
      for (const g of goods.values()) {
        g.body.visible = g.mode === 'home' ? g.place.inside.visible && (isRack(g.place.id) || has(g.name)) : g.mode !== 'gone';
        const near = g.mode !== 'home' || g.place.id === open;
        if (near !== g.near) detail(g.body, (g.near = near));
        if (g.mode === 'home') {
          const want = g === item ? 1 : 0;
          g.time += dt;
          g.speed += ((want - g.lift) * 190 - g.speed * (want ? 17 : 24)) * Math.min(dt, 0.03);
          g.lift = Math.max(-0.05, g.lift + g.speed * Math.min(dt, 0.03));
          pose(g);
          if (spot === g.place && spot.id === 'tray') g.body.position.y += 0.1 * Math.max(0, Math.sin(time * 5 - i * 0.42)); // 트레이: 병들이 물결처럼 들썩인다
        } else if (g.mode === 'slide') {
          g.t = Math.min(1, g.t + dt * 2);
          const k = smooth(g.t);
          g.body.position.lerpVectors(g.from, g.to, k).y += 0.5 * Math.sin(k * Math.PI);
          g.body.rotation.set(0, 0, -0.1 * Math.sin(k * Math.PI));
          g.body.scale.setScalar(lerp(g.body.scale.x, g.size, k));
          if (g.t >= 1) g.mode = 'row';
        } else if (g.mode === 'fly' || g.mode === 'back') {
          const back = g.mode === 'back', to = back ? g.home : g.to;
          g.t += dt * (back ? 2.6 : 1.55);
          const k = smooth(g.t), low = 1 - k;
          // 앞으로 나왔다가 휘어 들어간다
          hit.copy(g.from).lerp(to, 0.35); hit.z = Math.max(g.from.z, to.z) + 2.1; hit.y = Math.max(hit.y, to.y + 1.1);
          g.body.position.copy(g.from).multiplyScalar(low * low).addScaledVector(hit, 2 * low * k).addScaledVector(to, k * k);
          const turn = Math.sin(k * Math.PI);
          g.body.rotation.set(lerp(back ? 0 : g.tilt, back ? g.tilt : 0, k) + 0.25 * turn, g.turn * low + (back ? 0 : turn * 0.7), -0.18 * turn);
          g.body.scale.setScalar(lerp(back ? g.size : 1.1, back ? 1 : g.size, k));
          if (g.t >= 1) { g.mode = back ? 'home' : 'row'; g.lift = g.speed = 0; g.landed?.(); g.landed = null; }
        }
        i++;
      }
      glow += ((hot ? 1 : 0) - glow) * (1 - Math.exp(-dt * 16));
      if (hot) shown = item ? [item.body] : spot!.skins;
      aura.show(shown, glow * (0.86 + 0.14 * Math.sin(time * 5)), zoom);
    },
  };
}
export type Larder = ReturnType<typeof createLarder>;

import * as THREE from 'three';
import { fbm } from '../world/noise';
import { Kit, loft, place } from './kit';
import { matte, woodMaterial } from './materials';
import { patch } from './patch';

/** 받은 그림의 1px. 배의 길이(뱃머리 기둥에서 키까지)가 약 2.05가 된다 */
const Q = 0.0022;
const FLOAT = 78; // 용골에서 물에 잠기는 높이(px)
const { lerp, clamp } = THREE.MathUtils;
type P = [number, number, number];
/** 그림의 자리: x는 왼쪽 옆모습의 가로(뱃머리 962, 고물 1820), h는 용골에서의 높이, d는 좌현(+)까지의 거리 */
const at = (x: number, h: number, d: number): P => [d * Q, (h - FLOAT) * Q, (1380 - x) * Q];
const V = (p: P) => new THREE.Vector3(...p);

const TEAL = 0x4f8d8a, CORAL = 0xb5594d, OAK = 0x8b6246, DARK = 0x64432f, LIGHT = 0xb08660, ROPE = 0xb7a080, SAIL = 0xd8c9ad, FLAG = 0x438380;
const STERN = 1820, BOW = 962, LONG = STERN - BOW;
const xOf = (t: number) => STERN - t * LONG;
/** t는 고물 0 → 뱃머리 1. 뭉툭하게 둥근 뱃머리와 조금 좁아지는 고물 */
const wide = (t: number) => 185 * (t < 0.45 ? lerp(0.86, 1, Math.sin((t / 0.45) * (Math.PI / 2))) : Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2.5) ** 0.6);
const rim = (t: number) => 210 + (t < 0.45 ? 16 * ((0.45 - t) / 0.45) ** 2 : 30 * ((t - 0.45) / 0.55) ** 2);
/** 배 밑이 뱃머리와 고물에서 들리는 높이 */
const keel = (t: number) => (t > 0.72 ? 195 * ((t - 0.72) / 0.28) ** 3.8 : t < 0.25 ? 36 * ((0.25 - t) / 0.25) ** 2 : 0);
/** 단면: r은 바닥 0 → 뱃전 1. out은 바깥으로 나온 두께 */
const hull = (t: number, r: number, side: number, out = 0): THREE.Vector3 => {
  const w = Math.max(0, wide(t) * (1 - (1 - r) ** 2) ** 0.6 + out);
  return V(at(xOf(t) - (1 - r) * 55 * (1 - t) ** 6, lerp(keel(t), rim(t), r), side * w));
};
/** 뱃머리로 갈수록 촘촘한 자리 */
const STATIONS = Array.from({ length: 45 }, (_, i) => { const s = i / 44; return 1 - (1 - s) ** 1.7; });

/** 짙고 옅은 얼룩이 있는 나무 */
const stain = (base: number, deep = 0.3) => {
  const c = new THREE.Color(), d = new THREE.Color(DARK);
  return (p: THREE.Vector3) => c.set(base).lerp(d, clamp((fbm(p.z * 5 + p.x * 9 + 7, p.y * 16 + p.x * 3 + 3) - 0.42) * 2.4, 0, 1) * deep * 1.6);
};

/** 칠이 군데군데 벗겨진 나무 */
const painted = () => patch(woodMaterial(), 'chips', (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
    float chip = smoothstep(0.7, 0.8, gNoise(vec2(vGrain.x * 7.0, vGrain.y * 46.0)) * 0.6 + gNoise(vec2(vGrain.x * 24.0 + 9.0, vGrain.y * 90.0)) * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.6, 0.44), chip * 0.5);`);
});

/** 부챗살 조개껍데기. 이음매가 원점, 부채가 +y로 펼쳐지고 볼록한 쪽이 +z */
export function scallop(r: number, tint = 0xe8b9a0): { geo: THREE.BufferGeometry; paint: (p: THREE.Vector3) => THREE.Color } {
  const n = 36, rows = 7, ribs = 9, a0 = 1.18;
  const rings = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => {
    const v = j / rows, a = lerp(-a0, a0, i / n), rib = Math.cos((i / n) * ribs * Math.PI * 2), edge = r * v * (1 + 0.018 * rib * v) * (1 - 0.13 * (a / a0) ** 2);
    return new THREE.Vector3(Math.sin(a) * edge, Math.cos(a) * edge, r * (0.36 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62) * (1 - 0.4 * (a / a0) ** 2) - 0.12 * v * v) + r * 0.03 * rib * v);
  }));
  const c = new THREE.Color(), pale = new THREE.Color(0xf7ecdd), deep = new THREE.Color(tint);
  return { geo: loft(rings, false), paint: (p) => c.copy(pale).lerp(deep, clamp(0.25 + 0.5 * Math.sin((Math.hypot(p.x, p.y) / r) * 15) ** 2 - 0.25 * (p.z / r), 0, 0.7)) };
}

/** 나무로 깎아 칠한 물고기 장식. 머리가 -x */
function charmFish(kit: Kit, m: THREE.Matrix4): void {
  const s = Q, c = new THREE.Color(), cream = new THREE.Color(0xd3c6a4), blue = new THREE.Color(0x5b8c8e);
  const tint = (p: THREE.Vector3) => c.copy(cream).lerp(blue, clamp(0.3 + p.y / (62 * s) + p.x / (260 * s), 0, 0.8));
  const flat = (points: [number, number][], depth: number, z: number, color: Parameters<Kit['add']>[1]) => {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0] * s, points[0][1] * s);
    shape.splineThru(points.slice(1).concat([points[0]]).map(([x, y]) => new THREE.Vector2(x * s, y * s)));
    kit.add(new THREE.ExtrudeGeometry(shape, { depth: depth * s, bevelEnabled: true, bevelSize: 2 * s, bevelThickness: 2.5 * s, bevelSegments: 2, curveSegments: 40 }), color, m.clone().multiply(place([0, 0, z * s])));
  };
  flat([[-78, -4], [-62, 14], [-34, 27], [0, 28], [30, 14], [46, 3], [30, -14], [0, -28], [-34, -28], [-62, -18]], 10, -5, tint); // 몸
  flat([[44, 2], [60, 18], [78, 30], [71, 3], [77, -28], [60, -14]], 7, -3, 0x688f8b); // 꼬리
  flat([[-34, 26], [-20, 40], [4, 42], [30, 27], [22, 12], [-10, 22]], 6, -3, 0x688f8b); // 등지느러미
  flat([[-20, -26], [-4, -40], [14, -36], [10, -24]], 6, -3, 0x76958a);
  flat([[-24, 0], [-2, 7], [8, -4], [-6, -14]], 4, 7, 0xb9b896); // 가슴지느러미
  for (const z of [1, -1]) {
    kit.add(new THREE.SphereGeometry(8.5 * s, 14, 10), 0xf6efdc, m.clone().multiply(place([-55 * s, 7 * s, z * 6.5 * s], [0, 0, 0], [1, 1, 0.4])));
    kit.add(new THREE.SphereGeometry(5 * s, 12, 8), 0x2d3436, m.clone().multiply(place([-55 * s, 7 * s, z * 9 * s], [0, 0, 0], [1, 1, 0.5])));
    kit.add(new THREE.TorusGeometry(26 * s, 1.1 * s, 5, 16, 1.5), 0x8c8a70, m.clone().multiply(place([-62 * s, 0, z * 7.4 * s], [0, 0, -0.75])));
  }
}

/** 짜 넣은 바구니 */
function basket(kit: Kit, x: number, h: number, d: number, r: number, high: number): void {
  const n = 48, rows = 7;
  for (let k = 0; k < rows; k++) {
    const v = k / (rows - 1), R = r * lerp(0.72, 1, Math.sin(v * Math.PI * 0.5)), rope = high / rows / 1.7;
    const g = new THREE.TorusGeometry(R * Q, rope * Q, 6, n), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { // 씨줄과 날줄이 번갈아 도드라진다
      const a = Math.atan2(pos.getY(i), pos.getX(i)), w = 1 + (0.035 * Math.sin(a * 16 + k * Math.PI));
      pos.setXY(i, pos.getX(i) * w, pos.getY(i) * w);
    }
    g.computeVertexNormals();
    kit.add(g, k === rows - 1 ? 0xa88258 : k % 2 ? 0x9d784f : 0x906c46, place(at(x, h + rope + v * (high - rope), d), [Math.PI / 2, 0, 0]));
  }
  kit.add(new THREE.CylinderGeometry(r * 0.9 * Q, r * 0.7 * Q, high * 0.6 * Q, 24), 0x7c5530, place(at(x, h + high * 0.35, d)));
}

/** 재질마다 나누어 담는 묶음과, 나타날 때 쓰는 자리 */
export interface Arrival { uShow: { value: number }; uFrom: { value: THREE.Vector2 }; uAxis: { value: THREE.Vector2 } }

const FADE = 'smoothstep(0.0, 1.0, uShow * 2.2 - 1.2 * clamp(dot(vSea.xz - uFrom, uAxis), 0.0, 1.0))';

/** 깊이만 먼저 그려 겹친 면이 비치지 않게 한다. 물속을 따로 그리는 화면(uPush 1)에서는 덜 나타난 곳을 그만큼 멀리 밀어, 물이 아직 없는 배를 바닥으로 알지 않게 한다 */
const depthOnly = (show: Arrival, side: THREE.Side) => new THREE.ShaderMaterial({
  uniforms: { ...show, uPush: { value: 0 } }, side, transparent: true, colorWrite: false,
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    varying vec3 vSea;
    varying float vAway;
    void main() {
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 at = modelMatrix * vec4(transformed, 1.0);
      vSea = at.xyz;
      at = viewMatrix * at;
      vAway = -at.z;
      gl_Position = projectionMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    uniform mat4 projectionMatrix;
    uniform float uShow, uPush;
    uniform vec2 uFrom, uAxis;
    varying vec3 vSea;
    varying float vAway;
    void main() {
      float far = vAway + uPush * (1.0 - ${FADE}) * 3.0 + 0.004;
      gl_FragDepth = clamp((projectionMatrix[3][2] / far - projectionMatrix[2][2]) * 0.5 + 0.5, 0.0, 1.0);
      gl_FragColor = vec4(1.0);
    }`,
});

/** 뱃머리부터 고물 쪽으로 서서히 짙어지며 나타나게 한다 */
export function arriving(mesh: THREE.Mesh, show: Arrival): THREE.Mesh {
  const material = patch(mesh.material as THREE.MeshStandardMaterial, 'arrive', (shader) => {
    Object.assign(shader.uniforms, show);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uShow;\nuniform vec2 uFrom, uAxis;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        diffuseColor.a = ${FADE};
        #include <opaque_fragment>`);
  });
  material.transparent = true;
  const shade = depthOnly(show, material.side), depth = mesh instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, shade) : new THREE.Mesh(mesh.geometry, shade);
  if (depth instanceof THREE.SkinnedMesh && mesh instanceof THREE.SkinnedMesh) { depth.bind(mesh.skeleton, mesh.bindMatrix); depth.frustumCulled = false; }
  depth.name = 'depth';
  depth.onBeforeRender = (renderer) => { shade.uniforms.uPush.value = +!!renderer.getRenderTarget()?.depthTexture; shade.uniformsNeedUpdate = true; };
  depth.renderOrder = -1;
  mesh.add(depth);
  return mesh;
}

/** 상인의 배(받은 그림대로): 청록 뱃전과 산호빛 띠, 천막, 작은 돛, 조개와 나무 물고기 장식, 해산물 바구니 */
export function createTradeBoat(show: Arrival): THREE.Group {
  const wood = new Kit(71), paint = new Kit(72), soft = new Kit(73);
  const rope = (points: P[], r = 3.4) => soft.tube(points, r * Q, ROPE, 6);
  /** 늘어진 줄 */
  const line = (a: P, b: P, sag: number, r?: number) => rope(Array.from({ length: 7 }, (_, i): P => { const s = i / 6; return [lerp(a[0], b[0], s), lerp(a[1], b[1], s) - sag * Q * 4 * s * (1 - s), lerp(a[2], b[2], s)]; }), r);
  /** 기둥에 감은 줄 */
  const wrap = (p: P, r: number, turns = 3) => { for (let i = 0; i < turns; i++) soft.add(new THREE.TorusGeometry((r + 1.6) * Q, 3 * Q, 6, 16), ROPE, place([p[0], p[1] + (i - (turns - 1) / 2) * 5 * Q, p[2]], [Math.PI / 2 + 0.07 * (i % 2 ? 1 : -1), 0, 0]), 0.06); };
  const pole = (a: P, b: P, r: number, color = OAK) => {
    wood.rod(a, b, r * Q, r * 0.94 * Q, color, 0.08, 14);
    const top = V(b), dir = top.clone().sub(V(a)).normalize(), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).setPosition(top);
    wood.add(new THREE.SphereGeometry(r * 0.94 * Q, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2), LIGHT, m.scale(new THREE.Vector3(1, 0.35, 1)));
  };

  // ── 선체: 널을 한 줄씩 붙인다. 가장자리를 살짝 접어 이음매가 보인다
  const strake = (kit: Kit, lo: number, hi: number, color: Parameters<Kit['add']>[1], jitter: number) => {
    const e = 0.012;
    for (const side of [1, -1]) {
      const rows: [number, number][] = [[hi, -2.4], [hi - e, 0], [lerp(hi, lo, 0.35), 0.5], [lerp(hi, lo, 0.7), 0.5], [lo + e, 0], [lo, -2.4]];
      const rings = STATIONS.map((t) => rows.map(([r, out]) => hull(t, r, side, out)));
      kit.add(loft(side > 0 ? rings : rings.map((o) => [...o].reverse()), false), color, undefined, jitter);
    }
  };
  strake(paint, 0.62, 0.9, CORAL, 0.02);
  const cuts = [0.62, 0.485, 0.35, 0.215, 0.1, 0];
  for (let i = 0; i < 5; i++) strake(wood, cuts[i + 1], cuts[i], stain([0x92684c, 0x875e44, 0x7e563e, 0x704a36, 0x613f2f][i], 0.34), 0.05);

  // 고물 판: 세로 널, 산호빛 모서리, 둥글게 휜 테
  const back = (d: number, r: number, out = 0): THREE.Vector3 => { const p = hull(0, r, 1); return new THREE.Vector3(d * Q, p.y, p.z - out * Q); };
  const half = (r: number) => hull(0, r, 1).x / Q;
  for (let i = 0; i < 12; i++) {
    const a = lerp(-1, 1, i / 12) + 0.006, b = lerp(-1, 1, (i + 1) / 12) - 0.006;
    wood.add(loft(Array.from({ length: 11 }, (_, k) => { const r = 0.02 + (k / 10) * 0.86; return [back(half(r) * b, r), back(half(r) * a, r)]; }), false), stain(0x7b5034, 0.3), undefined, 0.09);
  }
  paint.add(loft([0.86, 0.79].map((r) => [back(half(r), r, 2.5), back(-half(r), r, 2.5)]), false), CORAL);
  for (const s of [-1, 1]) paint.add(loft([0.86, 0.75, 0.62].map((r) => { const o = half(r); return [back(s > 0 ? o + 1 : -o + 34, r, 3), back(s > 0 ? o - 34 : -o - 1, r, 3)]; }), false), CORAL);
  wood.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => { const a = lerp(-1, 1, i / 16), r = lerp(0.2, 0.8, Math.abs(a) ** 2.2); return back(Math.sign(a) * half(r) * 0.8 * Math.min(1, Math.abs(a) * 1.5) ** 0.8, r, 3); })), 48, 7 * Q, 8), 0x966f4e);

  // ── 뱃전을 두른 청록 테: 뱃머리에서 고물까지 한 바퀴
  const edge: { p: THREE.Vector3; n: THREE.Vector2 }[] = [];
  {
    const outline: THREE.Vector3[] = [];
    for (const t of [...STATIONS].reverse()) if (t > 0.03) outline.push(V(at(xOf(t), rim(t), wide(t))));
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2), w = wide(0); outline.push(V(at(STERN - 26 + 26 * Math.sin(a), rim(0), w - 26 + 26 * Math.cos(a)))); }
    for (let i = 1; i < 6; i++) outline.push(V(at(STERN, rim(0), lerp(wide(0) - 26, 0, i / 6))));
    const all = [...outline, V(at(STERN, rim(0), 0)), ...[...outline].reverse().map((p) => p.clone().setX(-p.x))];
    all.forEach((p, i) => { const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 1)], n = new THREE.Vector2(-(b.z - a.z), b.x - a.x).normalize(); edge.push({ p, n }); });
  }
  const SECTION: [number, number][] = [[-17, -4], [-19, 6], [-16, 12], [-8, 14], [6, 14], [14, 11], [17, 4], [17, -14], [14, -22], [6, -24], [-10, -24], [-17, -18]]; // 바깥으로, 위로
  /** 뱃전의 단면. more만큼 두껍게 */
  const ring = ({ p, n }: (typeof edge)[number], more = 0) => SECTION.map(([u, v]) => { const k = 0.95 + more / 18; return new THREE.Vector3(p.x + n.x * u * k * Q, p.y + v * k * Q, p.z + n.y * u * k * Q); });
  paint.add(loft([...edge.map((e) => ring(e)), ring(edge[0])]), TEAL);

  // ── 안쪽: 벽, 갈비뼈, 바닥, 앞뒤 단
  const FLOOR = 118, inner = (t: number, h: number) => { const r = clamp((h - keel(t)) / (rim(t) - keel(t)), 0, 1); return Math.max(0, wide(t) * (1 - (1 - r) ** 2) ** 0.6 - 12); };
  const rake = (t: number, h: number) => (1 - clamp((h - keel(t)) / (rim(t) - keel(t)), 0, 1)) * 55 * (1 - t) ** 6;
  for (const side of [1, -1]) for (let k = 0; k < 3; k++) {
    const lo = lerp(FLOOR - 4, 212, k / 3) + 1.5, hi = lerp(FLOOR - 4, 212, (k + 1) / 3);
    wood.add(loft(STATIONS.filter((t) => t < 0.985).map((t) => [hi, lo].map((h) => V(at(xOf(t) - (t < 0.05 ? 16 + rake(t, h) : 0), h, side * inner(t, h))))), false), stain(0x9a683f, 0.3), undefined, 0.05);
  }
  wood.add(loft([[1, 200], [-1, 200]].map(([s]) => [200, FLOOR].map((h) => V(at(STERN - 16 - rake(0, h), h, s * inner(0.01, h))))), false), 0x8d5e3a);
  for (let x = 1250; x < 1800; x += 62) for (const side of [1, -1]) {
    const t = (STERN - x) / LONG;
    wood.beam(at(x, FLOOR, side * (inner(t, FLOOR) - 3)), at(x, rim(t) - 12, side * (inner(t, rim(t) - 12) - 3)), 13 * Q, 9 * Q, 0x8a5b38, 0.1);
  }
  /** 길이 방향 널로 깐 바닥. 배의 폭에 맞춰 끝을 자른다 */
  const deck = (from: number, to: number, h: number, step: number, color: number, thick = 6) => {
    for (let d = -180; d < 180; d += step) {
      const mid = Math.abs(d + step / 2);
      let a = from, b = to;
      while (a < b && inner((STERN - a) / LONG, h) < mid + step * 0.35) a += 4;
      while (b > a && inner((STERN - b) / LONG, h) < mid + step * 0.35) b -= 4;
      if (b - a < 12) continue;
      const [x, y, z] = at((a + b) / 2, h - thick / 2, d + step / 2);
      wood.box((step - 1.8) * Q, thick * Q, (b - a) * Q, [x, y, z], color, 0.13);
    }
  };
  wood.box(250 * Q, 4 * Q, 470 * Q, at(1465, FLOOR - 9, 0), 0x4a2f1f);
  deck(1190, 1660, FLOOR, 27, 0x96704f);
  deck(975, 1192, 176, 30, 0x8f6848);
  deck(1660, 1782, 172, 26, 0x8a6245);
  for (const [x, h, color] of [[1196, 178, 0xbd9468], [1656, 174, 0xb07d4e]] as const) { // 단의 턱
    const w = inner((STERN - x) / LONG, h);
    wood.box(w * 2 * Q, 7 * Q, 20 * Q, at(x, h - 1, 0), color, 0.05);
    wood.box(w * 1.96 * Q, (h - FLOOR) * Q, 6 * Q, at(x, (h + FLOOR) / 2 - 4, 0), 0x8a5a37);
  }

  // ── 뱃머리 기둥과 용골, 고물 기둥과 키
  const beam = (path: [number, number, number, number][], color: Parameters<Kit['add']>[1]) => { // x, h, 두께, 폭
    const curve = new THREE.CatmullRomCurve3(path.map(([x, h]) => new THREE.Vector3(x, h, 0))), n = 26;
    const rings = Array.from({ length: n + 1 }, (_, i) => {
      const s = i / n, p = curve.getPoint(s), g = curve.getTangent(s), k = s * (path.length - 1), j = Math.min(path.length - 2, Math.floor(k)), th = lerp(path[j][2], path[j + 1][2], k - j) / 2, w = lerp(path[j][3], path[j + 1][3], k - j) / 2;
      const b = Math.min(th, w) * 0.28; // 모서리를 둥글린다
      return ([[-1, -1, 0], [-1, -1, 1], [1, -1, 1], [1, -1, 0], [1, 1, 0], [1, 1, 1], [-1, 1, 1], [-1, 1, 0]] as const).map(([u, v, c]) => { const a = u * (th - (c ? b : 0)), d = v * (w - (c ? 0 : b)); return V(at(p.x - g.y * a, p.y + g.x * a, d)); });
    });
    const cap = (r: THREE.Vector3[]) => { const mid = r.reduce((o, p) => o.add(p), new THREE.Vector3()).divideScalar(r.length); return r.map((p) => p.clone().lerp(mid, 0.999)); };
    wood.add(loft([cap(rings[0]), ...rings, cap(rings[n])]), color);
  };
  beam([[932, 272, 42, 44], [948, 218, 42, 44], [967, 157, 40, 43], [998, 90, 36, 41], [1046, 42, 30, 38], [1115, 8, 24, 34], [1230, -3, 14, 30], [1480, -5, 12, 28], [1750, -4, 12, 26]], stain(0x8c654a, 0.35));
  beam([[1836, 276, 44, 30], [1822, 190, 46, 30], [1802, 104, 44, 28]], stain(0x8c654a, 0.3));
  for (const [x, w, h0, h1, d, color] of [[1793, 62, 8, 97, 27, 0x6d4530], [1700, 100, 2, 34, 15, 0x5b3a28]] as const) {
    const shape = new THREE.Shape(), r = 9, W = w / 2, H = (h1 - h0) / 2;
    shape.moveTo(-W + r, -H); shape.lineTo(W - r, -H); shape.quadraticCurveTo(W, -H, W, -H + r); shape.lineTo(W, H - r); shape.quadraticCurveTo(W, H, W - r, H); shape.lineTo(-W + r, H); shape.quadraticCurveTo(-W, H, -W, H - r); shape.lineTo(-W, -H + r); shape.quadraticCurveTo(-W, -H, -W + r, -H);
    wood.add(new THREE.ExtrudeGeometry(shape, { depth: d, bevelSize: 3, bevelThickness: 3, bevelSegments: 2 }), color, place(at(x, (h0 + h1) / 2, -d / 2), [0, Math.PI / 2, 0], Q));
  }

  // ── 천막 기둥 넷, 천막, 돛대
  const POST = 126, TOP = 420, posts: P[] = [];
  for (const [x, d] of [[1365, 1], [1365, -1], [1617, 1], [1617, -1]] as const) {
    const b = at(x + (x < 1500 ? 4 : -6), TOP + 28, d * (POST + 3));
    pole(at(x + (x < 1500 ? 8 : -2), FLOOR, d * (POST - 6)), b, 9.5);
    const c = at(x, TOP + 2, d * (POST + 3));
    wood.rod([c[0] - 14 * Q, c[1], c[2] + 4 * Q], [c[0] + 14 * Q, c[1], c[2] - 4 * Q], 6 * Q, 6 * Q, LIGHT, 0.05, 10);
    wood.rod([c[0], c[1] - 6 * Q, c[2] - 15 * Q], [c[0], c[1] - 6 * Q, c[2] + 15 * Q], 6 * Q, 6 * Q, LIGHT, 0.05, 10);
    wrap(at(x, TOP - 12, d * (POST + 2)), 10, 4);
    wrap(at(x, TOP + 9, d * (POST + 3)), 10, 2);
    posts.push(at(x, TOP + 8, d * (POST + 3)));
  }
  const tent = (u: number, v: number): THREE.Vector3 => { // u 앞 0 → 뒤 1, v 우현 -1 → 좌현 1. 네 귀가 당겨져 가운데가 처진다
    const su = 4 * u * (1 - u), sv = 1 - v * v;
    return V(at(lerp(1362, 1622, u) + 7 * sv * (u < 0.5 ? 1 : -1) * Math.abs(1 - 2 * u), TOP + 2 - 24 * su - 26 * sv - 6 * su * sv + 1.6 * Math.sin(u * 17 + v * 5) * su, v * (POST + 1 - 7 * su)));
  };
  soft.add(loft(Array.from({ length: 25 }, (_, i) => Array.from({ length: 25 }, (_, j) => tent(i / 24, j / 12 - 1))), false), (p) => { const k = 0.95 + 0.1 * (fbm(p.x * 14 + 5, p.z * 14 + 9) - 0.5); return new THREE.Color(SAIL).multiplyScalar(k); });
  for (const s of [-1, 1]) { // 옆으로 드리운 자락과 바느질, 네 귀의 못
    const drop = (u: number, k: number) => { const p = tent(u, s); return new THREE.Vector3(p.x + s * (2 + 4 * k) * Q, p.y - k * (31 + 4 * Math.sin(u * 9)) * Q, p.z); };
    soft.add(loft(Array.from({ length: 25 }, (_, i) => [0, 0.35, 0.7, 1].map((k) => drop(i / 24, k))), false), SAIL);
    for (let i = 0; i < 26; i++) { const a = drop((i + 0.2) / 26, 0.86), b = drop((i + 0.7) / 26, 0.86); a.x += s * 0.8 * Q; b.x += s * 0.8 * Q; soft.rod([a.x, a.y, a.z], [b.x, b.y, b.z], 0.9 * Q, 0.9 * Q, 0xc2ab84, 0, 4); }
    for (const u of [0.05, 0.95]) { const p = drop(u, 0.55); soft.add(new THREE.SphereGeometry(4.4 * Q, 10, 6), 0x8d7a66, place([p.x, p.y, p.z])); }
  }
  const mast = (h: number): P => at(1632, h, 0);
  pole(mast(FLOOR), mast(548), 9.5, 0x8b6246);
  wood.box(46 * Q, 78 * Q, 44 * Q, at(1636, 156, 0), 0x8a5a37, 0.05);
  wood.box(34 * Q, 26 * Q, 34 * Q, at(1634, 206, 0), 0x9c6a42, 0.05);
  for (const [h, n] of [[519, 3], [458, 2], [408, 3]] as const) wrap(mast(h), 9.5, n);
  const boom = at(1768, 402, 0);
  wood.rod(at(1622, 404, 0), boom, 6 * Q, 5 * Q, LIGHT, 0, 10);
  wrap([boom[0], boom[1], boom[2] + 16 * Q], 3, 1);
  soft.add(loft(Array.from({ length: 17 }, (_, i) => Array.from({ length: 9 }, (_, j) => { // 작은 세모 돛
    const v = i / 16, u = j / 8, x = lerp(1642, lerp(1752, 1644, v), u), h = lerp(410 + 2 * u, 512, v);
    return V(at(x, h, 7 * Math.sin(u * Math.PI) * (1 - v)));
  })), false), (p) => new THREE.Color(FLAG).multiplyScalar(0.9 + 0.3 * fbm(p.y * 12, p.z * 14 + 4)));
  // 당김줄
  const head = mast(519);
  line(head, posts[2], 5, 2.8); line(head, posts[3], 5, 2.8);
  for (const s of [-1, 1]) {
    line(at(1636, 515, 0), at(1800, 232, s * 132), 6);
    line([boom[0], boom[1], boom[2] + 16 * Q], at(1632, 322, s * 9), 5, 2.6);
    line([boom[0], boom[1], boom[2] + 16 * Q], at(1806, 236, s * 60), 6, 2.8);
    const p = posts[s > 0 ? 0 : 1];
    line(p, at(1142, 238, s * 150), 26);
    line([p[0] + s * 4 * Q, p[1] - 14 * Q, p[2]], at(1360, 226, s * 183), 3, 3);
    wrap(at(1360, 226, s * 183), 5, 3);
  }

  // ── 뱃전의 말뚝, 산호빛 띠, 못, 매단 조개와 물고기
  const near = (x: number, side: number) => edge.reduce((a, b) => (b.p.x * side > 0 && Math.abs(b.p.z - (1380 - x) * Q) < Math.abs(a.p.z - (1380 - x) * Q) ? b : a), edge.find((e) => e.p.x * side > 0)!);
  const hang = (from: THREE.Vector3, r: number, drop: number, yaw: number, tint?: number) => {
    const { geo, paint: tone } = scallop(r * Q, tint), out = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), p = from.clone().addScaledVector(out, 5 * Q);
    rope([[from.x - out.x * 26 * Q, from.y + 12 * Q, from.z - out.z * 26 * Q], [from.x, from.y + 11 * Q, from.z], [p.x, p.y - drop * 0.5 * Q, p.z], [p.x, p.y - drop * Q, p.z]], 3);
    soft.add(new THREE.SphereGeometry(6 * Q, 10, 8), ROPE, place([p.x, p.y - drop * Q, p.z]));
    soft.add(geo, tone, place([p.x, p.y - (drop + 2) * Q, p.z], [0, yaw, Math.PI], 1));
    for (const s of [-1, 1]) soft.box(r * 0.34 * Q, r * 0.22 * Q, r * 0.1 * Q, [p.x + Math.cos(yaw) * s * r * 0.16 * Q, p.y - (drop + r * 0.12) * Q, p.z - Math.sin(yaw) * s * r * 0.16 * Q], 0xf3e4d2, 0, [0, yaw, s * 0.2]);
  };
  for (const s of [-1, 1]) {
    for (const [x, h] of [[1048, 40], [1140, 34]] as const) {
      const { p } = near(x, s), foot: P = [p.x - s * 3 * Q, p.y + 4 * Q, p.z];
      pole(foot, [foot[0], p.y + h * Q, p.z], 13, 0x9f6d45);
      wrap([foot[0], p.y + 20 * Q, p.z], 13, 2);
    }
    for (const [x, w] of [[1210, 26], [1400, 16], [1592, 28]] as const) {
      const i = edge.indexOf(near(x, s)), e = edge[i], t = (STERN - x) / LONG, dt = w / 2 / LONG;
      const along = [-1, 1].map((k) => ({ p: V(at(x + (k * w) / 2, rim(t), s * wide(t + (-k * dt)))), n: e.n }));
      paint.add(loft([ring(along[0], -6), ring(along[0], 3), ring(along[1], 3), ring(along[1], -6)]), 0xbd5f54);
      if (w < 20) continue;
      const plate = [t - dt, t + dt].map((q) => [0.9, 0.62].map((r) => hull(q, r, s, 4)));
      paint.add(loft(s > 0 ? plate : [...plate].reverse(), false), 0xbd5f54);
      for (const r of [0.86, 0.69]) { const n = hull(t, r, s, 5); soft.add(new THREE.SphereGeometry(3.6 * Q, 8, 6), 0x857a72, place([n.x, n.y, n.z])); }
    }
    for (const [x, r] of [[1174, 0.8], [1174, 0.69], [1496, 0.72], [1690, 0.74]] as const) { const n = hull((STERN - x) / LONG, r, s, 1); soft.add(new THREE.SphereGeometry(3.4 * Q, 8, 6), 0x857a72, place([n.x, n.y, n.z])); }
    const out = (x: number) => { const e = near(x, s); return { p: new THREE.Vector3(e.p.x + e.n.x * 17 * Q, e.p.y, e.p.z + e.n.y * 17 * Q), yaw: Math.atan2(e.n.x, e.n.y) }; };
    const a = out(1050), b = out(1224), f = out(1545);
    hang(a.p, 46, 44, a.yaw, 0xe6a98c);
    hang(b.p, 38, 46, b.yaw, 0xedbfae);
    const m = place([f.p.x + s * 9 * Q, f.p.y - 66 * Q, f.p.z], [0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]); // 머리가 뱃머리를 본다
    charmFish(soft, s > 0 ? m.multiply(place([0, 0, 0], [0, Math.PI, 0])).multiply(new THREE.Matrix4().makeRotationY(Math.PI)) : m.multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    rope([[f.p.x - s * 20 * Q, f.p.y + 15 * Q, f.p.z + 30 * Q], [f.p.x + s * 2 * Q, f.p.y + 6 * Q, f.p.z + 30 * Q], [f.p.x + s * 9 * Q, f.p.y - 30 * Q, f.p.z + 26 * Q]], 3.2);
  }
  // 뱃머리 기둥에 두른 줄과 조개
  soft.add(new THREE.TorusGeometry(29 * Q, 3.6 * Q, 6, 24), ROPE, place(at(946, 232, 0), [Math.PI / 2 - 0.35, 0, 0], [1, 1, 1]));
  soft.add(new THREE.TorusGeometry(29 * Q, 3.6 * Q, 6, 24), ROPE, place(at(944, 239, 0), [Math.PI / 2 - 0.28, 0, 0], [1, 1, 1]));
  hang(V(at(924, 212, 0)), 48, 16, 0, 0xe6a98c);

  // ── 싣고 온 것: 생선 바구니, 조개 바구니, 상자, 진열대, 사려 놓은 밧줄
  basket(soft, 1272, FLOOR, -92, 46, 44);
  const silver = new THREE.Color(0xc8d6de), blue = new THREE.Color(0x3d566c), tint = new THREE.Color();
  for (let i = 0; i < 6; i++) {
    const body = loft(Array.from({ length: 15 }, (_, k) => { const s = k / 14, r = 11 * Math.sin(Math.PI * Math.min(1, s * 0.93 + 0.035)) ** 0.75; return Array.from({ length: 10 }, (_, j) => { const a = (j / 10) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * r * 0.55 * Q, Math.sin(a) * r * Q, (s - 0.5) * 84 * Q); }); }));
    const m = place(at(1254 + (i % 3) * 18, FLOOR + 50 + (i % 2) * 5, -106 + Math.floor(i / 2) * 15), [-0.85 - 0.12 * (i % 3), -0.5 + i * 0.22, 0.3 - 0.13 * i]);
    soft.add(body, (p) => tint.copy(silver).lerp(blue, clamp(0.35 + p.y / (9 * Q), 0, 0.9)), m);
    soft.add(new THREE.ConeGeometry(12 * Q, 20 * Q, 4), 0x5b7890, m.clone().multiply(place([0, 0, -46 * Q], [Math.PI / 2, 0, 0], [0.25, 1, 1])));
    for (const s of [-1, 1]) soft.add(new THREE.SphereGeometry(1.7 * Q, 8, 6), 0x20262b, m.clone().multiply(place([s * 3.4 * Q, 2.5 * Q, 34 * Q])));
  }
  const shells = (x: number, h: number, d: number, rx: number, rd: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, k = Math.sqrt((i + 0.5) / n), color = [0xe6b09a, 0xf0e2d0, 0x8a97a8, 0xd98f7c, 0xc9b8a8, 0x6f7f92][i % 6], p = at(x + Math.cos(a) * k * rx, h + 9 * (1 - k), d + Math.sin(a) * k * rd);
      if (i % 3) { soft.add(new THREE.SphereGeometry(10 * Q, 12, 8), color, place(p, [0.3 * (i % 4), a, 0], [1, 0.6, 0.8]), 0.08); continue; }
      const { geo, paint: tone } = scallop(23 * Q, color);
      soft.add(geo, tone, place([p[0], p[1] + 2 * Q, p[2] - 8 * Q], [-1.15, a, 0]));
    }
  };
  basket(soft, 1262, FLOOR, 88, 40, 36);
  shells(1262, FLOOR + 32, 88, 27, 27, 16);
  /** 널로 짠 상자 */
  const crate = (x: number, h: number, d: number, w: number, high: number, deep: number, yaw: number) => {
    const [cx, cy, cz] = at(x, h, d), m = place([cx, cy, cz], [0, yaw, 0], Q), part = (a: number, b: number, c: number, p: P, color: number) => wood.add(new THREE.BoxGeometry(a * Q, b * Q, c * Q), color, place([cx, cy, cz], [0, yaw, 0]).multiply(place([p[0] * Q, p[1] * Q, p[2] * Q])), 0.1);
    void m;
    part(deep - 6, high - 6, w - 6, [0, high / 2 - 1, 0], 0x4f321f);
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const y = high * (0.25 + 0.47 * i); part(3, high * 0.42, w, [(s * deep) / 2, y, 0], 0xa07652); part(deep, high * 0.42, 3, [0, y, (s * w) / 2], 0x9a714e); }
    for (let i = 0; i < 4; i++) part(deep + 3, 4, w / 4 - 1.6, [0, high, (i - 1.5) * (w / 4)], 0xab8059);
    for (const s of [-1, 1]) part(4, 6, 22, [(s * deep) / 2 + s, high * 0.72, 0], 0x3b2415);
  };
  crate(1446, FLOOR, -86, 88, 42, 78, 0.05);
  crate(1448, FLOOR + 45, -86, 82, 42, 72, -0.07);
  // 진열대: 앞은 조개, 뒤는 천과 도마
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) wood.box(4 * Q, 52 * Q, 21 * Q, at(1406 + i * 22.5, FLOOR + 26, 86 + s * 42), 0x9a693f, 0.12);
  for (const x of [1396, 1596]) for (let i = 0; i < 4; i++) wood.box(20 * Q, 52 * Q, 4 * Q, at(x, FLOOR + 26, 55 + i * 21), 0x94633b, 0.12);
  for (let i = 0; i < 4; i++) wood.box(22 * Q, 5 * Q, 206 * Q, at(1496, FLOOR + 54, 54 + i * 22.5), 0x9c7250, 0.1);
  for (const [w, x, d] of [[96, 1445, 45], [96, 1445, 129]] as const) wood.box(4 * Q, 13 * Q, w * Q, at(x, FLOOR + 62, d), 0xa57b56, 0.05);
  for (const x of [1398, 1492]) wood.box(84 * Q, 13 * Q, 4 * Q, at(x, FLOOR + 62, 87), 0xa57b56, 0.05);
  shells(1445, FLOOR + 62, 87, 38, 34, 20);
  const cloth = Array.from({ length: 15 }, (_, i) => Array.from({ length: 9 }, (_, j) => { const s = i / 14, over = Math.max(0, s - 0.68) / 0.32; return V(at(1512 + j * 7, FLOOR + 59 + 1.2 * Math.sin(j * 1.3 + i) - over * 44, 48 + Math.min(s, 0.7) * 126 + 3 * over + 1.5 * Math.sin(j * 1.1) * over)); }));
  soft.add(loft(cloth, false), 0xd8c6a4);
  const board = new THREE.Shape();
  board.moveTo(-40, -24); board.lineTo(34, -24); board.quadraticCurveTo(42, -24, 42, -14); board.lineTo(42, -7); board.quadraticCurveTo(62, -8, 62, 0); board.quadraticCurveTo(62, 8, 42, 7); board.lineTo(42, 14); board.quadraticCurveTo(42, 24, 34, 24); board.lineTo(-40, 24); board.quadraticCurveTo(-47, 24, -47, 16); board.lineTo(-47, -16); board.quadraticCurveTo(-47, -24, -40, -24);
  wood.add(new THREE.ExtrudeGeometry(board, { depth: 7, bevelSize: 1.5, bevelThickness: 1.5, bevelSegments: 2 }), 0x9f744d, new THREE.Matrix4().makeTranslation(...at(1545, FLOOR + 62, 74)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 + 0.05)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).scale(new THREE.Vector3(Q, Q, Q)));
  for (let i = 0; i < 4; i++) soft.add(new THREE.TorusGeometry((13 + (i % 3) * 5) * Q, 3.4 * Q, 6, 28), ROPE, place(at(1112, 180 + (i > 2 ? 6 : 0), -62), [Math.PI / 2, 0, 0]), 0.08);

  const group = new THREE.Group(), grain = woodMaterial(), coat = painted();
  grain.side = coat.side = THREE.DoubleSide;
  group.add(...[wood.mesh(grain), paint.mesh(coat), soft.mesh(matte(THREE.DoubleSide, 0.82))].map((m) => arriving(m, show)));
  return group;
}

/** 상인이 서는 자리: 뱃머리 쪽 단 위 */
export const STAND: P = at(1118, 177, 30);
/** 물 위에서 배가 차지하는 길이와 폭 */
export const HULL = { length: LONG * Q, beam: 370 * Q };

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TOOLS } from '../core/surface';
import { loft } from '../props/kit';
import { patch } from '../props/patch';
import { curve, step } from './shape';

/**
 * 바다거북(사용자가 준 사진대로). 앞은 +z, 위는 +y, 등딱지의 길이가 0.64다.
 * 무늬는 셰이더가 그린다: aHide = (부위, 무늬 좌표 u, v, 옅은 정도).
 * 움직임도 셰이더가 만든다: aBone = (뼈 + 뿌리에서 끝까지 0~1, 중심선의 x, z, 중심선이 향한 각도), aBeat = (박자, 젓는 세기, 도는 쪽)
 */
const HIDE = { shell: 0, belly: 1, skin: 2, head: 3, wet: 4, plain: 5, fin: 6 } as const;
const BONE = { body: 0, arm: 1, leg: 2, neck: 3 } as const;
type V4 = [number, number, number, number];
const TAU = Math.PI * 2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** 무늬의 좌표가 등딱지에서 쓰는 경계: 이보다 바깥은 가장자리 판 */
const RIM = 0.85;

/** 등딱지의 둘레. a는 앞(+z)에서 재고, 뒤로 갈수록 좁아지는 물방울꼴이다 */
const outline = (a: number, r: number): [number, number] => {
  const c = Math.cos(a), back = Math.max(0, -c), tooth = 1 + 0.02 * r ** 8 * (0.35 + back) * Math.abs(Math.cos((a / TAU) * 24 * Math.PI));
  return [0.25 * Math.sin(a) * (1 - 0.2 * back ** 1.6) * (1 + 0.05 * c) * r * tooth, ((c > 0 ? 0.295 : 0.35) * c * (1 - 0.05 * Math.exp(-((Math.sin(a) / 0.16) ** 2)) * step(c, 0, 1)) + 0.012 * (1 - r)) * r * tooth];
};

export function turtle(shell: number, scale: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number, hide: (p: THREE.Vector3, i: number) => V4, bone: (p: THREE.Vector3, i: number) => V4 = () => [0, 0, 0, 0]) => {
    const pos = g.attributes.position, n = pos.count, h = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 3), p = V(0, 0, 0), tint = new THREE.Color(color);
    for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i); h.set(hide(p, i), i * 4); b.set(bone(p, i), i * 4); tint.toArray(c, i * 3); }
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aHide', new THREE.BufferAttribute(h, 4));
    g.setAttribute('aBone', new THREE.BufferAttribute(b, 4));
    parts.push(g);
  };

  // ── 등딱지와 배딱지
  const around = 72;
  const dish = (rows: [number, number][], hide: number, color: number) => add(loft(rows.map(([r, y]) => Array.from({ length: around }, (_, k) => {
    const [x, z] = outline((k / around) * TAU, r);
    return V(x, y + (hide === HIDE.shell ? 0.007 * Math.exp(-((x / 0.03) ** 2)) * (1 - r) : 0), z);
  }))), color, (_, i) => {
    const a = ((i % around) / around) * TAU; // 좌우가 같으므로 앞에서 뒤까지 0~1
    return [hide, rows[Math.floor(i / around)][0], a > Math.PI ? 2 - a / Math.PI : a / Math.PI, 0];
  });
  dish(Array.from({ length: 19 }, (_, i) => { const r = i / 18; return [r, 0.006 + 0.132 * (1 - r * r) ** 1.18] as [number, number]; }), HIDE.shell, shell);
  dish([[1, 0.006], [0.99, -0.008], [0.95, -0.02], [0.89, -0.034], [0.82, -0.055], [0.74, -0.071], [0.6, -0.079], [0.4, -0.082], [0.2, -0.083], [0.001, -0.083]], HIDE.belly, 0xe8d49a);

  // ── 어깨와 엉덩이의 살
  for (const [z, w, h, d, y] of [[0.185, 0.175, 0.042, 0.095, -0.022], [-0.23, 0.14, 0.04, 0.09, -0.02]]) add(new THREE.SphereGeometry(1, 20, 12).scale(w, h, d).translate(0, y, z), scale, (p) => [HIDE.skin, p.x, p.z, step(-p.y, -0.05, 0.02)]);

  // ── 지느러미: 앞날은 둥글고 두껍고 뒷날은 얇다
  const blade = (bone: number, points: [number, number, number][], half: number[], thick: number[], rows: number) => {
    const path = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), key = (list: number[]) => curve(list.map((v, i) => [i / (list.length - 1), v])), w = key(half), t = key(thick), sides = 20;
    const lines = Array.from({ length: rows + 1 }, (_, i) => { const s = 1 - (1 - i / rows) ** 1.25, c = path.getPointAt(s), d = path.getTangentAt(s).setY(0).normalize(); return { s, c, d }; });
    for (const side of [1, -1]) add(loft(lines.map(({ s, c, d }) => Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * TAU, u = Math.cos(a), round = s > 0.9 ? Math.sqrt(Math.max(0, 1 - ((s - 0.9) / 0.1) ** 2)) : 1, wide = Math.max(0.0006, w(s) * round), high = Math.max(0.0004, t(s) * round) * (1 + 0.45 * u) * Math.sin(a);
      return V((c.x - d.z * u * wide) * side, c.y + high, c.z + d.x * u * wide);
    }))), scale, (p, i) => {
      const { s } = lines[Math.floor(i / sides)], a = ((i % sides) / sides) * TAU;
      return [HIDE.fin, Math.cos(a) * w(s), s * path.getLength(), Math.max(step(-Math.sin(a), -0.25, 0.35), 0.55 * step(-Math.cos(a), 0.6, 1), 0.7 * (1 - step(s, 0, 0.22)))];
    }, (_, i) => { const { s, c, d } = lines[Math.floor(i / sides)]; return [bone + Math.min(s, 0.99), c.x * side, c.z, Math.atan2(-d.z, d.x * side)]; });
  };
  blade(BONE.arm, [[0.12, -0.024, 0.17], [0.22, -0.012, 0.238], [0.325, 0, 0.245], [0.43, -0.002, 0.185], [0.515, -0.006, 0.08], [0.565, -0.012, -0.045]], [0.05, 0.054, 0.066, 0.062, 0.046, 0.02], [0.028, 0.028, 0.022, 0.014, 0.008, 0.003], 34);
  blade(BONE.leg, [[0.09, -0.02, -0.21], [0.15, -0.02, -0.29], [0.205, -0.022, -0.37], [0.235, -0.026, -0.46]], [0.04, 0.05, 0.062, 0.045], [0.026, 0.018, 0.01, 0.003], 18);
  add(loft(Array.from({ length: 9 }, (_, i) => { const s = i / 8, r = 0.026 * (1 - s) ** 0.8 + 0.0005; return Array.from({ length: 10 }, (_, k) => V(Math.cos((k / 10) * TAU) * r, -0.03 - 0.012 * s + Math.sin((k / 10) * TAU) * r * 0.8, -0.3 - 0.11 * s)); })), scale, (p) => [HIDE.skin, p.x, p.z, 0.45]);

  // ── 목과 머리: z마다 너비, 위, 아래
  const look = [[0.17, 0.082, 0.05, -0.055], [0.25, 0.07, 0.06, -0.04], [0.31, 0.057, 0.066, -0.02], [0.36, 0.052, 0.08, -0.006], [0.4, 0.057, 0.1, 0], [0.44, 0.0625, 0.113, 0.005], [0.475, 0.06, 0.114, 0.011], [0.508, 0.049, 0.104, 0.017], [0.535, 0.036, 0.09, 0.022], [0.553, 0.024, 0.075, 0.026], [0.563, 0.011, 0.056, 0.033]];
  const [wide, top, low] = [1, 2, 3].map((k) => curve(look.map((l) => [l[0], l[k]]))), rows = 44, ring = 36;
  const zs = Array.from({ length: rows + 1 }, (_, i) => 0.17 + 0.3925 * (1 - (1 - i / rows) ** 1.35)), sag = (z: number) => step(z, 0.2, 0.42);
  add(loft([...zs.map((z) => Array.from({ length: ring }, (_, k) => {
    const a = (k / ring) * TAU, s = Math.sin(a), c = Math.cos(a), box = 0.86, mid = low(z) + (top(z) - low(z)) * 0.5;
    return V(Math.sign(s) * Math.abs(s) ** box * wide(z), mid + Math.sign(c) * Math.abs(c) ** box * (c > 0 ? top(z) - mid : mid - low(z)), z);
  })), Array.from({ length: ring }, () => V(0, 0.052, 0.5635))]), scale, (p, i) => {
    const a = ((i % ring) / ring) * TAU, turn = a > Math.PI ? TAU - a : a, neck = 1 - step(p.z, 0.33, 0.41);
    return [HIDE.head, turn * 0.058, p.z < 0.4 ? 0.4 + (p.z - 0.4) * 1.6 : p.z, Math.min(1, step(turn, THREE.MathUtils.lerp(1.35, 0.95, neck), THREE.MathUtils.lerp(2.15, 1.9, neck)) + 0.44 * neck)];
  }, (p) => [BONE.neck + Math.min(0.99, sag(p.z)), 0, 0, 0]);
  const skull = (): V4 => [BONE.neck + 0.99, 0, 0, 0];
  for (const x of [-1, 1]) {
    const eye = V(x * 0.0445, 0.079, 0.487), face = new THREE.Matrix4().lookAt(V(x, 0.18, 0.42), V(0, 0, 0), V(0, 1, 0)).setPosition(eye), ball = (r: number, z: number, depth: number, color: number, hide: number, lift = 0) => add(new THREE.SphereGeometry(1, 18, 12).scale(r, r, depth).translate(0, lift, z).applyMatrix4(face), color, () => [hide, 0, 0, 0], skull);
    ball(0.0175, 0, 0.0125, 0x2c1a10, HIDE.wet); // 크고 검은 눈
    ball(0.0125, 0.0042, 0.0095, 0x050406, HIDE.wet);
    add(new THREE.TorusGeometry(0.0178, 0.0036, 8, 22).scale(1.08, 1, 1.1).translate(0, 0, 0.0015).applyMatrix4(face), 0x8a745a, () => [HIDE.plain, 0, 0, 0], skull);
    add(new THREE.SphereGeometry(0.0194, 18, 7, 0, TAU, 0, 1.0).scale(1.04, 1, 0.74).rotateX(0.32).translate(0, -0.0005, 0).applyMatrix4(face), 0x4a3728, () => [HIDE.plain, 0, 0, 0], skull); // 처진 눈꺼풀
    add(new THREE.SphereGeometry(0.0026, 8, 6).scale(1, 0.7, 1.2).translate(x * 0.0078, 0.0768, 0.5508), 0x1a120e, () => [HIDE.plain, 0, 0, 0], skull); // 콧구멍
  }
  return mergeGeometries(parts);
}

const RIG = /* glsl */ `
  attribute vec4 aHide, aBone;
  attribute vec3 aBeat;
  void spin(inout vec3 p, inout vec3 n, vec3 o, vec3 k, float a) {
    float c = cos(a), s = sin(a);
    p -= o;
    p = p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c) + o;
    n = n * c + cross(k, n) * s + k * dot(k, n) * (1.0 - c);
  }
  /** 새가 날갯짓하듯 두 앞지느러미를 함께 젓는다. 내리칠 때는 앞날을 숙이고 빠르게, 올릴 때는 앞날을 들고 천천히. 끝은 뿌리보다 늦게 따라온다 */
  void paddle(inout vec3 p, inout vec3 n) {
    float t = aBeat.x, power = aBeat.y, turn = aBeat.z, kind = floor(aBone.x + 0.001), s = fract(aBone.x), side = p.x < 0.0 ? -1.0 : 1.0;
    const vec3 X = vec3(1.0, 0.0, 0.0), Y = vec3(0.0, 1.0, 0.0), Z = vec3(0.0, 0.0, 1.0);
    if (kind == 1.0) {
      float k = power * (1.0 - 0.45 * side * turn), beat = t + 0.38 * sin(t + 0.4), late = beat - 0.95;
      vec3 axis = vec3(cos(aBone.w), 0.0, -sin(aBone.w)) * side;
      spin(p, n, vec3(aBone.y, -0.004, aBone.z), axis, smoothstep(0.05, 0.7, s) * (0.08 - k * 0.42 * cos(late))); // 비틀기
      float hand = smoothstep(0.22, 0.95, s);
      vec3 elbow = vec3(side * 0.25, 0.0, 0.235);
      spin(p, n, elbow, Z, side * hand * (-0.08 + 0.3 * k * sin(late)));
      spin(p, n, elbow, Y, side * hand * (0.2 * (1.0 - k) - k * 0.1 * sin(late + 0.5)));
      vec3 shoulder = vec3(side * 0.13, -0.006, 0.18);
      float root = smoothstep(0.0, 0.2, s);
      spin(p, n, shoulder, Y, side * root * (0.14 * (1.0 - k) - k * 0.26 * sin(beat + 0.25)));
      spin(p, n, shoulder, Z, side * root * (-0.16 + k * (0.06 + 0.5 * sin(beat)) - 0.3 * side * turn));
    } else if (kind == 2.0) { // 뒷지느러미는 키처럼 방향을 잡고, 앞을 저을 때 살짝 따라 흔들린다
      vec3 hip = vec3(side * 0.1, -0.02, -0.21);
      float root = smoothstep(0.0, 0.35, s);
      spin(p, n, hip, Z, side * root * (-0.12 + 0.16 * power * sin(t - 2.2 - 0.9 * s)));
      spin(p, n, hip, X, root * (0.06 + 0.13 * power * sin(t - 1.7 - 1.2 * s)));
      spin(p, n, hip, Y, root * (-0.75 * turn + side * 0.08 * sin(t * 0.31)));
    } else if (kind == 3.0) { // 고개는 도는 쪽을 먼저 보고, 몸이 출렁여도 앞을 본다
      vec3 nape = vec3(0.0, 0.015, 0.25);
      spin(p, n, nape, X, s * (-0.05 + 0.06 * power * sin(t - 0.9) + 0.09 * sin(t * 0.19)));
      spin(p, n, nape, Y, s * (0.7 * turn + 0.2 * sin(t * 0.23 + 1.0)));
    }
    spin(p, n, vec3(0.0), X, power * 0.06 * sin(t - 0.9)); // 저을 때마다 몸이 떠오르고 가라앉는다
    p.y -= power * 0.024 * sin(t - 0.5);
  }`;

const COAT = /* glsl */ `${TOOLS}
  varying vec4 vHide;
  varying vec3 vRaw;
  vec2 dice(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  /** 다각형 비늘: x는 이웃과의 경계까지의 거리, y는 비늘마다 다른 값 */
  vec2 plates(vec2 p) {
    vec2 g = floor(p), f = fract(p), r0, id; float d0 = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = vec2(float(i), float(j)), r = c + 0.5 + 0.62 * (dice(g + c) - 0.5) - f; float d = dot(r, r); if (d < d0) { d0 = d; r0 = r; id = g + c; } }
    float e = 9.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 c = vec2(float(i), float(j)), r = c + 0.5 + 0.62 * (dice(g + c) - 0.5) - f, d = r - r0; if (dot(d, d) > 1e-5) e = min(e, dot(0.5 * (r + r0), normalize(d))); }
    return vec2(e, dice(id + 3.7).x);
  }
  const vec2 SCUTES[9] = vec2[9](vec2(0.0, 0.222), vec2(0.0, 0.112), vec2(0.0, -0.008), vec2(0.0, -0.128), vec2(0.0, -0.246), vec2(0.128, 0.168), vec2(0.148, 0.052), vec2(0.14, -0.07), vec2(0.108, -0.186));`;

const PAINT = /* glsl */ `
  float part = floor(vHide.x + 0.5), rise = 0.0, soft = length(fwidth(vRaw));
  vec3 cream = vec3(0.6, 0.5, 0.33);
  float grain = sNoise(vRaw * 46.0), blot = sNoise(vRaw * 11.0);
  if (part < 0.5) { // 등딱지: 가운데 다섯 장, 양옆 네 장씩, 가장자리 판
    vec2 p = vec2(abs(vRaw.x), vRaw.z) + 0.011 * (vec2(sNoise(vRaw * 21.0), sNoise(vRaw * 21.0 + 9.0)) - 0.5);
    float d0 = 9.0, e = 9.0, id = 0.0; vec2 a = vec2(0.0);
    for (int i = 0; i < 9; i++) { vec2 r = SCUTES[i] - p; float d = dot(r, r); if (d < d0) { d0 = d; a = r; id = float(i); } }
    for (int i = 0; i < 9; i++) { vec2 r = SCUTES[i] - p, d = r - a; if (dot(d, d) > 1e-6) e = min(e, dot(0.5 * (r + a), normalize(d))); }
    float r = vHide.y + 0.012 * (grain - 0.5), m = vHide.z * 12.0;
    vec2 ray = normalize(a + vec2(1e-4, -0.02));
    if (r > ${RIM.toFixed(2)}) { e = min((r - ${RIM.toFixed(2)}) * 0.24, (0.5 - abs(fract(m) - 0.5)) * 0.07); id = 20.0 + floor(m); ray = vec2(fract(m) - 0.5, r); }
    else e = min(e, (${RIM.toFixed(2)} - r) * 0.24);
    float streak = sNoise(vec3(ray * 7.0, id * 3.1)) * 0.65 + sNoise(vec3(ray * 17.0, id * 5.3)) * 0.35, heart = smoothstep(0.004, 0.044, e);
    vec3 c = diffuseColor.rgb * mix(0.36, 1.3, heart) * (0.72 + 0.5 * blot);
    c = mix(c, vec3(0.62, 0.34, 0.13), 0.62 * smoothstep(0.46, 0.8, streak) * smoothstep(0.0, 0.03, e)); // 가운데에서 퍼지는 호박빛 결
    c = mix(c, diffuseColor.rgb * 0.16, 0.55 * smoothstep(0.62, 0.3, streak) * (1.0 - 0.6 * heart));
    float near = 1.0 - smoothstep(0.0015, 0.006, soft), rings = sin(e * 620.0 + 2.0 * blot) * near;
    c *= 1.0 + 0.09 * rings + 0.2 * near * (grain - 0.5);
    float seam = 1.0 - smoothstep(0.0012, 0.0026 + soft, e + 0.0012 * (grain - 0.5));
    diffuseColor.rgb = mix(c, cream * (0.72 + 0.3 * blot), 0.92 * seam);
    rise = 0.0075 * smoothstep(0.0, 0.011, e) + 0.0004 * rings + 0.0012 * near * grain;
    roughnessFactor = mix(0.36, 0.7, seam) + 0.2 * blot;
  } else if (part < 1.5) { // 배딱지: 노란빛 바탕에 짙은 이음매
    float x = abs(vRaw.x) + 0.006 * (blot - 0.5), z = vRaw.z + 0.012 * (blot - 0.5) + 0.12 * x, e = min(x, abs(x - 0.158 - 0.04 * z));
    if (x < 0.158 + 0.04 * z) for (int i = 0; i < 5; i++) e = min(e, abs(z - (0.17 - 0.094 * float(i))));
    else e = min(e, abs(fract(z * 11.0) - 0.5) / 11.0);
    float seam = 1.0 - smoothstep(0.0009, 0.0024 + soft, e);
    vec3 c = mix(diffuseColor.rgb, vec3(0.8, 0.7, 0.46), blot) * (0.82 + 0.3 * grain);
    c *= mix(vec3(1.0), vec3(0.72, 0.5, 0.3), smoothstep(0.012, 0.0, e) * 0.55);
    diffuseColor.rgb = mix(c, vec3(0.09, 0.055, 0.03), 0.8 * seam);
    rise = 0.0028 * smoothstep(0.0, 0.007, e);
    roughnessFactor = 0.55;
  } else if (part < 3.5) { // 살갗: 짙은 다각형 비늘 사이로 크림색 금이 보이고, 배 쪽으로 갈수록 비늘이 작아져 사라진다
    bool head = part > 2.5;
    float pale = vHide.w, size = head ? 34.0 : 30.0;
    vec2 q = vHide.yz * size;
    q += 0.35 * (vec2(sNoise(vRaw * 30.0), sNoise(vRaw * 30.0 + 5.0)) - 0.5);
    vec2 s = plates(q);
    float gap = mix(0.04, 0.3, pale) + 0.05 * (s.y - 0.5), blur = max(0.025, soft * size), on = smoothstep(gap, gap + blur, s.x) * (1.0 - smoothstep(0.2, 0.62, pale));
    vec3 dark = diffuseColor.rgb * (0.65 + 0.8 * s.y) * (0.8 + 0.45 * grain) * mix(1.0, 1.5, smoothstep(gap, 0.45, s.x));
    float crease = sNoise(vec3(vRaw.x * 40.0, vRaw.y * 60.0, vRaw.z * 150.0)) * smoothstep(0.45, 1.0, pale) * (1.0 - smoothstep(0.002, 0.008, soft));
    vec3 light = mix(cream * 0.86, vec3(0.83, 0.78, 0.68), pale) * (0.86 + 0.2 * blot) * (1.0 - 0.2 * crease);
    if (head) {
      float beak = smoothstep(0.518, 0.545, vRaw.z + 0.25 * (0.07 - vRaw.y));
      on *= 1.0 - beak;
      light = mix(light, mix(vec3(0.7, 0.6, 0.42), vec3(0.34, 0.22, 0.13), smoothstep(0.055, 0.1, vRaw.y)), 0.75 * beak);
      float lip = abs(vRaw.y - (0.046 - 0.35 * (0.56 - vRaw.z) + 2.2 * (0.56 - vRaw.z) * (0.56 - vRaw.z)));
      light *= 1.0 - 0.75 * (1.0 - smoothstep(0.0006, 0.002 + soft, lip)) * smoothstep(0.452, 0.475, vRaw.z);
      rise -= 0.002 * (1.0 - smoothstep(0.0, 0.003, lip)) * smoothstep(0.452, 0.475, vRaw.z);
    }
    diffuseColor.rgb = mix(light, dark, on);
    rise += 0.0024 * on * smoothstep(gap, gap + 0.22, s.x) + 0.0011 * crease + 0.0006 * grain;
    roughnessFactor = mix(0.62, 0.4, on);
  } else if (part > 5.5) { // 지느러미: 크고 옅은 비늘이 은은하게 비치고, 밑면과 뒷날은 무늬 없는 크림색이다
    vec2 s = plates(vHide.yz * vec2(17.0, 15.0));
    float seam = 1.0 - smoothstep(0.0, 0.13, s.x), pale = vHide.w;
    vec3 dark = diffuseColor.rgb * (1.75 + 0.35 * (s.y - 0.5) + 0.3 * (blot - 0.5));
    dark = mix(dark, cream * 0.5, 0.42 * seam);
    diffuseColor.rgb = mix(dark, vec3(0.74, 0.67, 0.53) * (0.94 + 0.1 * blot), smoothstep(0.0, 1.0, pale));
    rise = 0.001 * (1.0 - seam) * (1.0 - pale);
    roughnessFactor = 0.52;
  } else if (part < 4.5) roughnessFactor = 0.06;
  else { diffuseColor.rgb *= 0.8 + 0.4 * grain; roughnessFactor = 0.6; }
  float grown = length(dFdx(vViewPosition)) / max(length(dFdx(vRaw)), 1e-6);
  normal = emboss(normal, -vViewPosition, rise * clamp(grown, 0.0, 12.0));
  float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
  diffuseColor.rgb += rim * (diffuseColor.rgb * vec3(0.25, 0.5, 0.55) + vec3(0.01, 0.035, 0.045));`;

/** 거북의 겉. 도감 사진처럼 aBeat가 없으면 지느러미를 펴고 미끄러지는 자세가 된다 */
export const turtleMaterial = (): THREE.MeshStandardMaterial => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), 'turtle', (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec4 vHide;\nvarying vec3 vRaw;\n${RIG}`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, bent = position;\npaddle(bent, objectNormal);')
    .replace('#include <begin_vertex>', 'vec3 transformed = bent;\nvHide = aHide;\nvRaw = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${COAT}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{${PAINT}}`);
});
/** 그림자도 지느러미와 함께 움직인다 */
export const turtleShadow = (): THREE.MeshDepthMaterial => patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'turtleShadow', (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${RIG}`)
    .replace('#include <begin_vertex>', 'vec3 transformed = position, flat3 = vec3(0.0, 1.0, 0.0);\npaddle(transformed, flat3);');
});

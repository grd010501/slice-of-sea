import * as THREE from 'three';
import { relief } from '../core/surface';
import { type Hue, TAU, bell, fbm, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import { random } from '../world/noise';
import type { Make } from './pantry';
import { Heap, type Hill, STONE, bowl, cover, hill, lit, make, strew } from './spices';

/**
 * 곡물과 면 여섯 가지: 종이봉투의 밀가루, 그릇의 빵가루·참깨·쌀, 끈으로 묶어 세운 스파게티, 종이 띠를 두른 소면.
 * 낱알과 면 가닥을 하나하나 놓는다. 이름표가 없어 내용물만으로 알아볼 수 있어야 한다.
 */
export type Staple = 'flour' | 'crumb' | 'seed' | 'rice' | 'pasta' | 'somyeon' | 'paper' | 'twine';
export const STAPLE: Record<Staple, THREE.Material> = {
  flour: lit(relief(make({ roughness: 1 }), 'powder'), 0.24),
  crumb: lit(relief(make({ roughness: 0.95 }), 'powder'), 0.16),
  seed: lit(make({ roughness: 0.46 }), 0.08),
  rice: lit(make({ roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.3 }), 0.06),
  pasta: lit(make({ roughness: 0.42 }), 0.1),
  somyeon: lit(make({ roughness: 0.66 }), 0.16),
  paper: relief(make({ roughness: 0.86 }), 'paper'),
  twine: make({ roughness: 0.95 }),
};

/** 한쪽이 뾰족한 낟알의 틀. x가 긴 쪽이고 길이는 1이다 */
const grain = (sides: number, rows: number[][], flat: number): THREE.BufferGeometry => {
  const g = new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), sides).rotateZ(-Math.PI / 2).scale(1, flat, 1);
  g.computeVertexNormals();
  const all = g.toNonIndexed(), p = all.attributes.position, n = all.attributes.normal, P: number[] = [], N: number[] = [], v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < p.count; i += 3) { // 끝점에서 찌부러진 세모는 버린다
    v.forEach((q, k) => q.fromBufferAttribute(p, i + k));
    if (v[0].distanceTo(v[1]) < 1e-5 || v[1].distanceTo(v[2]) < 1e-5 || v[0].distanceTo(v[2]) < 1e-5) continue;
    for (let k = i; k < i + 3; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); N.push(n.getX(k), n.getY(k), n.getZ(k)); }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
};
/** 더미의 비탈을 따라 누운 자세 */
const lying = (p: THREE.Vector3, at: Hill, rnd: () => number, size: number, loose: number): THREE.Matrix4 => {
  const e = 0.012, up = new THREE.Vector3(at(p.x - e, p.z) - at(p.x + e, p.z), 2 * e, at(p.x, p.z - e) - at(p.x, p.z + e)).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 2 * loose, rnd() * TAU, (rnd() - 0.5) * 2 * loose, 'YXZ')));
  return new THREE.Matrix4().compose(p, q, new THREE.Vector3(size, size, size));
};
/** 부서진 빵 부스러기: 길쭉하고 모가 났다 */
const crumb = (h: Heap, m: THREE.Matrix4, rnd: () => number, color: Hue) => {
  const w = 0.22 + 0.24 * rnd(), t = 0.18 + 0.16 * rnd(), n = 4, ring = (x: number, k: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + x * 2, r = k * (0.6 + 0.65 * rnd()); return new THREE.Vector3(x + 0.12 * (rnd() - 0.5), Math.sin(a) * r * t, Math.cos(a) * r * w).applyMatrix4(m); });
  const a = ring(-0.3, 0.8), b = ring(0.2, 1), s = new THREE.Vector3(-0.55, 0, 0).applyMatrix4(m), e = new THREE.Vector3(0.52, 0.05, 0).applyMatrix4(m);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; h.tri(s, a[j], a[i], color, 0.12); h.tri(a[i], a[j], b[i], color, 0.12); h.tri(a[j], b[j], b[i], color, 0.12); h.tri(e, b[i], b[j], color, 0.12); }
};
/** 마른 면 한 가닥. 자른 끝은 속이 조금 밝다 */
const strand = (h: Heap, path: THREE.Vector3[], r: number, sides: number, color: Hue, cut: Hue) => {
  const side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), rings = path.map((p, i) => {
    dir.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(0, i - 1)]).normalize();
    side.set(dir.y, dir.z, dir.x).cross(dir).normalize(); up.crossVectors(dir, side);
    return Array.from({ length: sides }, (_, k) => { const a = (k / sides) * TAU, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); return { n, p: p.clone().addScaledVector(n, r) }; });
  });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) { const j = (k + 1) % sides, a = rings[i][k], b = rings[i][j], c = rings[i + 1][k], d = rings[i + 1][j]; h.smooth([a, b, c, b, d, c], color); }
  for (const [ring, s] of [[rings[0], -1], [rings[rings.length - 1], 1]] as const) for (let k = 1; k < sides - 1; k++) { const [a, b, c] = [ring[0].p, ring[k].p, ring[k + 1].p]; if (s > 0) h.tri(a, b, c, cut); else h.tri(a, c, b, cut); }
};

// ── 종이봉투
const BAG = { w: 0.35, d: 0.23, h: 0.84, turn: -0.34 };
/** 모서리가 둥근 네모의 방향별 반지름 */
const box = (a: number, k = 1) => k / (Math.abs(Math.cos(a) / BAG.w) ** 11 + Math.abs(Math.sin(a) / BAG.d) ** 11) ** (1 / 11);
/** 봉투 앞면의 자리. 구겨진 겉을 그대로 따라간다 */
const front = (x: number, y: number): THREE.Vector3 => { const a = Math.atan2(BAG.d, x), cx = Math.cos(a), sz = Math.sin(a), fold = (s: number) => 1 - Math.abs(noise(cx * s + 5, y * s * 1.3 + sz * s + 3) * 2 - 1), r = box(a) - 0.013 * (fold(2.6) - 0.5) * (0.3 + soft(y, 0.1, 0.8)) + 0.016 * (1 - soft(y, 0, 0.5)) * bell(y - 0.24, 0.2) + 0.005; return new THREE.Vector3(cx * r, y, sz * r); };
const paperBag = (m: Make) => {
  const { h } = BAG, rows: [number, number, number][] = [[0, 0.012, 0], [0.6, 0.012, 0], [0.93, 0.004, 0], [0.99, 0.014, 0]]; // 크기, 높이, 밖으로 나온 거리
  for (let i = 1; i <= 44; i++) rows.push([1, lerp(0.02, h, i / 44), 0]);
  for (let i = 1; i <= 7; i++) { const a = (i / 7) * Math.PI; rows.push([1, h + 0.016 * Math.sin(a), 0.016 * (1 - Math.cos(a))]); }
  for (let i = 1; i <= 10; i++) rows.push([1, h - 0.15 * (i / 10), 0.032 + 0.012 * (i / 10)]);
  const n = 220, p: number[] = [], c: number[] = [], index: number[] = [], t = new THREE.Color();
  rows.forEach(([k, y, out], i) => {
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU, cx = Math.cos(a), sz = Math.sin(a), low = 1 - soft(y, 0, 0.5), end = i === rows.length - 1 ? 0.007 * (j % 4 < 2 ? 1 : -1) : 0; // 톱니로 자른 끝
      const fold = (s: number) => 1 - Math.abs(noise(cx * s + 5, y * s * 1.3 + sz * s + 3) * 2 - 1), high = soft(y, 0.1, 0.8), side = Math.abs(cx) > 0.72 ? 1 : 0;
      const dent = side * (0.03 * high * bell(sz * 1.4, 0.32)) + 0.013 * k * (fold(2.6) - 0.5) * (0.3 + high), belly = 0.016 * low * bell(y - 0.24, 0.2) * k;
      const r = box(a, k) + out - (k < 1 ? 0 : dent) + belly, mid = bell(y - 0.43, 0.006) * (k < 1 ? 0 : 1);
      p.push(cx * (r - 0.003 * mid), Math.max(0, y + end + 0.012 * (fbm(cx * 2 + 4, sz * 2 + 4) - 0.5) * high), sz * (r - 0.003 * mid));
      t.set(mix(mix(0xb59268, 0xa68258, noise(cx * 3 + 8, y * 3 + sz * 3)), 0xcbae88, 0.5 * mid)); c.push(t.r, t.g, t.b);
    }
  });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); index.push(a, a + n, b, b, a + n, b + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(index); g.computeVertexNormals();
  m.raw('paper', g.toNonIndexed());
};

// ── 묶는 끈과 띠
const JUTE = [0x8a6234, 0xa67c48] as const;
/** 두 가닥을 꼰 끈 */
const twine = (m: Make, path: THREE.Curve<THREE.Vector3>, r: number, length: number, closed = false) => {
  const n = Math.round(length * 90), g = new THREE.TubeGeometry(path, n, r, 9, closed), p = g.attributes.position, c = new THREE.Vector3(), row = 10;
  for (let i = 0; i <= n; i++) { path.getPointAt(closed && i === n ? 0 : i / n, c); for (let k = 0; k < row; k++) { const j = i * row + k, s = 0.72 + 0.42 * Math.abs(Math.sin((k / 9) * Math.PI + i * 0.55)); p.setXYZ(j, lerp(c.x, p.getX(j), s), lerp(c.y, p.getY(j), s), lerp(c.z, p.getZ(j), s)); } }
  g.computeVertexNormals();
  m.kit('twine').add(g, (v) => mix(JUTE[0], JUTE[1], noise(v.x * 60 + 9, v.y * 60 + v.z * 40)));
};

const inBowl = (m: Make) => bowl(m, 0.3, 0.22, STONE);
export const STAPLES: Record<string, (m: Make) => void> = {
  // 입구를 접어 내린 크라프트 봉투에 소복한 밀가루
  밀가루: (m) => {
    const rnd = random(71), h = new Heap(), top = BAG.h - 0.05, fit = (a: number) => box(a, 0.97), turn = place([0, 0, 0], [0, BAG.turn, 0]);
    const at: Hill = (x, z) => { const a = Math.atan2(z, x), d = Math.min(1, Math.hypot(x, z) / fit(a)); return top + 0.1 * (1 - d ** 1.7) + 0.05 * (fbm(x * 7 + 3, z * 7 + 9) - 0.5) * (1 - d ** 4) - 0.03 * bell(x - 0.12, 0.07) * bell(z - 0.05, 0.09); };
    paperBag(m);
    m.name((x, y) => front(x, 0.29 + y).applyMatrix4(turn), 40, 24);
    cover(m, 'flour', 1, at, (x, z) => mix(0xfdf8ee, 0xf4ecdc, noise(x * 14 + 3, z * 14)), fit);
    for (let i = 0; i < 260; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.96 * fit(a), x = Math.cos(a) * d, z = Math.sin(a) * d; h.lump(new THREE.Vector3(x, at(x, z), z), 0.007 + 0.022 * rnd() ** 4, rnd, 0xfcf6ea); }
    m.raw('flour', h.done());
    m.shift('flour', turn).shift('paper', turn);
  },
  // 굵고 성긴 빵가루
  빵가루: (m) => {
    const rnd = random(79), h = new Heap(), R = 0.264, at = hill(R, 0.17, 0.12, 31, 0.05, 0.02);
    inBowl(m);
    cover(m, 'crumb', R, at, () => 0xc79c60);
    strew(2100, R, at, rnd, (p) => { const k = rnd(), size = 0.014 + 0.03 * rnd() ** 2.2; p.y += 0.012 * rnd(); crumb(h, lying(p, at, rnd, size, 0.7), rnd, k < 0.06 ? mix(0xc48c4c, 0xd0a060, rnd()) : k < 0.45 ? mix(0xe2ba7c, 0xe8c68e, rnd()) : mix(0xecd2a0, 0xf4e2bc, rnd())); });
    m.raw('crumb', h.done());
  },
  // 볶은 참깨. 한쪽 끝이 뾰족하고 납작하다
  참깨: (m) => {
    const rnd = random(83), h = new Heap(), R = 0.264, at = hill(R, 0.18, 0.105, 14, 0.035, -0.015);
    const seed = grain(5, [[0, -0.5], [0.24, -0.4], [0.34, -0.12], [0.22, 0.22], [0, 0.5]], 0.6);
    inBowl(m);
    cover(m, 'seed', R, at, () => 0xb08a50);
    strew(1650, R, at, rnd, (p) => { const k = rnd(), tone = k < 0.08 ? mix(0xa8702c, 0xb8823c, rnd()) : k < 0.4 ? mix(0xd2a258, 0xdcb068, rnd()) : mix(0xe6c48a, 0xf0d6a4, rnd()); p.y += 0.008 * rnd(); h.stamp(seed, lying(p, at, rnd, 0.028 + 0.005 * rnd(), 0.4), (x) => (x > 0.36 ? mix(tone, 0x8a5a26, 0.45) : tone)); });
    m.raw('seed', h.done());
  },
  // 반투명한 흰쌀. 한쪽 끝에 씨눈이 떨어진 자리가 있다
  쌀: (m) => {
    const rnd = random(89), h = new Heap(), R = 0.264, at = hill(R, 0.18, 0.105, 25, 0.035, 0.01);
    const kernel = grain(6, [[0, -0.5], [0.19, -0.36], [0.245, 0.04], [0.17, 0.38], [0, 0.49]], 0.88);
    inBowl(m);
    cover(m, 'rice', R, at, () => 0xb5a98c);
    strew(1350, R * 0.985, at, rnd, (p) => { const tone = mix(0xf8f1e0, 0xd9cdb2, rnd() ** 1.4); p.y += 0.012 * rnd(); h.stamp(kernel, lying(p, at, rnd, 0.039 + 0.007 * rnd(), 0.36), (x) => (x > 0.36 ? 0xfffaf0 : tone)); });
    m.raw('rice', h.done());
  },
  // 비틀어 세운 스파게티 다발. 곧은 가닥이 모여 허리가 잘록해진다
  파스타면: (m) => {
    const rnd = random(97), h = new Heap(), N = 380, R = 0.215, tall = 1.36, twist = 1.35, waist = R * Math.cos(twist / 2);
    for (let i = 0; i < N; i++) {
      const d = Math.sqrt((i + 0.5) / N) * R, a = i * 2.39996 + 0.1 * rnd(), end = (y: number, s: number) => new THREE.Vector3(Math.cos(a + (s * twist) / 2) * d + 0.006 * (rnd() - 0.5), y, Math.sin(a + (s * twist) / 2) * d + 0.006 * (rnd() - 0.5));
      strand(h, [end(0.004 * rnd(), -1), end(tall + 0.05 * (rnd() - 0.5) + (rnd() < 0.04 ? 0.03 : 0), 1)], 0.0098, 8, mix(0xe0a02c, 0xf0bc4c, rnd()), 0xf6d27c);
    }
    m.raw('pasta', h.done());
    const y = tall / 2, r = waist + 0.02, ring = (dy: number, lean: number) => new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return new THREE.Vector3(Math.cos(a) * r, y + dy + lean * Math.sin(a), Math.sin(a) * r); }), true);
    for (const [dy, lean] of [[-0.024, 0.006], [0, -0.004], [0.024, 0.005]]) twine(m, ring(dy, lean), 0.013, TAU * r, true);
    const wire = (points: number[][]) => new THREE.CatmullRomCurve3(points.map(([px, py, pz]) => new THREE.Vector3(px, y + py, r + pz)));
    for (const s of [-1, 1]) {
      twine(m, wire([[0, 0, 0.012], [0.06 * s, 0.035, 0.03], [0.135 * s, 0.03, 0.02], [0.14 * s, -0.02, 0.018], [0.07 * s, -0.018, 0.03], [0, 0, 0.02]]), 0.011, 0.4); // 리본 고리
      twine(m, wire([[0, 0, 0.016], [0.03 * s, -0.05, 0.026], [0.085 * s, -0.09, 0.02], [(0.12 + 0.01 * s) * s, -0.15, 0.016]]), 0.011, 0.22);
    }
    // 끈에 매단 종이 꼬리표
    m.name((px, py) => new THREE.Vector3(px + 0.012, y - 0.33 + py, r + 0.06 - 0.02 * (0.29 - py) + 0.02 * Math.cos(px * 9)), 8, 8);
    twine(m, wire([[0, 0, 0.02], [0.008, -0.035, 0.05], [0.012, -0.08, 0.075]]), 0.006, 0.1);
    m.kit('twine').add(new THREE.SphereGeometry(0.022, 14, 10).scale(1, 0.85, 0.8), 0x946a3a, place([0, y, r + 0.022]));
  },
  // 종이 띠를 두른 소면 한 단. 실처럼 가늘고 희다
  국수: (m) => {
    const rnd = random(101), h = new Heap(), L = 1.16, ry = 0.112, rz = 0.158, pitch = 0.0122, turn = place([0, 0, 0], [0, 0.5, 0]);
    const wide = (t: number) => 0.93 + 0.16 * Math.abs(t * 2 - 1) ** 2, spots: number[][] = [];
    for (let j = -14; j <= 14; j++) for (let i = -16; i <= 16; i++) { const z = (i + (j & 1) / 2) * pitch, y = j * pitch * 0.87; if ((y / ry) ** 2 + (z / rz) ** 2 < 1) spots.push([y, z]); }
    const lift = (y: number) => Math.max(0.0065, y + ry * 0.88); // 바닥에 닿은 쪽은 눌린다
    for (const [y, z] of spots) {
      const s = L * (1 + 0.03 * (rnd() - 0.5)) / 2, off = 0.014 * (rnd() - 0.5), w1 = 0.007 * (rnd() - 0.5), w2 = 0.007 * (rnd() - 0.5);
      strand(h, [0, 0.3, 0.7, 1].map((t, i) => new THREE.Vector3(lerp(-s, s, t) + off, lift(y * wide(t)) + (i === 1 ? w1 : i === 2 ? w2 : 0.5 * w1), z * wide(t) + (i === 1 ? w2 : i === 2 ? w1 : w2))), 0.0062, 6, mix(0xeaddc0, 0xf6ecd6, rnd()), 0xfff8e8);
    }
    m.raw('somyeon', h.done());
    const nx = 14, na = 80, p: number[] = [], index: number[] = [], half = 0.2; // 띠: 끝이 살짝 겹쳐 붙어 있다
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= na; j++) { const t = i / nx, a = lerp(-0.62, TAU - 0.4, j / na) + Math.PI / 2, lap = 0.006 * (j / na), x = lerp(-half, half, t), k = 0.95 + 0.006 * Math.sin(x * 30 + a * 3); p.push(x, Math.max(0.002, ry * 0.88 + Math.sin(a) * (ry * k + 0.008 + lap)), Math.cos(a) * (rz * k + 0.008 + lap)); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j; index.push(a, a + 1, a + na + 1, a + 1, a + na + 2, a + na + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
    m.kit('paper').add(g, (v) => mix(0xb59268, 0xa68258, noise(v.x * 9 + 4, v.z * 9 + v.y * 7)), turn);
    m.name((x, y) => { const a = 0.36 + y / 0.15; return new THREE.Vector3(x, ry * 0.88 + Math.sin(a) * (ry * 0.96 + 0.02), Math.cos(a) * (rz * 0.96 + 0.02)).applyMatrix4(turn); });
    m.shift('somyeon', turn);
  },
};

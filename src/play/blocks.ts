import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { relief } from '../core/surface';
import { type Hue, TAU, bell, fbm, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import { random } from '../world/noise';
import { turned } from './bottles';
import type { Make } from './pantry';
import { Heap, type Hill, STONE, bowl, cover, lit, make, smooth, strew } from './spices';

/** 장과 덩어리 여섯 가지: 그릇의 고추장, 옹기의 된장, 접시의 고추냉이, 버터, 구멍 난 치즈 조각, 두부. 글자와 포장은 없다 */
export type Block = 'gloss-paste' | 'paste' | 'mash' | 'onggi' | 'wax' | 'curd';
export const BLOCK: Record<Block, THREE.Material> = {
  'gloss-paste': lit(make({ roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.16, envMapIntensity: 0.6 }), 0.16),
  paste: lit(make({ roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.28 }), 0.1),
  mash: lit(make({ roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.35 }), 0.14),
  onggi: relief(make({ roughness: 0.36, clearcoat: 0.75, clearcoatRoughness: 0.16 }), 'stoneware'),
  wax: lit(make({ roughness: 0.44, clearcoat: 0.25, clearcoatRoughness: 0.4 }), 0.2),
  curd: lit(relief(make({ roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }), 'curd'), 0.24),
};

/** 숟가락으로 돌려 담은 장: 소용돌이 골과 가운데 뾰족한 끝 */
const swirl = (R: number, base: number, high: number, o: { turns: number; ridge: number; tip: number; seed: number; steep?: number }): Hill => (x, z) => {
  const d = Math.min(1, Math.hypot(x, z) / R), a = Math.atan2(z, x), s = a / TAU + (d ** 0.8) * o.turns + 0.12 * noise(x * 7 + o.seed, z * 7), w = Math.abs(s - Math.floor(s) - 0.5) * 2;
  return base + high * (1 - d ** (o.steep ?? 1.7)) + o.ridge * (w ** 1.6 - 0.4) * soft(d, 0.03, 0.3) * (1 - soft(d, 0.72, 1)) + o.tip * Math.exp(-(((x - 0.008) ** 2 + (z + 0.006) ** 2) / (R * 0.12) ** 2)) + 0.012 * (fbm(x * 13 + o.seed, z * 13) - 0.5) * (1 - d ** 4);
};

/** 모서리가 부드러운 상자. n은 면을 나눈 수, dent는 겉을 밀어 넣는 깊이다 */
const softBox = (w: number, h: number, d: number, r: number, n: [number, number, number], dent: (p: THREE.Vector3) => number, color: (p: THREE.Vector3) => Hue): THREE.BufferGeometry => {
  const b = new THREE.BoxGeometry(1, 1, 1, ...n), p = b.attributes.position, size = [w, h, d], q = new THREE.Vector3(), core = new THREE.Vector3(), out = new THREE.Vector3();
  const line = (t: number, k: number) => { const i = Math.round((t + 0.5) * n[k]), e = 3, L = size[k] / 2; return i <= e ? -L + r * (1 - Math.cos((i / e) * (Math.PI / 2))) : i >= n[k] - e ? L - r * (1 - Math.cos(((n[k] - i) / e) * (Math.PI / 2))) : lerp(-L + r, L - r, (i - e) / (n[k] - 2 * e)); };
  b.deleteAttribute('normal'); b.deleteAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    q.set(line(p.getX(i), 0), line(p.getY(i), 1), line(p.getZ(i), 2));
    core.set(THREE.MathUtils.clamp(q.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(q.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(q.z, -d / 2 + r, d / 2 - r));
    out.subVectors(q, core); if (out.lengthSq() < 1e-12) continue;
    out.normalize(); q.copy(core).addScaledVector(out, r); q.addScaledVector(out, -dent(q)); p.setXYZ(i, q.x, q.y, q.z);
  }
  const g = mergeVertices(b, 1e-5), v = g.attributes.position, c: number[] = [], t = new THREE.Color();
  for (let i = 0; i < v.count; i++) { t.set(color(q.fromBufferAttribute(v, i))); c.push(t.r, t.g, t.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g.toNonIndexed();
};
/** 두 변수로 짠 판 */
const panel = (nu: number, nv: number, at: (u: number, v: number) => THREE.Vector3, color: (u: number, v: number) => Hue, flip = false): THREE.BufferGeometry => {
  const p: number[] = [], c: number[] = [], index: number[] = [], t = new THREE.Color();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = at(i / nu, j / nv); p.push(q.x, q.y, q.z); t.set(color(i / nu, j / nv)); c.push(t.r, t.g, t.b); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; if (flip) index.push(a, a + 1, b, a + 1, b + 1, b); else index.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(index); g.computeVertexNormals();
  return g.toNonIndexed();
};

export const BLOCKS: Record<string, (m: Make) => void> = {
  // 윤기 도는 고추장을 돌려 담은 그릇
  고추장: (m) => {
    const at = swirl(0.264, 0.172, 0.085, { turns: 2, ridge: 0.05, tip: 0.05, seed: 3 });
    bowl(m, 0.3, 0.22, STONE, [0, 0, 0], false);
    cover(m, 'gloss-paste', 0.264, at, (x, z) => mix(mix(0x840a03, 0x6a0502, noise(x * 9 + 3, z * 9)), 0x9c1a05, 0.35 * noise(x * 90, z * 90)), undefined, 3);
  },
  // 콩알이 씹히는 된장. 손가락으로 그은 무늬가 있는 작은 옹기에 담았다
  된장: (m) => {
    const rnd = random(113), h = new Heap(), R = 0.262, at = swirl(R, 0.35, 0.09, { turns: 1.2, ridge: 0.036, tip: 0.02, seed: 9 });
    const pot = smooth([[0, 0.014], [0.18, 0.014], [0.2, 0], [0.215, 0.006], [0.245, 0.06], [0.305, 0.15], [0.33, 0.235], [0.318, 0.31], [0.288, 0.362], [0.286, 0.38], [0.308, 0.398], [0.322, 0.416], [0.318, 0.436], [0.3, 0.442], [0.282, 0.43], [0.27, 0.39], [0.272, 0.34], [0.29, 0.26], [0.2, 0.1], [0, 0.06]], 112);
    m.kit('onggi').add(turned(pot, 100), (p) => {
      const d = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z), wave = 0.225 + 0.026 * Math.sin(a * 6), hand = d > 0.3 ? Math.max(bell(p.y - wave, 0.012), 0.8 * bell(p.y - wave - 0.045, 0.009)) : 0, drip = noise(a * 5 + 9, 2) * 0.05;
      return mix(mix(mix(0x4a2410, 0x2e1408, noise(a * 3 + 5, p.y * 12)), 0x8a5426, 0.75 * hand), 0x7a4a26, 0.7 * (1 - soft(p.y, 0.012 + drip * 0.5, 0.03 + drip)) + 0.35 * soft(p.y, 0.43, 0.442));
    });
    cover(m, 'paste', R, at, (x, z) => mix(mix(0x8c561c, 0x6e3e10, noise(x * 11 + 3, z * 11)), 0xa87430, 0.5 * soft(noise(x * 38, z * 38), 0.55, 0.8)), undefined, 1.7);
    strew(34, R * 0.88, at, rnd, (p) => { // 덜 으깨진 콩
      const s = 0.012 + 0.014 * rnd(), g = new THREE.SphereGeometry(s, 9, 7);
      m.kit('gloss-paste').add(g, mix(0x8c5a20, 0xa87434, rnd()), place([p.x, p.y - s * 0.42, p.z], [rnd() * 3, rnd() * 6, 0], [1.25, 0.8, 1]));
    });
    strew(230, R, at, rnd, (p) => h.lump(p.setY(p.y - 0.004), 0.007 + 0.015 * rnd() ** 2, rnd, mix(0x7c4814, 0xa06a28, rnd())));
    m.raw('paste', h.done());
  },
  // 얕은 접시에 봉긋하게 올린 고추냉이
  고추냉이: (m) => {
    const R = 0.155, at = swirl(R, 0.04, 0.115, { turns: 1.6, ridge: 0.034, tip: 0.03, seed: 17, steep: 2.6 }), rnd = random(127), h = new Heap();
    const dish = smooth([[0, 0.014], [0.13, 0.014], [0.14, 0], [0.156, 0], [0.16, 0.016], [0.21, 0.03], [0.262, 0.062], [0.27, 0.074], [0.262, 0.078], [0.205, 0.046], [0.15, 0.034], [0, 0.03]], 48);
    m.kit('ceramic').add(new THREE.LatheGeometry(dish, 72), (p) => mix(mix(0xf1e7d4, 0xffffff, 0.16 * noise(p.x * 20, p.z * 20)), 0x9c6a3c, 0.6 * soft(p.y, 0.07, 0.077)));
    cover(m, 'mash', R, at, (x, z) => mix(mix(0x86a63a, 0x6d9030, noise(x * 16 + 3, z * 16)), 0xa8c05c, 0.6 * soft(noise(x * 70, z * 70), 0.55, 0.8)), (a) => 1 + 0.03 * Math.sin(a * 3 + 1) + 0.015 * Math.sin(a * 7), 2.4);
    strew(150, R * 0.96, at, rnd, (p) => h.lump(p.setY(p.y - 0.002), 0.005 + 0.009 * rnd() ** 2, rnd, mix(0x7c9c36, 0xa4bc58, rnd())));
    m.raw('mash', h.done());
  },
  // 칼로 한 조각 베어 낸 버터
  버터: (m) => {
    const tone = (p: THREE.Vector3) => mix(mix(0xffd362, 0xf8c348, noise(p.x * 5 + 3, p.y * 6 + p.z * 5)), 0xffe69a, 0.35 * soft(p.y, 0.1, 0.18));
    // 칼이 지나간 면에는 결이 세로로 남는다
    const drag = (p: THREE.Vector3) => 0.006 * (fbm(p.x * 4 + 5, p.z * 5 + p.y * 3) - 0.5) + (Math.abs(p.y) < 0.15 ? 0.0035 * (noise(p.z * 46 + 3, p.y * 3) - 0.5) : 0.0025 * (noise(p.x * 6, p.z * 50) - 0.5));
    m.raw('wax', softBox(0.66, 0.35, 0.4, 0.022, [34, 20, 44], drag, tone).applyMatrix4(place([-0.13, 0.175, -0.04], [0, 0.42, 0])));
    m.raw('wax', softBox(0.075, 0.345, 0.395, 0.014, [9, 20, 44], drag, tone).applyMatrix4(place([0.3, 0.166, 0.13], [0, 0.42, -0.0]).multiply(place([0, 0, 0], [0, 0, -0.42]))));
  },
  // 구멍이 숭숭 난 치즈 조각
  치즈: (m) => {
    const L = 0.98, H = 0.46, W = 0.36, holes: [number, number, number][] = [[-0.16, 0.3, 0.07], [0.16, 0.2, 0.1], [0.33, 0.36, 0.05], [-0.3, 0.14, 0.045], [0.0, 0.1, 0.045], [0.02, 0.39, 0.035], [0.37, 0.1, 0.04], [-0.06, 0.2, 0.022], [0.28, 0.045, 0.02], [-0.22, 0.41, 0.022]];
    const top: [number, number, number][] = [[0.2, 0.05, 0.065], [0.34, -0.14, 0.05], [0.02, -0.03, 0.045], [0.36, 0.2, 0.035], [-0.16, 0.02, 0.028], [0.12, -0.13, 0.03]];
    const dent = (list: [number, number, number][], x: number, y: number) => list.reduce((s, [a, b, r]) => { const k = Math.hypot(x - a, (y - b) * 1.06) / r; return s + (k < 1 ? r * 0.82 * Math.sqrt(1 - k * k) ** 0.8 : 0) - 0.12 * r * bell(k - 1.12, 0.12); }, 0);
    const half = (x: number) => lerp(0.012, W, (x + L / 2) / L), paste = (x: number, y: number, d: number) => mix(mix(mix(0xffd058, 0xf6bc3c, noise(x * 6 + 4, y * 7)), 0xffe08a, 0.3 * noise(x * 40, y * 40)), 0xc87c18, Math.min(0.75, Math.max(0, d) * 9));
    const g: THREE.BufferGeometry[] = [], X = (u: number) => (u - 0.5) * L, soften = (y: number) => 0.012 * (bell(y, 0.012) + bell(y - H, 0.012));
    for (const s of [1, -1]) g.push(panel(s > 0 ? 130 : 60, s > 0 ? 62 : 30, (u, v) => { const x = X(u), y = v * H; return new THREE.Vector3(x, y, s * (half(x) - dent(holes, s * x, y) * soft(half(x), 0.03, 0.16) - soften(y))); }, (u, v) => paste(X(u), v * H, dent(holes, s * X(u), v * H)), s < 0));
    for (const y of [0, H]) g.push(panel(y ? 100 : 12, y ? 60 : 6, (u, v) => { const x = X(u), z = lerp(-1, 1, v) * (half(x) - 0.012); return new THREE.Vector3(x, y - (y ? dent(top, x, z) * soft(half(x) - Math.abs(z), 0, 0.03) : 0), z); }, (u, v) => { const x = X(u); return paste(x, 3 + v, y ? dent(top, x, lerp(-1, 1, v) * half(x)) : 0); }, y > 0));
    // 볼록한 겉껍질
    g.push(panel(24, 40, (u, v) => { const t = lerp(-1, 1, v), y = u * H, round = 0.018 * (bell(y, 0.02) + bell(y - H, 0.02)); return new THREE.Vector3(L / 2 + 0.075 * (1 - t * t) - round, y, t * (W - 0.001 - soften(y))); }, (u, v) => mix(mix(0xe2a03c, 0xc98428, noise(v * 9 + 2, u * 6)), 0xf0be60, 0.4 * noise(v * 40, u * 30))));
    for (const y of [0.001, H - 0.0005]) g.push(panel(4, 40, (u, v) => { const t = lerp(-1, 1, v); return new THREE.Vector3(L / 2 + u * (0.075 * (1 - t * t) - 0.012), y, t * (W - 0.012)); }, (u) => mix(0xf6bc3c, 0xd08c30, soft(u, 0.55, 0.85)), y > 0.1));
    for (const k of g) m.raw('wax', k.applyMatrix4(place([0, 0, 0], [0, -0.42, 0])));
  },
  // 물기를 머금은 두부 한 모
  두부: (m) => {
    const cloth = (p: THREE.Vector3) => (p.y > 0.16 ? 0.0028 * (Math.sin(p.x * 120) * Math.sin(p.z * 120)) : 0);
    m.raw('curd', softBox(0.84, 0.36, 0.56, 0.034, [64, 24, 44], (p) => 0.02 * (fbm(p.x * 5 + 7, p.z * 5 + p.y * 6) - 0.5) + cloth(p) + 0.014 * soft(noise(p.x * 13 + 3, p.z * 13 + p.y * 9), 0.74, 0.86), (p) => mix(0xfff8e6, 0xf6ecd2, noise(p.x * 8 + 3, p.z * 8 + p.y * 8))).applyMatrix4(place([0, 0.18, 0], [0, 0.36, 0])));
  },
};

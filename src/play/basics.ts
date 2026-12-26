import * as THREE from 'three';
import { relief } from '../core/surface';
import { type Clay, type Hue, TAU, V, bell, clamp, fbm, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import { random } from '../world/noise';
import { turned } from './bottles';
import type { Make } from './pantry';
import { curve, frame } from './roots';
import { Heap, lit, make, smooth } from './spices';

/** 마지막 다섯 가지: 넓은 옹기 그릇의 포기김치, 겹쳐 놓은 김, 갈색 달걀 두 알, 한쪽을 자른 산형 식빵, 또띠아 더미. 받은 사진의 생김새를 따랐다 */
export type Basic = 'shell' | 'laver' | 'crust' | 'sponge' | 'griddle' | 'brine';
export const BASIC: Record<Basic, THREE.Material> = {
  shell: lit(relief(make({ roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.5 }), 'shell'), 0.08),
  laver: relief(make({ roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.35 }), 'laver'),
  crust: lit(relief(make({ roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.28 }), 'crust'), 0.1),
  sponge: lit(relief(make({ roughness: 0.95 }), 'sponge'), 0.2),
  griddle: lit(relief(make({ roughness: 0.78 }), 'griddle'), 0.13),
  brine: lit(make({ roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.06, envMapIntensity: 0.5 }), 0.05),
};

/** 두 변수로 짠 겉면. wrap이면 v의 끝과 처음이 이어진다 */
const weave = (nu: number, nv: number, wrap: boolean, at: (u: number, v: number) => THREE.Vector3, color: (u: number, v: number, p: THREE.Vector3) => Hue): THREE.BufferGeometry => {
  const p: number[] = [], c: number[] = [], index: number[] = [], t = new THREE.Color(), row = wrap ? nv : nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j < row; j++) { const q = at(i / nu, j / nv); p.push(q.x, q.y, q.z); t.set(color(i / nu, j / nv, q)); c.push(t.r, t.g, t.b); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * row + j, b = i * row + ((j + 1) % row); index.push(a, b, a + row, b, b + row, a + row); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(index); g.computeVertexNormals();
  return g;
};

// ── 김치
/** 배추 반의 반 포기. x축을 따라 누워 +x가 밑동, -x가 접어 넣은 잎이다 */
const HALF = 0.47, WIDE = [0.13, 0.205, 0.232, 0.235, 0.22, 0.185, 0.12], HIGH = [0.13, 0.215, 0.235, 0.225, 0.215, 0.195, 0.14];
const quarter = (c: Clay, m: Make, h: Heap, at: THREE.Matrix4, seed: number) => {
  const rnd = random(seed * 31), X = (t: number) => lerp(-HALF, HALF, t);
  /** 겉면의 자리. a는 옆에서 0, 꼭대기에서 반 바퀴의 절반 */
  const skin = (t: number, a: number, out = 0) => V(X(t), Math.sin(a) * (curve(t, HIGH) + out), Math.cos(a) * (curve(t, WIDE) + out));
  const red = (x: number, y: number): Hue => mix(0xa01a00, 0xcc4200, noise(x * 9 + seed, y * 5));
  c.within(at, () => {
    // 켜 사이에 든 양념
    c.sheet({ nu: 26, nv: 30, kind: 'rough', mark: 0.7, gloss: 0.42, flip: true, at: (u, v) => skin(lerp(0.06, 0.97, u), lerp(0, Math.PI, v), -0.03 + 0.03 * noise(u * 24, v * 15 + seed)), color: (u, v) => mix(red(u, v), 0x641000, 0.6 * noise(u * 16 + 3, v * 13)) });
    // 켜켜이 선 흰 줄기의 단면
    const n = 19;
    for (let k = 0; k < n; k++) {
      const base = lerp(0.02, Math.PI - 0.02, (k + 0.5 + 0.28 * (rnd() - 0.5)) / n), edge = k === 0 || k === n - 1, thick = edge ? 0.026 : 0.0075 + 0.007 * rnd(), tall = edge ? 0.024 : 0.026 + 0.012 * rnd(), from = 0.2 + 0.08 * rnd(), wob = rnd() * 6, lift = 0.004 + 0.018 * rnd();
      const line = (t: number) => base + (0.06 * Math.sin(t * 6 + wob) + 0.035 * Math.sin(t * 17 + wob * 2)) * (1 - soft(t, 0.75, 1)) + 0.05 * (noise(t * 4 + k, seed) - 0.5);
      c.sheet({ nu: 32, nv: 10, wrapV: true, kind: 'fiber', mark: 0.6, gloss: 0.8, thin: 0.3, coord: (u, v) => [u * 1.4, Math.cos(v * TAU) * 0.2 + k, Math.sin(v * TAU) * 0.2],
        at: (u, v) => { const t = lerp(from, 0.985, u), a = line(t), b = v * TAU, tip = soft(u, 0, 0.12) * (1 - 0.35 * soft(u, 0.9, 1)), w = thick * (0.65 + 0.6 * soft(t, 0.45, 0.95)) * tip, p = skin(t, a, lift - tall * 0.5 + tall * Math.cos(b) * tip + 0.008 * Math.sin(t * 13 + wob)), s = V(0, Math.cos(a), -Math.sin(a)); return p.addScaledVector(s, Math.sin(b) * w); },
        color: (u, v) => { const t = lerp(from, 1, u), top = Math.cos(v * TAU), smear = soft(noise(t * 7 + k * 3.1, v * 3 + seed) + 0.32 * noise(t * 26 + k, v * 9), 0.42, 0.74), pale = mix(mix(0xe08a38, 0xf4b468, noise(t * 5 + k, 3)), 0xc88c30, 0.5 * (1 - soft(t, 0.25, 0.5))); return mix(mix(pale, 0xd4500c, 0.85 * soft(noise(t * 5 + k * 7, seed + 2), 0.35, 0.75)), red(t, k), clamp(0.92 * smear + 0.85 * (1 - soft(top, -0.5, 0.6)), 0, 0.96)); } });
    }
    // 접어 덮은 푸른 잎: 쭈글쭈글하고 희끗한 잎맥이 길게 선다
    const vein = (t: number, a: number) => { const s = a * 3.6 + 0.8 * noise(t * 5, a * 2 + seed) + 0.5 * Math.sin(t * 5 + seed); return bell(Math.abs(s - Math.floor(s) - 0.5) * 2, 0.17); };
    c.sheet({ nu: 44, nv: 84, kind: 'fiber', mark: 0.5, gloss: 0.9, thin: 0.35, flip: true,
      at: (u, v) => { const a = lerp(0, Math.PI, v), stop = 0.4 + 0.09 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 8 + seed), t = lerp(0, stop, u), dome = Math.sqrt(clamp(1 - (1 - Math.min(1, u / 0.36)) ** 2, 0.0004, 1)), p = skin(Math.max(t, 0.06), a, 0.016 + 0.026 * vein(t, a) + 0.045 * (noise(t * 19 + seed, a * 6) - 0.5) + 0.02 * (noise(t * 44, a * 13 + seed) - 0.5) - 0.02 * soft(u, 0.9, 1)); return V(X(t) - 0.03 * dome, p.y * dome, p.z * dome); },
      color: (u, v) => { const a = lerp(0, Math.PI, v), t = u * 0.4, n1 = noise(t * 19 + seed, a * 6), leaf = mix(mix(0x36480a, 0x66701a, n1), 0xa06818, 0.55 * soft(noise(t * 6 + seed, a * 2.4), 0.45, 0.8)); return mix(mix(leaf, 0xdca850, 0.7 * vein(t, a)), red(t, a), 0.16 + 0.74 * soft(noise(t * 8 + 5, a * 3 + seed * 2) + 0.25 * noise(t * 40, a * 14), 0.5, 0.8)); } });
    // 네모지게 자른 밑동
    c.sheet({ nu: 22, nv: 34, wrapV: true, kind: 'fiber', mark: 0.25, gloss: 0.9, thin: 0.35, at: (u, v) => { const b = u * Math.PI, a = v * TAU, sq = (q: number, e: number) => Math.sign(q) * Math.abs(q) ** e; return V(HALF - 0.035 + 0.085 * -sq(Math.cos(b), 0.45), 0.082 + 0.082 * Math.sin(b) ** 0.6 * sq(Math.sin(a), 0.75), 0.125 * Math.sin(b) ** 0.6 * sq(Math.cos(a), 0.75)); },
      color: (u, v) => mix(mix(0xf0b868, 0xd88430, 0.8 * noise(u * 4 + seed, v * 6)), red(u, v), 0.12 + 0.76 * soft(noise(u * 7 + seed, Math.sin(v * TAU) * 2 + 4) + 0.2 * noise(u * 30, v * 30), 0.52, 0.8)) });
    // 쪽파 몇 조각
    for (let k = 0; k < 6; k++) { const t = 0.42 + 0.45 * rnd(), a = 0.5 + 2 * rnd(), p = skin(t, a, 0.014), s = 0.035 + 0.03 * rnd(), q = rnd() * 1.6 - 0.8; c.limb([[p.x - Math.cos(q) * s, p.y, p.z - Math.sin(q) * s], [p.x, p.y + 0.012, p.z], [p.x + Math.cos(q) * s, p.y, p.z + Math.sin(q) * s]], [0.01, 0.012, 0.01], mix(0x4a6410, 0x7c8420, rnd()), { rows: 4, sides: 6, flat: 0.5, gloss: 0.9 }); }
  });
  // 고춧가루와 다진 양념
  for (let k = 0; k < 420; k++) { const t = 0.12 + 0.86 * rnd(), a = 0.05 + 3 * rnd(); h.lump(skin(t, a, 0.006 + 0.02 * rnd()).applyMatrix4(at), 0.005 + 0.017 * rnd() ** 2.4, rnd, mix(0x8c1400, 0xc83c02, rnd())); }
};

// ── 달걀
/** 뾰족한 쪽이 +y인 알을 눕혀 바닥에 닿게 놓는다 */
const egg = (m: Make, at: [number, number], axis: THREE.Vector3, size: number, tone: [Hue, Hue], seed: number) => {
  const g = weave(44, 64, true, (u, v) => { const b = u * Math.PI, a = v * TAU, y = Math.cos(b), r = Math.sin(b) * 0.228 * (1 - 0.13 * y - 0.03 * y * y); return V(Math.cos(a) * r, y * 0.295, Math.sin(a) * r); }, (u, v) => mix(tone[0], tone[1], 0.7 * fbm(Math.cos(v * TAU) * 1.4 + 3 + seed, u * 4 + Math.sin(v * TAU)) + 0.35 * soft(u, 0.5, 1)));
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize())).scale(V(size, size, size)));
  g.computeBoundingBox();
  m.raw('shell', g.translate(at[0], -g.boundingBox!.min.y, at[1]));
};

// ── 식빵
const LOAF = 1.3, HUMPS = 7;
/** 빵의 단면. v는 한 바퀴, u는 길이 방향의 자리다 */
const slice = (u: number, v: number): [number, number] => {
  const a = v * TAU, x = Math.cos(a), y = Math.sin(a), sq = (q: number) => Math.sign(q) * Math.abs(q) ** 0.36, s = u * HUMPS, hump = Math.abs(Math.sin(s * Math.PI)) ** 0.7, seam = 1 - soft(hump, 0, 0.85);
  let z = sq(x) * 0.285, h = 0.27 + sq(y) * 0.27;
  const up = soft(h, 0.36, 0.52), n = Math.floor(s);
  if (y > 0) h += up * (0.16 * Math.max(0, 1 - (z / 0.285) ** 2) ** 0.62 + 0.025 * noise(n * 3.7, 2) - 0.1 * seam - 0.02 * bell(z - 0.03, 0.05) * hump);
  z *= 1 + 0.12 * up * (1 - 0.85 * seam) - 0.022 * seam * (1 - up) - 0.012 * bell(h - 0.385, 0.03) + 0.03 * soft(0.5 - h, 0, 0.5) * -1;
  return [z + 0.006 * (noise(u * 12, v * 9) - 0.5), Math.max(0, h + (h < 0.05 ? 0.004 : 0.008) * (noise(u * 9 + 4, v * 11) - 0.5))];
};
const loaf = (m: Make) => {
  const turn = place([0, 0, 0], [0, 0.6, 0]);
  m.raw('crust', weave(150, 110, true, (u, v) => { const [z, y] = slice(Math.min(u, 0.985), v), end = Math.sqrt(1 - clamp((u - 0.955) / 0.045, 0, 0.98) ** 2), k = lerp(0.8, 1, end); return V((u - 0.5) * LOAF, 0.3 + (y - 0.3) * k, z * k); }, (u, v, p) => {
    const s = u * HUMPS, seam = 1 - soft(Math.abs(Math.sin(s * Math.PI)) ** 0.55, 0, 0.62), n = noise(u * 14, v * 14), line = 0.47 + 0.035 * (noise(u * 11 + 2, 5) - 0.5) - 0.04 * (1 - seam), top = soft(p.y, line - 0.02, line + 0.1);
    const side = mix(mix(0xd08c40, 0xba7028, n), 0xe8b878, 0.7 * soft(p.y, 0.16, 0.36) + 0.12), torn = mix(0xffecc8, 0xf0cc94, noise(u * 60, p.y * 14)), baked = mix(mix(0xb8640e, 0x6c2602, soft(p.y, 0.53, 0.66)), 0xcc7a24, 0.35 * n);
    return mix(mix(mix(side, torn, soft(p.y, 0.32, 0.41)), baked, top * (1 - 0.35 * seam)), top > 0.5 ? 0xc47a2c : 0xf0cc90, (top > 0.5 ? 0.6 : 0.34) * seam);
  }).applyMatrix4(turn));
  // 자른 면: 결이 고운 흰 속살과 얇은 껍질
  m.raw('sponge', weave(22, 110, true, (u, v) => { const [z, y] = slice(0, v), k = Math.min(1, u * 1.02); return V(-LOAF / 2 + 0.001 - 0.006 * Math.sin(Math.min(1, k * 1.0) * Math.PI) - 0.004 * (1 - u), lerp(0.32, y, k), z * k); }, (u, v) => mix(mix(0xfff0cc, 0xf8dcaa, 0.6 * noise(u * 5 + 2, Math.sin(v * TAU) * 3 + 4)), 0xc4803c, soft(u, 0.93, 1))).applyMatrix4(turn));
};

// ── 또띠아
const tortillas = (m: Make) => {
  const n = 12, step = 0.036;
  for (let k = 0; k < n; k++) {
    const last = k === n - 1, R = 0.52 + 0.035 * noise(k * 2.7, 4), dx = 0.05 * (noise(k * 1.9, 1) - 0.5), dz = 0.05 * (noise(k * 2.3, 7) - 0.5);
    const rim = (a: number) => R * (1 + 0.028 * Math.sin(a * 2 + k * 2) + 0.008 * Math.sin(a * 5 + k) + 0.02 * (noise(Math.cos(a) * 5 + k * 3, Math.sin(a) * 5 + 6) - 0.5));
    const wave = (a: number, q: number) => q ** 3 * (0.018 * Math.sin(a * 2 + 0.7) + 0.011 * Math.sin(a * 3 + k * 1.3) + 0.006 * Math.sin(a * 7 + k * 2.1) - 0.012);
    // 아래 장들은 가장자리만 보인다
    m.raw('griddle', weave(last ? 46 : 9, last ? 132 : 104, true, (u, v) => {
      const a = v * TAU, flat = last ? 0.93 : 0.62, q = u < flat ? lerp(last ? 0 : 0.66, 0.985, u / flat) : lerp(1, last ? 0.9 : 0.8, (u - flat) / (1 - flat)), r = rim(a) * q, under = u >= flat && q < 0.999 ? 0.02 : u >= flat ? 0.01 : 0, x = Math.cos(a) * r + dx, z = Math.sin(a) * r + dz;
      return V(x, 0.024 + k * step + wave(a, q) - under + (last ? 0.012 * (fbm(x * 8, z * 8) - 0.5) : 0), z);
    }, (_u, _v, p) => mix(mix(mix(0xf6d08c, 0xe4a850, noise(p.x * 6 + k * 5, p.z * 6 + 4)), 0xcc8430, 0.5 * soft(Math.hypot(p.x, p.z) / R, 0.86, 1.02) * noise(p.x * 11 + k, p.z * 11 + 9)), 0xf0b428, k % 4 === 1 ? 0.5 : 0)));
  }
};

export const BASICS: Record<string, (m: Make) => void> = {
  // 넓은 옹기 그릇에 담은 포기김치. 바닥에 붉은 국물이 고여 있다
  김치: (m) => {
    const pot = smooth([[0, 0.014], [0.36, 0.014], [0.38, 0], [0.42, 0], [0.44, 0.02], [0.56, 0.1], [0.655, 0.2], [0.69, 0.262], [0.714, 0.276], [0.714, 0.298], [0.69, 0.308], [0.664, 0.294], [0.625, 0.205], [0.53, 0.115], [0.4, 0.06], [0, 0.05]], 84);
    m.kit('onggi').add(turned(pot, 110), (p) => { const d = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z), inside = p.y > 0.045 && d < (p.y < 0.115 ? lerp(0.36, 0.53, (p.y - 0.05) / 0.065) : p.y < 0.205 ? lerp(0.53, 0.625, (p.y - 0.115) / 0.09) : lerp(0.625, 0.664, (p.y - 0.205) / 0.095)) + 0.016; return mix(inside ? mix(mix(0xc89858, 0xa87434, noise(a * 5, p.y * 20)), 0x6c3a18, 0.7 * soft(p.y + 0.02 * noise(a * 9, 3), 0.255, 0.285)) : mix(mix(0x4c2612, 0x2c1408, noise(a * 3 + 5, p.y * 12)), 0x8a5426, 0.6 * bell(p.y - 0.14 - 0.012 * Math.sin(a * 7), 0.014)), 0x7c4c26, 0.45 * soft(p.y, 0.3, 0.314)); });
    m.raw('brine', weave(20, 64, true, (u, v) => { const a = v * TAU, r = u * 0.6; return V(Math.cos(a) * r, 0.165 + 0.004 * noise(Math.cos(a) * r * 14, Math.sin(a) * r * 14), Math.sin(a) * r); }, (u, v) => mix(0x6c0e00, 0x942400, noise(u * 9, Math.sin(v * TAU) * 4 + 5))));
    const h = new Heap();
    m.food((c) => {
      quarter(c, m, h, frame([0.03, 0.2, -0.22], V(0.95, 0.0, 0.24), V(0, 1, 0.28)).scale(V(1.12, 1.12, 1.08)), 4);
      quarter(c, m, h, frame([-0.06, 0.2, 0.17], V(0.95, 0.0, 0.24), V(0, 1, 0.34)).scale(V(1.12, 1.12, 1.04)), 1);
    });
    m.raw('gloss-paste', h.done());
  },
  김: (m) => {
    const n = 5, W = 1.0, D = 0.66;
    for (let k = 0; k < n; k++) {
      const last = k === n - 1, ragged = (s: number, q: number) => 0.012 * (noise(q * 16 + k * 5, s * 3 + 9) - 0.5) + 0.006 * (noise(q * 50, s + k) - 0.5);
      m.raw('laver', weave(last ? 76 : 48, last ? 54 : 34, false, (u, v) => {
        const x = (u - 0.5) * W, z = (v - 0.5) * D, ex = Math.abs(u - 0.5) * 2, ez = Math.abs(v - 0.5) * 2, e = Math.max(ex, ez);
        return V(x + Math.sign(x) * ex ** 8 * ragged(1, v), 0.022 + k * 0.056 + 0.018 * (fbm(x * 6 + k * 4, z * 6 + 3) - 0.5) + 0.011 * (noise(x * 21 + k * 3, z * 21) - 0.5) + e ** 4 * (0.009 * Math.sin(x * 6 + z * 7 + k * 2.2) + 0.004), z + Math.sign(z) * ez ** 8 * ragged(2, u));
      }, (u, v) => { const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return mix(mix(0x14280a, 0x24400f, noise(u * 12 + k, v * 9)), 0x6c8410, soft(e, 0.86, 1) * soft(noise(u * 24 + k * 3, v * 17), 0.4, 0.8)); }).applyMatrix4(place([0.014 * Math.sin(k * 2.3), 0, 0.014 * Math.cos(k * 3.1)], [0, 0.42 + 0.025 * Math.sin(k * 4), 0])));
    }
  },
  달걀: (m) => {
    egg(m, [0.21, -0.15], V(-0.32, 0.86, -0.2), 0.98, [0xc87a3a, 0xa85a20], 5);
    egg(m, [-0.17, 0.12], V(-0.8, 0.34, 0.1), 1, [0xdca06a, 0xbc7a44], 1);
  },
  빵: loaf,
  또띠아: tortillas,
};

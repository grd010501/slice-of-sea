import * as THREE from 'three';
import { place } from '../props/kit';
import { Clay, type Finish, type Hue, type P3, TAU, V, bell, lerp, mix, noise, soft } from './clay';

/** 껍데기 한 장. umbo(꼭지)에서 바깥으로 자라난 모양이라 성장선이 꼭지로 모인다 */
interface Valve {
  /** 둘레의 한 점 (x 좌우, z 앞뒤). 앞(+z)이 벌어지는 쪽 */
  rim: (a: number) => [number, number];
  umbo: [number, number];
  /** 자란 정도 r에 따른 높이. 꼭지 0에서 둘레 1 */
  rise: (r: number, a: number) => number;
  thick: number;
  wave?: (r: number, a: number) => number; // 겉의 골
  outside: (r: number, a: number) => Hue;
  inside: (r: number, a: number) => Hue;
  finish: Finish;
  inner?: Finish;
  hinge: number; // 경첩의 z
  pattern?: number; // 천막 무늬의 씨앗
}
function valve(c: Clay, o: Valve, side: 1 | -1, open: number, rest = 0): void {
  const cols = 64;
  const at = (r: number, a: number, inner: boolean): THREE.Vector3 => {
    const [x, z] = o.rim(a), k = inner ? r * 0.985 : r, sink = inner ? o.thick * soft(1 - r, 0, 0.12) : 0, w = o.wave?.(r, a) ?? 0;
    const y = o.rise(r, a) - (inner ? o.thick * soft(1 - r, 0, 0.12) : 0) + w * (inner ? 0.5 : 1);
    return V(lerp(o.umbo[0], x, k) - Math.sign(x) * sink * 0.4 * r, Math.max(inner ? 0.002 : 0.004, y) * side, lerp(o.umbo[1], z, k) + sink * (z < 0 ? 0.9 : -0.3));
  };
  // 바깥 면 → 입술 → 안쪽 면을 한 장으로 잇는다. 뒤쪽 경첩을 축으로 벌어진다
  const surface = (angle: number) => (u: number, v: number) => {
    const t = u * 2, inner = t > 1, r = inner ? 2 - t : t, p = at(Math.max(r, 0.0001) ** 0.8, v * TAU + Math.PI, inner);
    p.z -= o.hinge;
    return p.applyAxisAngle(V(1, 0, 0), -angle * side).add(V(0, 0, o.hinge));
  };
  const paint = (u: number, v: number) => { const t = u * 2; return t <= 1.0 ? o.outside(t ** 0.8, v * TAU + Math.PI) : o.inside(Math.max(0, 2 - t) ** 0.8, v * TAU + Math.PI); };
  const half = (from: number, to: number, f: Finish, coord: (u: number, v: number) => P3) => {
    const map = (u: number) => lerp(from, to, u);
    c.sheet({ ...f, nu: from ? 8 : 20, nv: cols, wrapV: true, flip: side < 0, at: (u, v) => surface(rest)(map(u), v), done: (u, v) => surface(open)(map(u), v), color: (u, v) => paint(map(u) + (from > 0 ? 1e-6 : 0), v), coord });
  };
  half(0, 0.5, o.finish, (u, v) => [v, u ** 0.8, o.pattern ?? 0]);
  half(0.5, 1, { kind: 'smooth', gloss: 0.85, thin: 0.1, ...o.inner }, (u, v) => { const p = at((1 - u) ** 0.8, v * TAU + Math.PI, true); return [p.x, p.y, p.z]; });
}

/** 바지락: 한쪽으로 치우친 부채꼴. 껍데기마다 무늬가 다르다 */
export function clam(seed = 0): THREE.BufferGeometry {
  const c = new Clay(), dark = [0x5a4636, 0x3f4650, 0x6a4a34][seed % 3], pale = [0xe6d6b8, 0xcfcabc, 0xe2c69c][seed % 3];
  const rim = (a: number): [number, number] => {
    const x = Math.sin(a), z = Math.cos(a), back = Math.max(0, -z);
    // 앞은 둥글고, 한쪽 끝은 길게 뻗고, 꼭지 쪽은 어깨가 처진다
    return [x * (0.5 + 0.075 * (x < 0 ? -x : 0) + 0.02 * z) * (1 - 0.16 * back ** 2), z * (z > 0 ? 0.365 : 0.31) + 0.045 * x - 0.05 * Math.max(0, Math.abs(x) - 0.6)];
  };
  const umbo: [number, number] = [0.13, -0.262];
  const shape: Omit<Valve, 'outside'> = {
    rim, umbo, thick: 0.022, pattern: 1 + seed * 2.3, hinge: -0.31,
    // 꼭지는 경첩 바로 위에 부리처럼 솟고, 앞으로 갈수록 불룩하다
    rise: (r, a) => { const front = 0.5 + 0.5 * Math.cos(a); return 0.15 * (1 - r ** 2.2) ** 0.6 + 0.125 * front * Math.sin(Math.PI * Math.min(1, r) ** 0.82) ** 0.9 * (1 - 0.12 * Math.sin(a)) + 0.004; },
    wave: (r) => 0.0035 * Math.sin(r * 58 + 2 * Math.sin(r * 9)) * soft(r, 0.1, 0.4) * soft(1 - r, 0, 0.06),
    inside: (r, a) => mix(0xfffaf0, 0x9a6aa8, soft(r, 0.72, 0.98) * soft(-Math.sin(a + 0.4), 0.05, 0.8) * 0.85),
    finish: { kind: 'growth', gloss: 0.62, mark: 1 }, inner: { kind: 'nacre', gloss: 0.92, thin: 0.1, mark: 0.35 },
  };
  const paint = (r: number, a: number) => { // 지그재그 천막 무늬와 햇살 무늬
        const ray = soft(noise(Math.sin(a) * 2.6 + seed * 3.1 + 5, Math.cos(a) * 2 + 4), 0.42, 0.7), k = ray * soft(r, 0.1, 0.4);
    return mix(mix(mix(pale, 0xb98a5c, 0.55 * noise(Math.sin(a) * 2 + 7, r * 4 + seed)), dark, k * 0.5), 0xfff6e4, 0.55 * (1 - soft(r, 0.02, 0.2)));
  };
  valve(c, { ...shape, outside: paint }, -1, 0);
  valve(c, { ...shape, outside: (r, a) => paint(r, a + 0.3) }, 1, 0.92, 0.015);
  // 경첩의 질긴 띠
  c.limb([[-0.03, 0.01, -0.335], [0.06, 0.035, -0.35], [0.2, 0.012, -0.33]], [0.012, 0.022, 0.01], 0x4a3020, { kind: 'rough', gloss: 0.3, mark: 0.4, rows: 10 });
  // 속살: 날것은 껍데기 안에 납작하게 숨어 있고, 익으면 통통하게 부푼다
  const tuck = place([0.0, -0.02, -0.02], [0, 0, 0], [0.7, 0.16, 0.7]), plump = place([-0.01, 0.0, 0.015]);
  c.within(tuck, () => {
    // 통통한 몸통. 앞쪽에 도톰한 발이 접혀 있고 그 경계가 골로 파인다
    const fold = (x: number, z: number) => Math.exp(-(((z - 0.28 - 0.35 * x * x) / 0.1) ** 2)), meat = (p: THREE.Vector3) => mix(mix(0xf8d9a6, 0xf2ae64, soft(p.z, 0.25, 0.8) * 0.8 + 0.25 * noise(p.x * 4 + 3, p.z * 4)), 0xc8823e, 0.55 * fold(p.x, p.z) * soft(p.y, 0, 0.6));
    c.ball([0.02, 0.01, 0], [0.34, 0.135, 0.225], (p) => mix(meat(p), 0xe4c4a4, 0.6), { kind: 'fiber', gloss: 0.97, thin: 0.65, mark: 0.5, seg: 40, lump: (p) => 0.1 * noise(p.x * 3 + 5, p.z * 3) - 0.13 * fold(p.x, p.z) * soft(p.y, 0, 0.7) + 0.07 * soft(p.z, 0.3, 0.7), cooked: meat });
    for (const [x, z] of [[-0.29, 0.055], [-0.31, -0.035]]) // 수관 두 개: 끝이 오므라든 짧은 대롱
      c.limb([[x + 0.12, 0.03, z - 0.01], [x + 0.03, 0.055, z], [x - 0.05, 0.05, z + 0.025]], [0.05, 0.043, 0.03], 0xe8c094, { gloss: 0.95, thin: 0.5, cooked: (t) => mix(0xf4c88e, 0xa06c42, soft(t, 0.6, 1) * 0.8), sides: 14, rows: 12 });
    // 외투막: 둘레를 두른 도톰하고 물결치는 살
    c.blade({ nu: 120, nw: 3, wrap: true, at: (u, w) => { const a = u * TAU, [x, z] = rim(a), wave = Math.sin(a * 11 + 1.4 * Math.sin(a * 3)), k = 0.6 + 0.27 * w + 0.018 * w * wave; return V(x * k, -0.03 + 0.03 * w * wave + 0.025 * w, z * k + 0.01); }, thick: (_, w) => 0.026 * (1 - 0.45 * w ** 2), color: () => 0xe9cda6, cooked: (u, w) => mix(0xf6cf98, 0xb07842, soft(w, 0.45, 1) * (0.5 + 0.3 * Math.sin(u * 40))), gloss: 0.96, thin: 0.6 });
  }, plump);
  return c.done();
}

/** 홍합: 한쪽 끝이 뾰족한 물방울 모양의 검푸른 껍데기와 주황빛 살 */
export function mussel(seed = 0): THREE.BufferGeometry {
  const c = new Clay();
  const rim = (a: number): [number, number] => { const x = Math.sin(a), z = Math.cos(a), far = 0.5 + 0.5 * x; return [x * 0.5, z * (0.09 + 0.15 * far ** 0.75) * (z < 0 ? 0.82 : 1.06) + 0.03 * Math.sin(x * 2.2)]; };
  const shape: Omit<Valve, 'inside'> = {
    rim, umbo: [-0.43, -0.03], thick: 0.02, hinge: -0.12,
    rise: (r, a) => { const far = 0.5 + 0.5 * Math.sin(a); return 0.06 * (1 - r * r) ** 0.6 + 0.12 * (0.45 + 0.55 * far) * Math.sin(Math.PI * Math.min(1, r) ** 0.9) ** 0.8 + 0.004; },
    outside: (r, a) => mix(mix(0x10121c, 0x2c3a5c, 0.45 * noise(r * 6 + seed, Math.sin(a) * 3)), 0x6a5038, 0.65 * (1 - soft(r, 0.05, 0.3))),
    finish: { kind: 'growth', gloss: 0.9, mark: 0.55 }, inner: { kind: 'nacre', gloss: 0.95, mark: 0.6 },
  };
  const inside = (r: number) => mix(0xdfe6ee, 0x27304e, soft(r, 0.72, 0.96));
  valve(c, { ...shape, inside }, -1, 0);
  valve(c, { ...shape, inside }, 1, 0.98, 0.02);
  const body = (p: THREE.Vector3) => mix(0xf4a04c, 0xd96a24, soft(noise(p.x * 3 + seed, p.z * 4), 0.3, 0.75) * 0.7 + 0.3 * soft(-p.x, 0.2, 0.9));
  c.within(place([0.06, -0.015, 0], [0, 0, 0], [0.7, 0.14, 0.6]), () => {
    c.ball([0.03, 0, 0], [0.34, 0.115, 0.125], (p) => mix(body(p), 0xc89a78, 0.4), { kind: 'fiber', gloss: 0.97, thin: 0.6, mark: 0.4, seg: 32, cooked: body, lump: (p) => 0.13 * Math.sin(p.x * 4 + 1) * p.z - 0.2 * Math.exp(-((p.z / 0.16) ** 2)) * soft(p.y, 0.2, 0.9) * soft(p.x, -0.7, 0) });
    c.blade({ nu: 90, nw: 3, wrap: true, at: (u, w) => { const a = u * TAU, [x, z] = rim(a), k = 0.68 + 0.22 * w; return V(x * k + 0.03, -0.02 + 0.028 * w * (1 + Math.sin(a * 15)), z * k); }, thick: () => 0.017, color: () => 0xa87a5a, cooked: (_, w) => mix(0xe8954a, 0x3a2a28, soft(w, 0.4, 1) * 0.85), gloss: 0.96, thin: 0.4 });
    c.limb([[-0.22, 0.03, 0.02], [-0.32, 0.05, 0.03], [-0.4, 0.03, 0.05]], [0.03, 0.02, 0.006], 0x4a3828, { gloss: 0.7, cooked: 0x4a3420, rows: 8 }); // 족사가 붙던 자리
  }, place([0.03, 0.0, 0.0]));
  return c.done();
}

/** 가리비: 부챗살 골이 팬 껍데기 위에 통통한 관자와 주황 알 */
export function scallop(shell = true, seed = 0): THREE.BufferGeometry {
  const c = new Clay(), N = 17;
  const rib = (a: number) => Math.cos(a * N) * soft(Math.cos(a), -0.9, -0.55);
  const rim = (a: number): [number, number] => { const x = Math.sin(a), z = Math.cos(a), k = 1 + 0.022 * rib(a); return [x * 0.5 * k * (1 - 0.12 * Math.max(0, -z)), (z > 0 ? z * 0.44 : z * 0.42 + 0.1 * Math.max(0, -z - 0.86)) * k]; };
  if (shell) {
    const tone = [0xf08a72, 0xe8a05c, 0xd8749a][seed % 3];
    valve(c, {
      rim, umbo: [0, -0.4], thick: 0.016, hinge: -0.4, rise: (r) => 0.13 * Math.sin(Math.PI * Math.min(1, 0.14 + 0.86 * r)) ** 0.75 + 0.004, wave: (r, a) => 0.017 * rib(a) * soft(r, 0.05, 0.5),
      outside: (r, a) => mix(mix(tone, 0xfff0e0, 0.5 + 0.5 * Math.sin(r * 21)), 0xfff6ea, 0.35 * (0.5 + 0.5 * rib(a))), inside: (r, a) => mix(0xfffaf4, tone, 0.75 * soft(r, 0.74, 1) + 0.1 * rib(a)),
      finish: { kind: 'growth', gloss: 0.5, mark: 0.7 }, inner: { kind: 'nacre', gloss: 0.85, mark: 0.22 },
    }, -1, 0);
    for (const s of [-1, 1]) c.blade({ nu: 8, nw: 6, at: (u, w) => V(s * (0.02 + w * 0.2), -0.02 + 0.014 * Math.cos(w * 14) * w, -0.41 + u * (0.13 - 0.05 * w)), thick: () => 0.012, color: (_, w) => mix(0xfff0e4, tone, w * 0.6), kind: 'growth', gloss: 0.5, mark: 0.4 }); // 귀
  }
  const base = shell ? -0.045 : 0.1;
  // 관자: 세로결이 있는 도톰한 원기둥. 굽히면 윗면이 노릇해지고 옆이 살짝 갈라진다
  const puck = (grow: number) => (u: number, v: number) => {
    const a = v * TAU, k = u * 3, wob = 1 + 0.025 * Math.sin(a * 3 + seed) + 0.012 * Math.sin(a * 22) * soft(k, 0.8, 1.2) * soft(2.6 - k, 0, 0.5);
    const [r, y] = k < 1 ? [Math.sin((k * Math.PI) / 2) ** 0.9 * 0.86, 0.5 + 0.03 * Math.cos(k * 2)] : k < 2 ? [0.86 + 0.14 * Math.sin((k - 1) * Math.PI) ** 0.7, 0.5 - (k - 1)] : [0.86 * (3 - k), -0.5];
    return V(Math.cos(a) * r * 0.185 * wob * grow, base + 0.09 + y * 0.18 * (2 - grow), Math.sin(a) * r * 0.185 * wob * grow + 0.02);
  };
  c.sheet({ nu: 30, nv: 44, wrapV: true, flip: true, at: puck(1), done: puck(0.94), color: () => 0xfbead6, cooked: (u) => mix(0xfff2dc, 0xc97c30, soft(0.36 - u, 0, 0.1) * 0.85), kind: 'fiber', gloss: 0.94, thin: 0.55, mark: 0.7, coord: (_, v, p) => [Math.sin(v * TAU), p.x * 1.5, p.z * 1.5] });
  if (shell) {
    c.limb([[-0.2, base + 0.07, -0.08], [-0.27, base + 0.08, 0.07], [-0.19, base + 0.08, 0.22], [-0.02, base + 0.07, 0.28], [0.1, base + 0.06, 0.26]], [0.035, 0.065, 0.075, 0.055, 0.015], 0xf28c50, { kind: 'fiber', mark: 0.4, gloss: 0.96, thin: 0.5, cooked: (t) => mix(0xf57a2c, 0xe8552a, t), sides: 16, rows: 28, flat: 0.75 }); // 알
    c.blade({ nu: 130, nw: 3, wrap: true, at: (u, w) => { const a = u * TAU, [x, z] = rim(a), k = 0.62 + 0.22 * w; return V(x * k, base - 0.005 + 0.035 * w + 0.018 * w * Math.sin(a * 23), z * k); }, thick: () => 0.016, color: (_, w) => mix(0xe8cdb0, 0x9a7a68, w * 0.7), cooked: (_, w) => mix(0xeec48e, 0x7a4a2c, w * 0.75), gloss: 0.94, thin: 0.5 });
  }
  return c.done();
}

/** 굴: 켜켜이 거친 껍데기와 우윳빛 살 */
export function oyster(shell = true, seed = 0): THREE.BufferGeometry {
  const c = new Clay();
  const rim = (a: number): [number, number] => { const x = Math.sin(a), z = Math.cos(a), k = 1 + 0.06 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 7 + 1 + seed) + 0.03 * Math.sin(a * 13); return [x * 0.29 * k * (0.78 + 0.24 * soft(z, -0.9, 0.4)), z * 0.47 * k]; };
  if (shell) valve(c, {
    rim, umbo: [0.03, -0.42], thick: 0.034, hinge: -0.44, rise: (r) => 0.15 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * r)) ** 0.7 + 0.004,
    wave: (r, a) => (0.02 * Math.abs(Math.sin(r * 17 + 1.3 * noise(Math.sin(a) * 3 + 4, Math.cos(a) * 3 + seed))) + 0.016 * noise(Math.sin(a) * 9 + 9, r * 9 + Math.cos(a) * 9)) * soft(r, 0.1, 0.4),
    outside: (r, a) => mix(mix(0x5a5850, 0xc8bfa8, noise(Math.sin(a) * 5 + 6, r * 13 + Math.cos(a) * 2)), 0x3f4a44, 0.3 * noise(r * 20, a)), inside: (r, a) => mix(mix(0xf8f6ee, 0xd8dcd8, 0.5 * noise(Math.sin(a) * 3 + 5, r * 5)), 0x6a6460, 0.75 * soft(r, 0.86, 1)),
    finish: { kind: 'rough', gloss: 0.25, mark: 1 }, inner: { kind: 'nacre', gloss: 0.92, mark: 0.5 },
  }, -1, 0);
  const y = shell ? -0.035 : 0.075, fat = shell ? 1 : 1.25;
  const flesh = (p: THREE.Vector3) => mix(0xf6efdc, 0xc6c8b0, soft(noise(p.x * 3 + seed, p.z * 3 + 2), 0.35, 0.8) * 0.8);
  c.ball([0, y, 0.0], [0.155, 0.055 * fat, 0.27], (p) => mix(flesh(p), 0xb4b8a8, 0.35), { kind: 'smooth', gloss: 1, thin: 0.75, seg: 36, grown: 1.03, cooked: (p) => mix(flesh(p), 0xfff2d8, 0.55), lump: (p) => 0.22 * noise(p.x * 2.4 + 3 + seed, p.z * 3.4) + 0.08 * Math.sin(p.z * 9) * p.x - 0.1 });
  const frill = (curl: number) => (u: number, w: number) => { const a = u * TAU, k = 0.8 + (0.36 - 0.12 * curl) * w, wave = Math.sin(a * 14 + 2 * Math.sin(a * 2 + seed)); return V(Math.sin(a) * 0.165 * k, y - 0.012 + (0.022 + 0.04 * curl) * w + 0.014 * w * wave, Math.cos(a) * 0.285 * k); };
  c.blade({ nu: 130, nw: 4, wrap: true, at: frill(0), done: frill(1), thick: (_, w) => 0.014 * (1 - 0.4 * w), color: (_, w) => mix(0xd4d2c0, 0x2c2a2c, soft(w, 0.4, 0.95) * 0.9), cooked: (_, w) => mix(0xf0e6cc, 0x3f3632, soft(w, 0.55, 1) * 0.85), gloss: 1, thin: 0.6 });
  return c.done();
}

/** 전복. up이면 살이 위로 오게 뒤집은 모습: 진주빛 안쪽, 주름진 가장자리, 벌집 칼집 */
export function abalone(up = true, shell = true): THREE.BufferGeometry {
  const c = new Clay(), flip = up ? -1 : 1;
  const rim = (a: number): [number, number] => { const x = Math.sin(a), z = Math.cos(a); return [x * 0.5 * (1 + 0.05 * z), z * 0.355 * (1 + 0.09 * x) + 0.015 * Math.sin(a * 2)]; };
  if (shell) {
    const swirl = (r: number, a: number) => 0.5 + 0.5 * Math.sin(r * 13 + a * 1.0);
    valve(c, {
      rim, umbo: [-0.27, -0.07], thick: 0.02, hinge: -0.35, rise: (r, a) => 0.05 * (1 - r * r) + 0.15 * Math.sin(Math.PI * Math.min(1, 0.32 + 0.68 * r)) ** 0.62 * (1 - 0.1 * Math.sin(a)) + 0.004,
      wave: (r, a) => 0.013 * swirl(r, a) * soft(r, 0.05, 0.3) * soft(1 - r, 0, 0.08) + 0.014 * noise(Math.sin(a) * 6 + 8, r * 9 + Math.cos(a) * 5) * soft(1 - r, 0, 0.1),
      outside: (r, a) => mix(mix(0x7c4432, 0x4f6a52, noise(Math.sin(a) * 3 + 5, r * 6 + Math.cos(a) * 2)), 0xc88f72, 0.4 * swirl(r, a)), inside: (r) => mix(0xf0f4f0, 0x8fd0c4, 0.35 + 0.25 * Math.sin(r * 9)),
      finish: { kind: 'rough', gloss: 0.45, mark: 0.75 }, inner: { kind: 'nacre', gloss: 1, mark: 1.25 },
    }, flip as 1 | -1, 0);
    // 호흡공: 한쪽 가장자리를 따라 솟은 구멍이 한 줄
    for (let i = 0; i < 6; i++) { const t = i / 5, a = lerp(-0.15, -1.25, t) + Math.PI, [x, z] = rim(a), k = 0.8, px = lerp(-0.27, x, k), pz = lerp(-0.07, z, k), size = 0.012 + 0.015 * (1 - t); c.sheet({ nu: 4, nv: 14, wrapV: true, at: (u, v) => { const b = v * TAU, r = [2.3, 1.7, 1.15, 0.9, 0][Math.round(u * 4)] * size, h = [-0.012, 0.014, 0.024, 0.008, -0.004][Math.round(u * 4)]; return V(px + Math.cos(b) * r * 1.25, (0.132 + h) * flip, pz + Math.sin(b) * r); }, flip: flip < 0, color: (u) => (u > 0.6 ? 0x120c0a : 0x8a5a44), kind: 'rough', gloss: 0.4, mark: 0.3 }); }
  }
  if (!up) return c.done();
  const y = shell ? -0.035 : 0.07;
  // 살: 넓적한 발. 윗면의 벌집 칼집이 익으면 벌어진다
  const meat = (open: number) => (u: number, v: number) => {
    const a = v * TAU, k = u * 2, top = k < 1, r = top ? k ** 0.85 : 1 - (k - 1) ** 1.6 * 0.9, [x, z] = rim(a), s = (0.8 - 0.05 * open) * (top ? r * 0.95 : 0.95 + 0.05 * Math.sin((k - 1) * Math.PI)) * (top ? 1 : r > 0.1 ? 1 : 1);
    const px = x * s * (top ? 1 : lerp(1, 0.8, k - 1)), pz = z * s * (top ? 1 : lerp(1, 0.8, k - 1)), dome = top ? 0.115 * (1 - 0.32 * r ** 3) : lerp(0.078, -0.03, (k - 1) ** 0.8);
    const g = (n: number) => bell((((n * 7.4) % 1) + 1) % 1 - 0.5, 0.07 + 0.08 * open), cut = top ? Math.max(g(px * 0.72 + pz * 0.72 + 0.021), g(px * 0.72 - pz * 0.72 + 0.03)) * soft(0.94 - r, 0, 0.12) : 0;
    return V(px, y + dome * (1 + 0.14 * open) - cut * (0.018 + 0.026 * open), pz);
  };
  const cutHue = (u: number, p: THREE.Vector3, line: number, hi: number, lo: number) => { const g = (n: number) => bell((((n * 7.4) % 1) + 1) % 1 - 0.5, 0.1); const k = u < 0.47 ? Math.max(g(p.x * 0.72 + p.z * 0.72 + 0.021), g(p.x * 0.72 - p.z * 0.72 + 0.03)) : 0; return mix(mix(hi, lo, 0.5 * noise(p.x * 9 + 4, p.z * 9)), line, k * 0.75); };
  c.sheet({ nu: 60, nv: 92, wrapV: true, flip: true, at: meat(0), done: meat(1), kind: 'fiber', mark: 0.4, gloss: 0.96, thin: 0.45, color: (u, _, p) => (u > 0.52 ? mix(0xd8c09a, 0x5a4a3c, soft(u, 0.55, 0.8)) : cutHue(u, p, 0xb89a72, 0xf2e2c2, 0xe0c898)), cooked: (u, _, p) => (u > 0.52 ? mix(0xd8a868, 0x4a3426, soft(u, 0.55, 0.8)) : cutHue(u, p, 0xfbe6b8, 0xe6b46a, 0xc98a3e)) });
  // 주름진 검은 가장자리(외투막)
  c.blade({ nu: 190, nw: 3, wrap: true, at: (u, w) => { const a = u * TAU, [x, z] = rim(a), k = 0.76 + 0.16 * w + 0.012 * w * Math.sin(a * 27); return V(x * k, y + 0.012 + 0.032 * w + 0.016 * w * Math.sin(a * 27 + 1), z * k); }, thick: (_, w) => 0.018 * (1 - 0.35 * w), color: (_, w) => mix(0x8a7458, 0x2c2822, w), cooked: (_, w) => mix(0x9a6e40, 0x33241a, w), gloss: 0.92, thin: 0.2 });
  return c.done();
}

/** 나선으로 감긴 껍데기. 꼭대기가 +y, 입구는 아래 바깥 */
export function spiral(c: Clay, o: { turns: number; high: number; wide: number; round?: number; knobs?: number; base: Hue; band: Hue; lip: Hue; rows?: number }): void {
  const rows = o.rows ?? 150, sides = 20, tall = o.round ?? 1;
  c.sheet({
    nu: rows, nv: sides, wrapV: true, kind: 'growth', mark: 1, gloss: 0.55,
    at: (u, v) => {
      const a = -u * TAU * o.turns, s = Math.exp(-2.9 * u), b = v * TAU, flare = 1 + 0.2 * soft(0.05 - u, 0, 0.05), out = V(Math.cos(a), 0, Math.sin(a));
      const horn = o.knobs ? 0.62 * Math.max(0, Math.cos(a * o.knobs * 0.5)) ** 8 * bell(((b + 5.5) % TAU) - 1.35, 0.42) * (u > 0.03 ? 1 : 0) : 0, rib = 1 + 0.028 * Math.sin(b * 9);
      const r = 0.5 * o.wide * s * flare * rib;
      return V(0, o.high * (1 - s), 0).addScaledVector(out, 0.46 * o.wide * s + Math.cos(b) * r + horn * r * 0.75).add(V(0, Math.sin(b) * r * tall + horn * r * 0.8, 0));
    },
    color: (u, v) => (u < 0.02 ? o.lip : mix(mix(o.base, o.band, soft(noise(u * 46, v * 7) + 0.25 * Math.sin(v * TAU * 3), 0.35, 0.85)), 0xf4efe0, 0.35 * soft(noise(u * 90 + 9, v * 14), 0.6, 0.8))),
    coord: (u, v) => [v, u * 6, 0],
  });
}
/** 소라: 뿔 돋친 통통한 나선 껍데기. 익으면 뚜껑을 밀고 살이 나온다 */
export function conch(): THREE.BufferGeometry {
  const c = new Clay(), lie = place([0, 0.3, 0], [0.5, 1.9, 1.05], 0.92);
  c.within(lie, () => {
    spiral(c, { turns: 3.6, high: 0.62, wide: 0.52, round: 1.08, knobs: 9, base: 0xb09a74, band: 0x5f5a42, lip: 0xf6ead4 });
    // 입구를 막은 돌돌 말린 뚜껑
    const lid = (at: P3, turn: number) => place(at, [turn, 0, 0]);
    c.within(lid([0.24, 0, 0.02], 1.5), () => { c.sheet({ nu: 10, nv: 30, wrapV: true, at: (u, v) => { const a = v * TAU, r = 0.225 * u; return V(Math.cos(a) * r, 0.035 * (1 - u * u) + 0.012 * Math.sin(u * 16 + a), Math.sin(a) * r); }, color: (u, v) => mix(0x8a6a44, 0xd8c49a, 0.5 + 0.5 * Math.sin(u * 16 + v * TAU)), kind: 'growth', gloss: 0.6, mark: 0.3 }); }, lid([0.3, -0.03, 0.2], 1.25));
    c.limb([[0.24, 0, -0.12], [0.24, 0, -0.06], [0.24, 0, 0]], [0.16, 0.19, 0.17], 0xd8b88a, { kind: 'fiber', gloss: 0.96, thin: 0.4, mark: 0.6, sides: 20, rows: 16, donePath: [[0.24, 0, -0.12], [0.27, 0, 0.04], [0.3, -0.03, 0.17]], doneR: [0.17, 0.215, 0.18], cooked: (t, a) => mix(0xf6d79c, 0x9c6c3c, 0.45 * soft(t, 0.55, 1) + 0.2 * Math.sin(a * 4)) });
  });
  return c.done();
}
/** 껍데기에서 뺀 소라 살: 돌돌 말려 오르는 꼬리 */
export function conchMeat(): THREE.BufferGeometry {
  const c = new Clay(), path: P3[] = Array.from({ length: 17 }, (_, i) => { const t = i / 16, a = t * 9.6, r = 0.25 * (1 - t) ** 0.85; return [Math.cos(a) * r, 0.12 + 0.3 * t ** 1.3, Math.sin(a) * r]; });
  const hue = (t: number, a: number) => mix(mix(0xf4dfb4, 0xc99a62, 0.4 + 0.4 * Math.sin(a * 2)), 0x5a4a34, soft(t, 0.55, 0.9));
  c.limb(path, (t, a) => 0.125 * (1 - 0.8 * t) * (1 + 0.06 * Math.sin(a * 6 + t * 30)), hue, { kind: 'fiber', gloss: 0.96, thin: 0.4, mark: 0.8, sides: 20, rows: 80, cooked: (t, a) => mix(hue(t, a), 0xf0b468, 0.35) });
  return c.done();
}
/** 앵무조개: 한 평면에 감긴 매끈한 껍데기에 붉은 갈색 줄무늬, 입구에는 촉수가 모여 있다. 옆으로 누워 있다 */
export function nautilus(): THREE.BufferGeometry {
  const c = new Clay(), TURN = 2.35, last = TURN * TAU, size = (a: number) => 0.44 * 3 ** ((a - last) / TAU);
  const mid = (a: number) => V(Math.cos(a) * 0.55 * size(a), 0, Math.sin(a) * 0.55 * size(a));
  const stripe = (a: number, b: number) => { const old = soft(last - a, 0.7, 2.2), wave = Math.sin(a * 8.5 + 1.1 * Math.cos(b) + 1.6 * noise(a * 2, Math.cos(b) * 2)); return soft(wave, -0.05, 0.35) * soft(Math.cos(b), -0.55, 0.25) * Math.max(old, 0.12); };
  c.sheet({ nu: 170, nv: 34, wrapV: true, kind: 'growth', mark: 0.35, gloss: 0.9, thin: 0.2,
    at: (u, v) => { const a = lerp(last - TAU * 1.95, last, u), b = v * TAU, r = size(a), out = V(Math.cos(a), 0, Math.sin(a)); return mid(a).addScaledVector(out, Math.cos(b) * r * 0.46).add(V(0, Math.sin(b) * r * 0.4, 0)); },
    color: (u, v) => { const a = lerp(last - TAU * 1.95, last, u), b = v * TAU; return u > 0.992 ? 0xfffaf0 : mix(mix(0xf8ead4, 0xe8cfae, 0.5 * noise(a * 3, v * 5)), 0xb4532c, stripe(a, b)); },
    coord: (u, v) => [v, u * 6, 0] });
  // 입구: 살과 두건, 촉수, 눈
  const e = mid(last), out = V(Math.cos(last), 0, Math.sin(last)), go = V(-out.z, 0, out.x), R = size(last), at = (o: number, y: number, g: number): P3 => { const p = e.clone().addScaledVector(out, o * R).addScaledVector(go, g * R); return [p.x, y * R, p.z]; };
  const skin = (t: number) => mix(0xe8b48c, 0xb8663c, 0.6 * t), done = (t: number) => mix(0xf8e0c4, 0xd88a5c, 0.6 * t);
  c.ball(at(0.02, 0, 0), [0.4 * R, 0.35 * R, 0.4 * R], () => skin(0.2), { kind: 'fiber', gloss: 0.96, thin: 0.4, mark: 0.5, seg: 24, cooked: () => done(0.2) });
  c.ball(at(0.0, 0.33, 0.1), [0.045, 0.03, 0.045], 0x16100c, { gloss: 1, seg: 14, cooked: 0x3a2c24 });
  for (let i = 0; i < 13; i++) { const k = (i % 5 - 2) / 2, y = [0.12, -0.02, -0.16][Math.floor(i / 5)], l = 0.62 + 0.16 * Math.sin(i * 2.1), bend = 0.24 * Math.sin(i * 1.7); c.limb([at(k * 0.24, y, 0.26), at(k * 0.38, y + 0.03, 0.26 + l * 0.5), at(k * 0.46 + bend, y - 0.06, 0.26 + l)], (t) => R * lerp(0.062, 0.022, t), skin, { kind: 'fiber', gloss: 0.96, thin: 0.5, mark: 0.6, sides: 9, rows: 16, cooked: done }); }
  return c.done();
}

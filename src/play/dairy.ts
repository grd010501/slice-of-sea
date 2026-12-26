import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { type Clay, type Hue, type P3, TAU, bell, fbm, lerp, mix, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import { patch } from '../props/patch';
import { liquid, turned, vessel, wet } from './bottles';
import { flat, round } from './names';
import type { Make } from './pantry';
import { Heap, lit, make, smooth } from './spices';

/** 희고 진한 것 다섯 가지: 유리병 우유, 종이팩 생크림, 유리 피처의 콩물, 캔 코코넛밀크와 반 자른 코코넛, 튜브병 마요네즈. 글자는 없다 */
export type Creamy = 'milk' | 'board' | 'squeeze' | 'coco';
export const CREAMY: Record<Creamy, THREE.Material> = {
  milk: liquid(0.8, 1, true),
  board: lit(make({ roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45 }), 0.27),
  // 말랑한 반투명 플라스틱: 비스듬한 가장자리가 옅게 비친다
  squeeze: patch(make({ roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.3 }), 'squeeze', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      { float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2); outgoingLight = mix(outgoingLight + diffuseColor.rgb * 0.32, vec3(0.97, 0.94, 0.86) * (0.35 + 0.6 * dot(outgoingLight, vec3(0.333))), 0.55 * rim); }
      #include <opaque_fragment>`);
  }),
  coco: lit(make({ roughness: 0.6 }), 0.2),
};

/** 휘지 않고 곧게 이은 단면. 긴 변은 색이 나뉘도록 잘게 쪼갠다 */
const crisp = (points: number[][]) => points.flatMap(([x, y], i) => { const [a, b] = points[i + 1] ?? [x, y], n = Math.max(1, Math.ceil(Math.hypot(a - x, b - y) / 0.09)); return i === points.length - 1 ? [new THREE.Vector2(x, y)] : Array.from({ length: n }, (_, k) => new THREE.Vector2(lerp(x, a, k / n), lerp(y, b, k / n))); });

/** 지붕처럼 접은 종이팩. 마루는 z를 따라 놓이고 -x쪽 비탈에 뚜껑이 있다 */
const gable = (m: Make, w: number, h: number, high: number, paper: Hue, tone: Hue, turn: number) => {
  const r = w / 2, spin = place([0, 0, 0], [0, turn, 0]), f = new Heap(), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: Hue) => { f.tri(a, b, c, color); f.tri(a, c, d, color); };
  m.kit('board').add(new RoundedBoxGeometry(w, h, w, 2, 0.007).translate(0, h / 2, 0), paper, spin);
  const e = r - 0.003, top = h + high, y0 = h - 0.006;
  for (const s of [-1, 1]) {
    quad(v(s * e, y0, e), v(s * e, y0, -e), v(s * 0.006, top, -e), v(s * 0.006, top, e), paper); // 비탈
    const z = s * e, deep = s * r * 0.34, peak = v(0, top - 0.012, deep);
    f.tri(v(-e, y0, z), v(e, y0, z), peak, mix(paper, 0xcfc4b0, 0.25)); // 안으로 접힌 삼각형
    for (const x of [-1, 1]) f.tri(v(x * e * 0.985, y0, z * 0.985), v(x * 0.003, top - 0.003, z * 0.985), peak, mix(paper, 0xb9ad98, 0.4));
  }
  m.raw('board', f.done().applyMatrix4(spin));
  // 눌러 붙인 마루: 가로로 잔 자국이 있다
  m.kit('board').add(new RoundedBoxGeometry(0.02, 0.092, w - 0.006, 1, 0.004).translate(0, top + 0.044, 0), tone, spin);
  for (const y of [0.026, 0.046, 0.066]) m.kit('board').add(new THREE.BoxGeometry(0.0225, 0.005, w - 0.03).translate(0, top + y, 0), mix(tone, 0x000000, 0.14), spin);
  // 아랫단의 물결 띠
  const wave = (from: number, to: number, seed: number) => { const s = new THREE.Shape(), n = 28; s.moveTo(-r + 0.004, from); for (let i = 0; i <= n; i++) { const x = lerp(-r + 0.004, r - 0.004, i / n); s.lineTo(x, to + 0.035 * Math.sin((i / n) * Math.PI * 2 + seed)); } s.lineTo(r - 0.004, from); return new THREE.ShapeGeometry(s); };
  for (let k = 0; k < 4; k++) for (const [from, to, seed, color, out] of [[0.006, h * 0.44, k * Math.PI, 0xf3cd98, 0.0012], [0.006, h * 0.36, k * Math.PI + 0.7, tone, 0.0024]] as const) m.kit('board').add(wave(from, to, seed), color, spin.clone().multiply(place([0, 0, 0], [0, (k * Math.PI) / 2, 0])).multiply(place([0, 0, r + out])));
  // 비탈에 붙은 돌림 뚜껑
  const lean = Math.atan2(high, r), at = spin.clone().multiply(place([-r * 0.52 - 0.004, h + high * 0.48, 0.02], [0, 0, Math.PI / 2 - (Math.PI / 2 - lean)]));
  m.kit('gloss').add(turned(smooth([[0, 0], [0.122, 0], [0.124, 0.008], [0.1, 0.014], [0.088, 0.018], [0.086, 0.05], [0.07, 0.052], [0.068, 0.02], [0, 0.02]], 24), 40), 0xfdfaf2, at);
  m.lid('gloss').add(turned(smooth([[0.098, 0.018], [0.102, 0.022], [0.1, 0.078], [0.094, 0.088], [0.05, 0.091], [0, 0.091]], 20), 132, (a, y) => 1 + 0.02 * Math.max(-0.4, Math.cos(a * 44)) * soft(y, 0.024, 0.032) * (1 - soft(y, 0.07, 0.078))), tone, at);
};

/** 반으로 자른 코코넛: 털이 난 갈색 껍데기와 두꺼운 흰 속살 */
const coconut = (c: Clay, r: number) => {
  const ring = (k: number, y: number, a: number): THREE.Vector3 => { const w = 1 + 0.018 * Math.sin(a * 2 + 1) + 0.012 * Math.sin(a * 5); return new THREE.Vector3(Math.cos(a) * r * k * w, y * r, Math.sin(a) * r * k * w); };
  // 겉껍데기
  c.sheet({ nu: 40, nv: 110, wrapV: true, kind: 'fiber', mark: 1, gloss: 0.1, at: (u, v) => { const a = v * TAU, b = u * (Math.PI / 2), hair = 1 + 0.022 * (noise(a * 26, b * 5) - 0.5) + 0.03 * (fbm(a * 7, b * 7) - 0.5); return ring(Math.sin(b) * hair, -Math.cos(b) * hair, a); },
    color: (u, v) => mix(mix(0x6e4622, 0x3c2210, noise(v * 170, u * 6)), 0x9a7040, 0.6 * soft(noise(v * 260 + 7, u * 5), 0.55, 0.8)) });
  // 잘린 면과 우묵한 속
  const K = [1, 0.995, 0.965, 0.955, 0.94, 0.83, 0.79, 0.77], Y = [0, 0.012, 0.014, 0.012, 0.015, 0.014, 0, -0.04];
  c.sheet({ nu: 7, nv: 110, wrapV: true, kind: 'fiber', mark: 0.3, gloss: 0.4, thin: 0.3, at: (u, v) => { const i = Math.round(u * 7), a = v * TAU; return ring(K[i] + (i === 3 || i === 4 ? 0.006 * Math.sin(a * 9) : 0), Y[i], a); }, color: (u) => (u < 0.36 ? 0x4a2a12 : u < 0.5 ? 0x8a5a30 : 0xfffaf0) });
  c.sheet({ nu: 26, nv: 90, wrapV: true, flip: true, kind: 'fiber', mark: 0.25, gloss: 0.5, thin: 0.3, at: (u, v) => { const a = v * TAU, b = (1 - u) * (Math.PI / 2); return ring(0.77 * Math.sin(b), -0.04 - 0.72 * Math.cos(b), a); }, color: (u, v) => mix(0xfdf8ee, 0xe9dfcc, 0.7 * u + 0.25 * noise(v * 30, u * 6)) });
};

export const DAIRY: Record<string, (m: Make) => void> = {
  // 옛날식 유리병 우유와 눌러 씌운 은박 뚜껑
  우유: (m) => {
    vessel(m, { name: 0.42, outer: [[0.235, 0], [0.268, 0.016], [0.278, 0.06], [0.28, 0.3], [0.278, 0.64], [0.262, 0.76], [0.205, 0.92], [0.158, 1.03], [0.146, 1.11], [0.152, 1.15], [0.17, 1.175], [0.172, 1.21], [0.16, 1.235]], fill: 1.0, color: 0xfffdf6, stuff: 'milk', thick: 0.02, fine: 60 });
    const cap = smooth([[0.176, 1.165], [0.184, 1.168], [0.18, 1.205], [0.176, 1.243], [0.164, 1.256], [0.13, 1.258], [0.12, 1.247], [0, 1.247]], 26);
    m.lid('foil').add(turned(cap, 180, (a, y) => 1 + 0.03 * Math.sin(a * 36) * (1 - soft(y, 1.17, 1.235))), 0x5f93c8);
  },
  // 지붕 모양으로 접은 생크림 종이팩
  생크림: (m) => { gable(m, 0.5, 0.68, 0.24, 0xfdf6e6, 0xd98a4a, 0.62); for (const a of [0.62, 0.62 - Math.PI / 2]) m.name(flat(place([Math.sin(a) * 0.254, 0.49, Math.cos(a) * 0.254], [0, a, 0])), 2, 2); },
  // 손잡이와 주둥이가 있는 유리 피처의 콩물
  콩물: (m) => {
    const turn = -0.3, spout = (a: number, y: number) => 1 + 0.36 * bell(a - Math.PI / 2, 0.3) * soft(y, 0.88, 1.12);
    vessel(m, { name: 0.42, outer: [[0.23, 0], [0.262, 0.014], [0.276, 0.06], [0.292, 0.28], [0.28, 0.56], [0.236, 0.8], [0.208, 0.93], [0.206, 1.02], [0.222, 1.1], [0.23, 1.13]], fill: 0.8, color: 0xf7e4b6, stuff: 'milk', thick: 0.018, warp: spout, turn, fine: 48 });
    const grip = new THREE.CatmullRomCurve3(([[0.2, 0.98, 0], [0.3, 1.0, 0], [0.42, 0.93, 0], [0.465, 0.76, 0], [0.43, 0.56, 0], [0.35, 0.42, 0], [0.272, 0.36, 0]] as P3[]).map((p) => new THREE.Vector3(...p)));
    m.kit('jar').add(new THREE.TubeGeometry(grip, 44, 0.028, 14).scale(1, 1, 1.25), 0xeef6f4, place([0, 0, 0], [0, turn, 0]));
  },
  // 고리를 당겨 따는 캔과 반 자른 코코넛
  코코넛밀크: (m) => {
    const R = 0.272, H = 0.82, shape = crisp([[0.25, 0.014], [0.262, 0.004], [0.284, 0], [0.29, 0.012], [0.286, 0.03], [R, 0.044], [R, 0.06], [R, H - 0.06], [R, H - 0.044], [0.286, H - 0.03], [0.29, H - 0.012], [0.284, H], [0.272, H - 0.004], [0.266, H - 0.03], [0.262, H - 0.1], [0.262, 0.06], [0, 0.05]]);
    m.kit('metal').add(turned(shape, 72), 0xc9ced1);
    // 종이띠: 아래는 초록, 위는 흰 바탕
    const Q = R + 0.004, edges = [0.3, 0.335, 0.352, H - 0.105], paper = crisp([[R + 0.001, 0.062], [Q, 0.064], ...edges.flatMap((y) => [[Q, y], [Q, y + 0.0015]]), [Q, H - 0.066], [R + 0.001, H - 0.064]]); // 색이 갈리는 자리는 점을 겹쳐 또렷하게
    m.kit('board').add(turned(paper, 72), (p) => (edges.filter((y) => p.y > y + 0.0007).length % 2 ? 0xfbf8ee : 0x4f9a78));
    m.name(round([[Q, 0], [Q, H]], 0.533, -0.12, 0.002));
    wet(m, [[0, 0.06], [0.255, 0.062], [0.258, 0.09], [0.258, H - 0.09], [0.262, H - 0.02], [0, H - 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), H - 0.09, 0xfffcf4, 'milk');
    const lid = m.lid('metal');
    lid.add(turned(smooth([[0.268, H - 0.014], [0.262, H - 0.022], [0.256, H - 0.024], [0.244, H - 0.024], [0.24, H - 0.018], [0.232, H - 0.018], [0.228, H - 0.024], [0.17, H - 0.024], [0.166, H - 0.02], [0.158, H - 0.02], [0.154, H - 0.024], [0, H - 0.024]], 60), 64), 0xd6dadd);
    const tab = new THREE.Shape(); tab.absellipse(0, 0, 0.05, 0.095, 0, TAU, false, 0); const hole = new THREE.Path(); hole.absellipse(0, -0.034, 0.03, 0.038, 0, TAU, true, 0); tab.holes.push(hole);
    lid.add(new THREE.ExtrudeGeometry(tab, { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 20 }), 0xdfe3e5, place([0, H - 0.012, 0.06], [-Math.PI / 2 + 0.05, 0, 0]));
    lid.add(new THREE.SphereGeometry(0.018, 14, 8).scale(1, 0.5, 1), 0xbfc5c9, place([0, H - 0.002, 0.012]));
    m.aside([0.53, 0, 0.2], (c) => c.within(place([0, 0.236, 0], [0.86, 0.12, -0.16]), () => coconut(c, 0.24)), 'coco');
  },
  // 목이 길고 아래가 통통한 말랑한 병. 골이 굵은 빨간 뚜껑을 씌웠다 (받은 사진)
  마요네즈: (m) => {
    const side = [[0, 0.022], [0.15, 0.02], [0.196, 0], [0.232, 0.02], [0.25, 0.07], [0.255, 0.14], [0.25, 0.25], [0.234, 0.38], [0.205, 0.52], [0.174, 0.66], [0.153, 0.78], [0.144, 0.88], [0.141, 0.98], [0.134, 1.03], [0.112, 1.05], [0.108, 1.06], [0.108, 1.12], [0.05, 1.13], [0.036, 1.15], [0.03, 1.17], [0, 1.168]];
    const body = turned(smooth(side, 90), 72), p = body.attributes.position, deep = (y: number) => lerp(0.82, 1, soft(y, 0.5, 0.95));
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * deep(p.getY(i)));
    body.computeVertexNormals();
    m.kit('squeeze').add(body, (q) => mix(mix(0xffc678, 0xf8b462, 0.6 * soft(0.5 - q.y, 0, 0.5)), 0xfbe3b4, 0.7 * soft(q.y, 1.02, 1.06)));
    m.name((x, y) => { const h = 0.24 + y, r = lerp(0.256, 0.247, soft(h, 0.14, 0.33)) + 0.004, a = x / 0.25; return new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r * 0.82 + 0.003); });
    const cap = smooth([[0.145, 1.035], [0.158, 1.037], [0.162, 1.046], [0.162, 1.12], [0.161, 1.19], [0.156, 1.206], [0.144, 1.212], [0.07, 1.212], [0, 1.211]], 40);
    m.lid('gloss').add(turned(cap, 264, (a, y) => 1 + 0.045 * (Math.abs(Math.cos(a * 15)) ** 0.6 - 0.7) * soft(y, 1.042, 1.056) * (1 - soft(y, 1.196, 1.21))), 0xc41f12);
  },
};

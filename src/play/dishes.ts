import * as THREE from 'three';
import { type Species, shapesOf } from '../dive/species';
import { Kit, place } from '../props/kit';
import { random } from '../world/noise';
import type { Menu } from './menus';

type P = [number, number, number];
const WHITE = 0xfbf7ef, CLAY = 0x5b4a44, WOOD = 0xc08a55, LEAF = 0x5f9a3c, LEMON = 0xf6cf3a, GOLD = 0xe2a04a, RICE = 0xfdfaf0;
/** 살의 색 */
const FLESH: Record<string, number> = {
  salmon: 0xff8650, trout: 0xff9a68, tuna: 0xc93a48, yellowtail: 0xf6a8a0, jack: 0xf0b4ac, mackerel: 0xe0a0a0, octopus: 0xe08a90, squid: 0xfdf6ee, conch: 0xf0cf98, urchin: 0xf0a020, scallop: 0xfff0d8,
  oyster: 0xe8e4d4, jellyfish: 0xc6d8de, bigJelly: 0xdcd0ec, whale: 0xb84450, dolphin: 0xb05058, orca: 0xb04a50, turtle: 0xc88868, blacktip: 0xf0dcd4, hammerhead: 0xf0dcd4, marlin: 0xf4a890, swordfish: 0xf8d0b8, cucumber: 0x6a5648, wakame: 0x3f7a40, kelp: 0x4d6a34,
};
const flesh = (s: Species) => FLESH[s.id] ?? 0xf3d3c6;
/** 국물의 색 */
const broth = (name: string) => (/매운|부야베스|조림|볶음/.test(name) ? 0xd4582c : /카레/.test(name) ? 0xe0a030 : /비스크/.test(name) ? 0xe88a50 : /차우더|굴국밥/.test(name) ? 0xf4e8cc : /스튜|수프/.test(name) ? 0xa8643a : /감바스/.test(name) ? 0xe0b040 : /물회/.test(name) ? 0xe0603c : /미역|육수/.test(name) ? 0xc8b878 : 0xe4dcb8);
const BED = (s: Species) => s.habit === 'bed' || s.habit === 'crawl' || ['stingray', 'manta', 'turtle'].includes(s.id);

const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide });
const browned = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, color: 0xffcf9a });
const golden = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.75, side: THREE.DoubleSide });
const boiled = new THREE.MeshStandardMaterial({ color: 0xe8663a, roughness: 0.4, side: THREE.DoubleSide });
const steamed = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide, color: 0xfff2e0 });

/** 음식 한 그릇을 코드로 만든다. 폭은 약 2 */
export function dish(menu: Menu): THREE.Group {
  const { name, style, main } = menu, group = new THREE.Group(), kit = new Kit(700 + name.length * 13 + name.charCodeAt(0)), rnd = random(name.charCodeAt(0) * 31 + name.charCodeAt(name.length - 1));
  const meat = flesh(main);
  /** 생물 모습 그대로 올린다. 물고기는 옆으로 눕힌다 */
  const creature = (s: Species, at: P, size: number, turn: number, material: THREE.Material) => {
    if (s.id === 'blueCrab' && material !== golden && !/게장/.test(name)) material = boiled;
    const weed = s.id === 'wakame' || s.id === 'kelp'; // 해초는 눕힌다
    const mesh = new THREE.Mesh(shapesOf(s)[0], material);
    mesh.applyMatrix4(place(at, [0, turn, 0], size).multiply(place([0, 0, 0], weed ? [Math.PI / 2 - 0.15, 0, 0] : BED(s) || s.habit === 'drift' ? [0, 0, 0] : [0, 0, Math.PI / 2])));
    group.add(mesh);
  };
  const lathe = (profile: [number, number][], color: Parameters<Kit['add']>[1], m?: THREE.Matrix4) => kit.add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 48), color, m);
  const disc = (r: number, y: number, color: THREE.ColorRepresentation, x = 0, z = 0) => kit.add(new THREE.CylinderGeometry(r, r, 0.03, 40), color, place([x, y, z]));
  const flat = (color = 0xbfd9dc) => lathe([[0, 0.05], [0.68, 0.05], [0.76, 0.08], [1, 0.16], [1.01, 0.14], [0.76, 0.03], [0.5, 0], [0, 0]], (p) => new THREE.Color(color).multiplyScalar(0.86 + 0.14 * Math.min(1, Math.hypot(p.x, p.z) / 0.8)));
  const bowl = (color = CLAY) => lathe([[0, 0.06], [0.45, 0.08], [0.76, 0.3], [0.9, 0.62], [0.96, 0.62], [0.82, 0.24], [0.46, 0], [0, 0]], color);
  const board = () => kit.box(2, 0.09, 1.15, [0, 0.05, 0], WOOD, 0.05).box(0.12, 0.08, 1, [-0.7, -0.03, 0], 0x9a6a3e).box(0.12, 0.08, 1, [0.7, -0.03, 0], 0x9a6a3e);
  const leaf = (x: number, y: number, z: number, size: number, turn: number, color: THREE.ColorRepresentation = LEAF) => kit.add(new THREE.SphereGeometry(1, 12, 6), color, place([x, y, z], [0.25, turn, 0.3], [size * 0.45, size * 0.07, size]), 0.18);
  const lemon = (x: number, y: number, z: number, turn = 0.4) => {
    kit.add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), LEMON, place([x, y, z], [0.5, turn, 0]));
    kit.add(new THREE.CylinderGeometry(0.135, 0.135, 0.056, 24), 0xfff0a0, place([x, y, z], [0.5, turn, 0]));
  };
  const sprinkle = (n: number, r: number, y: number, colors: number[]) => { for (let i = 0; i < n; i++) { const a = rnd() * 6.28, d = r * Math.sqrt(rnd()); kit.box(0.045, 0.02, 0.03, [Math.cos(a) * d, y, Math.sin(a) * d], colors[i % colors.length], 0, [0, rnd() * 3, 0]); } };
  /** 도톰하게 썬 살 한 점 */
  const slice = (at: P, rot: P, w: number, d: number, color: number) => {
    kit.add(new THREE.SphereGeometry(1, 16, 10), color, place(at, rot, [w, 0.05, d]), 0.04);
    for (const k of [-0.4, 0, 0.4]) kit.add(new THREE.BoxGeometry(w * 1.3, 0.012, 0.014), new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5), place(at, rot).multiply(place([0, 0.046, k * d], [0, 0.35, 0])));
  };

  if (style === 'sushi') {
    board();
    for (let i = 0; i < 4; i++) {
      const x = -0.63 + i * 0.42;
      kit.add(new THREE.SphereGeometry(1, 20, 12), RICE, place([x, 0.2, 0], [0, 0, 0], [0.16, 0.13, 0.33]));
      slice([x, 0.33, 0], [0, 0, 0], 0.18, 0.38, meat);
      if (i === 3) kit.box(0.38, 0.03, 0.09, [x, 0.36, 0], 0x24342c);
    }
    for (let i = 0; i < 5; i++) leaf(0.82, 0.13, -0.4 + i * 0.05, 0.13, i, 0xf4b8b0);
  } else if (style === 'raw') {
    flat(0x3f5a68);
    for (let i = 0; i < 9; i++) { const a = -0.5 + i * 0.52; slice([Math.cos(a) * 0.45, 0.15 + 0.012 * i, Math.sin(a) * 0.45], [0.18, -a + 1.57, 0], 0.17, 0.3, i % 2 ? meat : new THREE.Color(meat).multiplyScalar(0.94).getHex()); }
    for (let i = 0; i < 6; i++) leaf(0.05 * Math.cos(i), 0.24, 0.05 * Math.sin(i), 0.2, i * 1.05);
    lemon(0.1, 0.3, 0.1);
    if (main.habit === 'bed') for (const a of [0.6, 2.7, 4.8]) creature(main, [Math.cos(a) * 0.66, 0.24, Math.sin(a) * 0.66], 0.42, a, plain);
  } else if (style === 'soup') {
    const liquid = broth(name);
    bowl(/매운|찜|조림|탕|국/.test(name) ? CLAY : WHITE);
    disc(0.84, 0.5, liquid);
    const small = main.habit === 'bed' || main.size < 0.7, n = small ? 4 : 1;
    if (main.size > 1.8) for (let i = 0; i < 4; i++) kit.add(new THREE.IcosahedronGeometry(0.17, 2), new THREE.Color(meat).lerp(new THREE.Color(liquid), 0.35), place([Math.cos(i * 1.6) * 0.38, 0.55, Math.sin(i * 1.6) * 0.38], [i, i, 0], [1.2, 0.7, 1]), 0.08);
    else for (let i = 0; i < n; i++) creature(main, small ? [Math.cos(i * 1.57 + 0.4) * 0.42, 0.56, Math.sin(i * 1.57 + 0.4) * 0.42] : [0, 0.56, 0], small ? 0.5 : 1.15, i * 2 + 1.1, steamed);
    menu.needs.slice(1).forEach(({ s }, i) => creature(s, [i ? -0.45 : 0.5, 0.58, i ? 0.35 : -0.25], 0.44, i * 2, steamed));
    for (let i = 0; i < 7; i++) { const a = rnd() * 6.28, d = 0.3 + rnd() * 0.4; kit.add(new THREE.TorusGeometry(0.045, 0.016, 6, 14), 0x7fb84a, place([Math.cos(a) * d, 0.525, Math.sin(a) * d], [Math.PI / 2, 0, 0])); }
  } else if (style === 'rice') {
    const porridge = /죽|리소토/.test(name), tint = /빠에야/.test(name) ? 0xf0bc3c : /먹물/.test(name) ? 0x3a3638 : porridge ? 0xf6ecc8 : RICE;
    bowl(/솥밥|빠에야/.test(name) ? 0x3c3a3c : 0x8a4a3a);
    kit.add(new THREE.SphereGeometry(1, 32, 14), tint, place([0, 0.46, 0], [0, 0, 0], [0.85, porridge ? 0.1 : 0.22, 0.85]));
    for (let i = 0; i < 220; i++) { const a = i * 2.39996, d = 0.8 * Math.sqrt(i / 220), y = 0.46 + (porridge ? 0.1 : 0.22) * Math.sqrt(Math.max(0, 1 - (d / 0.85) ** 2)); kit.add(new THREE.SphereGeometry(0.03, 5, 4), tint, place([Math.cos(a) * d, y, Math.sin(a) * d], [0, i, 0], [0.8, 0.7, 1.7]), 0.05); }
    if (main.id === 'urchin') for (let i = 0; i < 12; i++) kit.add(new THREE.SphereGeometry(1, 10, 8), 0xf0a020, place([Math.cos(i * 2.4) * 0.12 * Math.sqrt(i), 0.72, Math.sin(i * 2.4) * 0.12 * Math.sqrt(i)], [0, i, 0], [0.08, 0.05, 0.16]), 0.1);
    else if (main.id === 'salmon' || main.id === 'eel') for (let i = 0; i < 5; i++) slice([-0.42 + i * 0.21, 0.72, 0], [0, 0.1, -0.25], 0.14, 0.4, main.id === 'eel' ? 0x9a5426 : meat);
    else for (const i of main.habit === 'bed' || main.size < 0.6 ? [0, 1, 2] : [0]) creature(main, main.size < 0.7 ? [Math.cos(i * 2.1) * 0.35, 0.74, Math.sin(i * 2.1) * 0.35] : [0, 0.76, 0], main.size < 0.7 ? 0.5 : 1.1, i * 2 + 1, steamed);
    menu.needs.slice(1).forEach(({ s }, i) => { if (s.id !== 'kelp') creature(s, [i ? -0.45 : 0.45, 0.72, 0.4], 0.44, i + 2, steamed); });
    sprinkle(26, 0.5, 0.73, [0x7fb84a, 0x24342c]);
  } else if (style === 'pasta') {
    flat();
    const strand = /먹물/.test(name) ? 0x3a3638 : /로제/.test(name) ? 0xf0a080 : /칼국수|콩국수/.test(name) ? 0xfaf0da : /성게/.test(name) ? 0xf4bc50 : 0xf2d27a;
    for (let i = 0; i < 34; i++) kit.add(new THREE.TorusGeometry(0.16 + rnd() * 0.4, 0.026, 6, 30), strand, place([(rnd() - 0.5) * 0.24, 0.14 + 0.2 * (1 - i / 34) + rnd() * 0.06, (rnd() - 0.5) * 0.24], [Math.PI / 2 + (rnd() - 0.5) * 0.4, 0, rnd() * 3]), 0.08);
    const small = main.habit === 'bed' || main.size < 0.7;
    for (let i = 0; i < (small ? 4 : 1); i++) creature(main, small ? [Math.cos(i * 1.57) * 0.36, 0.42, Math.sin(i * 1.57) * 0.36] : [0, 0.44, 0], small ? 0.44 : 0.85, i * 2 + 1, steamed);
    for (let i = 0; i < 4; i++) leaf(Math.cos(i * 1.7) * 0.2, 0.44, Math.sin(i * 1.7) * 0.2, 0.13, i * 2);
  } else if (style === 'bun') {
    flat();
    const crust = 0xd9974c;
    if (/토스트|타코/.test(name)) {
      for (const x of [-0.42, 0.06, 0.52]) {
        if (/타코/.test(name)) kit.add(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 24, 1, true, 0, Math.PI), 0xf0c870, place([x, 0.5, 0], [0, 0, Math.PI / 2]));
        else kit.box(0.4, 0.09, 0.8, [x, 0.14, 0], crust, 0.06);
        for (let i = 0; i < 4; i++) leaf(x + (i % 2 ? 0.05 : -0.05), /타코/.test(name) ? 0.46 : 0.21, -0.27 + i * 0.18, 0.17, i);
        creature(main, [x, /타코/.test(name) ? 0.5 : 0.26, 0], 0.68, 0.1, browned);
      }
    } else {
      const long = /롤/.test(name) ? 1.5 : 1;
      kit.add(new THREE.CylinderGeometry(0.5, 0.46, 0.16, 32), crust, place([0, 0.16, 0], [0, 0.9, 0], [1, 1, long]));
      for (let i = 0; i < 9; i++) leaf(Math.cos(i * 0.7) * 0.44, 0.27, Math.sin(i * 0.7) * 0.44 * long, 0.24, i * 0.7);
      kit.add(new THREE.CylinderGeometry(0.47, 0.47, 0.13, 32), /훈제|랍스터/.test(name) ? 0xff9468 : GOLD, place([0, 0.35, 0], [0, 0.9, 0], [1, 1, long]));
      kit.box(0.72, 0.03, 0.72 * long, [0, 0.43, 0], 0xf8c840, 0, [0, 0.5, 0]);
      kit.add(new THREE.SphereGeometry(0.5, 32, 16, 0, 6.3, 0, Math.PI / 2), crust, place([0, 0.44, 0], [0, 0.9, 0], [1, 0.8, long]));
      for (let i = 0; i < 26; i++) { const a = i * 2.4, b = 0.95 * Math.sqrt(i / 26); kit.add(new THREE.SphereGeometry(0.022, 6, 5), 0xfff0cc, place([Math.sin(b) * Math.cos(a) * 0.5, 0.44 + Math.cos(b) * 0.405, Math.sin(b) * Math.sin(a) * 0.5])); }
    }
  } else if (style === 'salad') {
    bowl(0xe8e0d0);
    for (let i = 0; i < 44; i++) { const a = i * 2.4, d = 0.72 * Math.sqrt(i / 44); leaf(Math.cos(a) * d, 0.52 + rnd() * 0.16, Math.sin(a) * d, 0.3, rnd() * 6, [LEAF, 0x86b84a, 0x3f7a40, 0xa84a6a][i % 4]); }
    for (let i = 0; i < 5; i++) slice([Math.cos(i * 1.3) * 0.35, 0.72, Math.sin(i * 1.3) * 0.35], [0.2, i, 0.1], 0.12, 0.24, meat);
    for (const a of [0.5, 2.2, 4.1, 5.3]) kit.add(new THREE.SphereGeometry(0.1, 14, 10), 0xe8452c, place([Math.cos(a) * 0.55, 0.7, Math.sin(a) * 0.55]));
  } else if (style === 'skewer') {
    flat();
    for (const x of [-0.4, 0, 0.4]) {
      kit.rod([x, 0.2, -0.95], [x, 0.2, 0.95], 0.018, 0.018, 0xe0c08a);
      if (main.id === 'starfish') for (const z of [-0.42, 0.1]) creature(main, [x, 0.26, z], 0.44, x, browned);
      else for (let i = 0; i < 5; i++) {
        const z = -0.5 + i * 0.25, veg = i % 2;
        kit.add(new THREE.BoxGeometry(0.24, 0.19, 0.19, 2, 2, 2), veg ? [0xe8452c, 0x7fb84a][i % 4 === 1 ? 0 : 1] : new THREE.Color(meat).lerp(new THREE.Color(0xb0682e), 0.5), place([x, 0.21, z], [0, 0.1, 0.1]), 0.08);
      }
    }
    lemon(0.72, 0.24, 0.3);
  } else if (style === 'fried') {
    flat(0xe9d3ac);
    const small = main.size < 0.8 || main.habit === 'bed';
    if (main.size > 1.4) for (let i = 0; i < 6; i++) kit.add(new THREE.IcosahedronGeometry(0.2, 2), GOLD, place([Math.cos(i * 1.05) * 0.36, 0.22 + (i % 2) * 0.13, Math.sin(i * 1.05) * 0.36], [i, i * 2, 0], [1.5, 0.75, 0.9]), 0.14);
    else for (let i = 0; i < (small ? 5 : 2); i++) creature(main, small ? [Math.cos(i * 1.257) * 0.38, 0.2 + i * 0.04, Math.sin(i * 1.257) * 0.38] : [i * 0.36 - 0.18, 0.2 + i * 0.1, 0], small ? 0.7 : 1.25, small ? i * 1.3 : 0.9, golden);
    menu.needs.slice(1).forEach(({ s }, i) => creature(s, [i * 0.5 - 0.25, 0.46, 0.1], 0.6, i * 2 + 1, golden));
    if (/칩스/.test(name)) for (let i = 0; i < 16; i++) kit.box(0.075, 0.075, 0.5, [0.45 + (rnd() - 0.5) * 0.4, 0.14 + i * 0.016, 0.3 + (rnd() - 0.5) * 0.4], 0xf4cc60, 0.08, [0, rnd() * 3, 0]);
    for (let i = 0; i < 5; i++) leaf(-0.62 + i * 0.04, 0.15, 0.4, 0.2, i);
    lemon(-0.55, 0.24, 0.42);
  } else if (style === 'gratin') {
    lathe([[0, 0], [0.86, 0], [0.95, 0.34], [0.88, 0.34], [0.8, 0.08], [0, 0.08]], 0xc8573a);
    kit.add(new THREE.SphereGeometry(1, 40, 20), (p) => new THREE.Color(0xf8d880).lerp(new THREE.Color(0xb8682a), THREE.MathUtils.clamp(0.5 + 0.5 * Math.sin(p.x * 9) * Math.cos(p.z * 11), 0, 1) * 0.65), place([0, 0.28, 0], [0, 0, 0], [0.87, 0.13, 0.87]));
    creature(main, [0, 0.42, 0], 1.05, 1, browned);
    sprinkle(24, 0.6, 0.41, [0x5f9a3c]);
  } else if (style === 'steak') {
    flat(0x38424a);
    const seared = new THREE.Color(meat).lerp(new THREE.Color(0x9a5426), /훈제/.test(name) ? 0.25 : 0.5);
    for (const [x, z, t] of [[-0.14, 0.05, 0.3], [0.2, -0.12, 0.9]]) {
      kit.add(new THREE.CylinderGeometry(0.42, 0.45, 0.2, 28), seared, place([x, 0.18 + (x > 0 ? 0.13 : 0), z], [0, t, x > 0 ? 0.25 : 0], [1.15, 1, 0.7]), 0.05);
      if (x > 0 || !/훈제/.test(name)) for (const k of [-0.24, -0.08, 0.08, 0.24]) kit.add(new THREE.BoxGeometry(0.035, 0.012, 0.5 - Math.abs(k) * 0.7), 0x5a2e18, place([x, 0.18 + (x > 0 ? 0.13 : 0), z], [0, t, x > 0 ? 0.25 : 0]).multiply(place([k, 0.104, 0])));
    }
    if (/데리야키/.test(name)) sprinkle(30, 0.4, 0.42, [0xfff0cc]);
    for (let i = 0; i < 4; i++) kit.rod([-0.62 + i * 0.09, 0.1, -0.5], [-0.42 + i * 0.09, 0.16, -0.05], 0.03, 0.04, 0x6fa83c, 0.1);
    for (let i = 0; i < 5; i++) leaf(0.45, 0.16, 0.45, 0.2, i * 1.25);
    lemon(0.52, 0.27, 0.4);
  } else if (style === 'balls') {
    kit.box(1.7, 0.14, 1, [0, 0.07, 0], 0xf0dcae, 0.03);
    for (let i = 0; i < 6; i++) {
      const x = -0.5 + (i % 3) * 0.5, z = i < 3 ? -0.24 : 0.24;
      kit.add(new THREE.SphereGeometry(0.23, 24, 16), 0xd8954a, place([x, 0.33, z]), 0.08);
      kit.add(new THREE.SphereGeometry(0.2, 20, 10, 0, 6.3, 0, 1.2), 0x6a2f18, place([x, 0.375, z]));
      for (let k = 0; k < 3; k++) leaf(x, 0.58, z, 0.1, k * 2, [0xf0c8a0, LEAF, 0xf4e0c0][k]);
    }
  } else if (style === 'bottle') {
    lathe([[0, 0], [0.42, 0], [0.45, 0.1], [0.45, 0.85], [0.3, 1.1], [0.14, 1.2], [0.14, 1.5], [0, 1.5]], 0xe6b860);
    lathe([[0, 1.5], [0.16, 1.5], [0.16, 1.68], [0, 1.68]], 0x9a6a3e);
    creature(main, [-0.24, 0.5, 0.4], 0.8, -0.7, plain);
    lathe([[0, 0], [0.2, 0], [0.2, 0.26], [0.16, 0.26], [0.15, 0.05], [0, 0.05]], WHITE, place([0.7, 0, 0.35]));
  } else if (style === 'feast') {
    kit.add(new THREE.CylinderGeometry(1.35, 1.3, 0.1, 48), WOOD, place([0, 0, 0]));
    for (let i = 0; i < 28; i++) leaf(Math.cos(i * 0.224) * 1.05, 0.1, Math.sin(i * 0.224) * 1.05, 0.32, -i * 0.224, i % 2 ? LEAF : 0x86b84a);
    for (let i = 0; i < 9; i++) slice([-0.4 + (i % 3) * 0.4, 0.16, -0.3 + Math.floor(i / 3) * 0.3], [0.1, 0.4, 0], 0.16, 0.24, meat);
    menu.needs.slice(1).forEach(({ s }, i) => creature(s, [Math.cos(i * 2.1 + 0.6) * 0.78, 0.26, Math.sin(i * 2.1 + 0.6) * 0.78], 0.9, i * 2 + 0.5, browned));
    lemon(0, 0.3, 0.05);
  } else { // 통째로 굽거나 찐 것
    flat();
    for (let i = 0; i < 9; i++) leaf(Math.cos(i * 0.7) * 0.42, 0.1, Math.sin(i * 0.7) * 0.42, 0.34, i * 0.7, i % 2 ? LEAF : 0x86b84a);
    const small = main.size < 0.7, material = /찜|숙회/.test(name) ? steamed : browned;
    if (main.size > 5) for (let i = 0; i < 7; i++) slice([-0.48 + i * 0.16, 0.2, 0], [0, 0.2, -0.4], 0.15, 0.45, meat);
    else for (let i = 0; i < (small ? 3 : 1); i++) creature(main, small ? (main.habit === 'bed' ? [Math.cos(i * 2.1) * 0.4, 0.24, Math.sin(i * 2.1) * 0.4] : [-0.34 + i * 0.34, 0.2, 0]) : [0, 0.22, 0], small ? (main.habit === 'bed' ? 0.72 : 1.15) : 1.65, small ? 0.6 : 1, material);
    lemon(-0.5, 0.2, 0.52);
    lemon(-0.3, 0.2, 0.66, 1);
  }
  const mesh = kit.mesh(plain);
  group.add(mesh);
  return group;
}

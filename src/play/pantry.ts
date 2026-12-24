import * as THREE from 'three';
import { Kit, place } from '../props/kit';
import { PANTRY } from './recipes';

const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
const cache = new Map<string, THREE.BufferGeometry>();

/** 양념통이나 채소 하나. 높이는 약 1, 바닥이 y=0 */
export function jar(name: string): THREE.Mesh {
  let geo = cache.get(name);
  if (!geo) {
    const { look, color } = PANTRY[name], kit = new Kit(900 + name.charCodeAt(0)), dark = new THREE.Color(color).multiplyScalar(0.72);
    const lathe = (profile: number[][], c: Parameters<Kit['add']>[1], m?: THREE.Matrix4) => kit.add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 28), c, m);
    const ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: THREE.ColorRepresentation) => kit.add(new THREE.SphereGeometry(1, 20, 14), c, place([x, y, z], [0, 0, 0], [sx, sy, sz]), 0.05);
    if (look === 'shaker') {
      lathe([[0, 0], [0.26, 0], [0.28, 0.06], [0.23, 0.62], [0, 0.62]], color === 0xffffff ? 0xe8f0f2 : color);
      lathe([[0.24, 0.6], [0.25, 0.72], [0.17, 0.84], [0, 0.88]], 0xb4bcc2);
      for (let k = 0; k < 6; k++) ball(Math.cos(k * 1.05) * 0.09, 0.865, Math.sin(k * 1.05) * 0.09, 0.018, 0.012, 0.018, 0x3a3a3c);
    } else if (look === 'bottle') {
      lathe([[0, 0], [0.22, 0], [0.24, 0.05], [0.24, 0.56], [0.1, 0.76], [0.08, 0.95], [0, 0.95]], color);
      lathe([[0.245, 0.16], [0.25, 0.17], [0.25, 0.44], [0.245, 0.45]], 0xfdf6e6);
      lathe([[0.1, 0.92], [0.1, 1.04], [0, 1.05]], 0xc8483a);
    } else if (look === 'jar') {
      lathe([[0, 0], [0.31, 0], [0.33, 0.08], [0.33, 0.6], [0.27, 0.7], [0, 0.7]], color);
      lathe([[0.3, 0.68], [0.3, 0.82], [0, 0.83]], 0xb98a56);
    } else if (look === 'jug') {
      lathe([[0, 0], [0.27, 0], [0.3, 0.2], [0.28, 0.5], [0.2, 0.72], [0.24, 0.9], [0.2, 0.88], [0.17, 0.72], [0, 0.7]], new THREE.Color(color).multiplyScalar(0.96));
      kit.add(new THREE.TorusGeometry(0.17, 0.035, 8, 20, 3.4), 0x8fb4c0, place([-0.27, 0.48, 0], [0, 0, 1.4]));
      lathe([[0.302, 0.24], [0.308, 0.25], [0.3, 0.36], [0.296, 0.36]], 0x5f9ab0);
    } else if (look === 'can') {
      lathe([[0, 0], [0.3, 0], [0.3, 0.72], [0.27, 0.74], [0, 0.72]], 0xc2ccd0);
      lathe([[0.305, 0.08], [0.305, 0.64]], 0x3f9a6a);
      ball(0.1, 0.36, 0.27, 0.13, 0.13, 0.06, 0x7a5238);
      ball(0.1, 0.36, 0.31, 0.085, 0.085, 0.04, 0xfafaf4);
    } else if (look === 'tub') {
      lathe([[0, 0], [0.3, 0], [0.38, 0.12], [0.36, 0.42], [0.31, 0.46], [0, 0.44]], 0x7a5240);
      kit.add(new THREE.SphereGeometry(0.31, 24, 10, 0, 6.3, 0, 1.5), color, place([0, 0.42, 0], [0, 0, 0], [1, 0.45, 1]));
    } else if (look === 'block') {
      kit.box(0.72, 0.3, 0.42, [0, 0.2, 0], color).box(0.86, 0.05, 0.54, [0, 0.025, 0], 0xb9d0d4).box(0.1, 0.3, 0.42, [0.46, 0.17, 0.02], color, 0, [0, 0.1, -0.5]);
    } else if (look === 'slab') {
      const wedge = new THREE.Shape([[-0.42, 0], [0.42, 0], [0.42, 0.42], [-0.42, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
      kit.add(new THREE.ExtrudeGeometry(wedge, { depth: 0.44, bevelEnabled: false }).translate(0, 0, -0.22), color);
      for (const [x, y, r] of [[0.2, 0.2, 0.07], [-0.08, 0.1, 0.05], [0.32, 0.08, 0.04]]) ball(x, y, 0.22, r, r, 0.012, dark);
    } else if (look === 'bulb') {
      lathe([[0, 0], [0.16, 0.01], [0.34, 0.16], [0.35, 0.32], [0.2, 0.5], [0.07, 0.62], [0.05, 0.78], [0, 0.78]], (p) => new THREE.Color(color).multiplyScalar(0.9 + 0.1 * Math.cos(Math.atan2(p.z, p.x) * 9)));
      if (name === '마늘') ball(0.42, 0.12, 0.24, 0.1, 0.14, 0.1, 0xfffaf0);
    } else if (look === 'pod') {
      if (name === '고추') { kit.tube([[-0.42, 0.3, 0], [-0.1, 0.16, 0.05], [0.2, 0.12, 0], [0.46, 0.24, 0]], 0.085, color, 12); kit.tube([[-0.42, 0.3, 0], [-0.5, 0.4, 0], [-0.52, 0.52, 0.02]], 0.03, 0x5f9a3c); ball(-0.42, 0.3, 0, 0.1, 0.09, 0.1, 0x6fa844); ball(0.46, 0.24, 0, 0.07, 0.07, 0.07, color); }
      else { ball(0, 0.18, 0, 0.4, 0.17, 0.18, color); ball(0.26, 0.28, 0.06, 0.16, 0.18, 0.13, color); ball(-0.24, 0.24, 0.1, 0.13, 0.14, 0.2, dark); ball(0.02, 0.3, -0.08, 0.1, 0.17, 0.1, color); }
    } else if (look === 'stalk') {
      const white = name === '무';
      kit.rod([-0.5, 0.18, 0], [0.12, 0.2, 0], white ? 0.12 : 0.075, white ? 0.2 : 0.085, 0xfdfcf4, 0, 18);
      if (white) { ball(0.12, 0.2, 0, 0.12, 0.2, 0.2, 0xd8e8b4); ball(-0.5, 0.18, 0, 0.12, 0.12, 0.12, 0xfdfcf4); }
      for (let k = 0; k < 5; k++) kit.tube([[0.12, 0.2, 0], [0.34, 0.26 + k * 0.03, (k - 2) * 0.07], [0.6, 0.24 + (k % 3) * 0.14, (k - 2) * 0.14]], 0.045, k % 2 ? 0x7ab648 : 0x5c9a38, 8);
    } else if (look === 'round') {
      if (name === '레몬') { ball(0, 0.27, 0, 0.36, 0.27, 0.27, color); ball(0.36, 0.27, 0, 0.09, 0.07, 0.07, color); ball(-0.35, 0.27, 0, 0.07, 0.06, 0.06, dark); }
      else if (name === '토마토') { ball(0, 0.3, 0, 0.35, 0.3, 0.35, color); for (let k = 0; k < 5; k++) kit.add(new THREE.ConeGeometry(0.05, 0.22, 6), 0x4f8a34, place([Math.cos(k * 1.257) * 0.1, 0.6, Math.sin(k * 1.257) * 0.1], [0, -k * 1.257, -1.35])); }
      else { ball(-0.1, 0.24, 0, 0.36, 0.24, 0.27, color); ball(0.3, 0.17, 0.2, 0.22, 0.17, 0.18, dark); }
    } else if (look === 'mushroom') {
      for (const [x, z, s] of [[-0.12, 0, 1], [0.3, 0.16, 0.66]]) { kit.rod([x, 0, z], [x, 0.3 * s, z], 0.09 * s, 0.08 * s, 0xf4e8d4, 0, 14); kit.add(new THREE.SphereGeometry(0.32 * s, 24, 12, 0, 6.3, 0, 1.6), color, place([x, 0.28 * s, z], [0, 0, 0], [1, 0.9, 1])); }
    } else if (look === 'leaf') {
      for (let k = 0; k < 14; k++) { const a = k * 2.4, tall = name === '채소' ? 0.3 : 0.2; kit.add(new THREE.SphereGeometry(1, 12, 8), new THREE.Color(color).multiplyScalar(0.75 + 0.05 * (k % 8)), place([Math.cos(a) * 0.17, 0.3 + (k % 4) * 0.1, Math.sin(a) * 0.17], [0.7, -a + 1.57, 0], [tall * 0.62, 0.025, tall]), 0.08); }
      kit.rod([0, 0, 0], [0, 0.34, 0], 0.07, 0.1, 0xd4e4a8, 0, 10);
    } else if (look === 'eggs') {
      lathe([[0, 0], [0.4, 0], [0.48, 0.16], [0.44, 0.16], [0, 0.06]], 0xb08a62);
      for (const [x, z] of [[-0.18, 0], [0.18, 0.06], [0, -0.2]]) ball(x, 0.25, z, 0.16, 0.2, 0.16, color);
    } else if (look === 'noodle') {
      for (let k = 0; k < 40; k++) { const a = k * 2.4, d = 0.16 * Math.sqrt(k / 40); kit.rod([Math.cos(a) * d * 1.5, 0, Math.sin(a) * d * 1.5], [-Math.cos(a) * d * 1.3, 1, -Math.sin(a) * d * 1.3], 0.013, 0.013, color, 0.1, 5); }
      lathe([[0.075, 0.44], [0.09, 0.46], [0.09, 0.56], [0.075, 0.58]], 0xc8483a);
    } else if (look === 'bread') {
      kit.add(new THREE.SphereGeometry(1, 28, 16), color, place([0, 0.22, 0], [0, 0.3, 0], [0.52, 0.25, 0.3]));
      for (const x of [-0.22, 0, 0.22]) kit.add(new THREE.SphereGeometry(1, 12, 8), 0xf6dca4, place([x, 0.44, 0.02 - x * 0.3], [0, 0.6, 0], [0.035, 0.03, 0.15]));
    } else {
      for (let k = 0; k < 4; k++) kit.add(name === '김' ? new THREE.BoxGeometry(0.7, 0.015, 0.56) : new THREE.CylinderGeometry(0.44, 0.44, 0.03, 32), color, place([k * 0.02, 0.03 + k * 0.045, 0], [0, k * 0.09, 0]), 0.08);
    }
    geo = kit.mesh(material).geometry;
    cache.set(name, geo);
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

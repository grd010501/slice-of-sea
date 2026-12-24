import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patch } from '../props/patch';
import { loft } from '../props/kit';
import { relief } from '../core/surface';

export type P3 = [number, number, number];
export type Hue = THREE.Color | number;
export type Paint = Hue | ((p: THREE.Vector3, i: number) => Hue);
/** 움직임: 흔들리는 방향과 폭 x, y, z 그리고 위상 */
export type Move = (p: THREE.Vector3) => [number, number, number, number];
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const mix = (a: Hue, b: Hue, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));
export const step = THREE.MathUtils.smoothstep;

/** 여러 점을 부드럽게 잇는 곡선 값 */
export function curve(points: number[][]): (s: number) => number {
  return (s) => {
    let i = 0;
    while (i < points.length - 2 && s > points[i + 1][0]) i++;
    const slope = (k: number) => {
      const a = points[Math.max(k - 1, 0)], b = points[Math.min(k + 1, points.length - 1)];
      return (b[1] - a[1]) / (b[0] - a[0]);
    };
    const [x0, y0] = points[i], [x1, y1] = points[i + 1], d = x1 - x0, t = THREE.MathUtils.clamp((s - x0) / d, 0, 1);
    return (2 * t ** 3 - 3 * t * t + 1) * y0 + (t ** 3 - 2 * t * t + t) * d * slope(i) + (3 * t * t - 2 * t ** 3) * y1 + (t ** 3 - t * t) * d * slope(i + 1);
  };
}

/** 부품을 모아 색과 움직임을 가진 생물 하나로 합친다 */
export class Shape {
  private parts: THREE.BufferGeometry[] = [];
  /** 겉의 질감. 0 지느러미, 1 비늘, 2 껍질과 살갗, 3 매끈한 살, 4 눈 */
  skin = 2;
  constructor(private move: Move = () => [0, 0, 0, 0]) {}
  /** 잠깐 다른 질감으로 그린다 */
  as(skin: number, build: () => void): this { const before = this.skin; this.skin = skin; build(); this.skin = before; return this; }

  add(geo: THREE.BufferGeometry, paint: Paint, matrix?: THREE.Matrix4, move = this.move): this {
    const g = geo.clone();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    const pos = g.attributes.position, n = pos.count, color = new Float32Array(n * 3), p = V(0, 0, 0), c = new THREE.Color();
    for (let i = 0; i < n; i++) c.set(typeof paint === 'function' ? paint(p.fromBufferAttribute(pos, i), i) : paint).toArray(color, i * 3);
    if (matrix) g.applyMatrix4(matrix);
    const swing = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) swing.set(move(p.fromBufferAttribute(g.attributes.position, i)), i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('aSkin', new THREE.BufferAttribute(new Float32Array(n).fill(this.skin), 1));
    g.setAttribute('aMove', new THREE.BufferAttribute(swing, 4));
    if (!g.index) g.setIndex([...Array(n).keys()]);
    this.parts.push(g);
    return this;
  }

  ball(at: P3, scale: P3, paint: Paint, detail = 16, move = this.move): this {
    return this.add(new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)), paint, new THREE.Matrix4().makeScale(...scale).setPosition(...at), move);
  }

  /** 굵기가 변하는 매끄러운 다리·팔·꼬리 */
  limb(points: P3[], radii: number[], paint: Paint, sides = 8, steps = points.length * 4, move = this.move): this {
    const path = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), frame = path.computeFrenetFrames(steps);
    const r = curve(radii.map((v, i) => [i / (radii.length - 1), v]));
    return this.add(loft(Array.from({ length: steps + 1 }, (_, i) => {
      const c = path.getPointAt(i / steps), w = Math.max(r(i / steps), 0.0008);
      return Array.from({ length: sides }, (_, k) => {
        const a = (k / sides) * Math.PI * 2;
        return c.clone().addScaledVector(frame.normals[i], Math.cos(a) * w).addScaledVector(frame.binormals[i], Math.sin(a) * w);
      });
    })), paint, undefined, move);
  }

  /** base 선에서 tip 선까지 펼친 얇은 막. 결을 따라 줄무늬가 진다. */
  fin(base: (u: number) => THREE.Vector3, tip: (u: number) => THREE.Vector3, root: Hue, edge: Hue, columns = 14, move = this.move): this {
    const rows = 4;
    const g = loft(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: columns + 1 }, (_, i) => base(i / columns).lerp(tip(i / columns), j / rows))), false);
    return this.as(0, () => this.add(g, (_, i) => mix(root, edge, (Math.floor(i / (columns + 1)) / rows) ** 1.5).multiplyScalar(i % (columns + 1) % 2 ? 0.8 : 1.05), undefined, move));
  }

  eye(at: P3, r: number, iris: Hue = 0xe8c86a): this {
    const s = Math.sign(at[0]) || 1;
    return this.as(4, () => this.ball(at, [r * 0.55, r, r], iris, 18)
      .ball([at[0] + s * r * 0.3, at[1], at[2]], [r * 0.4, r * 0.64, r * 0.64], 0x0b0b10, 14)
      .ball([at[0] + s * r * 0.62, at[1] + r * 0.28, at[2] + r * 0.25], [r * 0.12, r * 0.18, r * 0.18], 0xffffff, 6));
  }

  done(): THREE.BufferGeometry { return mergeGeometries(this.parts); }
}

/** aBeat = (지금 박자, 움직임 폭). 생물마다 다른 박자로 aMove를 따라 움직이는 재질 */
export function creatureMaterial(options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return patch(relief(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.08, side: THREE.DoubleSide, ...options }), 'creature'), 'creature', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMove;\nattribute vec2 aBeat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aMove.xyz * aBeat.y * sin(aBeat.x + aMove.w);');
  });
}

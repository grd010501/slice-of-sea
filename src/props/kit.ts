import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { random } from '../world/noise';

const UP = new THREE.Vector3(0, 1, 0);
type P = [number, number, number];
type Paint = THREE.ColorRepresentation | ((p: THREE.Vector3) => THREE.ColorRepresentation);

/** 작은 부품을 모아 하나의 메시로 합친다. 물체 수가 많아도 그리기 명령은 하나다. */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  readonly rnd: () => number;

  /** frame: 이 묶음 전체의 위치와 방향 */
  constructor(seed: number, private frame = new THREE.Matrix4()) {
    this.rnd = random(seed);
  }

  /** jitter: 부품마다 밝기를 조금씩 다르게 하는 정도 */
  add(geo: THREE.BufferGeometry, color: Paint, matrix?: THREE.Matrix4, jitter = 0): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    // uv를 실제 길이로 바꿔 나뭇결이 부품 크기와 상관없이 같은 굵기로 보이게 한다
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    const axes: ('x' | 'y' | 'z')[] = ['x', 'y', 'z'];
    const long = axes.reduce((a, b) => (size[b] > size[a] ? b : a));
    const [s, t] = axes.filter((a) => a !== long);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const get = { x: (i: number) => pos.getX(i), y: (i: number) => pos.getY(i), z: (i: number) => pos.getZ(i) };
    const seed = this.rnd() * 20;
    const uv = new Float32Array(pos.count * 2), col = new Float32Array(pos.count * 3);
    const tone = 1 + (this.rnd() - 0.5) * 2 * jitter;
    const c = new THREE.Color(), p = new THREE.Vector3();
    if (typeof color !== 'function') c.set(color).multiplyScalar(tone);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = get[long](i) + seed;
      uv[i * 2 + 1] = get[s](i) + get[t](i) + seed;
      if (typeof color === 'function') c.set(color(p.fromBufferAttribute(pos, i))).multiplyScalar(tone);
      c.toArray(col, i * 3);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (matrix) g.applyMatrix4(matrix);
    g.applyMatrix4(this.frame);
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, at: P, color: THREE.ColorRepresentation, jitter = 0, rot: P = [0, 0, 0]): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, place(at, rot), jitter);
  }

  /** 두 점을 잇는 각목 */
  beam(a: P, b: P, w: number, h: number, color: THREE.ColorRepresentation, jitter = 0): this {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const len = from.distanceTo(to);
    const m = new THREE.Matrix4().lookAt(from, to, Math.abs(to.y - from.y) > len * 0.99 ? new THREE.Vector3(1, 0, 0) : UP);
    m.setPosition(from.add(to).multiplyScalar(0.5));
    return this.add(new THREE.BoxGeometry(w, h, len), color, m, jitter);
  }

  /** 두 점을 잇는 원기둥 */
  rod(a: P, b: P, r0: number, r1: number, color: THREE.ColorRepresentation, jitter = 0, sides = 10): this {
    const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from);
    const len = dir.length();
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
    m.setPosition(from.addScaledVector(dir, len / 2));
    return this.add(new THREE.CylinderGeometry(r1, r0, len, sides), color, m, jitter);
  }

  tube(points: P[], r: number, color: THREE.ColorRepresentation, sides = 6): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return this.add(new THREE.TubeGeometry(curve, points.length * 5, r, sides), color);
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.parts = [];
    return mesh;
  }
}

/** 단면 고리를 차례로 이은 매끄러운 껍질 (선체, 동체, 물고기) */
export function loft(rings: THREE.Vector3[][], closed = true): THREE.BufferGeometry {
  const n = rings[0].length, position: number[] = [], index: number[] = [];
  for (const ring of rings) for (const p of ring) position.push(p.x, p.y, p.z);
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < (closed ? n : n - 1); k++) {
    const a = i * n + k, b = i * n + ((k + 1) % n);
    index.push(a, b, a + n, b, b + n, a + n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function place(at: P, rot: P = [0, 0, 0], scale: P | number = 1): THREE.Matrix4 {
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), s,
  );
}

/** 색과 흔들림을 가진 삼각형을 직접 쌓는다 (잎, 짚, 풀) */
export class Strands {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private sway: number[] = [];

  triangle(points: THREE.Vector3[], normal: THREE.Vector3, colors: THREE.Color[], sway?: [number, number, number][]): void {
    points.forEach((p, i) => {
      this.position.push(p.x, p.y, p.z);
      this.normal.push(normal.x, normal.y, normal.z);
      const c = colors[i];
      this.color.push(c.r, c.g, c.b);
      this.sway.push(...(sway?.[i] ?? [0, 0, 0]));
    });
  }

  /** 점들을 따라 폭이 변하는 띠. width가 0이면 뾰족한 끝이 된다. */
  ribbon(
    path: THREE.Vector3[], side: THREE.Vector3, width: number[], normal: THREE.Vector3,
    colors: THREE.Color[], sway?: [number, number, number][],
  ): void {
    const at = (i: number, k: number) => path[i].clone().addScaledVector(side, width[i] * k);
    for (let i = 0; i < path.length - 1; i++) {
      const c = [colors[i], colors[i + 1]], s = sway && [sway[i], sway[i + 1]];
      if (width[i] > 0) this.triangle([at(i, -1), at(i, 1), at(i + 1, 1)], normal, [c[0], c[0], c[1]], s && [s[0], s[0], s[1]]);
      if (width[i + 1] > 0) this.triangle([at(i, -1), at(i + 1, 1), at(i + 1, -1)], normal, [c[0], c[1], c[1]], s && [s[0], s[1], s[1]]);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 3));
    return g;
  }
}

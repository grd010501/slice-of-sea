import * as THREE from 'three';
import { fbm, noise } from '../world/noise';

/**
 * 조리용 재료를 빚는 도구. 같은 점들로 생것과 익은 것, 두 모습을 함께 만든다.
 * 두 모습은 모프 타깃으로 들어가므로 익는 동안 형태, 색, 법선이 이어서 바뀐다.
 */
export type Hue = THREE.ColorRepresentation;
export type P3 = [number, number, number];
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const { clamp, lerp, smoothstep: soft } = THREE.MathUtils;
export const TAU = Math.PI * 2;
export { fbm, noise };
/** 가운데가 솟은 종 모양 */
export const bell = (x: number, w: number) => Math.exp(-((x / w) ** 2));
export const mix = (a: Hue, b: Hue, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1));

/** 겉의 질감. 셰이더(material.ts)의 갈래와 짝을 이룬다 */
export const KIND = { smooth: 0, scale: 1, growth: 2, crust: 3, fiber: 4, muscle: 5, rough: 6, skin: 7, leaf: 8, bread: 9, nacre: 10 } as const;
/** gloss 윤기 0~1, thin 빛이 비치는 정도 0~1, mark 갈래마다 다른 세기 */
export interface Finish { kind?: keyof typeof KIND; gloss?: number; thin?: number; mark?: number }
export type Sheet = {
  nu: number; nv: number;
  /** u, v는 0~1. wrap이면 끝과 처음이 이어진다 */
  at: (u: number, v: number) => THREE.Vector3;
  done?: (u: number, v: number) => THREE.Vector3;
  wrapU?: boolean; wrapV?: boolean;
  flip?: boolean;
  color: (u: number, v: number, p: THREE.Vector3) => Hue;
  cooked?: (u: number, v: number, p: THREE.Vector3) => Hue;
  /** 무늬를 매기는 좌표. 없으면 생것의 자리 */
  coord?: (u: number, v: number, p: THREE.Vector3) => P3;
} & Finish;

export class Clay {
  private a = { p: [] as number[], n: [] as number[], c: [] as number[], p2: [] as number[], n2: [] as number[], c2: [] as number[], s: [] as number[], q: [] as number[] };
  private index: number[] = [];
  private frame: { raw: THREE.Matrix4; done: THREE.Matrix4 } | null = null;

  /** 안에서 만든 것을 통째로 옮긴다. 익은 뒤의 자리를 따로 줄 수 있다 */
  within(raw: THREE.Matrix4, build: () => void, done = raw): this {
    const before = this.frame;
    this.frame = before ? { raw: before.raw.clone().multiply(raw), done: before.done.clone().multiply(done) } : { raw, done };
    build();
    this.frame = before;
    return this;
  }

  sheet(o: Sheet): this {
    const nu = o.nu + (o.wrapU ? 0 : 1), nv = o.nv + (o.wrapV ? 0 : 1), base = this.a.p.length / 3, { a } = this;
    const raw: THREE.Vector3[] = [], done: THREE.Vector3[] = [], tris: number[] = [];
    const c = new THREE.Color();
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = i / o.nu, v = j / o.nv, p = o.at(u, v), q = o.done ? o.done(u, v) : p.clone();
      const at = o.coord ? o.coord(u, v, p) : (p.toArray() as P3);
      c.set(o.color(u, v, p)).toArray(a.c, a.c.length);
      c.set((o.cooked ?? o.color)(u, v, p)).toArray(a.c2, a.c2.length);
      a.s.push(KIND[o.kind ?? 'smooth'], o.gloss ?? 0.5, o.thin ?? 0, o.mark ?? 1);
      a.q.push(...at);
      if (this.frame) { p.applyMatrix4(this.frame.raw); q.applyMatrix4(this.frame.done); }
      raw.push(p);
      done.push(q);
    }
    const id = (i: number, j: number) => (i % nu) * nv + (j % nv);
    for (let i = 0; i < o.nu; i++) for (let j = 0; j < o.nv; j++) {
      const w = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
      if (o.flip) tris.push(w[0], w[2], w[1], w[0], w[3], w[2]); else tris.push(w[0], w[1], w[2], w[0], w[2], w[3]);
    }
    const normals = (pts: THREE.Vector3[], out: number[]) => {
      const n = pts.map(() => V()), e = V(), f = V();
      for (let t = 0; t < tris.length; t += 3) {
        e.subVectors(pts[tris[t + 1]], pts[tris[t]]);
        f.subVectors(pts[tris[t + 2]], pts[tris[t]]);
        e.cross(f);
        for (let k = 0; k < 3; k++) n[tris[t + k]].add(e);
      }
      // 한 점에 모인 끝(극)은 같은 법선을 쓴다
      for (const j of [0, nv - 1]) if (!o.wrapV && pts[id(0, j)].distanceToSquared(pts[id(Math.floor(nu / 2), j)]) < 1e-10) { const s = V(); for (let i = 0; i < nu; i++) s.add(n[id(i, j)]); for (let i = 0; i < nu; i++) n[id(i, j)].copy(s); }
      for (const i of [0, nu - 1]) if (!o.wrapU && pts[id(i, 0)].distanceToSquared(pts[id(i, Math.floor(nv / 2))]) < 1e-10) { const s = V(); for (let j = 0; j < nv; j++) s.add(n[id(i, j)]); for (let j = 0; j < nv; j++) n[id(i, j)].copy(s); }
      for (const v of n) { if (v.lengthSq() < 1e-20) v.set(0, 1, 0); v.normalize().toArray(out, out.length); }
    };
    normals(raw, a.n);
    normals(done, a.n2);
    for (const p of raw) a.p.push(p.x, p.y, p.z);
    for (const p of done) a.p2.push(p.x, p.y, p.z);
    for (const t of tris) this.index.push(base + t);
    return this;
  }

  /** 길쭉하거나 둥근 덩어리. lump로 겉을 울퉁불퉁하게 */
  ball(at: P3, r: P3 | number, color: Hue | ((p: THREE.Vector3) => Hue), o: Finish & { cooked?: Hue | ((p: THREE.Vector3) => Hue); lump?: (p: THREE.Vector3) => number; seg?: number; grown?: number; doneAt?: P3 } = {}): this {
    const [x, y, z] = typeof r === 'number' ? [r, r, r] : r, seg = o.seg ?? 24, dir = V();
    const point = (at0: P3, k: number) => (u: number, v: number) => {
      dir.set(Math.sin(v * Math.PI) * Math.cos(u * TAU), Math.cos(v * Math.PI), Math.sin(v * Math.PI) * Math.sin(u * TAU));
      const s = k * (1 + (o.lump?.(dir) ?? 0));
      return V(at0[0] + dir.x * x * s, at0[1] + dir.y * y * s, at0[2] + dir.z * z * s);
    };
    const pick = (h: Hue | ((p: THREE.Vector3) => Hue)) => (_u: number, _v: number, p: THREE.Vector3) => (typeof h === 'function' ? h(V((p.x - at[0]) / x, (p.y - at[1]) / y, (p.z - at[2]) / z)) : h);
    return this.sheet({ ...o, nu: seg, nv: Math.ceil(seg * 0.6), wrapU: true, flip: true, at: point(at, 1), done: point(o.doneAt ?? at, o.grown ?? 1), color: pick(color), cooked: o.cooked === undefined ? undefined : pick(o.cooked) });
  }

  /** 길을 따라가는 관. 굵기 r(t)과 단면을 바꿀 수 있고 양끝은 둥글게 막힌다 */
  limb(path: P3[], r: number[] | ((t: number, a: number) => number), color: Hue | ((t: number, a: number, p: THREE.Vector3) => Hue), o: Finish & { cooked?: Hue | ((t: number, a: number, p: THREE.Vector3) => Hue); donePath?: P3[]; doneR?: number[] | ((t: number, a: number) => number); rows?: number; sides?: number; flat?: number; coord?: Sheet['coord'] } = {}): this {
    const rows = o.rows ?? path.length * 6, sides = o.sides ?? 10;
    const tube = (pts: P3[], rad: number[] | ((t: number, a: number) => number)) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), frames = curve.computeFrenetFrames(rows, false);
      const width = (t: number, a: number) => { if (typeof rad === 'function') return rad(t, a); const f = t * (rad.length - 1), i = Math.min(rad.length - 2, Math.floor(f)); return lerp(rad[i], rad[i + 1], f - i); };
      return (u: number, v: number) => {
        // 양끝 두 줄은 끝을 둥글게 오므린다
        const i = Math.round(u * (rows + 4)), k = clamp(i - 2, 0, rows), t = k / rows, a = v * TAU, end = i < 2 ? i : i > rows + 2 ? rows + 4 - i : 2;
        const w = width(t, a) * [0, 0.72, 1][end], out = (i < 2 ? -1 : 1) * width(t, 0) * [0.62, 0.42, 0][end];
        return curve.getPointAt(t).addScaledVector(frames.normals[k], Math.cos(a) * w).addScaledVector(frames.binormals[k], Math.sin(a) * w * (o.flat ?? 1)).addScaledVector(frames.tangents[k], out);
      };
    };
    const pick = (h: Hue | ((t: number, a: number, p: THREE.Vector3) => Hue)) => (u: number, v: number, p: THREE.Vector3) => (typeof h === 'function' ? h(clamp((u * (rows + 4) - 2) / rows, 0, 1), v * TAU, p) : h);
    return this.sheet({ ...o, nu: rows + 4, nv: sides, wrapV: true, at: tube(path, r), done: o.donePath || o.doneR ? tube(o.donePath ?? path, o.doneR ?? r) : undefined, color: pick(color), cooked: o.cooked === undefined ? undefined : pick(o.cooked) });
  }

  /** 두께가 있는 얇은 막 (지느러미, 잎, 귀). w는 뿌리 0에서 끝 1 */
  blade(o: Omit<Sheet, 'nu' | 'nv' | 'at' | 'done' | 'wrapU' | 'wrapV'> & { nu: number; nw: number; at: (u: number, w: number) => THREE.Vector3; done?: (u: number, w: number) => THREE.Vector3; thick: (u: number, w: number) => number; up?: THREE.Vector3; wrap?: boolean }): this {
    const loop = o.nw * 2, up = o.up ?? V(0, 1, 0);
    const both = (f: (u: number, w: number) => THREE.Vector3) => (u: number, v: number) => {
      const k = Math.round(v * loop) % loop, w = (k <= o.nw ? k : loop - k) / o.nw, side = k === 0 || k === o.nw ? 0 : k < o.nw ? 1 : -1;
      return f(u, w).addScaledVector(up, side * o.thick(u, w));
    };
    const fold = (f?: (u: number, w: number, p: THREE.Vector3) => Hue) => f && ((u: number, v: number, p: THREE.Vector3) => { const k = Math.round(v * loop); return f(u, (k <= o.nw ? k : loop - k) / o.nw, p); });
    return this.sheet({ ...o, nv: loop, wrapV: true, wrapU: o.wrap, at: both(o.at), done: o.done && both(o.done), color: fold(o.color)!, cooked: fold(o.cooked) });
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n), { a } = this;
    g.setAttribute('position', f(a.p, 3));
    g.setAttribute('normal', f(a.n, 3));
    g.setAttribute('color', f(a.c, 3));
    g.setAttribute('aSkin', f(a.s, 4));
    g.setAttribute('aCoord', f(a.q, 3));
    g.morphAttributes = { position: [f(a.p2, 3)], normal: [f(a.n2, 3)], color: [f(a.c2, 3)] };
    g.setIndex(this.index);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.boundingSphere!.radius *= 1.4; // 익으며 벌어지는 만큼
    return g;
  }
}

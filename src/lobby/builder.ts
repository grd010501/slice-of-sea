import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Skin = 'stone' | 'plaster' | 'travertine' | 'brick' | 'oak' | 'slat' | 'walnut' | 'fabric' | 'rug' | 'leaf' | 'bark' | 'clay' | 'metal' | 'soil' | 'glaze' | 'grass' | 'glow';
export type P3 = [number, number, number];
type Surface = (u: number, v: number) => P3;
/** 빛 그림(라이트맵) 안의 한 칸. 표면을 펼친 자리다 */
interface Chart { w: number; h: number; x: number; y: number; at: Surface; normal: Surface; out: boolean }
interface Part { geo: THREE.BufferGeometry; skin: Skin; chart: number; out: boolean; blocks: boolean; bake?: THREE.Color }
/** 미리 계산할 때 쓰는 등 */
export type Light =
  | { kind: 'strip'; a: P3; b: P3; dir: P3; color: P3 } // 길게 숨긴 띠 조명
  | { kind: 'spot'; at: P3; dir: P3; inner: number; outer: number; size: number; color: P3 } // 매입등
  | { kind: 'ball'; at: P3; size: number; color: P3 }; // 갓을 씌운 등

const PAD = 3;
export const ATLAS = 1024;
/** 바깥 물건은 훨씬 밝으므로 이만큼 나누어 담는다 */
export const OUTSIDE = 8;

/**
 * 로비의 모양을 쌓는다. 바닥·벽처럼 넓은 면은 빛 그림 한 장에 자리를 받고(`patch`),
 * 가구와 잎은 꼭짓점마다 빛을 하나씩 받는다(`solid`, `leaf`). 같은 코드가 게임과 빛 계산 도구에서 똑같이 돈다.
 */
export class Builder {
  readonly charts: Chart[] = [];
  readonly parts: Part[] = [];
  readonly lights: Light[] = [];
  /** 빛을 재는 점. 위치와 방향, 잎이면 양쪽 */
  readonly points: number[] = [];
  outside = false;

  /** 넓은 면. f는 (0~1, 0~1)을 자리로 바꾸고, w와 h는 실제 길이(m), px는 1m에 넣는 빛 칸 수, face는 앞면이 보는 쪽 */
  patch(skin: Skin, color: THREE.ColorRepresentation, f: Surface, o: { w: number; h: number; face: P3; nu?: number; nv?: number; px?: number; bake?: THREE.ColorRepresentation; clear?: boolean; turn?: boolean }): number {
    const { w, h, nu = 1, nv = 1, px = 30 } = o;
    const g = grid(nu, nv, f, { face: o.face }), pos = g.attributes.position, nor = g.attributes.normal, uv = new Float32Array(pos.count * 2), light = new Float32Array(pos.count * 2);
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
      uv.set(o.turn ? [(j / nv) * h, (i / nu) * w] : [(i / nu) * w, (j / nv) * h], k * 2);
      light.set([i / nu, j / nv], k * 2);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('light', new THREE.BufferAttribute(light, 2));
    const look = (a: THREE.BufferAttribute): Surface => (u, v) => { // 그려지는 모양 그대로의 자리
      const x = Math.min(u * nu, nu - 1e-6), y = Math.min(v * nv, nv - 1e-6), i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j, k = j * (nu + 1) + i, out: P3 = [0, 0, 0];
      for (const [n, m] of [[k, (1 - s) * (1 - t)], [k + 1, s * (1 - t)], [k + nu + 1, (1 - s) * t], [k + nu + 2, s * t]]) { out[0] += a.getX(n) * m; out[1] += a.getY(n) * m; out[2] += a.getZ(n) * m; }
      return out;
    };
    const id = this.charts.push({ w: Math.max(4, Math.ceil(w * px - 1e-3) + 1), h: Math.max(4, Math.ceil(h * px - 1e-3) + 1), x: 0, y: 0, at: look(pos as THREE.BufferAttribute), normal: look(nor as THREE.BufferAttribute), out: this.outside }) - 1;
    this.parts.push({ geo: paint(g, color), skin, chart: id, out: this.outside, blocks: !o.clear, bake: o.bake === undefined ? undefined : new THREE.Color(o.bake) });
    return id;
  }

  /** 네 모서리로 정하는 평평한 면: 시작점, 가로, 세로 */
  flat(skin: Skin, color: THREE.ColorRepresentation, at: P3, u: P3, v: P3, face: P3, o: { px?: number; bake?: THREE.ColorRepresentation; clear?: boolean; turn?: boolean } = {}): number {
    return this.patch(skin, color, (s, t) => [at[0] + u[0] * s + v[0] * t, at[1] + u[1] * s + v[1] * t, at[2] + u[2] * s + v[2] * t], { w: Math.hypot(...u), h: Math.hypot(...v), face, ...o });
  }

  /** 상자. skip에 적은 면(x X y Y z Z, 대문자가 +쪽)은 만들지 않는다. clear면 빛을 가리지 않는다 */
  box(skin: Skin, color: THREE.ColorRepresentation, a: P3, b: P3, skip = '', px = 30, clear = false): void {
    const [x, y, z] = a, w = b[0] - x, h = b[1] - y, d = b[2] - z, o = { px, clear };
    if (!skip.includes('x')) this.flat(skin, color, [x, y, z], [0, 0, d], [0, h, 0], [-1, 0, 0], o);
    if (!skip.includes('X')) this.flat(skin, color, [x + w, y, z], [0, 0, d], [0, h, 0], [1, 0, 0], o);
    if (!skip.includes('y')) this.flat(skin, color, [x, y, z], [w, 0, 0], [0, 0, d], [0, -1, 0], o);
    if (!skip.includes('Y')) this.flat(skin, color, [x, y + h, z], [w, 0, 0], [0, 0, d], [0, 1, 0], o);
    if (!skip.includes('z')) this.flat(skin, color, [x, y, z], [w, 0, 0], [0, h, 0], [0, 0, -1], o);
    if (!skip.includes('Z')) this.flat(skin, color, [x, y, z + d], [w, 0, 0], [0, h, 0], [0, 0, 1], o);
  }

  /** 이미 만든 면 위에 얹는 도드라진 장식(벽돌, 골진 나무). 빛은 밑의 면에서 빌린다 */
  onto(chart: number, skin: Skin, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | null, where: (p: THREE.Vector3) => [number, number]): void {
    const pos = geo.attributes.position, light = new Float32Array(pos.count * 2), p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) light.set(where(p.fromBufferAttribute(pos as THREE.BufferAttribute, i)).map((n) => Math.min(1, Math.max(0, n))), i * 2);
    geo.setAttribute('light', new THREE.BufferAttribute(light, 2));
    this.parts.push({ geo: color === null ? geo : paint(geo, color), skin, chart, out: this.outside, blocks: false });
  }

  /**
   * 가구처럼 둥근 물건. 꼭짓점마다 빛을 잰다. every를 주면(가지) 그만큼 이어진 꼭짓점이 하나를 나눠 쓴다.
   * 자리를 반올림해 합치지 않는다. 브라우저마다 끝자리가 달라 순서가 밀리면 빛이 뒤섞인다.
   */
  solid(skin: Skin, color: THREE.ColorRepresentation, geo: THREE.BufferGeometry, m?: THREE.Matrix4, every = 0): void {
    if (m) geo.applyMatrix4(m);
    const pos = geo.attributes.position, nor = geo.attributes.normal, id = new Float32Array(pos.count), base = this.points.length / 7;
    for (let i = 0; i < pos.count; i++) {
      id[i] = base + (every ? Math.floor(i / every) : i);
      if (every && i % every) continue;
      this.points.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (every) this.points.push(0, 1, 0, this.outside ? 3 : 1); else this.points.push(nor.getX(i), nor.getY(i), nor.getZ(i), this.outside ? 2 : 0);
    }
    geo.setAttribute('point', new THREE.BufferAttribute(id, 1));
    this.parts.push({ geo: geo.attributes.color ? geo : paint(geo, color), skin, chart: -1, out: this.outside, blocks: true });
  }

  /** 잎 뭉치. 한 장마다 빛을 하나씩 잰다 */
  foliage(f: Foliage): void {
    if (!f.count) return;
    const g = f.geometry(), id = new Float32Array(f.leafOf.length), base = this.points.length / 7;
    f.leafOf.forEach((n, i) => { id[i] = base + n; });
    f.centers.forEach((c) => this.points.push(...c, this.outside ? 3 : 1));
    g.setAttribute('point', new THREE.BufferAttribute(id, 1));
    this.parts.push({ geo: g, skin: 'leaf', chart: -1, out: this.outside, blocks: true });
  }

  /** 스스로 빛나는 면. 밝기는 색에 곱해 둔다 */
  glow(color: THREE.ColorRepresentation, power: number, geo: THREE.BufferGeometry, m?: THREE.Matrix4): void {
    if (m) geo.applyMatrix4(m);
    this.parts.push({ geo: geo.attributes.color ? geo : paint(geo, new THREE.Color(color).multiplyScalar(power)), skin: 'glow', chart: -1, out: false, blocks: false });
  }

  /** 빛 그림의 자리를 정한다 */
  pack(): number {
    let x = 0, y = 0, tall = 0;
    for (const c of [...this.charts].sort((a, b) => b.h - a.h || b.w - a.w)) {
      const w = c.w + PAD * 2, h = c.h + PAD * 2;
      if (x + w > ATLAS) { x = 0; y += tall; tall = 0; }
      c.x = x + PAD; c.y = y + PAD; x += w; tall = Math.max(tall, h);
    }
    if (y + tall > ATLAS) throw new Error(`빛 그림이 넘친다: ${y + tall}`);
    for (const p of this.parts) {
      if (p.chart < 0) continue;
      const c = this.charts[p.chart], a = p.geo.attributes.light as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) a.setXY(i, (c.x + 0.5 + a.getX(i) * (c.w - 1)) / ATLAS, (c.y + 0.5 + a.getY(i) * (c.h - 1)) / ATLAS);
    }
    return y + tall;
  }

  /** 재질과 빛을 받는 방식이 같은 것끼리 한 덩어리로 합친다 */
  merged(): { skin: Skin; mapped: boolean; out: boolean; geo: THREE.BufferGeometry }[] {
    const groups = new Map<string, Part[]>();
    for (const p of this.parts) { const k = `${p.skin}|${p.chart >= 0}|${p.out}`; groups.set(k, [...(groups.get(k) ?? []), p]); }
    return [...groups.values()].map((list) => {
      const keep = list[0].skin === 'glow' ? ['position', 'normal', 'color'] : ['position', 'normal', 'color', 'uv', list[0].chart >= 0 ? 'light' : 'point'];
      const geos = list.map(({ geo }) => {
        for (const n of Object.keys(geo.attributes)) if (!keep.includes(n)) geo.deleteAttribute(n);
        if (keep.includes('uv') && !geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
        return geo;
      });
      return { skin: list[0].skin, mapped: list[0].chart >= 0, out: list[0].out, geo: mergeGeometries(geos) };
    });
  }
}

export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** 곡면을 그물로 만든다. uv는 실제 길이(m)에 가깝게 매긴다 */
export function grid(nu: number, nv: number, f: Surface, o: { face?: P3; flip?: boolean } = {}): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], index: number[] = [], uv: number[] = [];
  const V = (p: P3) => new THREE.Vector3(...p), e = 1e-3;
  const normalAt = (u: number, v: number) => { // 끝이 한 점으로 모이는 곳에서는 조금 안쪽에서 잰다
    for (const [s, t] of [[u, v], [u, v < 0.5 ? v + 0.01 : v - 0.01], [u < 0.5 ? u + 0.01 : u - 0.01, v < 0.5 ? v + 0.01 : v - 0.01]]) {
      const n = V(f(s + e, t)).sub(V(f(s - e, t))).cross(V(f(s, t + e)).sub(V(f(s, t - e))));
      if (n.lengthSq() > 1e-16) return n.normalize();
    }
    return new THREE.Vector3(0, 1, 0);
  };
  const flip = o.face ? normalAt(0.5, 0.5).dot(V(o.face)) < 0 : !!o.flip, k = flip ? -1 : 1;
  const across = Array.from({ length: 17 }, (_, i) => V(f(i / 16, 0.5))).reduce((s, p, i, a) => s + (i ? p.distanceTo(a[i - 1]) : 0), 0), along = Array.from({ length: 17 }, (_, i) => V(f(0.5, i / 16))).reduce((s, p, i, a) => s + (i ? p.distanceTo(a[i - 1]) : 0), 0);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, n = normalAt(u, v);
    pos.push(...f(u, v)); nor.push(n.x * k, n.y * k, n.z * k); uv.push(u * across, v * along);
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; index.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** 세로축을 중심으로 돌린 모양. 점은 [반지름, 높이]이고 아래에서 위로 간다. round를 주면 모서리를 둥글린다 */
export function turned(profile: [number, number][], sides = 48, round = 0): THREE.BufferGeometry {
  const pts = round ? rounded(profile, round) : profile, len = pts.map((p, i) => (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  let s = 0; const at = len.map((l) => (s += l));
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides), uv = g.attributes.uv as THREE.BufferAttribute, wide = Math.max(...pts.map((p) => p[0])) * Math.PI * 2;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wide, at[i % pts.length]);
  return g;
}
export function rounded(pts: [number, number][], r: number, steps = 4): [number, number][] {
  return pts.flatMap((p, i) => {
    const a = pts[i - 1], b = pts[i + 1];
    if (!a || !b) return [p];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(r, la / 2, lb / 2);
    const s = [p[0] + ((a[0] - p[0]) * k) / la, p[1] + ((a[1] - p[1]) * k) / la], e = [p[0] + ((b[0] - p[0]) * k) / lb, p[1] + ((b[1] - p[1]) * k) / lb];
    return Array.from({ length: steps + 1 }, (_, n) => { const t = n / steps; return [s[0] * (1 - t) ** 2 + 2 * p[0] * t * (1 - t) + e[0] * t * t, s[1] * (1 - t) ** 2 + 2 * p[1] * t * (1 - t) + e[1] * t * t] as [number, number]; });
  });
}

/**
 * 방석. 네모난 단면을 길을 따라 민다. path(t)는 [x, z, 옆으로 향하는 방향 x, z]이고 단면은 옆으로 a~b, 높이 lo~hi다.
 * 양 끝은 둥글게 오므리고 윗면은 살짝 부풀린다.
 */
export function cushion(path: (t: number) => [number, number, number, number], o: { a: number; b: number; lo: number; hi: number; r: number; length: number; lean?: number; puff?: number; nu?: number }): THREE.BufferGeometry {
  const { a, b, lo, hi, r, length, lean = 0, puff = 0.02, nu = Math.max(10, Math.round(length * 14)) } = o, W = (b - a) / 2, H = (hi - lo) / 2, ma = (a + b) / 2, mh = (lo + hi) / 2;
  const cap = Math.min(0.45, r / length), power = 2 / Math.max(0.16, (r / Math.min(W, H)) * 0.8);
  const curve = (c: number) => Math.sign(c) * Math.abs(c) ** (2 / power);
  const p0 = path(0.4), p1 = path(0.6), turnedOver = (p1[0] - p0[0]) * p0[3] - (p1[1] - p0[1]) * p0[2] > 0; // 길이 어느 쪽으로 돌든 겉면이 바깥을 본다
  return grid(nu, 28, (u, v) => {
    // 끝으로 갈수록 촘촘히 놓고 둥글게 오므린다
    const w = Math.min(1, Math.max(0, u)), t = w - (Math.sin(2 * Math.PI * w) / (2 * Math.PI)) * 0.9, end = Math.min(t, 1 - t) / cap, k = end >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - end) ** 2)), shrink = Math.min(W, H), kw = (W - shrink * (1 - k)) / W, kh = (H - shrink * (1 - k)) / H;
    const ang = v * Math.PI * 2, x = curve(Math.cos(ang)) * W * kw, y = curve(Math.sin(ang)) * H * kh;
    const [px, pz, nx, nz] = path(t), swell = puff * Math.max(0, 1 - (x / W) ** 2) * Math.sin(Math.PI * t) ** 0.6 * Math.sign(y), side = ma + x + lean * (y + H);
    return [px + nx * side, mh + y + swell, pz + nz * side];
  }, { flip: !turnedOver });
}

/** 네 귀가 뾰족하고 가운데가 부푼 쿠션. 가운데가 원점, 앞이 +z */
export function pillow(w: number, h: number, d: number): THREE.BufferGeometry {
  const half = (s: number) => grid(18, 18, (u, v) => {
    const x = Math.min(1, Math.max(0, u)) * 2 - 1, y = Math.min(1, Math.max(0, v)) * 2 - 1, pull = 1 - 0.07 * (1 - x * x) * y * y * 1.2, side = 1 - 0.07 * (1 - y * y) * x * x * 1.2;
    return [(x * w * side) / 2, (y * h * pull) / 2, (s * d * Math.sqrt(Math.max(0, (1 - x ** 4) * (1 - y ** 4)))) / 2 * (1 - 0.12 * Math.abs(x * y))];
  }, { face: [0, 0, s] });
  return mergeGeometries([half(1), half(-1)]);
}

/** 잎 여러 장. 한 장은 가운데가 접히고 끝이 처진 뾰족한 모양이다 */
export class Foliage {
  readonly centers: number[][] = [];
  readonly leafOf: number[] = [];
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = []; private index: number[] = [];
  get count(): number { return this.centers.length; }

  /** at에서 dir로 뻗는 잎. up은 윗면이 보는 쪽 */
  leaf(at: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, length: number, width: number, color: THREE.Color, droop = 0.3, steps = 3): void {
    const side = new THREE.Vector3().crossVectors(dir, up).normalize(), n0 = new THREE.Vector3().crossVectors(side, dir).normalize(), base = this.pos.length / 3, id = this.count, p = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3();
    p.copy(at); d.copy(dir);
    for (let i = 0; i <= steps; i++) {
      const s = i / steps, w = width * 0.5 * Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * s) ** 0.75) * (i === steps ? 0 : 1);
      d.addScaledVector(n0, -droop / steps).normalize();
      n.crossVectors(side, d).normalize();
      for (const k of [-1, 0, 1]) {
        q.copy(p).addScaledVector(side, k * w).addScaledVector(n, Math.abs(k) * w * 0.32);
        this.pos.push(q.x, q.y, q.z);
        const m = n.clone().addScaledVector(side, -k * 0.38).normalize(); this.nor.push(m.x, m.y, m.z);
        const shade = (k ? 0.94 : 1.16) * (0.86 + 0.2 * s); this.col.push(color.r * shade, color.g * shade, color.b * shade);
        this.uv.push(k * 0.5 + 0.5, s); this.leafOf.push(id);
      }
      if (i < steps) { const a = base + i * 3; this.index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); p.addScaledVector(d, length / steps); }
    }
    const c = at.clone().addScaledVector(dir, length * 0.5);
    this.centers.push([c.x, c.y, c.z, n0.x, n0.y, n0.z]);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, data, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
    g.setIndex(this.index);
    return g;
  }
}

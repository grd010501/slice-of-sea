import * as THREE from 'three';
import { breathe } from '../core/breathe';
import { noise } from '../world/noise';

/** 세 방향에서 본 무늬를 섞은 울퉁불퉁함 (0~1) */
export const lumps = (x: number, y: number, z: number): number => (noise(x + 7, y + z * 0.4) + noise(y + 19, z + x * 0.4) + noise(z + 31, x + y * 0.4)) / 3;
/** 둘을 부드럽게 잇는 최솟값 */
export const blend = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** 타원체의 겉까지의 거리 (안쪽이 음수) */
export const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number): number => {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b < 1e-6 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
};

/**
 * 입체 식 하나를 바위 겉면으로 깎아 낸다. rock은 바위 속이 양수, 빈 곳이 음수인 거리다.
 * 먼 곳은 rough로 어림해 건너뛴다(rock과 near보다 많이 다르지 않아야 한다).
 */
export async function carve(rock: (x: number, y: number, z: number) => number, rough: (x: number, y: number, z: number) => number, near: number, box: THREE.Box3, cell: number): Promise<THREE.BufferGeometry> {
  const size = box.getSize(new THREE.Vector3()), nx = Math.ceil(size.x / cell) + 1, ny = Math.ceil(size.y / cell) + 1, nz = Math.ceil(size.z / cell) + 1, { x: x0, y: y0, z: z0 } = box.min;
  const value = new Float32Array(nx * ny * nz), at = (i: number, j: number, k: number) => (k * ny + j) * nx + i, B = 6, skip = B * cell * 0.87 + near;
  for (let k = 0; k < nz; k += B) {
    await breathe();
    for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const d = rough(x0 + (i + B / 2) * cell, y0 + (j + B / 2) * cell, z0 + (k + B / 2) * cell), far = Math.abs(d) > skip;
      for (let c = k; c < Math.min(k + B, nz); c++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++) value[at(a, b, c)] = far ? d : rock(x0 + a * cell, y0 + b * cell, z0 + c * cell);
    }
  }
  // 겉면이 지나는 칸마다 점 하나를 두고, 이웃한 네 칸을 잇는다
  const id = new Int32Array(value.length).fill(-1), position: number[] = [], index: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const edge = (a: number, b: number, c: number, d: number, e: number, f: number) => {
      const u = value[at(i + a, j + b, k + c)], v = value[at(i + d, j + e, k + f)];
      if (u > 0 === v > 0) return;
      const t = u / (u - v);
      sx += a + (d - a) * t; sy += b + (e - b) * t; sz += c + (f - c) * t; n++;
    };
    for (const a of [0, 1]) for (const b of [0, 1]) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (!n) continue;
    id[at(i, j, k)] = position.length / 3;
    position.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
  }
  await breathe();
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (Math.min(a, b, c, d) < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = value[at(i, j, k)] > 0;
    if (v !== value[at(i + 1, j, k)] > 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v);
    if (v !== value[at(i, j + 1, k)] > 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v);
    if (v !== value[at(i, j, k + 1)] > 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v);
  }
  // 벽에서 떨어져 떠 있는 작은 조각은 버린다
  const root = Int32Array.from({ length: position.length / 3 }, (_, i) => i), find = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, many = new Int32Array(root.length);
  for (let i = 0; i < index.length; i += 3) { const a = find(index[i]); root[find(index[i + 1])] = a; root[find(index[i + 2])] = a; }
  for (let i = 0; i < index.length; i += 3) many[find(index[i])]++;
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) if (many[find(index[i])] > 400) kept.push(index[i], index[i + 1], index[i + 2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(kept);
  geo.computeVertexNormals();
  return geo;
}

/** 자리와 겉의 방향에 따라 정점 색을 칠한다 */
export function tint(geo: THREE.BufferGeometry, color: (p: THREE.Vector3, n: THREE.Vector3) => [number, number, number]): THREE.BufferGeometry {
  const { position, normal } = geo.attributes, out = new Float32Array(position.count * 3), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) out.set(color(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i)), i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

/** from에서 to로 가며 0에서 1로 부드럽게 바뀐다. from이 더 커도 된다 */
export const ease = (v: number, from: number, to: number): number => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };

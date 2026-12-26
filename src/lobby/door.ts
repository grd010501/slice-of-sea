import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type P3, paint } from './builder';
import { ROOM } from './plan';
import type { createSkins } from './skins';

/** 들어온 쪽의 두 짝 나무 문. 뒤를 돌아봤을 때 보인다. 빛을 다시 계산하지 않도록 `plan.ts`에 넣지 않고, 받는 빛은 어림해서 칠한다 */
export function createDoor(skin: ReturnType<typeof createSkins>): THREE.Mesh[] {
  const wood: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [], X = 0.15, Z = ROOM.front, W = 1.16, H = 2.62;
  /** 앞(-z)으로 튀어나온 상자. 나뭇결은 긴 쪽을 따라 흐른다 */
  const slab = (list: THREE.BufferGeometry[], color: number, [x, y, z]: P3, [w, h, d]: P3, r = 0.008) => {
    const g = paint(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, d / 2.01)).translate(X + x, y, Z - z), color), p = g.attributes.position, n = g.attributes.normal, day = new Uint8Array(p.count * 4), warm = new Uint8Array(p.count * 4), uv = g.attributes.uv, off = list.length * 1.37;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + off, v = p.getY(i);
      if (h > w) uv.setXY(i, v + off, u); else uv.setXY(i, u, v + off);
      const k = (0.62 + 0.38 * Math.max(0, -n.getZ(i))) * (0.8 + 0.2 * Math.min(1, v / H)) * 255; // 앞면과 위쪽이 밝다
      day.set([0.31 * k, 0.32 * k, 0.33 * k, 255], i * 4); warm.set([0.47 * k, 0.4 * k, 0.33 * k, 255], i * 4);
    }
    g.setAttribute('aDay', new THREE.BufferAttribute(day, 4, true)); g.setAttribute('aWarm', new THREE.BufferAttribute(warm, 4, true));
    list.push(g);
  };
  const FRAME = 0x5f4531, LEAF = 0x8a6040, BRONZE = 0x6b5640;
  for (const s of [-1, 1]) {
    slab(wood, FRAME, [s * (W + 0.09), (H + 0.16) / 2, 0.05], [0.18, H + 0.16, 0.12]); // 문틀
    for (let i = 0; i < 5; i++) slab(wood, LEAF, [s * (0.012 + (W - 0.012) * ((i + 0.5) / 5)), H / 2 + 0.02, 0.03], [(W - 0.012) / 5 - 0.008, H - 0.04, 0.05], 0.012); // 세로로 이어 붙인 널
    slab(metal, BRONZE, [s * 0.12, 1.15, 0.13], [0.034, 1.3, 0.034], 0.016); // 긴 손잡이
    for (const y of [0.62, 1.68]) slab(metal, BRONZE, [s * 0.12, y, 0.09], [0.024, 0.024, 0.08], 0.01);
  }
  slab(wood, 0x1c130d, [0, H / 2, 0.006], [W * 2, H, 0.01], 0.001); // 널 사이로 벽이 보이지 않게
  slab(wood, FRAME, [0, H + 0.09, 0.05], [W * 2 + 0.36, 0.18, 0.12]);
  slab(metal, BRONZE, [0, 0.012, 0.09], [W * 2, 0.024, 0.18], 0.004); // 문턱
  return ([['walnut', wood], ['metal', metal]] as const).map(([name, list]) => { const m = new THREE.Mesh(mergeGeometries(list), skin(name, false, false)); m.matrixAutoUpdate = false; return m; });
}

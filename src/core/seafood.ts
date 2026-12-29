import * as THREE from 'three';
import breamBody from '../assets/seafood/seabream.bin?dense';
import breamNormal from '../assets/seafood/seabream-normal.webp';
import breamSkin from '../assets/seafood/seabream.webp';
import { patch } from '../props/patch';
import { picture, planes, unpack } from '../props/person';

/** 사용자가 준 GLB를 줄여 묶은 해산물(tools/seafood). 바다 자세: 머리 +z, 등 +y */
export interface Scan { place: Float32Array; normal: Int8Array; uv: Uint16Array; eye: Uint8Array; index: Uint16Array; map: THREE.Texture; normalMap: THREE.Texture }

const FILES: Record<string, [string, string, string]> = { seabream: [breamBody, breamSkin, breamNormal] };
const scans = new Map<string, Scan>();
export const scanOf = (id: string): Scan | undefined => scans.get(id);

async function read([body, skin, relief]: [string, string, string]): Promise<Scan> {
  const [data, map, normalMap] = await Promise.all([unpack(body), picture(skin, true), picture(relief, false)]);
  const { head, all } = planes<{ n: number; count: number; min: number[]; size: number }>(data), { n } = head;
  const flat = all(new Uint16Array(n * 3), 3), place = new Float32Array(n * 3);
  for (let i = 0; i < flat.length; i++) place[i] = head.min[i % 3] + (flat[i] / 65535) * head.size;
  return { place, normal: all(new Int8Array(n * 3), 3), uv: all(new Uint16Array(n * 2), 2), eye: all(new Uint8Array(n), 1), index: all(new Uint16Array(head.count), 1), map, normalMap };
}
/** 읽지 못한 것은 건너뛴다. 그 해산물은 코드로 만든 모양을 그대로 쓴다 */
export async function loadSeafood(): Promise<void> {
  await Promise.all(Object.entries(FILES).map(([id, files]) => read(files).then((s) => { scans.set(id, s); }, (error) => console.error('해산물 모델을 읽지 못했습니다', id, error))));
}

function body(s: Scan): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.place.slice(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(s.normal.slice(), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  g.userData.scan = s;
  return g;
}
const boxOf = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
/** 원래 쓰던 모양과 같은 길이, 같은 가운데로 맞춘다 */
function fit(g: THREE.BufferGeometry, like: THREE.BufferGeometry, long: 'x' | 'z'): void {
  const want = boxOf(like), have = boxOf(g), k = (want.max[long] - want.min[long]) / (have.max[long] - have.min[long]);
  g.scale(k, k, k);
  const d = want.getCenter(new THREE.Vector3()).sub(boxOf(g).getCenter(new THREE.Vector3()));
  g.translate(d.x, d.y, d.z);
}
/** 바닷속과 도감의 모양. 꼬리를 흔드는 폭은 코드 물고기와 같다 */
export function seaScan(s: Scan, like: THREE.BufferGeometry, wave = 0.1): THREE.BufferGeometry {
  const g = body(s);
  fit(g, like, 'z');
  const p = g.attributes.position, move = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); move.set([Math.max(0.3 - z, 0) ** 2 * wave * 1.6, 0, 0, z * 4.5], i * 4); }
  g.setAttribute('aMove', new THREE.BufferAttribute(move, 4));
  return g;
}
/** 조리대의 통생선: 옆으로 누워 머리가 +x, 등이 -z. 바닥에 닿는 쪽은 눌려 납작하다 */
export function cookScan(s: Scan, like: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = body(s);
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 1));
  const p = g.attributes.position, n = p.count;
  const flank = (boxOf(g).max.x - boxOf(g).min.x) * 0.112; // 옆구리의 두께. 그보다 튀어나온 가슴지느러미는 몸에 붙인다
  for (let i = 0; i < n; i++) { let y = p.getY(i); if (Math.abs(y) > flank) y = Math.sign(y) * (flank + (Math.abs(y) - flank) * 0.12); p.setY(i, y < 0 ? y * 0.6 : y); }
  fit(g, like, 'x');
  g.translate(0, -boxOf(g).min.y, 0);
  const skin = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) skin.set([11, 0.9, 0.12, s.eye[i]], i * 4); // 11: 무늬를 덧입히지 않고 그림을 그대로 쓰는 살갗
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4));
  g.setAttribute('aCoord', new THREE.BufferAttribute((p.array as Float32Array).slice(), 3));
  return g;
}
/** 그림을 입힌 재질에 필요한 값 */
export const scanMaps = (s: Scan) => ({ map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(1, -1) });
/** 젖은 윤기가 도는 살갗. 꼬리를 흔드는 것은 shape.ts의 생물 재질과 같다 */
export function scanMaterial(s: Scan, swim: boolean): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ ...scanMaps(s), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.22, side: THREE.DoubleSide });
  return !swim ? material : patch(material, 'scan', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMove;\nattribute vec2 aBeat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aMove.xyz * aBeat.y * sin(aBeat.x + aMove.w);');
  });
}

import * as THREE from 'three';
import { bytes } from '../core/dense';
import { applyUnderwater } from '../world/underwater';
import { bounce } from './materials';
import { patch } from './patch';

interface Head { n: number; count: number; min: number[]; size: number; bones: [string, number, [number, number, number]][] }

/** data URI를 그대로 푼다. 어떤 곳에서 열어도 막히지 않게 fetch를 쓰지 않는다 */
export async function unpack(text: string): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes(text)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}

export async function picture(src: string, color: boolean): Promise<THREE.Texture> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const map = new THREE.Texture(image);
  map.flipY = false;
  map.anisotropy = 8;
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

/** 앞 4바이트의 길이, JSON 머리말, 앞의 값과의 차이로 적힌 줄들 */
export function planes<H>(data: Uint8Array) {
  const long = new DataView(data.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + long))) as H;
  let at = 4 + long;
  const read = (out: Uint16Array | Uint8Array | Int8Array, size: number, step: number, off: number) => {
    const wide = out instanceof Uint16Array, lo = data.subarray(at, at + size), hi = wide ? data.subarray(at + size, at + size * 2) : null;
    at += size * (wide ? 2 : 1);
    for (let i = 0, last = 0; i < size; i++) { const d = lo[i] | (hi ? hi[i] << 8 : 0); last += (d >> 1) ^ -(d & 1); out[i * step + off] = last; }
  };
  const all = <T extends Uint16Array | Uint8Array | Int8Array>(out: T, step: number) => { for (let k = 0; k < step; k++) read(out, out.length / step, step, k); return out; };
  return { head, all };
}

/** 그림은 밝고 옅게 칠해져 있어 햇빛 아래에서 하얗게 날아간다. 흰 천은 두고 살결과 머리의 빛깔을 깊게 한다 */
const sunny = (map: THREE.Texture, normalMap: THREE.Texture): THREE.Material => applyUnderwater(bounce(patch(new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1), roughness: 0.82, side: THREE.DoubleSide }), 'person', (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
    float shine = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), bright = smoothstep(0.25, 0.8, shine);
    diffuseColor.rgb = max(mix(vec3(shine), diffuseColor.rgb, mix(1.15, 1.95, bright)), 0.0) * mix(vec3(1.12), vec3(0.69, 0.665, 0.645), bright);`);
}), 0.05, 0.2));

/** 사용자가 준 사람 모델(tools/character에서 줄여 묶은 것)을 읽는다. 뼈의 이름은 body, head, armR, elbowR, wristR, armL, elbowL, wristL */
export async function loadPerson(body: string, skin: string, relief: string, paint = sunny): Promise<{ mesh: THREE.SkinnedMesh; bones: Record<string, THREE.Bone> }> {
  const [data, map, normalMap] = await Promise.all([unpack(body), picture(skin, true), picture(relief, false)]);
  const { head, all } = planes<Head>(data), { n, count } = head;
  const flat = all(new Uint16Array(n * 3), 3), place = new Float32Array(n * 3);
  for (let i = 0; i < flat.length; i++) place[i] = head.min[i % 3] + (flat[i] / 65535) * head.size;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(all(new Int8Array(n * 3), 3), 3, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(all(new Uint16Array(n * 2), 2), 2, true));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(all(new Uint8Array(n * 4), 4), 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(all(new Uint8Array(n * 4), 4), 4, true));
  geometry.setIndex(new THREE.BufferAttribute(all(new Uint16Array(count), 1), 1));

  const mesh = new THREE.SkinnedMesh(geometry, paint(map, normalMap)), bones: Record<string, THREE.Bone> = {};
  const list = head.bones.map(([name, up, [x, y, z]]) => {
    const bone = (bones[name] = new THREE.Bone()), from = up < 0 ? [0, 0, 0] : head.bones[up][2];
    bone.name = name;
    bone.position.set(x - from[0], y - from[1], z - from[2]);
    return bone;
  });
  head.bones.forEach(([, up], i) => (up < 0 ? mesh : list[up]).add(list[i]));
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  mesh.frustumCulled = false; // 배와 함께 있을 때만 보이므로 자리를 다시 재지 않는다
  return { mesh, bones };
}

import * as THREE from 'three';
import { type Hue, lerp, noise, soft } from '../food/clay';
import { place } from '../props/kit';
import { patch } from '../props/patch';
import { flat, round } from './names';
import type { Make } from './pantry';
import { make, smooth } from './spices';

/**
 * 병에 든 양념 일곱 가지: 간장, 식초, 식용유, 올리브유, 참기름, 맛술, 화이트와인.
 * 이름표가 없어 병의 실루엣과 뚜껑, 액체의 빛깔로 알아본다. 뚜껑은 따로 두어 부을 때 연다.
 */
export type Bottled = 'dense' | 'rich' | 'pale' | 'water' | 'tinted' | 'foil';
/**
 * 액체. 빛이 지나는 길이가 긴 가운데는 짙고 얇은 가장자리는 옅다. 왼쪽 위에서 든 빛은 병을 지나 오른쪽에 모인다.
 * 병 속을 끝까지 채운 모양에서 수면 위를 잘라 낸다. 병이 기울어도 수면은 수평이고, 잘린 곳으로 보이는 안쪽 면이 수면이 된다.
 * deep은 짙은 정도, opacity는 뒤가 가려지는 정도, cloudy는 우유처럼 속이 안 비치는 것이다
 */
export const liquid = (deep: number, opacity: number, cloudy = false) => patch(make({ roughness: 0.1, transparent: true, opacity }), `liquid${deep}`, (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFill;\nvarying float vOver;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 up = normalize(vec3(modelMatrix[0][1], modelMatrix[1][1], modelMatrix[2][1])); float lean = clamp(1.0 - up.y, 0.0, 1.0);
        vOver = dot(position, up) - aFill * mix(1.0, 0.58, lean) * up.y - 0.05 * lean; }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOver;')
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vOver > 0.0) discard;')
    .replace('#include <opaque_fragment>', /* glsl */ `
    if (!gl_FrontFacing) { // 수면
      outgoingLight = pow(diffuseColor.rgb, vec3(${(0.5 + deep * 0.5).toFixed(2)})) * ${cloudy ? '1.12' : '0.95'}; diffuseColor.a = opacity * ${deep > 1.1 ? '1.0' : cloudy ? '1.0' : deep < 1 ? '1.3' : '0.55'};
    } else if (${cloudy}) { outgoingLight = outgoingLight * 0.78 + diffuseColor.rgb * 0.46; diffuseColor.a = 1.0;
    } else { vec3 e = normalize(vViewPosition); float f = clamp(dot(normal, e), 0.0, 1.0);
      float focus = smoothstep(0.7, 1.0, dot(normal, normalize(vec3(0.56, -0.1, 0.82)))), side = smoothstep(0.1, 0.0, abs(normal.x - 0.86)) * smoothstep(0.5, 0.1, abs(normal.y));
      float path = mix(0.5, ${deep.toFixed(2)}, smoothstep(0.0, 0.8, f)) * (1.0 - 0.4 * focus * focus - 0.25 * side);
      vec3 light = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.03));
      outgoingLight = pow(diffuseColor.rgb, vec3(path)) * (0.5 + 0.75 * dot(light, vec3(0.333)) + 0.25 * focus) + 0.4 * reflectedLight.directSpecular;
      diffuseColor.a = clamp(opacity + 0.3 * (1.0 - f) * (1.0 - opacity), 0.0, 1.0);
      float line = smoothstep(-0.02, -0.004, vOver); // 유리에 닿은 수면의 선
      outgoingLight = mix(outgoingLight, outgoingLight * ${deep > 1.1 ? '0.8' : '0.62'}, line); diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.6), line); }
    #include <opaque_fragment>`);
});
export const BOTTLED: Record<Bottled, THREE.Material> = {
  dense: liquid(2.3, 0.98), rich: liquid(1.15, 0.9), pale: liquid(1.05, 0.68), water: liquid(0.9, 0.2),
  // 색을 띤 유리: 액체가 없는 목에서도 빛깔이 보인다
  tinted: patch(make({ roughness: 0.03, transparent: true, depthWrite: false, opacity: 0.2, envMapIntensity: 1.3 }), 'tinted', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      { vec3 e = normalize(vViewPosition); float face = abs(dot(normal, e)), rim = pow(1.0 - face, 2.6), front = float(gl_FrontFacing);
        float strip = (smoothstep(0.1, 0.03, abs(normal.x + 0.62)) + 0.35 * smoothstep(0.05, 0.02, abs(normal.x - 0.74))) * smoothstep(0.5, 0.2, abs(normal.y - 0.16)) * front;
        float shine = dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.333));
        outgoingLight = mix(diffuseColor.rgb * mix(1.0, 0.4, rim), vec3(1.0), clamp(0.9 * strip + 0.5 * shine, 0.0, 1.0));
        diffuseColor.a = clamp(opacity + 0.6 * rim + 0.7 * strip + 0.45 * shine, 0.0, 0.94); }
      #include <opaque_fragment>`);
  }),
  foil: make({ roughness: 0.34, metalness: 0.75 }),
};
/** 그림자를 드리우지 않고 맨 나중에 그리는 유리 */
export const isTinted = (m: THREE.Material): boolean => m === BOTTLED.tinted;

type Warp = (a: number, y: number) => number;
/** 돌려 깎은 모양. warp로 각을 주면 법선을 다시 구하고 이음매를 맞춘다 */
export const turned = (shape: THREE.Vector2[], sides: number, warp?: Warp, turn = 0): THREE.BufferGeometry => {
  const g = new THREE.LatheGeometry(shape, sides);
  if (warp) {
    const p = g.attributes.position, row = shape.length;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = warp(Math.atan2(x, z), y); p.setX(i, x * k); p.setZ(i, z * k); }
    g.computeVertexNormals();
    const n = g.attributes.normal, last = sides * row;
    for (let k = 0; k < row; k++) { const v = new THREE.Vector3().fromBufferAttribute(n, k).add(new THREE.Vector3().fromBufferAttribute(n, last + k)).normalize(); n.setXYZ(k, v.x, v.y, v.z); n.setXYZ(last + k, v.x, v.y, v.z); }
  }
  return g.rotateY(Math.PI + turn);
};

type Wet = 'dense' | 'rich' | 'pale' | 'water' | 'milk';
/** 병 속을 끝까지 채운 액체. fill 위는 셰이더가 잘라 낸다 */
export const wet = (m: Make, shape: THREE.Vector2[], fill: number, color: Hue, stuff: Wet, warp?: Warp, turn = 0) => {
  const g = turned(shape, 44, warp, turn), n = g.attributes.position.count, c = new THREE.Color(color);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  g.setAttribute('aFill', new THREE.Float32BufferAttribute(new Array(n).fill(fill), 1));
  g.deleteAttribute('uv');
  m.raw(stuff, g);
};
interface Vessel { /** 이름을 적을 높이 */ name?: number; outer: number[][]; fill: number; color: Hue; stuff: Wet; glass?: Hue; thick?: number; warp?: Warp; turn?: number; fine?: number }
/** 두께가 있는 병과 그 속의 액체 */
export const vessel = (m: Make, o: Vessel) => {
  const t = o.thick ?? 0.016, base = t * 2.4, wall = smooth([[0, 0.012], [o.outer[0][0] * 0.8, 0.008], ...o.outer], o.fine ?? 46), top = wall[wall.length - 1];
  const inner = wall.filter((p) => p.x > t * 1.5 && p.y > base * 0.4).map((p) => new THREE.Vector2(Math.max(0.01, p.x - t), Math.max(base, p.y))).reverse();
  const glass = [...wall, new THREE.Vector2(top.x - t * 0.5, top.y + t * 0.6), ...inner, new THREE.Vector2(0, base * 1.25)];
  m.kit(o.glass === undefined ? 'jar' : 'tinted').add(turned(glass, 60, o.warp, o.turn), o.glass ?? 0xf1f8f6);
  const soak = wall.filter((p) => p.x > t * 2 && p.y > base * 0.4).map((p) => new THREE.Vector2(p.x - t - 0.002, Math.max(base + 0.002, p.y)));
  if (o.name) m.name(round(o.outer, o.name));
  wet(m, [new THREE.Vector2(0, base + 0.004), ...soak, new THREE.Vector2(0, top.y)], o.fill, o.color, o.stuff, o.warp, o.turn);
};
/** 세로로 잔 홈을 낸 돌려 여는 뚜껑과 그 아래 고리 */
const screw = (m: Make, r: number, y: number, h: number, color: Hue, stuff: 'gloss' | 'metal', teeth = 48) => {
  const y1 = y + h, shape = smooth([[r * 0.9, y], [r, y + 0.003], [r * 1.01, y + 0.014], [r, y + h * 0.5], [r * 0.985, y1 - 0.024], [r * 0.96, y1 - 0.007], [r * 0.88, y1], [r * 0.5, y1 + 0.001], [0, y1]], 22);
  m.lid(stuff).add(turned(shape, teeth * 3, (a, v) => 1 + 0.022 * Math.max(-0.4, Math.cos(a * teeth)) * soft(v, y + 0.016, y + 0.028) * (1 - soft(v, y1 - 0.036, y1 - 0.022))), color);
  m.kit(stuff).add(turned(smooth([[r * 0.86, y - 0.04], [r * 0.985, y - 0.038], [r, y - 0.03], [r, y - 0.014], [r * 0.985, y - 0.006], [r * 0.86, y - 0.005]], 14), 56), color);
};

export const BOTTLES: Record<string, (m: Make) => void> = {
  // 어깨가 둥근 묵직한 병에 붉은 기가 도는 검은 간장
  간장: (m) => {
    vessel(m, { name: 0.48, outer: [[0.215, 0], [0.246, 0.016], [0.255, 0.06], [0.255, 0.3], [0.255, 0.78], [0.247, 0.89], [0.205, 1.0], [0.135, 1.09], [0.095, 1.17], [0.084, 1.26], [0.082, 1.36], [0.082, 1.47]], fill: 1.12, color: 0x744220, stuff: 'dense' });
    screw(m, 0.102, 1.37, 0.17, 0xb01c12, 'gloss');
  },
  // 날씬한 투명 병의 옅은 금빛 식초. 목까지 차 있고 금빛 뚜껑을 씌웠다 (받은 사진)
  식초: (m) => {
    vessel(m, { name: 0.42, outer: [[0.182, 0], [0.202, 0.014], [0.209, 0.05], [0.21, 0.3], [0.21, 0.74], [0.204, 0.82], [0.176, 0.92], [0.136, 1.0], [0.111, 1.07], [0.101, 1.15], [0.097, 1.27], [0.097, 1.29], [0.106, 1.3], [0.106, 1.325], [0.096, 1.335], [0.096, 1.46]], fill: 1.21, color: 0xf2b468, stuff: 'pale', thick: 0.02, fine: 76 });
    screw(m, 0.112, 1.38, 0.135, 0xd8a83c, 'metal', 64);
  },
  // 손에 잡히게 허리에 골이 진 큰 식용유 병
  식용유: (m) => {
    const ribs = [0, 1, 2, 3].flatMap((i) => [[0.236, 0.56 + i * 0.085], [0.25, 0.6 + i * 0.085]]);
    vessel(m, { name: 0.27, outer: [[0.24, 0], [0.276, 0.02], [0.288, 0.07], [0.29, 0.2], [0.29, 0.42], [0.276, 0.5], ...ribs, [0.25, 0.92], [0.283, 0.98], [0.288, 1.05], [0.262, 1.16], [0.18, 1.28], [0.118, 1.35], [0.1, 1.41], [0.1, 1.55]], fill: 1.2, color: 0xf2b21e, stuff: 'rich', thick: 0.01, fine: 84 });
    screw(m, 0.122, 1.45, 0.15, 0xe2a010, 'gloss', 56);
  },
  // 모서리가 둥근 네모 병의 초록빛 올리브유
  올리브유: (m) => {
    const warp: Warp = (a, y) => lerp(1 / (Math.abs(Math.cos(a)) ** 7 + Math.abs(Math.sin(a)) ** 7) ** (1 / 7), 1, soft(y, 0.98, 1.3));
    vessel(m, { outer: [[0.176, 0], [0.198, 0.014], [0.204, 0.05], [0.206, 0.3], [0.206, 0.96], [0.196, 1.05], [0.15, 1.17], [0.095, 1.28], [0.07, 1.38], [0.066, 1.48], [0.066, 1.64]], fill: 1.13, color: 0xbca01a, stuff: 'rich', glass: 0x8c8e34, warp, turn: 0.3, fine: 50 });
    m.name(flat(place([Math.sin(0.3) * 0.211, 0.53, Math.cos(0.3) * 0.211], [0, 0.3, 0])), 2, 2);
    screw(m, 0.083, 1.5, 0.19, 0x23261c, 'metal', 60);
  },
  // 작고 통통한 병의 짙은 호박색 참기름
  참기름: (m) => {
    vessel(m, { name: 0.3, outer: [[0.19, 0], [0.216, 0.014], [0.224, 0.05], [0.226, 0.2], [0.222, 0.5], [0.2, 0.61], [0.142, 0.7], [0.094, 0.76], [0.078, 0.82], [0.076, 0.96]], fill: 0.67, color: 0xbc7c30, stuff: 'dense' });
    screw(m, 0.096, 0.88, 0.13, 0xd2a648, 'metal');
  },
  // 어깨가 길게 흘러내린 날씬한 병의 옅은 노란 맛술
  맛술: (m) => {
    vessel(m, { name: 0.7, outer: [[0.18, 0], [0.206, 0.014], [0.214, 0.05], [0.215, 0.3], [0.21, 0.66], [0.19, 0.84], [0.15, 1.02], [0.11, 1.18], [0.086, 1.3], [0.078, 1.4], [0.077, 1.56]], fill: 1.14, color: 0xf2c850, stuff: 'pale' });
    screw(m, 0.096, 1.47, 0.14, 0x274a78, 'gloss');
  },
  // 목이 길고 바닥이 파인 화이트와인. 목은 금빛 포일로 감쌌다
  화이트와인: (m) => {
    vessel(m, { name: 0.56, outer: [[0.2, 0], [0.23, 0.016], [0.24, 0.06], [0.242, 0.3], [0.242, 0.8], [0.232, 0.95], [0.19, 1.12], [0.126, 1.28], [0.09, 1.4], [0.078, 1.54], [0.074, 1.8], [0.084, 1.83], [0.084, 1.89]], fill: 1.24, color: 0xe2c446, stuff: 'pale', glass: 0xa3b465, thick: 0.02, fine: 54 });
    const foil = smooth([[0.082, 1.5], [0.0835, 1.503], [0.083, 1.6], [0.081, 1.79], [0.091, 1.825], [0.0915, 1.89], [0.087, 1.91], [0.06, 1.916], [0, 1.914]], 40);
    m.lid('foil').add(turned(foil, 72, (a, y) => 1 + 0.012 * (noise(Math.sin(a) * 4 + 5, y * 9 + Math.cos(a) * 3) - 0.5)), (p) => (p.y < 1.53 || (p.y > 1.775 && p.y < 1.79) ? 0xb08c3c : 0xe0c88c));
    m.lid('foil').add(new THREE.CylinderGeometry(0.045, 0.045, 0.002, 24), 0xc8a860, place([0, 1.916, 0]));
  },
};

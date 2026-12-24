import * as THREE from 'three';
import { breathe } from '../core/breathe';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Glow } from '../props/glow';
import { Kit, Strands, place } from '../props/kit';
import { leafMaterial } from '../props/materials';
import { patch } from '../props/patch';
import { PALETTE, coral } from '../props/reef';
import { fbm, noise, random } from '../world/noise';
import { seaUniforms } from '../world/underwater';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = THREE.MathUtils.smoothstep;
export const FIELD = 48; // 돌아다닐 수 있는 반지름
export const SURFACE = 24; // 수면 높이. 사람은 바로 아래까지 올라간다

/** 구역 [x, z, 반지름]: 산호초, 해초 숲, 모래 평원, 깊은 골짜기, 산호 정원 */
export const ZONES = { reef: [0, 0, 15], kelp: [-30, 10, 14], sand: [21, 25, 17], deep: [24, -23, 18], garden: [-18, -28, 14] } as const;
const within = (x: number, z: number, zone: keyof typeof ZONES) => Math.hypot(x - ZONES[zone][0], z - ZONES[zone][1]) / ZONES[zone][2];

/** 큰 바위 [x, z, 반지름, 높이] */
export const ROCKS: [number, number, number, number][] = [
  [-4.6, -3.4, 2.1, 2.3], [-6.6, -1.6, 1.3, 1.2], [4.8, -4.6, 1.8, 3.1], [6.6, -3.2, 1.2, 1.5], [2.9, 3.6, 1.0, 0.8],
  [-3.4, 4.4, 1.2, 0.9], [8.2, 3.6, 1.7, 1.6], [-8.8, 4.6, 1.8, 1.9], [0.6, -7.8, 2.1, 1.9], [-9.4, -6.4, 2.6, 3.4], [9.8, -8.2, 2.8, 3.8], [1.2, 9.2, 1.6, 1.0],
];
{
  const rnd = random(220);
  for (let tries = 0; tries < 1800 && ROCKS.length < 112; tries++) {
    const a = rnd() * 6.28, d = 12 + 39 * Math.sqrt(rnd()), x = Math.cos(a) * d, z = Math.sin(a) * d, tall = within(x, z, 'deep') < 1.1 ? 1.5 : 1;
    if (within(x, z, 'sand') < 0.95 && rnd() > 0.12) continue; // 모래 평원은 비워 둔다
    const r = 0.8 + 1.9 * rnd() ** 1.6 * tall, h = r * (0.7 + 0.7 * rnd()) * tall;
    if (ROCKS.some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < (r + or) * 1.05)) continue;
    ROCKS.push([x, z, r, h]);
  }
}

/** 해저 높이. 완만한 모래밭에 골짜기가 하나 있고, 바깥은 언덕으로 둘러싸인다. */
export function seabedHeight(x: number, z: number): number {
  const d = Math.hypot(x, z);
  return (fbm(x * 0.16 + 4, z * 0.16 + 7) - 0.5) * 1.9 + (fbm(x * 0.5, z * 0.5) - 0.5) * 0.35
    - 7.5 * (1 - smooth(within(x, z, 'deep'), 0.1, 1.2)) + 6 * smooth(d, FIELD, FIELD + 16) * (0.5 + noise(x * 0.12, z * 0.12));
}

/** 헤엄치는 사람의 눈이 바닥과 바위 속으로 들어가지 않게 밀어낸다 */
export function keepClear(eye: THREE.Vector3): void {
  for (const [x, z, r, h] of ROCKS) {
    const w = r + 0.8, t = h + 0.7, dx = (eye.x - x) / w, dz = (eye.z - z) / w;
    if (dx * dx + dz * dz >= 1) continue;
    const y = seabedHeight(x, z), dy = Math.max(0, eye.y - y) / t, d = Math.hypot(dx, dy, dz);
    if (d >= 1) continue;
    const k = 1 / Math.max(d, 0.05); // 둥근 겉면을 따라 미끄러진다
    eye.set(x + dx * k * w, y + dy * k * t, z + dz * k * w);
  }
  eye.y = Math.min(SURFACE - 1.6, Math.max(eye.y, seabedHeight(eye.x, eye.z) + 0.75));
}

/** 물속 빛: 바닥에 일렁이는 빛무늬와, 밤에 스스로 은은히 빛나는 색 */
export function seabedLight<T extends THREE.MeshStandardMaterial>(material: T, glow = 0.12, cut = false): T {
  material.transparent ||= cut;
  return patch(material, `seabed${glow}${cut}`, (shader) => {
    shader.uniforms.uTime = seaUniforms.uTime;
    shader.uniforms.uNight = seaUniforms.uNight;
    if (!shader.vertexShader.includes('uniform float uTime;')) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBed;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec4 bed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          bed = instanceMatrix * bed;
        #endif
        vBed = (modelMatrix * bed).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vBed;
        uniform float uTime, uNight;
        // 흔들리는 두 겹의 그물무늬에서 가장 밝은 선만 남긴다
        float web(vec2 p, float t) {
          for (int i = 1; i < 4; i++) {
            float k = float(i);
            p += vec2(sin(p.y * 1.3 * k + t + k), cos(p.x * 1.2 * k - t * 0.8 + k * 1.7)) * 0.42 / k;
          }
          float a = abs(sin(p.x * 1.5) + cos(p.y * 1.5)) * 0.5;
          return pow(1.0 - a, 7.0);
        }`)
      .replace('#include <opaque_fragment>', cut ? /* glsl */ `
        { // 눈앞에 바짝 붙은 바위와 해초는 시야를 막지 않게 비쳐 보인다
          diffuseColor.a = 1.0 - 0.93 * smoothstep(4.4, 1.7, distance(vBed, cameraPosition));
        }
        #include <opaque_fragment>` : '#include <opaque_fragment>')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        vec2 lp = vBed.xz + vBed.y * vec2(0.35, -0.2);
        float net = web(lp * 1.05, uTime * 0.6) + 0.7 * web(lp.yx * 1.6 + 5.0, uTime * 0.75);
        reflectedLight.directDiffuse *= 0.72 + 1.25 * net;`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * mix(${glow.toFixed(3)}, ${(glow * 2.2).toFixed(3)}, uNight);`);
  });
}

async function sand(): Promise<THREE.Mesh> {
  const size = 150, seg = 300;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (i % 1000 === 0) await breathe();
    pos.setY(i, seabedHeight(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();
  const material = patch(seabedLight(new THREE.MeshStandardMaterial({ color: 0xe2c795, roughness: 0.95 }), 0.04), 'sand', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // 물살이 만든 모래결
      float bend = sin(vBed.x * 0.7) * 1.1 + sin(vBed.z * 0.9 + 1.0) * 0.9;
      float crest = sin(vBed.z * 7.0 + vBed.x * 2.4 + bend * 2.0);
      float soft = 1.0 - smoothstep(0.15, 0.7, fwidth(vBed.z * 7.0));
      diffuseColor.rgb *= 1.0 + 0.075 * crest * soft;`);
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

async function rocks(): Promise<THREE.Group> {
  const group = new THREE.Group();
  const shell = new THREE.IcosahedronGeometry(1, 11);
  shell.deleteAttribute('normal');
  shell.deleteAttribute('uv');
  const base = mergeVertices(shell);
  const material = seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), 0.05, true);
  const p = V(0, 0, 0), stone = new THREE.Color(0x8c8478), moss = new THREE.Color(0x6f9a6a), pink = new THREE.Color(0xc79aa0), c = new THREE.Color();
  for (const [i, [x, z, r, h]] of ROCKS.entries()) {
    await breathe();
    const geo = base.clone(), pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) {
      p.fromBufferAttribute(pos, k);
      const lump = fbm(p.x * 1.6 + i * 9 + p.y, p.z * 1.6 - p.y + i * 5), fine = fbm(p.x * 6 + p.y * 4, p.z * 6 - p.y * 4 + i);
      p.multiplyScalar(0.62 + 0.62 * lump + 0.12 * (fine - 0.5));
      c.lerpColors(stone, moss, smooth(p.y + (fine - 0.5) * 1.4, 0.1, 0.75)).lerp(pink, smooth(lump, 0.55, 0.75) * 0.6).multiplyScalar(0.72 + 0.5 * fine).toArray(colors, k * 3);
      pos.setXYZ(k, p.x * r, p.y * h, p.z * r);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, seabedHeight(x, z) + h * 0.12, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

async function garden(): Promise<THREE.Group> {
  const group = new THREE.Group(), rnd = random(202);
  const hard = seabedLight(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), 0.16, true);
  const leaf = seabedLight(leafMaterial(), 0.1, true);
  // 바위마다 따로 묶어, 보이지 않는 산호는 그리지 않는다
  for (const [c, [rx, rz, r]] of ROCKS.entries()) {
    await breathe();
    const rich = Math.min(within(rx, rz, 'reef'), within(rx, rz, 'garden')) < 1.25;
    const count = Math.round((rich ? 6 : 2) + r * (rich ? 3 : 1.4)), kit = new Kit(201 + c);
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + c, d = r * (0.85 + 0.6 * rnd());
      const x = rx + Math.cos(a) * d, z = rz + Math.sin(a) * d;
      const base = place([x, seabedHeight(x, z) - 0.02, z], [0, rnd() * 6.28, 0], 0.75 + rnd() * 0.75);
      const color = new THREE.Color(PALETTE[(i * 2 + c) % PALETTE.length]);
      for (const p of coral((i + c) % 5, rnd, color)) kit.add(p.geo, p.color, p.matrix ? base.clone().multiply(p.matrix) : base, 0.05);
    }
    group.add(kit.mesh(hard));
  }
  const plant = (weeds: Strands) => {
    const mesh = new THREE.Mesh(weeds.geometry(), leaf);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // 넓은 잎의 키 큰 해초. 서쪽에는 빽빽한 숲을 이룬다
  const root = new THREE.Color(0x2b6b3c), tip = new THREE.Color(0xb4c74a);
  const [kx, kz] = ZONES.kelp;
  const groves: [number, number, number, number, number][] = [[-8.2, 0.8, 1.7, 40, 1], [8.6, -0.4, 1.5, 32, 1], [-1.6, -8.8, 1.8, 34, 1], [11.5, 3.2, 1.6, 30, 1], [36, 4, 1.8, 34, 1], [3, 33, 1.8, 34, 1], [-37, -16, 1.8, 34, 1.2], [17, 7, 1.7, 34, 1], [-14, 18, 1.8, 34, 1.1], [2, -26, 1.8, 34, 1.2]];
  for (let i = 0; i < 19; i++) groves.push([kx + Math.cos(i * 2.4) * 13 * Math.sqrt(i / 19), kz + Math.sin(i * 2.4) * 13 * Math.sqrt(i / 19), 1.5, 34, 1.5]);
  for (const [cx, cz, spread, n, tall] of groves) {
    await breathe();
    const weeds = new Strands();
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, d = spread * Math.sqrt(rnd());
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = seabedHeight(x, z) - 0.05;
      const h = (1.4 + rnd() * 2.6) * tall, t = rnd() * 6.28, steps = 9;
      const side = V(Math.cos(t), 0, Math.sin(t)), lean = V(Math.sin(t), 0, -Math.cos(t));
      const s = Array.from({ length: steps + 1 }, (_, k) => k / steps);
      weeds.ribbon(
        s.map((u) => V(x, y + h * u, z).addScaledVector(lean, 0.3 * u * u * h * 0.4 + 0.07 * Math.sin(u * 14 + t))),
        side, s.map((u) => 0.075 * Math.sin(Math.PI * (0.12 + 0.88 * u)) + (u < 1 ? 0.01 : 0)), V(lean.x * 0.5, 0.85, lean.z * 0.5).normalize(),
        s.map((u) => root.clone().lerp(tip, u * (0.6 + 0.4 * rnd()))), s.map((u) => [t, u * u * 5, u * 2.6]),
      );
    }
    plant(weeds);
  }
  // 바닥의 바다풀. 칸으로 나누어 보이는 곳만 그린다
  const TILE = 14;
  for (let tx = -3; tx <= 3; tx++) for (let tz = -3; tz <= 3; tz++) {
    await breathe();
    const weeds = new Strands();
    for (let i = 0; i < 420; i++) {
      const x = (tx + rnd() - 0.5) * TILE, z = (tz + rnd() - 0.5) * TILE;
      if (noise(x * 0.42 + 30, z * 0.42 + 8) < 0.56) continue;
      const y = seabedHeight(x, z) - 0.02, h = 0.2 + rnd() * 0.45, t = rnd() * 6.28;
      const side = V(Math.cos(t), 0, Math.sin(t)), lean = V(Math.sin(t), 0, -Math.cos(t)).multiplyScalar(h * 0.3);
      weeds.ribbon([0, 0.5, 1].map((u) => V(x, y + h * u, z).addScaledVector(lean, u * u)), side, [0.02, 0.018, 0], V(0, 1, 0),
        [0.1, 0.5, 1].map((u) => root.clone().lerp(tip, u * 0.8)), [0, 0.5, 1.6].map((s) => [t, 0, s]));
    }
    plant(weeds);
  }
  return group;
}

/** 멀리까지 이어지는 물빛 배경 */
function water(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 24), new THREE.ShaderMaterial({
    uniforms: { uNight: seaUniforms.uNight, uHorizon: { value: HORIZON } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon;
      uniform float uNight;
      varying vec3 vDir;
      void main() {
        float up = max(normalize(vDir).y, 0.0);
        vec3 top = mix(vec3(0.55, 0.95, 0.95), vec3(0.03, 0.1, 0.24), uNight);
        gl_FragColor = vec4(mix(uHorizon, top, pow(smoothstep(0.0, 0.6, up), 0.8)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  }));
  mesh.renderOrder = -1;
  return mesh;
}

/** 아래에서 올려다본 수면. 머리 위로는 하늘빛이 둥글게 비치고, 멀어질수록 물빛에 묻힌다 */
function surface(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 110).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uTime: seaUniforms.uTime, uNight: seaUniforms.uNight, uHorizon: { value: HORIZON } },
    vertexShader: 'varying vec3 vAt; void main() { vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon;
      uniform float uTime, uNight;
      varying vec3 vAt;
      vec2 slope(vec2 p) { // 잔물결의 기울기
        vec2 s = vec2(0.0);
        for (int i = 0; i < 5; i++) {
          float k = float(i), a = k * 2.4 + 0.6, f = 0.55 * pow(1.62, k);
          vec2 d = vec2(cos(a), sin(a));
          p += 0.35 * vec2(d.y, -d.x) * sin(dot(p, d) * 0.4 + k);
          s += d * cos(dot(p, d) * f + uTime * (0.7 + 0.3 * k)) * 0.11;
        }
        return s;
      }
      void main() {
        vec3 to = vAt - cameraPosition;
        float far = length(to);
        vec2 s = slope(vAt.xz) * exp(-far * 0.03);
        float up = normalize(to / far + vec3(s.x, 0.0, s.y) * 0.55).y + dot(s, vec2(0.5, 0.35));
        vec3 sky = mix(vec3(0.36, 0.84, 0.9), vec3(0.06, 0.16, 0.36), uNight);
        vec3 c = mix(uHorizon * 1.05, sky, smoothstep(0.45, 0.85, up)) * (1.0 + 1.1 * dot(s, vec2(0.8, 0.6)));
        c += vec3(0.85, 1.0, 0.95) * mix(0.42, 0.1, uNight) * pow(max(0.0, 1.0 - abs(s.x + s.y) * 4.5), 6.0) * smoothstep(0.2, 0.7, up);
        gl_FragColor = vec4(c, exp(-far * far * 0.0016));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/** 수면에서 비스듬히 내려오는 빛줄기 */
function rays(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const n = 17, position: number[] = [], shape: number[] = [], seed: number[] = [], rnd = random(207);
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.28, w = 0.7 + rnd() * 1.5, x = a * 4.6, z = rnd() * 28.8, s = rnd() * 9;
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
      position.push(x, 0, z);
      shape.push(u * w, v);
      seed.push(s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 2));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uTime: seaUniforms.uTime, uNight: seaUniforms.uNight, uCenter: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      uniform vec3 uCenter;
      varying float vFar;
      attribute vec2 aShape;
      attribute float aSeed;
      varying vec2 vShape;
      varying float vSeed;
      void main() {
        vShape = vec2(sign(aShape.x), aShape.y);
        vSeed = aSeed;
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        // 보는 사람을 따라 이어지도록 28.8 간격으로 되풀이한다
        vec2 near = mod(position.xz - uCenter.xz, 28.8) - 14.4;
        vFar = smoothstep(14.4, 10.0, max(abs(near.x), abs(near.y)));
        vec3 p = vec3(near.x + uCenter.x, uCenter.y - 1.0, near.y + uCenter.z) + right * aShape.x * (1.3 - 0.5 * aShape.y) + vec3(-0.32, 1.0, 0.22) * aShape.y * ${(SURFACE + 1).toFixed(1)};
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight;
      varying vec2 vShape;
      varying float vSeed, vFar;
      void main() {
        float x = vShape.x;
        float streak = 0.55 + 0.45 * sin(x * 5.0 + vSeed * 3.0 + uTime * 0.35) * sin(x * 2.3 - uTime * 0.22 + vSeed);
        float edge = pow(1.0 - x * x, 2.0) * smoothstep(0.0, 0.14, vShape.y) * smoothstep(1.0, 0.7, vShape.y);
        float pulse = 0.6 + 0.4 * sin(uTime * 0.5 + vSeed * 2.0);
        gl_FragColor = vec4(mix(vec3(0.75, 1.0, 0.95), vec3(0.3, 0.5, 0.9), uNight), vFar * edge * streak * pulse * mix(0.13, 0.05, uNight));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

const HORIZON = new THREE.Color();
const DAY = new THREE.Color(0x3cb2bf), NIGHT = new THREE.Color(0x0b2a4e);

/** 선착장에서 배를 타고 나가면 만나는 산호초 바닷속 */
export async function createSeabed() {
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x000000, 0.031);
  scene.fog = fog;
  const sky = new THREE.HemisphereLight(0xc9f6f2, 0x6fa79a, 1.5);
  const sun = new THREE.DirectionalLight(0xfff3d6, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.07;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 66 });
  const shafts = rays(), far = water(), top = surface(), ground = await sand(), stones = await rocks(), plants = await garden();
  top.position.y = SURFACE;
  scene.add(sky, sun, sun.target, far, top, ground, stones, plants, shafts);
  // 물빛에 가려 보이지 않는 먼 것은 그리지 않는다
  const chunks = [...stones.children, ...plants.children].map((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry.computeBoundingSphere();
    const { center, radius } = mesh.geometry.boundingSphere!;
    return { mesh, center: center.clone().add(mesh.position), radius, casts: mesh.castShadow };
  });

  const rnd = random(211);

  // 떠다니는 부유물과 공기 방울
  const dust = new Glow(160), white = new THREE.Color(0.55, 0.8, 0.8), p = V(0, 0, 0);
  const specks = Array.from({ length: 160 }, (_, i) => ({ x: (rnd() - 0.5) * 24, z: (rnd() - 0.5) * 24, y: rnd() * 7, s: rnd() * 6.28, bubble: i < 55 }));
  scene.add(dust.points);

  return {
    scene,
    setShadow(size: number): void {
      if (sun.shadow.mapSize.x === size) return;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
    update(time: number, night: number, dusk: number, focus: THREE.Vector3): void {
      HORIZON.lerpColors(DAY, p2.setHex(0x7a8a98), dusk * 0.55).lerp(NIGHT, night);
      fog.color.copy(HORIZON);
      sky.intensity = THREE.MathUtils.lerp(1.25, 0.7, night);
      sky.color.setHex(0xc9f6f2).lerp(p2.setHex(0x5b86d8), night);
      sun.intensity = THREE.MathUtils.lerp(2.6, 0.7, night);
      sun.color.setHex(0xfff3d6).lerp(p2.setHex(0xff9a58), dusk * 0.8).lerp(p2.setHex(0x9db8ff), night);
      // 그림자, 빛줄기, 부유물이 보는 곳을 따라온다. 그림자는 칸 단위로 옮겨 떨림을 막는다
      const cell = 30 / 2048 * 8, fx = Math.round(focus.x / cell) * cell, fz = Math.round(focus.z / cell) * cell;
      sun.target.position.set(fx, 0, fz);
      sun.position.set(fx - 11.9, 34, fz + 8.5); // 수면 가까이 있는 생물도 그림자를 드리우게 높이 둔다
      const level = THREE.MathUtils.clamp(focus.y, 0, SURFACE - 7); // 위아래를 봐도 빛줄기와 부유물은 물속에 머문다
      far.position.copy(focus);
      top.position.set(focus.x, SURFACE, focus.z);
      for (const c of chunks) {
        const d = Math.hypot(c.center.x - focus.x, c.center.z - focus.z) - c.radius; // 높이 올라가도 발아래 바닥이 비지 않는다
        c.mesh.visible = d < 30;
        c.mesh.castShadow = c.casts && d < 14;
      }
      shafts.material.uniforms.uCenter.value.set(focus.x, 0, focus.z);
      const wrap = (v: number, c: number) => c + THREE.MathUtils.euclideanModulo(v - c + 12, 24) - 12;
      specks.forEach((d, i) => {
        const rise = d.bubble ? 0.55 : 0.03;
        p.set(wrap(d.x, focus.x) + 0.25 * Math.sin(time * 0.4 + d.s), level - 1 + ((d.y + time * rise) % 7.5), wrap(d.z, focus.z) + 0.25 * Math.cos(time * 0.33 + d.s * 2));
        dust.set(i, p, white, d.bubble ? 0.1 : 0.05);
      });
      dust.refresh();
    },
  };
}
const p2 = new THREE.Color();

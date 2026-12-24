import * as THREE from 'three';
import { Glow } from '../props/glow';
import { patch } from '../props/patch';
import { random } from '../world/noise';
import { seaUniforms } from '../world/underwater';
import { SURFACE } from './land';
import { createScatter } from './scatter';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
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

function sand(): THREE.MeshStandardMaterial {
  return patch(seabedLight(new THREE.MeshStandardMaterial({ color: 0xe2c795, roughness: 0.95 }), 0.04), 'sand', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // 물살이 만든 모래결
      float bend = sin(vBed.x * 0.7) * 1.1 + sin(vBed.z * 0.9 + 1.0) * 0.9;
      float crest = sin(vBed.z * 7.0 + vBed.x * 2.4 + bend * 2.0);
      float soft = 1.0 - smoothstep(0.15, 0.7, fwidth(vBed.z * 7.0));
      diffuseColor.rgb *= 1.0 + 0.075 * crest * soft;`);
  });
}

/** 물빛에 잠긴 먼 언덕. 불러온 바닥의 끝을 가리고, 나아가는 만큼 모습이 바뀐다 */
function hills() {
  const N = 120, R = 45, position = new Float32Array((N + 1) * 6), index: number[] = [];
  for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  const geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(position, 3);
  geo.setIndex(index);
  geo.setAttribute('position', at);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: HORIZON, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return {
    mesh,
    update(eye: THREE.Vector3): void {
      (mesh.material as THREE.MeshBasicMaterial).color.copy(HORIZON);
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2, x = eye.x + Math.cos(a) * R, z = eye.z + Math.sin(a) * R;
        at.setXYZ(i * 2, x, -16, z);
        at.setXYZ(i * 2 + 1, x, 3.2 + 1.5 * Math.sin(x * 0.09 + 1.3 * Math.sin(z * 0.05)) + 1.1 * Math.sin(z * 0.13 + x * 0.04) + 0.4 * Math.sin(x * 0.31 - z * 0.27), z);
      }
      at.needsUpdate = true;
    },
  };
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
  const shafts = rays(), far = water(), top = surface(), ridge = hills();
  top.position.y = SURFACE;
  scene.add(sky, sun, sun.target, far, top, ridge.mesh, shafts);
  const scatter = await createScatter(scene, sand());
  const rnd = random(211);

  // 떠다니는 부유물과 공기 방울
  const dust = new Glow(160), white = new THREE.Color(0.55, 0.8, 0.8), p = V(0, 0, 0);
  const specks = Array.from({ length: 160 }, (_, i) => ({ x: (rnd() - 0.5) * 24, z: (rnd() - 0.5) * 24, y: rnd() * 7, s: rnd() * 6.28, bubble: i < 55 }));
  scene.add(dust.points);

  return {
    scene,
    /** 새로 무작위 바다를 펼친다 */
    renew: scatter.renew,
    setRange: scatter.setRange,
    tiles: scatter.tiles,
    setShadow(size: number): void {
      if (sun.shadow.mapSize.x === size) return;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
    update(time: number, night: number, dusk: number, camera: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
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
      ridge.update(camera.position);
      scatter.update(camera);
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

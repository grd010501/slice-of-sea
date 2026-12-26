import * as THREE from 'three';
import { unpack } from '../props/person';
import { grid } from './builder';
import { createManager } from './manager';
import { ROOM, buildPlan } from './plan';
import { createSkins, lobbyLight } from './skins';
import dayUrl from '../assets/lobby-day.webp';
import warmUrl from '../assets/lobby-warm.webp';
import pointsUrl from '../assets/lobby-points.bin?inline';

const { lerp, clamp, damp, smoothstep } = THREE.MathUtils;
/** 들어와서 처음 보는 자리. 데스크가 화면 한가운데 온다 */
const EYE = new THREE.Vector3(0.15, 1.5, 4.75), AIM = new THREE.Vector3(0.15, 1.37, -1);

/** 창밖의 하늘과 바다. 눈높이에 수평선이 있다 */
function backdrop(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uNight: { value: 0 }, uDusk: { value: 0 }, uTime: lobbyLight.uTime, uBelow: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform float uNight, uDusk, uTime, uBelow;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9583.13); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float c(vec2 p) { return n(p) * 0.5 + n(p * 2.1) * 0.28 + n(p * 4.3) * 0.14 + n(p * 8.7) * 0.08; }
      void main() {
        vec3 d = normalize(vDir); if (uBelow > 0.5 && (d.y < 0.0 || d.x > -0.1)) { gl_FragColor = vec4(0.08, 0.06, 0.045, 1.0); return; } // 반사 화면에서 벽 밑으로 하늘이 보이지 않게
        float a = atan(d.x, -d.z), y = d.y;
        vec3 low = mix(mix(vec3(0.95, 0.98, 0.98), vec3(1.5, 0.72, 0.36), uDusk), vec3(0.035, 0.06, 0.13), uNight), high = mix(mix(vec3(0.3, 0.55, 0.88), vec3(0.4, 0.38, 0.6), uDusk), vec3(0.008, 0.014, 0.04), uNight);
        vec3 sky = mix(low, high, pow(clamp(y * 1.7, 0.0, 1.0), 0.6));
        float puff = smoothstep(0.5, 0.75, c(vec2(a * 5.0 + uTime * 0.002, y * 16.0))) * smoothstep(0.02, 0.12, y); sky = mix(sky, low * 1.15 + 0.05 * (1.0 - uNight), puff * 0.7);
        vec2 s = vec2(a, y) * 90.0, i = floor(s); float star = h(i); sky += uNight * step(0.965, star) * smoothstep(0.09, 0.0, length(fract(s) - 0.3 - 0.4 * vec2(h(i + 3.0), h(i + 7.0)))) * (0.3 + 0.7 * h(i + 11.0)) * smoothstep(0.03, 0.2, y);
        float far = clamp(-y * 9.0, 0.0, 1.0); vec3 sea = mix(mix(vec3(0.14, 0.42, 0.5), vec3(0.3, 0.72, 0.68), far), low * 0.5, 0.25 * (1.0 - far)) * mix(1.0, 0.07, uNight); sea = mix(sea, sea * vec3(1.35, 0.85, 0.65), uDusk * (1.0 - uNight));
        sea *= 0.9 + 0.22 * n(vec2(a * 60.0, y * 420.0 / (0.2 + far) + uTime * 0.25));
        gl_FragColor = vec4(mix(sea, sky, smoothstep(-0.002, 0.002, y)) * mix(1.55, 1.0, uNight), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), mat);
  m.position.copy(EYE);
  m.renderOrder = -1;
  return m;
}

/** 비치는 커튼. 주름마다 짙고 옅은 띠가 생긴다 */
function curtains(): THREE.Mesh[] {
  const { left: L, back: B, high: H } = ROOM;
  const mat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uDay: lobbyLight.uDay, uWarm: lobbyLight.uWarm, uTime: lobbyLight.uTime },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; uniform float uTime; void main() { vUv = uv; vN = normalMatrix * normal; vec3 p = position; float s = (1.0 - uv.y / 3.4) * 0.02; p += s * vec3(sin(uTime * 0.6 + position.z * 2.0), 0.0, sin(uTime * 0.5 + position.x * 2.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; uniform vec3 uDay; uniform float uWarm;
      void main() { float f = abs(normalize(vN).z), thick = 1.0 / max(0.25, f); gl_FragColor = vec4(uDay * vec3(1.25, 1.2, 1.12) * (0.75 + 0.25 * f) + uWarm * vec3(0.16, 0.115, 0.075), clamp(0.2 + 0.2 * thick, 0.0, 0.9));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sheet = (x: number, z: number, dx: number, dz: number, long: number, waves: number) => {
    const m = new THREE.Mesh(grid(waves * 10, 1, (u, v) => { const w = Math.sin(u * waves * Math.PI * 2 + 0.6 * Math.sin(u * 23)) * 0.05 * (0.75 + 0.5 * Math.sin(u * 17)); return [x + dx * u * long + dz * w, 0.02 + v * (H - 0.05), z + dz * u * long + dx * w]; }), mat);
    m.renderOrder = 5;
    return m;
  };
  return [sheet(L + 0.16, 2.05, 0, 1, 1.1, 9), sheet(L + 0.16, -6.9, 0, 1, 1.5, 11), sheet(L + 0.16, B + 0.16, 1, 0, 1.5, 10), sheet(-3.45, B + 0.16, 1, 0, 1.0, 8)];
}

/** 등 둘레에 번지는 은은한 빛 */
function shine(plan: ReturnType<typeof buildPlan>): THREE.Points {
  const balls = plan.lights.flatMap((l) => (l.kind === 'ball' ? [l] : [])), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(balls.flatMap((l) => l.at), 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(balls.map((l) => 0.35 + l.size * 5), 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uWarm: lobbyLight.uWarm, uScreen: lobbyLight.uScreen },
    vertexShader: 'attribute float size; uniform vec2 uScreen; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = size * uScreen.y * projectionMatrix[1][1] / gl_Position.w; }',
    fragmentShader: 'uniform float uWarm; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, k = max(0.0, 1.0 - d); gl_FragColor = vec4(vec3(1.0, 0.68, 0.36) * k * k * k * 0.3 * uWarm, 1.0); }',
  }));
  m.renderOrder = 6;
  return m;
}

async function readImage(url: string): Promise<THREE.Texture> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const t = new THREE.Texture(image);
  t.needsUpdate = true;
  t.flipY = false; t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}

/** 리조트 로비. 처음 들어갈 때 만든다 */
export async function createLobby(renderer: THREE.WebGLRenderer) {
  const [day, warm, raw, manager] = await Promise.all([readImage(dayUrl), readImage(warmUrl), unpack(pointsUrl), createManager()]);
  lobbyLight.uDayMap.value = day; lobbyLight.uWarmMap.value = warm;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.1, 100), skin = createSkins(renderer), points = raw, plan = buildPlan();
  let floor: THREE.Mesh | null = null;
  for (const { skin: name, mapped, out, geo } of plan.merged()) {
    if (geo.attributes.point) { // 점마다 재어 둔 빛을 꼭짓점에 나눠 준다
      const id = geo.attributes.point, a = new Uint8Array(id.count * 4), b = new Uint8Array(id.count * 4);
      for (let i = 0; i < id.count; i++) { const k = id.getX(i) * 6; a.set(points.subarray(k, k + 3), i * 4); b.set(points.subarray(k + 3, k + 6), i * 4); }
      geo.setAttribute('aDay', new THREE.BufferAttribute(a, 4, true));
      geo.setAttribute('aWarm', new THREE.BufferAttribute(b, 4, true));
      geo.deleteAttribute('point');
    }
    const mesh = new THREE.Mesh(geo, skin(name, mapped, out));
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    if (name === 'stone' && !out) floor = mesh;
  }
  const sky = backdrop(), shades = curtains(), halos = shine(plan);
  scene.add(sky, ...shades, halos, manager.group);

  // 바닥에 비치는 모습: 바닥 아래에서 거울처럼 뒤집어 본 화면
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), below = new THREE.PerspectiveCamera();
  lobbyLight.uMirror.value = mirror.texture;
  const reflect = () => {
    const w = Math.max(4, Math.round(lobbyLight.uScreen.value.x / 2)), h = Math.max(4, Math.round(lobbyLight.uScreen.value.y / 2)), dir = camera.getWorldDirection(new THREE.Vector3());
    if (mirror.width !== w || mirror.height !== h) mirror.setSize(w, h);
    below.position.set(camera.position.x, -camera.position.y, camera.position.z);
    below.up.set(0, -1, 0);
    below.lookAt(below.position.x + dir.x, below.position.y - dir.y, below.position.z + dir.z);
    below.projectionMatrix.copy(camera.projectionMatrix); below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    if (floor) floor.visible = false;
    manager.group.visible = false; // 데스크에 가려 바닥에 비치지 않는다
    const under = (sky.material as THREE.ShaderMaterial).uniforms.uBelow; under.value = 1;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, below); renderer.setRenderTarget(before);
    if (floor) floor.visible = true;
    manager.group.visible = true;
    under.value = 0;
  };

  /** 금속과 유리에 비치는 방 안의 모습. 낮밤이 바뀌면 다시 찍는다 */
  const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), eye = new THREE.CubeCamera(0.1, 100, cube), maker = new THREE.PMREMGenerator(renderer);
  eye.position.set(-0.6, 1.5, 1.4);
  let room: THREE.WebGLRenderTarget | null = null;
  const capture = () => {
    scene.environment = null;
    manager.group.visible = false;
    eye.update(renderer, scene);
    manager.group.visible = true;
    const next = maker.fromCubemap(cube.texture);
    room?.dispose(); room = next;
    scene.environment = next.texture;
  };

  let seenNight = -1, seenDusk = -1;
  const now = { yaw: 0, pitch: 0, zoom: 0 }, want = { yaw: 0, pitch: 0, zoom: 0 }, dir = new THREE.Vector3(), home = new THREE.Spherical().setFromVector3(AIM.clone().sub(EYE)), ball = new THREE.Spherical();
  let low = false; // 휴대폰처럼 낮은 화면
  return {
    scene, camera, manager,
    /** 매니저와 이야기하는 동안에는 마주 보고 다가간다. 낮은 화면(휴대폰)에서는 대화 상자가 상체를 가리지 않게 시선을 조금 내린다 */
    talk(on: boolean): void { if (on === manager.talking) return; manager.talking = on; want.yaw = 0; want.pitch = on && low ? 0.11 : 0; want.zoom = on ? 0.95 : 0; },
    /** 낮밤. night 0~1, dusk 0~1 */
    light(night: number, dusk: number): void {
      const u = (sky.material as THREE.ShaderMaterial).uniforms, k = 1 - night;
      u.uNight.value = night; u.uDusk.value = dusk;
      lobbyLight.uDay.value.setRGB(lerp(1, 0.95, dusk) * k + 0.012 * night, lerp(1, 0.55, dusk) * k + 0.018 * night, lerp(1, 0.36, dusk) * k + 0.036 * night);
      lobbyLight.uWarm.value = lerp(0.72, 1.1, Math.max(night, dusk * 0.7));
      lobbyLight.uMoon.value = night;
      if (Math.abs(night - seenNight) + Math.abs(dusk - seenDusk) < 0.12) return; // 비치는 모습은 눈에 띄게 바뀌었을 때만 다시 찍는다
      [seenNight, seenDusk] = [night, dusk];
      capture();
    },
    resize(w: number, h: number, pixels: number): void {
      low = h < 600;
      camera.aspect = w / h;
      // 화면이 넓든 좁든 데스크와 양옆이 함께 들어온다
      const wide = Math.tan(THREE.MathUtils.degToRad(37.5)), tall = Math.tan(THREE.MathUtils.degToRad(23));
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(clamp(wide / camera.aspect, tall * 0.86, tall * 1.5)));
      camera.updateProjectionMatrix();
      lobbyLight.uScreen.value.set(w * pixels, h * pixels);
    },
    /** 고개를 돌린다 (라디안). 방 밖이 보이지 않을 만큼만 돌아간다 */
    look(x: number, y: number): void { want.yaw = clamp(want.yaw + x, -0.75, 0.75); want.pitch = clamp(want.pitch + y, -0.28, 0.24); },
    /** 앞으로 다가간다 (0~1) */
    zoom(by: number): void { want.zoom = clamp(want.zoom + by, 0, 1); },
    home(atOnce = false): void { want.yaw = want.pitch = want.zoom = 0; if (atOnce) now.yaw = now.pitch = now.zoom = 0; },
    update(dt: number): void {
      lobbyLight.uTime.value += dt;
      manager.update(dt);
      for (const k of ['yaw', 'pitch', 'zoom'] as const) now[k] = damp(now[k], want[k], 7, dt);
      ball.copy(home); ball.theta += now.yaw; ball.phi += now.pitch;
      camera.position.copy(EYE).lerp(AIM, smoothstep(now.zoom, -0.2, 1.4) * 0.6 - 0.6 * smoothstep(0, -0.2, 1.4));
      camera.lookAt(dir.setFromSpherical(ball).add(camera.position));
      camera.updateMatrixWorld();
    },
    render(): void { reflect(); renderer.render(scene, camera); },
  };
}
export type Lobby = Awaited<ReturnType<typeof createLobby>>;

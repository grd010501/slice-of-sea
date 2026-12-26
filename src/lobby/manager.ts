import * as THREE from 'three';
import body from '../assets/manager-body.bin?inline';
import relief from '../assets/manager-normal.webp';
import skin from '../assets/manager-skin.webp';
import { patch } from '../props/patch';
import { loadPerson } from '../props/person';
import { STAFF } from './plan';
import { lobbyLight } from './skins';

const { damp } = THREE.MathUtils;

/** 데스크 뒤에서 받는 빛: 머리 위 매입등, 왼쪽 창, 상판에서 되비치는 빛 */
const lit = (map: THREE.Texture, normalMap: THREE.Texture): THREE.Material => {
  const mat = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1), roughness: 0.62, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  Object.assign(mat, { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }); // 외곽선이 몸 위에 그려지지 않게 자리를 표시한다
  return patch(mat, 'manager', (shader) => {
    Object.assign(shader.uniforms, { uDay: lobbyLight.uDay, uWarm: lobbyLight.uWarm });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uDay; uniform float uWarm;')
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        { float shine = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), bright = smoothstep(0.2, 0.85, shine); // 밝은 살결이 하얗게 날아가지 않게
          diffuseColor.rgb = max(mix(vec3(shine), diffuseColor.rgb, mix(1.12, 1.5, bright)), 0.0) * mix(1.95, 0.8, smoothstep(0.02, 0.45, shine)); }`)
      .replace('#include <lights_fragment_maps>', /* glsl */ `{
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        float top = max(dot(n, normalize(vec3(0.12, 0.62, 0.78))) * 0.72 + 0.28, 0.0), side = max(dot(n, normalize(vec3(-0.85, 0.1, 0.5))) * 0.6 + 0.4, 0.0), up = max(0.0, 0.5 - 0.5 * n.y);
        irradiance += PI * (uWarm * (vec3(0.62, 0.49, 0.37) * top + vec3(0.2, 0.155, 0.11) + vec3(0.14, 0.105, 0.07) * up) + uDay * (vec3(0.27, 0.28, 0.29) * side + 0.05));
      }
      #include <lights_fragment_maps>`);
  });
};

/** 리조트 매니저: 사용자가 만들어 준 모델이다. 데스크 뒤에서 손님을 바라본다 */
export async function createManager() {
  const { mesh, bones } = await loadPerson(body, skin, relief, lit), group = new THREE.Group();
  const rim = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, uniforms: { uShow: { value: 0 }, uScreen: lobbyLight.uScreen },
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,
    vertexShader: /* glsl */ `#include <common>
      #include <skinning_pars_vertex>
      uniform vec2 uScreen; uniform float uShow;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vec2 way = (normalMatrix * objectNormal).xy; float far = length(way);
        if (far > 1e-4) gl_Position.xy += way / far * min(1.0, far * 3.0) * (0.0085 * uShow) * vec2(uScreen.y / uScreen.x, 1.0) * gl_Position.w; // 화면에서 늘 같은 굵기
      }`,
    fragmentShader: 'uniform float uShow; void main() { gl_FragColor = vec4(1.0, 0.83, 0.47, uShow);\n#include <colorspace_fragment>\n }',
  });
  const edge = new THREE.SkinnedMesh(mesh.geometry, rim);
  edge.frustumCulled = false;
  edge.renderOrder = 4;
  mesh.renderOrder = 3;
  group.position.copy(STAFF);
  group.add(mesh, edge);
  group.updateMatrixWorld(true);
  edge.bind(mesh.skeleton, mesh.bindMatrix);
  const spots = [new THREE.Box3(new THREE.Vector3(-0.23, 0.95, -0.2), new THREE.Vector3(0.23, 1.39, 0.2)), new THREE.Box3(new THREE.Vector3(-0.13, 1.36, -0.16), new THREE.Vector3(0.13, 1.67, 0.16))].map((b) => b.translate(STAFF));
  let time = 0, show = 0, near = 0, nod = 0, face = 0;
  const at = new THREE.Vector3();
  return {
    group,
    /** 얼굴 위 자리. 안내 화살표가 가리킨다 */
    top: new THREE.Vector3(STAFF.x, 1.7, STAFF.z),
    /** 가리키면 외곽선이 나타난다 */
    hot: false,
    /** 이야기하는 동안에는 이쪽을 똑바로 본다 */
    talking: false,
    greet(): void { nod = 1; },
    /** 벽 뒤에서는 고를 수 없다 */
    on: (ray: THREE.Ray): boolean => ray.origin.z > -2.9 && spots.some((b) => ray.intersectBox(b, at)),
    /** eye: 손님의 눈. 옆으로 걸어가면 고개를 돌려 바라본다 */
    update(dt: number, eye: THREE.Vector3): void {
      time += dt;
      const side = Math.atan2(eye.x - STAFF.x, eye.z - STAFF.z);
      face = damp(face, Math.abs(side) < 1.75 ? THREE.MathUtils.clamp(side * 0.75, -0.62, 0.62) : 0, 3, dt);
      show = damp(show, this.hot ? 1 : 0, 14, dt);
      near = damp(near, this.talking || this.hot ? 1 : 0, 4, dt);
      nod = Math.max(0, nod - dt * 1.1);
      edge.visible = show > 0.02;
      rim.uniforms.uShow.value = show;
      const breath = Math.sin(time * 1.5), idle = 1 - near * 0.8, bow = Math.sin(Math.min(1, nod) * Math.PI);
      bones.body.scale.set(1, 1 + 0.0016 * breath, 1 + 0.005 * breath);
      bones.body.rotation.set(0.035 * bow, 0.02 * Math.sin(time * 0.31), 0.005 * Math.sin(time * 0.6));
      bones.head.rotation.set(0.018 * Math.sin(time * 0.7) + 0.13 * bow, idle * 0.14 * Math.sin(time * 0.37) * Math.sin(time * 0.23 + 1) + face, 0.022 * Math.sin(time * 0.52) + 0.03 * near);
    },
  };
}

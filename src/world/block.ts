import * as THREE from 'three';
import { BLOCK } from '../config';
import { terrainHeight } from './terrain';

/** 옆면 지층. 면마다 따로 만든 벽이라 무늬가 늘어나지 않는다. */
function strataMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vStrata;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrata = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vStrata; // x: 둘레 방향 거리, y: 월드 높이
        float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
                     mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
        }
        // 셀 하나에 둥근 자갈 하나
        float pebble(vec2 p, float density) {
          vec2 i = floor(p), f = fract(p) - 0.5;
          vec2 o = vec2(hash21(i), hash21(i + 7.3)) - 0.5;
          float r = 0.12 + 0.2 * hash21(i + 3.1);
          return step(hash21(i + 1.7), density) * (1.0 - smoothstep(r - 0.05, r, length(f - o * 0.4)));
        }
        // 멀리서도 계단 없이 또렷한 경계
        float edge(float d) { float a = fwidth(d) * 0.75; return smoothstep(-a, a, d); }
        vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
      `)
      .replace('#include <color_fragment>', /* glsl */ `
        float u = vStrata.x, y = vStrata.y;
        float w1 = (vnoise(vec2(u * 0.9, 1.0)) - 0.5) * 0.24;
        float w2 = (vnoise(vec2(u * 1.3, 8.0)) - 0.5) * 0.20;
        float w3 = (vnoise(vec2(u * 0.7, 15.0)) - 0.5) * 0.22;
        vec3 col = lin(vec3(0.92, 0.87, 0.78));                       // 석회암 기반
        col = mix(col, lin(vec3(0.62, 0.47, 0.35)), edge(y - (-2.75 + w3))); // 어두운 토양
        col = mix(col, lin(vec3(0.84, 0.66, 0.45)), edge(y - (-2.3 + w2)));  // 따뜻한 퇴적
        col = mix(col, lin(vec3(1.0, 0.92, 0.74)), edge(y - (-1.78 + w1))); // 옅은 모래
        // 층 경계의 밝은 실선
        col = mix(col, lin(vec3(0.97, 0.93, 0.83)), edge(0.02 - abs(y - (-2.3 + w2))));
        float speck = pebble(vec2(u, y) * 6.0, 0.28);
        col = mix(col, col * (y < -2.75 + w3 ? 0.84 : 1.22), speck);
        col *= 0.95 + 0.1 * vnoise(vec2(u, y) * 14.0);
        diffuseColor.rgb = col;
      `);
  };
  return mat;
}

/** 지형 가장자리를 따라 올라가는 벽 한 면. */
function wall(from: THREE.Vector2, to: THREE.Vector2, offset: number): THREE.BufferGeometry {
  const seg = 180;
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = THREE.MathUtils.lerp(from.x, to.x, t), z = THREE.MathUtils.lerp(from.y, to.y, t);
    const top = terrainHeight(x, z);
    const u = offset + t * BLOCK.size;
    position.push(x, BLOCK.bottom, z, x, top, z);
    uv.push(u, BLOCK.bottom, u, top);
    if (i < seg) {
      const a = i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function createBlock(): THREE.Group {
  const group = new THREE.Group();
  const h = BLOCK.size / 2;
  // 위에서 볼 때 반시계 방향이어야 법선이 바깥을 향한다.
  const corners = [
    new THREE.Vector2(-h, h), new THREE.Vector2(h, h),
    new THREE.Vector2(h, -h), new THREE.Vector2(-h, -h),
  ];
  const mat = strataMaterial();
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(wall(corners[i], corners[(i + 1) % 4], i * BLOCK.size), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const bottom = new THREE.Mesh(
    new THREE.PlaneGeometry(BLOCK.size, BLOCK.size).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd8cdb8 }),
  );
  bottom.position.y = BLOCK.bottom;
  bottom.castShadow = true;
  group.add(bottom);

  // ②단계에서 물이 채워질 자리를 옅은 선으로 표시 (구도 확인용 임시)
  const box = new THREE.BoxGeometry(BLOCK.size, 1.2, BLOCK.size);
  const guide = new THREE.LineSegments(
    new THREE.EdgesGeometry(box),
    new THREE.LineBasicMaterial({ color: 0x5aa9a6, transparent: true, opacity: 0.45 }),
  );
  guide.position.y = BLOCK.waterLevel - 0.6;
  group.add(guide);
  return group;
}

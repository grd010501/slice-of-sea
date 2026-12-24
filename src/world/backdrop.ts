import * as THREE from 'three';
import { BLOCK } from '../config';
import { seaUniforms } from './underwater';
import type { Water } from './water';

/** 블록 바로 아래의 넓고 흐린 그림자를 코드로 그린다. */
function softShadowTexture(): THREE.Texture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  // 사각형은 화면 밖에 그리고 흐려진 그림자만 가져온다 (ctx.filter 미지원 환경 대비).
  ctx.shadowColor = 'rgba(92,76,60,0.55)';
  ctx.shadowBlur = 90;
  ctx.shadowOffsetX = s * 2;
  ctx.fillRect(s * 0.25 - s * 2, s * 0.25, s * 0.5, s * 0.5);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 물을 통과한 빛: 블록 그림자 끝에 물 색으로 옅게 물든 띠가 생긴다. */
function waterShadowMaterial(water: Water): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...seaUniforms, uTint: { value: water.color }, uSun: { value: water.sunDirection } },
    vertexShader: 'varying vec3 vPos; void main() { vPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uTint, uSun;
      uniform float uNight;
      uniform sampler2D uCaustics;
      varying vec3 vPos;
      // 태양 쪽으로 거슬러 올라갔을 때 높이 y에서 블록 안쪽인 정도
      float inside(float y) {
        vec2 p = abs(vPos.xz + uSun.xz / uSun.y * (y - vPos.y));
        vec2 e = smoothstep(${(BLOCK.size / 2 + 0.2).toFixed(2)}, ${(BLOCK.size / 2 - 0.12).toFixed(2)}, p);
        return e.x * e.y;
      }
      void main() {
        float water = max(max(inside(0.0), inside(-0.4)), inside(-0.8));
        float solid = max(max(inside(-1.2), inside(-2.2)), inside(${BLOCK.bottom.toFixed(1)}));
        float a = water * (1.0 - solid);
        vec3 c = mix(uTint, vec3(1.0), 0.35) + (texture2D(uCaustics, vPos.xz * 0.06 + 0.5, 1.5).r - 1.0) * 0.12;
        gl_FragColor = vec4(c, a * 0.3 * (1.0 - 0.8 * uNight));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

export function createBackdrop(water: Water) {
  const group = new THREE.Group();
  // 태양이 드리우는 방향성 그림자
  const catcher = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ color: 0x6b5a48, opacity: 0.2 }),
  );
  catcher.position.y = BLOCK.floor;
  catcher.receiveShadow = true;

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(BLOCK.size * 2, BLOCK.size * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, depthWrite: false, toneMapped: false }),
  );
  contact.position.y = BLOCK.floor + 0.01;

  const tinted = new THREE.Mesh(
    new THREE.PlaneGeometry(BLOCK.size * 2.2, BLOCK.size * 2.2).rotateX(-Math.PI / 2), waterShadowMaterial(water),
  );
  tinted.position.y = BLOCK.floor + 0.02;

  group.add(catcher, contact, tinted);
  // 밤에는 어두운 바닥에 맞춰 그림자도 더 짙고 푸르게
  const day = new THREE.Color(0x6b5a48), night = new THREE.Color(0x04060e), dim = new THREE.Color(0.02, 0.03, 0.09), white = new THREE.Color(1, 1, 1);
  const shade = (n: number) => {
    catcher.material.color.lerpColors(day, night, n);
    catcher.material.opacity = 0.2 + 0.25 * n;
    contact.material.color.lerpColors(white, dim, Math.min(1, n * 1.6));
  };
  return { group, shade };
}

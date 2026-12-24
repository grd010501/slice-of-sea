import * as THREE from 'three';
import { BLOCK } from '../config';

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

export function createBackdrop(): THREE.Group {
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

  group.add(catcher, contact);
  return group;
}

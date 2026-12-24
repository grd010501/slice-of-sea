import type * as THREE from 'three';

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** 재질의 셰이더를 고친다. 여러 번 겹쳐 쓸 수 있고, 조합마다 따로 컴파일된다. */
export function patch<T extends THREE.Material>(material: T, name: string, edit: (shader: Shader) => void): T {
  const before = material.onBeforeCompile;
  const key = `${material.userData.patches ?? ''}|${name}`;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    edit(shader);
  };
  material.userData.patches = key;
  material.customProgramCacheKey = () => key;
  return material;
}

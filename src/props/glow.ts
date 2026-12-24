import * as THREE from 'three';

/** 부드럽게 번지는 빛 점 묶음. 위치·색·크기를 직접 바꾼 뒤 refresh()를 부른다. */
export class Glow {
  readonly points: THREE.Points;
  readonly position: Float32Array;
  readonly color: Float32Array;
  readonly size: Float32Array;
  readonly strength = { value: 1 };

  /** star: 십자로 반짝이는 모양 */
  constructor(readonly count: number, star = false) {
    this.position = new Float32Array(count * 3);
    this.color = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.color, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    const height = { value: 1 };
    const material = new THREE.ShaderMaterial({
      uniforms: { uHeight: height, uStrength: this.strength },
      vertexShader: /* glsl */ `
        attribute vec3 color;
        attribute float aSize;
        uniform float uHeight;
        varying vec3 vTint;
        void main() {
          vTint = color;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * projectionMatrix[1][1] * uHeight * 0.5 / gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        varying vec3 vTint;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float fade = max(1.0 - length(p), 0.0);
          ${star
            ? 'float a = fade * fade * (0.05 / (abs(p.x) + 0.05) * 0.05 / (abs(p.y) + 0.05) * 6.0 + exp(-dot(p, p) * 26.0));'
            : 'float a = fade * fade * (0.35 + 1.6 * exp(-dot(p, p) * 30.0));'}
          gl_FragColor = vec4(vTint, min(a, 1.0) * uStrength);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
    const size = new THREE.Vector2();
    this.points.onBeforeRender = (renderer) => {
      const target = renderer.getRenderTarget();
      height.value = target ? target.height : renderer.getDrawingBufferSize(size).y;
      material.uniformsNeedUpdate = true;
    };
  }

  set(i: number, p: THREE.Vector3, color: THREE.Color, size: number): void {
    p.toArray(this.position, i * 3);
    color.toArray(this.color, i * 3);
    this.size[i] = size;
  }

  refresh(): void {
    for (const a of Object.values(this.points.geometry.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
  }
}

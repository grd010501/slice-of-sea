import * as THREE from 'three';
import { BACKDROP } from '../config';
import { lightUniforms } from '../props/materials';
import { seaUniforms } from '../world/underwater';

const color = (a: number, b: number) => ({ day: new THREE.Color(a), night: new THREE.Color(b) });
const BACK = color(BACKDROP, 0x1c2440);
const SUN = color(0xffe6c0, 0x9db8ff);
const SKY = color(0xdcecff, 0x5f7fc4);
const GROUND = color(0xe8cfa8, 0x2f3358);

/** 낮과 밤. 해와 달은 같은 자리에서 빛을 주고받아 그림자와 빛무늬가 튀지 않는다. */
export function createDaylight(renderer: THREE.WebGLRenderer, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight, shade: (night: number) => void) {
  const clear = new THREE.Color();
  let t = 0, night = 0;
  const apply = () => {
    const mix = THREE.MathUtils.lerp;
    renderer.setClearColor(clear.lerpColors(BACK.day, BACK.night, night));
    sun.color.lerpColors(SUN.day, SUN.night, night);
    sun.intensity = mix(2.8, 1.1, night);
    sky.color.lerpColors(SKY.day, SKY.night, night);
    sky.groundColor.lerpColors(GROUND.day, GROUND.night, night);
    sky.intensity = mix(1.45, 0.62, night);
    lightUniforms.uBounce.value = 1 - night;
    seaUniforms.uNight.value = night;
    shade(night);
  };
  return {
    target: false, // true면 밤
    get night() { return night; },
    update(dt: number): void {
      const goal = this.target ? 1 : 0;
      if (t === goal) return;
      t = THREE.MathUtils.clamp(t + Math.sign(goal - t) * (dt / 3.2), 0, 1);
      if (Math.abs(goal - t) < 1e-4) t = goal;
      night = t * t * (3 - 2 * t);
      apply();
    },
  };
}

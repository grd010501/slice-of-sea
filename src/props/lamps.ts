import * as THREE from 'three';
import { random } from '../world/noise';
import { Glow } from './glow';
import { PILES, dockToWorld, houseToWorld, onIsland } from './layout';

const WARM = new THREE.Color(1.0, 0.62, 0.26);

/** 밤에 켜지는 불빛: 처마의 전구 줄, 선착장 등, 집 안 등, 반딧불이 */
export function createLamps() {
  const group = new THREE.Group();
  const spots: [THREE.Vector3, number, number][] = []; // 위치, 전구 반지름, 번짐 크기
  const string = (a: [number, number], b: [number, number], n: number) => {
    for (let i = 0; i <= n; i++) {
      const t = i / n, sag = 0.05 * Math.sin(((t * 3) % 1) * Math.PI);
      spots.push([houseToWorld(THREE.MathUtils.lerp(a[0], b[0], t), 0.75 - sag, THREE.MathUtils.lerp(a[1], b[1], t)), 0.014, 0.2]);
    }
  };
  string([-0.82, 1.33], [1.12, 1.33], 12);
  string([1.15, 1.2], [1.15, -0.95], 12);
  PILES.forEach(([x, z], i) => {
    if (i % 2 === 1) spots.push([dockToWorld(x, i % 6 > 3 ? 0.285 : 0.235, z), 0.03, 0.5]);
  });

  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial(), spots.length);
  const halo = new Glow(spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([p, r, size], i) => {
    bulbs.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p));
    halo.set(i, p, WARM, size);
  });
  halo.refresh();

  // 실제로 둘레를 비추는 등. 개수를 바꾸지 않아야 재질을 다시 만들지 않는다
  const lights = ([
    [houseToWorld(0.05, 0.62, 0.1), 0.7, 3.4, 2.6],
    [houseToWorld(0.15, 0.62, 1.15), 0, 1.5, 4.2],
    [dockToWorld(0, 0.4, 2.7), 0, 1.0, 3.6],
  ] as [THREE.Vector3, number, number, number][]).map(([p, day, night, reach]) => {
    const light = new THREE.PointLight(0xffb566, day, reach, 1.5);
    light.position.copy(p);
    group.add(light);
    return { light, day, night };
  });

  const rnd = random(91);
  const flies = Array.from({ length: 34 }, () => {
    const home = onIsland(-2.4 + rnd() * 4.8, -2.2 + rnd() * 3.6);
    home.y = Math.max(home.y, 0) + 0.25 + rnd() * 1.1;
    return { home, phase: rnd() * 6.28, speed: 0.25 + rnd() * 0.35 };
  });
  const swarm = new Glow(flies.length);
  const p = new THREE.Vector3(), c = new THREE.Color();
  const bulb = bulbs.material as THREE.MeshBasicMaterial;
  const off = new THREE.Color(0xe8ddc8), on = new THREE.Color(4, 2.6, 1.3);
  group.add(bulbs, halo.points, swarm.points);

  return {
    group,
    update(time: number, night: number): void {
      const lit = THREE.MathUtils.smoothstep(night, 0.35, 0.85); // 어둑해진 뒤에 켜진다
      for (const l of lights) l.light.intensity = THREE.MathUtils.lerp(l.day, l.night, lit);
      bulb.color.lerpColors(off, on, lit);
      halo.points.visible = swarm.points.visible = lit > 0.001;
      halo.strength.value = 0.55 * lit;
      swarm.strength.value = lit;
      if (!swarm.points.visible) return;
      flies.forEach((f, i) => {
        const t = time * f.speed + f.phase;
        p.set(Math.sin(t) + 0.4 * Math.sin(t * 2.3), 0.35 * Math.sin(t * 1.7), Math.cos(t * 0.8) + 0.3 * Math.sin(t * 1.9)).multiplyScalar(0.4).add(f.home);
        const blink = Math.max(0, Math.sin(time * 1.4 + f.phase * 3)) ** 2;
        swarm.set(i, p, c.setRGB(0.75 * blink, 0.95 * blink, 0.25 * blink), 0.13);
      });
      swarm.refresh();
    },
  };
}

import * as THREE from 'three';
import { Floating } from './floating';
import { TRADE } from './layout';
import { createMerchant } from './merchant';
import { HULL, STAND, createTradeBoat } from './tradeboat';

const COME = 4.2, GO = 2.6; // 나타나고 사라지는 데 걸리는 시간(초)
const FAR = 1.5; // 나타나기 시작하는 자리까지의 거리
const { smoothstep } = THREE.MathUtils;

/** 일주일에 한 번 선착장에 배를 대는 상인. 처음 올 때 만든다. 바다 쪽에서 미끄러져 들어오며 뱃머리부터 서서히 짙어진다 */
export function createTrader(heightAt: (x: number, z: number) => number, ready: (group: THREE.Object3D) => Promise<unknown>, ripple: (x: number, z: number) => void) {
  const show = { uShow: { value: 0 }, uFrom: { value: new THREE.Vector2() }, uAxis: { value: new THREE.Vector2() } };
  const group = new THREE.Group(), floating = new Floating(heightAt, TRADE.length, TRADE.beam * 2);
  const ahead = new THREE.Vector2(Math.sin(TRADE.yaw), Math.cos(TRADE.yaw)); // 뱃머리가 보는 쪽
  show.uAxis.value.copy(ahead).multiplyScalar(-1 / (HULL.length * 1.08));
  group.visible = false;
  let man: Awaited<ReturnType<typeof createMerchant>> | null = null, phase: 'away' | 'load' | 'come' | 'here' | 'go' = 'away', t = 0, time = 0, wave = 0, waving = 0, wake = 0, done = () => {};
  const build = async () => {
    const boat = createTradeBoat(show);
    group.add(boat);
    man = await createMerchant(show).catch(() => null); // 모델을 읽지 못하는 브라우저에서도 배는 오고 가게는 열린다
    if (!man) return;
    man.group.position.set(...STAND);
    man.group.rotation.y = 1.42; // 카메라 쪽을 본다
    group.add(man.group);
  };
  const solid = (on: boolean, shadow: boolean) => group.traverse((o) => { if (o.name === 'depth') o.visible = !on; else if (o instanceof THREE.Mesh) { o.castShadow = shadow; (o.material as THREE.Material).depthWrite = on; } });
  return {
    group,
    /** 배가 다 들어와 있다 */
    get here() { return phase === 'here'; },
    /** 오는 중이거나 와 있다 */
    get coming() { return phase === 'come' || phase === 'here' || phase === 'load'; },
    /** 둘레 거품의 세기 */
    get foam() { return phase === 'away' || phase === 'load' ? 0 : smoothstep(show.uShow.value, 0.55, 1); },
    /** 배를 불러온다. arrived는 다 들어왔을 때 */
    arrive(arrived: () => void): void {
      if (phase !== 'away') return;
      phase = 'load';
      done = arrived;
      void (group.children.length ? Promise.resolve() : build()).then(() => ready(group)).then(() => { phase = 'come'; t = 0; solid(false, false); group.visible = true; });
    },
    /** 곧바로 사라진다 */
    vanish(): void { if (phase === 'load') return; phase = 'away'; group.visible = false; solid(false, false); },
    leave(): void { if (phase === 'come' || phase === 'here') { phase = 'go'; t = 0; solid(false, false); } },
    /** 손을 흔든다 */
    greet(): void { waving = Math.max(waving, 2.6); },
    update(dt: number): void {
      if (phase === 'away' || phase === 'load') return;
      time += dt;
      t += dt;
      let away = 0, k = 1;
      if (phase === 'come') {
        const s = Math.min(1, t / COME);
        k = smoothstep(s, 0, 0.92);
        away = FAR * (1 - s) ** 2.4;
        if (k > 0.55) solid(k >= 1, true);
        if ((wake -= dt) < 0 && s < 0.8) { wake = 0.5; ripple(TRADE.x - ahead.x * (away - 0.8), TRADE.z - ahead.y * (away - 0.8)); }
        if (s >= 1) { phase = 'here'; solid(true, true); waving = 3.4; done(); }
      } else if (phase === 'go') {
        const s = Math.min(1, t / GO);
        k = 1 - smoothstep(s, 0, 1);
        away = FAR * 0.8 * s * s;
        if (s >= 1) { phase = 'away'; group.visible = false; }
      }
      show.uShow.value = k;
      const x = TRADE.x - ahead.x * away, z = TRADE.z - ahead.y * away;
      show.uFrom.value.set(x, z).addScaledVector(ahead, HULL.length * 0.54);
      group.position.set(x, 0, z);
      group.rotation.set(0, TRADE.yaw, 0, 'YXZ');
      floating.apply(group, x, z, TRADE.yaw, dt, 0.8);
      waving = Math.max(0, waving - dt);
      wave += ((waving > 0 ? 1 : 0) - wave) * (1 - Math.exp(-dt * 5));
      man?.update(time, wave);
    },
  };
}
export type Trader = ReturnType<typeof createTrader>;

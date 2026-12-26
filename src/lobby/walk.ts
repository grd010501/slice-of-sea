import * as THREE from 'three';
import { DESK, ROOM } from './plan';

const { clamp, damp } = THREE.MathUtils;
/** 들어와서 처음 서는 자리와, 매니저와 이야기할 때 서는 자리. 둘 다 데스크를 똑바로 본다 */
const START = new THREE.Vector3(0.15, 1.5, 4.75), COUNTER = new THREE.Vector3(0.15, 1.44, 2.12);
const LEVEL = 1.5934; // 처음 보는 높이: 아주 조금 아래를 본다
const BODY = 0.26, PACE = 2.1, STRIDE = 0.72; // 몸의 반지름, 걷는 빠르기(m/s), 한 걸음

/** 가구와 벽. 점에서 가장 가까운 겉면까지의 거리를 잰다. 안쪽이면 0보다 작다 */
type Shape = (x: number, z: number) => number;
const round = (cx: number, cz: number, r: number): Shape => (x, z) => Math.hypot(x - cx, z - cz) - r;
const box = (x0: number, z0: number, x1: number, z1: number): Shape => (x, z) => {
  const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1);
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
};
/** 활처럼 휜 띠. 각도는 +z에서 +x로 잰다 */
const bow = (cx: number, cz: number, from: number, to: number, r0: number, r1: number): Shape => (x, z) => {
  const mid = (from + to) / 2, span = (to - from) / 2, r = Math.hypot(x - cx, z - cz), turn = Math.atan2(x - cx, z - cz) - mid, a = Math.atan2(Math.sin(turn), Math.cos(turn));
  if (Math.abs(a) <= span) return Math.max(r0 - r, r - r1);
  const e = mid + Math.sign(a) * span, k = clamp(r, r0, r1);
  return Math.hypot(x - cx - Math.sin(e) * k, z - cz - Math.cos(e) * k);
};
/** 오른쪽의 붙박이 의자: 이 선의 오른쪽은 모두 막힌다 */
const BENCH = [[2.72, 1.12], [2.98, 2.1], [3.02, 3.2], [2.8, 4.4], [2.35, 5.6], [1.9, 6.6], [1.9, 9]];
const bench: Shape = (x, z) => {
  let best = Infinity, side = 1;
  for (let i = 1; i < BENCH.length; i++) {
    const [ax, az] = BENCH[i - 1], ex = BENCH[i][0] - ax, ez = BENCH[i][1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (d < best) { best = d; side = ez * (x - ax) - ex * (z - az) > 0 ? -1 : 1; }
  }
  return z < BENCH[0][1] ? best : best * side;
};
const deg = Math.PI / 180;
const SHAPES: Shape[] = [
  (x) => x - ROOM.left - 0.12, (x) => ROOM.right - x, (_, z) => ROOM.front - 0.1 - z, (_, z) => z - ROOM.back,
  box(-2.3, ROOM.back, ROOM.right, -2.9), box(-2.85, -6.7, -2.3, -3.5), // 데스크 뒤 벽, 긴 화분
  bow(DESK.x, DESK.z, -DESK.half, DESK.half, 0, DESK.out + 0.04), box(-1.75, -2.9, 2.15, -0.9), // 데스크와 매니저의 자리
  bench, round(ROOM.right - 0.02, 1.12, 1.96), // 붙박이 의자와 화단
  bow(-3.75, -0.15, 166 * deg, 292 * deg, 1.28, 2.18), round(-3.55, 1.35, 0.47), round(-3.5, -0.1, 0.63), round(-4.95, -2.3, 0.22), // 긴 의자, 발받침, 탁자, 스탠드
  round(-4.75, 2.95, 0.42), round(-2.72, 2.62, 0.55), round(-2.3, -2.5, 0.28), // 화분. 잎이 눈앞을 덮지 않을 만큼 떨어진다
  round(-5.05, -5.35, 0.46), round(-3.35, -5.75, 0.46), round(-4.2, -5.2, 0.28), // 안쪽 창가의 의자와 탁자
];
const gap: Shape = (x, z) => { let d = Infinity; for (const s of SHAPES) d = Math.min(d, s(x, z)); return d; };

/** 로비를 걸어 다니는 사람의 눈. WASD로 걷고, 고개를 돌리고, 말을 걸면 데스크 앞으로 다가간다 */
export function createWalk() {
  const feet = new THREE.Vector2(START.x, START.z), speed = new THREE.Vector2(), next = new THREE.Vector2(), dir = new THREE.Vector3(), ball = new THREE.Spherical();
  const now = { yaw: 0, pitch: 0 }, want = { yaw: 0, pitch: 0 };
  let near = 0, talking = false, low = false, stride = 0, gone = 0, sway = 0;
  /** 가구와 벽에서 밀어낸다. 비스듬히 부딪히면 옆으로 미끄러진다 */
  const settle = (p: THREE.Vector2) => {
    for (let i = 0; i < 4; i++) {
      const d = gap(p.x, p.y);
      if (d >= BODY) return true;
      const gx = gap(p.x + 0.01, p.y) - gap(p.x - 0.01, p.y), gz = gap(p.x, p.y + 0.01) - gap(p.x, p.y - 0.01), l = Math.hypot(gx, gz);
      if (l < 1e-5) return false;
      p.x += (gx / l) * (BODY - d + 0.001); p.y += (gz / l) * (BODY - d + 0.001);
    }
    return gap(p.x, p.y) >= BODY - 0.02;
  };
  return {
    feet, gap,
    set low(v: boolean) { low = v; },
    /** 이야기하는 동안에는 데스크 앞에서 마주 본다. 끝나면 서 있던 자리로 돌아온다. 낮은 화면(휴대폰)에서는 대화 상자가 상체를 가리지 않게 시선을 조금 내린다 */
    talk(on: boolean): void { talking = on; },
    /** 고개를 돌린다 (라디안). 한 바퀴를 다 돌 수 있다 */
    look(x: number, y: number): void { if (talking) return; want.yaw += x; want.pitch = clamp(want.pitch + y, -0.6, 0.6); },
    /** 휠과 두 손가락: 보는 쪽으로 몇 걸음 다가가거나 물러난다 */
    step(by: number): void { if (!talking) stride = clamp(stride + by * 2.6, -2.6, 2.6); },
    home(atOnce = false): void {
      const turn = Math.PI * 2; now.yaw -= turn * Math.round(now.yaw / turn);
      want.yaw = want.pitch = stride = 0; speed.set(0, 0); feet.set(START.x, START.z);
      if (atOnce) now.yaw = now.pitch = near = 0;
    },
    /** push: 걷는 쪽(x 오른쪽, y 앞). 발을 디딘 순간이면 true */
    update(dt: number, push: THREE.Vector2, camera: THREE.PerspectiveCamera): boolean {
      now.yaw = damp(now.yaw, want.yaw, 12, dt); now.pitch = damp(now.pitch, want.pitch, 12, dt);
      const a = Math.PI + now.yaw, fx = Math.sin(a), fz = Math.cos(a);
      next.copy(push).clampLength(0, 1).multiplyScalar(talking ? 0 : PACE);
      speed.lerp(next, 1 - Math.exp(-dt * 9));
      const glide = stride * (1 - Math.exp(-dt * 7)), ahead = speed.y * dt + glide, side = speed.x * dt;
      stride -= glide;
      const parts = Math.max(1, Math.ceil(Math.hypot(ahead, side) / 0.12)), before = next.copy(feet).clone();
      for (let i = 0; i < parts; i++) { // 얇은 것을 뚫고 지나가지 않게 짧게 나눈다
        next.set(feet.x + (fx * ahead - fz * side) / parts, feet.y + (fz * ahead + fx * side) / parts);
        if (settle(next)) feet.copy(next);
      }
      const far = before.distanceTo(feet);
      const pace = Math.min(1, far / Math.max(dt, 1e-3) / PACE);
      sway = damp(sway, pace, 8, dt);
      gone += far;
      const landed = gone > STRIDE;
      if (landed) gone %= STRIDE;
      // 이야기할 때의 자리로 다가간다. 멀리 있을수록 천천히
      const away = Math.hypot(feet.x - COUNTER.x, feet.y - COUNTER.z);
      near = damp(near, talking ? 1 : 0, 7 * Math.min(1, 3.4 / Math.max(away, 0.1)), dt);
      if (near < 1e-4) near = 0;
      const turn = Math.atan2(Math.sin(now.yaw), Math.cos(now.yaw)) * (1 - near);
      camera.position.set(feet.x, START.y - 0.011 * sway * (1 - Math.cos((gone / STRIDE) * Math.PI * 2)), feet.y).lerp(COUNTER, near);
      ball.set(1, LEVEL + now.pitch * (1 - near) + (low ? 0.11 * near : 0), Math.PI + turn);
      camera.lookAt(dir.setFromSpherical(ball).add(camera.position));
      camera.updateMatrixWorld();
      return landed && pace > 0.2;
    },
  };
}

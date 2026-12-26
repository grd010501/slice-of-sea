import * as THREE from 'three';
import { lightUniforms } from '../props/materials';
import { seaUniforms } from '../world/underwater';

const HOUR = 24; // 게임 속 한 시간은 현실의 24초. 7시에 깨어 2시에 잠들 때까지 약 7분 반
const DAWN = 5; // 새 하루가 시작되는 시각
const WAKE = 7; // '다음 날'을 누르면 맞이하는 시각
const BED = 2; // 이 시각까지 깨어 있으면 잠든다
const FIRST = [3, 1]; // 첫날은 4월 1일 (달은 0부터)

interface Sky { at: number; top: number; low: number; sun: number; power: number; sky: number; ground: number; fill: number; night: number; dusk: number }
/** 시각마다의 하늘빛. 사이는 부드럽게 이어진다. */
const DAY: Sky[] = [
  { at: 5, top: 0x1a2342, low: 0x39406a, sun: 0x9db8ff, power: 0.25, sky: 0x6f8ac8, ground: 0x4a4a70, fill: 0.7, night: 0.9, dusk: 0 },
  { at: 6.2, top: 0xb4bfdc, low: 0xf8cdb4, sun: 0xffb48a, power: 1.7, sky: 0xd8d8f4, ground: 0xe8b8a0, fill: 1.2, night: 0.12, dusk: 0.45 },
  { at: 8, top: 0xe2e7ea, low: 0xf4e8d8, sun: 0xffdcb0, power: 2.6, sky: 0xdcecff, ground: 0xe8cfa8, fill: 1.42, night: 0, dusk: 0 },
  { at: 12, top: 0xeae6df, low: 0xeae6df, sun: 0xffeccc, power: 2.9, sky: 0xdcecff, ground: 0xe8cfa8, fill: 1.48, night: 0, dusk: 0 },
  { at: 15.8, top: 0xeae4da, low: 0xf2e2ca, sun: 0xffe0b0, power: 2.7, sky: 0xdce8fa, ground: 0xe8c89c, fill: 1.42, night: 0, dusk: 0 },
  { at: 17.6, top: 0xdc8f8c, low: 0xffc583, sun: 0xff9a4e, power: 2.7, sky: 0xe8b4b8, ground: 0xe89a68, fill: 1.15, night: 0.04, dusk: 0.9 },
  { at: 18.7, top: 0x7d5c94, low: 0xf98f63, sun: 0xff8c5c, power: 1.8, sky: 0xb898c4, ground: 0xb87a68, fill: 0.95, night: 0.3, dusk: 1 },
  { at: 19.6, top: 0x343364, low: 0x9a5a7c, sun: 0xd86a70, power: 0.25, sky: 0x7078b8, ground: 0x54406a, fill: 0.75, night: 0.72, dusk: 0.5 },
  { at: 20.8, top: 0x171e3a, low: 0x232d50, sun: 0x9db8ff, power: 1.1, sky: 0x5f7fc4, ground: 0x2f3358, fill: 0.62, night: 1, dusk: 0 },
  { at: 28.2, top: 0x171e3a, low: 0x232d50, sun: 0x9db8ff, power: 1.0, sky: 0x5f7fc4, ground: 0x2f3358, fill: 0.62, night: 1, dusk: 0 },
  { at: 29, top: 0x1a2342, low: 0x39406a, sun: 0x9db8ff, power: 0.25, sky: 0x6f8ac8, ground: 0x4a4a70, fill: 0.7, night: 0.9, dusk: 0 },
];

/** 게임 시간. 아침 → 점심 → 노을 지는 저녁 → 밤이 저절로 이어진다. */
export function createDaylight(scene: THREE.Scene, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight, sunDirection: THREE.Vector3, shade: (night: number) => void, start = WAKE) {
  const { lerp, smoothstep, degToRad } = THREE.MathUtils;
  let now = start; // 첫날 0시부터 흐른 시간
  let skipping = 0; // 넘어갈 시각. 0이면 평소대로 흐른다
  let from = 0, t = 0, night = 0, dusk = 0;

  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const pen = canvas.getContext('2d')!;
  const air = new THREE.CanvasTexture(canvas);
  air.colorSpace = THREE.SRGBColorSpace;
  scene.background = air;
  const c = new THREE.Color(), d = new THREE.Color();
  let painted = '';

  const apply = () => {
    const h = ((now - DAWN) % 24) + DAWN;
    let i = 0;
    while (i < DAY.length - 2 && h > DAY[i + 1].at) i++;
    const a = DAY[i], b = DAY[i + 1], k = smoothstep(h, a.at, b.at);
    const blend = (x: number, y: number) => c.setHex(x).lerp(d.setHex(y), k);
    const top = blend(a.top, b.top).getStyle(), low = blend(a.low, b.low).getStyle();
    if (painted !== top + low) {
      painted = top + low;
      const g = pen.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0.05, top);
      g.addColorStop(0.9, low);
      pen.fillStyle = g;
      pen.fillRect(0, 0, 4, 256);
      air.needsUpdate = true;
    }
    sun.color.copy(blend(a.sun, b.sun));
    sun.intensity = lerp(a.power, b.power, k);
    sky.color.copy(blend(a.sky, b.sky));
    sky.groundColor.copy(blend(a.ground, b.ground));
    sky.intensity = lerp(a.fill, b.fill, k);
    night = lerp(a.night, b.night, k);
    dusk = lerp(a.dusk, b.dusk, k);

    // 해는 낮 동안 하늘을 가로지른다. 밤에는 달이 같은 자리를 지킨다 (가장 어두울 때 바뀐다)
    const day = h > DAWN && h < 19.6, path = day ? (h - DAWN) / 14.6 : 0.5;
    const height = degToRad(day ? 36 + 26 * Math.sin(Math.PI * path) : 58), side = degToRad(-61 + (path - 0.5) * 84);
    sunDirection.set(Math.sin(side) * Math.cos(height), Math.sin(height), Math.cos(side) * Math.cos(height));
    sun.position.copy(sunDirection).multiplyScalar(19.9);

    lightUniforms.uBounce.value = 1 - night;
    seaUniforms.uNight.value = night;
    seaUniforms.uDusk.value = dusk;
    shade(night);
  };
  apply();

  const day = () => Math.floor((now - DAWN) / 24) + 1;
  /** n일째의 날짜. '4월 1일' */
  const dateOf = (n: number) => { const d = new Date(2001, FIRST[0], FIRST[1] + n - 1); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
  return {
    get night() { return night; },
    get dusk() { return dusk; },
    get now() { return now; },
    set now(v: number) { now = v; apply(); },
    get day() { return day(); },
    /** 오늘 날짜. '4월 1일' */
    get date() { return dateOf(day()); },
    dateOf,
    /** 잠들 시각이 지났는지 */
    get late() { const h = now % 24; return h >= BED && h < DAWN; },
    get skipping() { return skipping > 0; },
    get label() {
      const h = now % 24;
      return h >= DAWN && h < 10.5 ? '아침' : h >= 10.5 && h < 16 ? '점심' : h >= 16 && h < 19.6 ? '저녁' : '밤';
    },
    /** 해가 지고 다시 뜨는 모습을 빠르게 보여 주며 다음 날 아침으로 간다 */
    nextDay(): void {
      if (skipping) return;
      from = now;
      t = 0;
      skipping = DAWN + 24 * day() + (WAKE - DAWN);
    },
    /** 과정을 보여 주지 않고 곧바로 다음 날 아침이 된다 (화면이 검을 때) */
    wake(): void {
      now = skipping || DAWN + 24 * day() + (WAKE - DAWN);
      skipping = 0;
      apply();
    },
    update(dt: number): void {
      if (skipping) {
        t = Math.min(1, t + dt / 4.5);
        now = lerp(from, skipping, t * t * (3 - 2 * t));
        if (t >= 1) skipping = 0;
      } else now += dt / HOUR;
      apply();
    },
  };
}

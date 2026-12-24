import { WATER_COLORS, type WaterColor } from '../config';

export type Level = 'low' | 'medium' | 'high';

/** 그래픽 단계. pixels 화면을 그리는 최대 화소 수(백만), ratio 픽셀 비율의 [최소, 최대], shadow 그림자 크기, field 파도와 빛무늬 크기, mirror 반사 크기, samples 물속 화면의 계단 제거, every 그림자를 몇 프레임마다 그리는지, range 바닷속 바위와 산호를 그리는 거리 */
export const QUALITY = {
  low: { ratio: [1, 1.25], pixels: 2.1, shadow: 2048, field: 512, mirror: 0.35, samples: 2, every: 2, range: 29 },
  medium: { ratio: [1, 2], pixels: 3.7, shadow: 4096, field: 1024, mirror: 0.5, samples: 4, every: 1, range: 34 },
  high: { ratio: [1.5, 3], pixels: 8.3, shadow: 4096, field: 1024, mirror: 0.6, samples: 4, every: 1, range: 40 },
} as const satisfies Record<Level, object>;
export type Quality = (typeof QUALITY)[Level];

/** 화면 크기에 맞는 픽셀 비율. 큰 모니터에서는 화소 수를 넘지 않게 조절한다 */
export function pixelRatio(q: Quality, w: number, h: number): number {
  const [least, most] = q.ratio, wanted = Math.min(most, Math.max(least, window.devicePixelRatio));
  return Math.max(1, Math.min(wanted, Math.sqrt((q.pixels * 1e6) / (w * h))));
}

export interface Settings {
  color: WaterColor;
  wave: number;
  volume: number;
  muted: boolean;
  quality: Level;
  fps: boolean;
}

const KEY = 'slice-of-sea-settings-2';
const unit = (v: unknown, or: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or);

export function loadSettings(): Settings {
  let d: Partial<Settings> = {};
  try { d = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* 처음 값으로 시작한다 */ }
  return {
    color: d.color && d.color in WATER_COLORS ? d.color : 'mint',
    wave: unit(d.wave, 0.45), volume: unit(d.volume, 0.8), muted: !!d.muted,
    quality: d.quality && d.quality in QUALITY ? d.quality : 'high', fps: !!d.fps,
  };
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장할 수 없어도 게임은 이어진다 */ }
}

import { WATER_COLORS, type WaterColor } from '../config';
import { stage } from '../core/stage';

export type Level = 'low' | 'medium' | 'high';

/** 그래픽 단계. ratio 픽셀 비율, shadow 그림자 크기, field 파도와 빛무늬 크기, mirror 반사 크기, samples 물속 화면의 계단 제거, every 그림자를 몇 프레임마다 그리는지 */
export const QUALITY = {
  low: { ratio: 1, shadow: 1024, field: 512, mirror: 0.3, samples: 0, every: 3 },
  medium: { ratio: 1.5, shadow: 2048, field: 1024, mirror: 0.4, samples: 2, every: 2 },
  high: { ratio: 2, shadow: 4096, field: 1024, mirror: 0.5, samples: 4, every: 1 },
} as const satisfies Record<Level, object>;
export type Quality = (typeof QUALITY)[Level];

export interface Settings {
  color: WaterColor;
  wave: number;
  volume: number;
  muted: boolean;
  quality: Level;
  auto: boolean; // 직접 고르기 전에는 느린 기기에서 스스로 낮춘다
  fps: boolean;
}

const KEY = 'slice-of-sea-settings';
const unit = (v: unknown, or: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or);

export function loadSettings(): Settings {
  let d: Partial<Settings> = {};
  try { d = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* 처음 값으로 시작한다 */ }
  const chosen = d.auto === false && !!d.quality && d.quality in QUALITY;
  return {
    color: d.color && d.color in WATER_COLORS ? d.color : 'mint',
    wave: unit(d.wave, 0.45), volume: unit(d.volume, 0.8), muted: !!d.muted,
    quality: chosen ? d.quality! : stage.touch ? 'medium' : 'high', auto: !chosen, fps: !!d.fps,
  };
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장할 수 없어도 게임은 이어진다 */ }
}

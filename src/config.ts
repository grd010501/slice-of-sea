/** 월드 치수. 모든 모듈이 이 값을 기준으로 한다. */
export const BLOCK = {
  size: 12, // 정사각형 한 변
  waterLevel: 0,
  bottom: -3.3, // 블록 바닥
  floor: -4.3, // 배경 그림자가 맺히는 높이
} as const;

/** 지형, 벽, 수면이 같은 간격으로 나뉘어야 이음매가 벌어지지 않는다. */
export const SEGMENTS = 240;

export const BACKDROP = 0xeae6df;

/** 물 색 3종. absorb: 단위 거리당 흡수, deep: 깊어질수록 수렴하는 색 (선형 RGB) */
export const WATER_COLORS = {
  mint: { absorb: [0.88, 0.16, 0.2], deep: [0.0, 0.56, 0.66] },
  azure: { absorb: [1.05, 0.44, 0.28], deep: [0.0, 0.16, 0.86] },
  olive: { absorb: [0.42, 0.14, 0.66], deep: [0.3, 0.55, 0.03] },
} as const;
export type WaterColor = keyof typeof WATER_COLORS;

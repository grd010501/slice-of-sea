/** 월드 치수. 모든 모듈이 이 값을 기준으로 한다. */
export const BLOCK = {
  size: 12, // 정사각형 한 변
  waterLevel: 0,
  bottom: -3.3, // 블록 바닥
  floor: -4.3, // 배경 그림자가 맺히는 높이
} as const;

export const BACKDROP = 0xeae6df;

/** 파도 무늬 한 장이 덮는 넓이. 행성의 꼭대기를 가운데에 두고, 그 바깥에서는 이어 붙여 되풀이한다. */
export const FIELD = 12;

/** 물 색은 민트 하나다(사용자 요구). absorb: 단위 거리당 흡수, deep: 깊어질수록 수렴하는 색 (선형 RGB) */
export const WATER = { absorb: [0.88, 0.16, 0.2], deep: [0.0, 0.56, 0.66] } as const;

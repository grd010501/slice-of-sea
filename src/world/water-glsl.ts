/** 물 표면 셰이더가 쓰는 GLSL */

/**
 * 파도 텍스처를 매끄럽게 읽는다.
 * 가까이서는 3차 보간으로 텍셀 경계를 없애고, 멀리서는 밉맵으로 자잘한 떨림을 없앤다.
 */
export const SAMPLE_FIELD = /* glsl */ `
  vec4 cubic(sampler2D map, vec2 uv) {
    vec2 size = vec2(textureSize(map, 0));
    vec2 p = uv * size - 0.5, f = fract(p);
    p -= f;
    vec2 f2 = f * f, f3 = f2 * f;
    vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
    vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
    vec2 w3 = f3 / 6.0;
    vec2 w2 = 1.0 - w0 - w1 - w3;
    vec2 g0 = w0 + w1, g1 = w2 + w3;
    vec2 a = (p - 0.5 + w1 / g0) / size, b = (p + 1.5 + w3 / g1) / size;
    return g0.y * (g0.x * textureLod(map, a, 0.0) + g1.x * textureLod(map, vec2(b.x, a.y), 0.0))
         + g1.y * (g0.x * textureLod(map, vec2(a.x, b.y), 0.0) + g1.x * textureLod(map, b, 0.0));
  }
  vec4 smoothSample(sampler2D map, vec2 uv) {
    vec2 size = vec2(textureSize(map, 0));
    vec2 dx = dFdx(uv) * size, dy = dFdy(uv) * size;
    float lod = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8));
    return mix(cubic(map, uv), texture2D(map, uv), smoothstep(0.0, 1.0, lod));
  }
`;

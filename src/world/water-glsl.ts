/** 물 표면과 물속 재질이 함께 쓰는 GLSL */

/** 뾰족한 마루와 넓은 골을 가진 파도 합. 반환: (높이 0 중심, x기울기, z기울기) */
export const WAVES = /* glsl */ `
  vec3 waves(vec2 p, float t, int count) {
    float w = 1.0, f = 1.35, speed = 1.1, sum = 0.0, h = 0.0, a = 0.6;
    vec2 grad = vec2(0.0);
    for (int i = 0; i < count; i++) {
      vec2 d = vec2(sin(a), cos(a));
      float x = dot(d, p) * f + t * speed;
      float v = exp(sin(x) - 1.0);
      float dv = v * cos(x);
      h += (v - 0.466) * w;
      grad += d * dv * w * f;
      p -= d * dv * w * 0.13; // 파도끼리 끌어당겨 규칙성을 깬다
      sum += w;
      w *= 0.8; f *= 1.2; speed *= 1.08; a += 2.4;
    }
    return vec3(h, grad) / sum;
  }
`;

/** 가는 그물 모양의 빛무늬 */
export const CAUSTICS = /* glsl */ `
  float causticLayer(vec2 uv, float t) {
    vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
    vec2 q = p;
    float c = 1.0;
    for (int n = 0; n < 4; n++) {
      float s = t * (1.0 - 3.5 / float(n + 1));
      q = p + vec2(cos(s - q.x) + sin(s + q.y), sin(s - q.y) + cos(s + q.x));
      c += 1.0 / length(vec2(p.x / (sin(q.x + s) / 0.005), p.y / (cos(q.y + s) / 0.005)));
    }
    c = 1.17 - pow(c / 4.0, 1.4);
    return pow(abs(c), 8.0);
  }
  float caustics(vec2 p, float t) {
    float a = causticLayer(p * 0.27, t * 0.55);
    float b = causticLayer(mat2(0.8, -0.6, 0.6, 0.8) * p * 0.21 + 0.37, t * 0.42 + 9.0);
    return min(a, 1.4) * 0.6 + min(b, 1.4) * 0.6;
  }
`;

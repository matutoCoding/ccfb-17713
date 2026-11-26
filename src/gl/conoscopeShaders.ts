import { SPECTRAL_GLSL } from './shaders';

export const CONOSCOPE_VERTEX_SHADER = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const CONOSCOPE_FS = /* glsl */ `#version 300 es
precision highp float;
${SPECTRAL_GLSL}

uniform vec2 uResolution;
uniform int uOpticKind;       // 0 均质，1 一轴，2 二轴
uniform float uTwoVDeg;
uniform float uBirefringence;
uniform float uThicknessMm;
uniform float uStageDeg;
uniform float uRMax;
uniform sampler2D uLUT;
uniform int uUseLut;
uniform float uTime;

out vec4 outColor;

vec3 interferenceColor(float r) {
  r = abs(r);
  if (uUseLut == 1) {
    return texture(uLUT, vec2(clamp(r / uRMax, 0.0, 1.0), 0.5)).rgb;
  }
  return spectralInterference(r);
}

vec2 rotate2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float isogyreFromBisector(vec2 bisector) {
  float m = abs(2.0 * bisector.x * bisector.y);
  float width = 0.030 + fwidth(m) * 1.4;
  return 1.0 - smoothstep(width, width * 2.4, m);
}

void main() {
  vec2 res = uResolution;
  float radiusPx = 0.47 * min(res.x, res.y);
  vec2 qScreen = (gl_FragCoord.xy - 0.5 * res) / radiusPx;
  float radial = length(qScreen);
  float field = 1.0 - smoothstep(0.985, 1.015, radial);
  if (field <= 0.01) {
    outColor = vec4(0.003, 0.004, 0.006, 1.0);
    return;
  }

  float stage = radians(uStageDeg);
  vec2 q = rotate2(qScreen, -stage);

  float isogyre = 0.0;
  float rho = radial;
  float melatopeGlow = 0.0;

  if (uOpticKind == 1) {
    // 一轴晶：光轴出露点位于中心；径向/切向振动方向形成黑十字。
    vec2 radialDir = length(q) > 0.0001 ? normalize(q) : vec2(1.0, 0.0);
    vec2 bisectorScreen = rotate2(radialDir, stage);
    isogyre = isogyreFromBisector(bisectorScreen);
    rho = length(q);
    melatopeGlow = exp(-rho * rho * 180.0);
  } else if (uOpticKind == 2) {
    // 二轴晶：两个光轴出露点（黑核/咪喇托普）间距受 2V 控制。
    float axisSeparation = clamp(0.16 + 0.82 * sin(radians(clamp(uTwoVDeg, 8.0, 88.0) * 0.5)), 0.12, 0.96);
    vec2 o1 = vec2(-axisSeparation, 0.0);
    vec2 o2 = vec2( axisSeparation, 0.0);
    float r1 = max(length(q - o1), 0.001);
    float r2 = max(length(q - o2), 0.001);

    vec2 v1 = normalize(q - o1);
    vec2 v2 = normalize(q - o2);
    vec2 bisector = v1 + v2;
    if (length(bisector) < 0.001) {
      // 位于两光轴中点时改用差向量，保证双曲线黑臂连续。
      bisector = v1 - v2;
    }
    bisector = normalize(bisector);
    vec2 bisectorScreen = rotate2(bisector, stage);
    isogyre = isogyreFromBisector(bisectorScreen);

    // Cassini/双距坐标：等色线绕两个光轴成八字形并在外围合并。
    rho = sqrt(r1 * r2);
    melatopeGlow = exp(-r1 * r1 * 120.0) + exp(-r2 * r2 * 120.0);
  }

  float sinTheta = clamp(rho * 0.72, 0.0, 0.72);
  float cosTheta = sqrt(max(0.05, 1.0 - sinTheta * sinTheta));
  float pathGain = sinTheta * sinTheta / cosTheta;
  float baseR = uThicknessMm * 1000000.0 * max(uBirefringence, 0.0);
  float retardation = baseR * pathGain * (uOpticKind == 2 ? 1.15 : 1.0);

  vec3 color = interferenceColor(retardation);
  color *= 0.95 + 0.05 * sin(38.0 * rho - uTime * 0.0002);

  // 黑臂和光轴出露点。
  color *= 1.0 - clamp(isogyre * 0.96, 0.0, 1.0);
  color = mix(color, vec3(0.0), clamp(melatopeGlow * 0.75, 0.0, 0.9));

  // 视域边缘、十字丝和轻微玻璃质感。
  float reticleX = 1.0 - smoothstep(0.0025, 0.0065, abs(qScreen.x));
  float reticleY = 1.0 - smoothstep(0.0025, 0.0065, abs(qScreen.y));
  float reticle = max(reticleX, reticleY) * 0.22;
  color = mix(color, vec3(0.05, 0.055, 0.06), reticle);
  color *= 1.0 - 0.35 * smoothstep(0.72, 1.0, radial);

  color *= 1.16;
  color = encodeSrgb(acesToneMap(color));
  outColor = vec4(color, 1.0);
}
`;

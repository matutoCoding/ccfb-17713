export const SPECTRAL_GLSL = /* glsl */ `
const float PI = 3.14159265358979323846;
const float CMF_SUM_X = 10.683642;
const float CMF_SUM_Y = 10.685779;
const float CMF_SUM_Z = 10.676900;
const vec3 D65_WHITE_XYZ = vec3(0.95047, 1.00000, 1.08883);

const float CMF_X[41] = float[41](
  0.001368, 0.004243, 0.014310, 0.043510, 0.134380,
  0.283900, 0.348280, 0.336200, 0.290800, 0.195360,
  0.095640, 0.032010, 0.004900, 0.009300, 0.063270,
  0.165500, 0.290400, 0.433450, 0.594500, 0.762100,
  0.916300, 1.026300, 1.062200, 1.002600, 0.854450,
  0.642400, 0.447900, 0.283500, 0.164900, 0.087400,
  0.046770, 0.022700, 0.011359, 0.005790, 0.002899,
  0.001440, 0.000690, 0.000332, 0.000166, 0.000083,
  0.000042
);

const float CMF_Y[41] = float[41](
  0.000039, 0.000120, 0.000396, 0.001210, 0.004000,
  0.011600, 0.023000, 0.038000, 0.060000, 0.090980,
  0.139020, 0.208020, 0.323000, 0.503000, 0.710000,
  0.862000, 0.954000, 0.994950, 0.995000, 0.952000,
  0.870000, 0.757000, 0.631000, 0.503000, 0.381000,
  0.265000, 0.175000, 0.107000, 0.061000, 0.032000,
  0.017000, 0.008210, 0.004102, 0.002091, 0.001047,
  0.000520, 0.000249, 0.000120, 0.000060, 0.000030,
  0.000015
);

const float CMF_Z[41] = float[41](
  0.006450, 0.020050, 0.067850, 0.207400, 0.645600,
  1.385600, 1.747060, 1.772110, 1.669200, 1.287640,
  0.812950, 0.465180, 0.272000, 0.158200, 0.078250,
  0.042160, 0.020300, 0.008750, 0.003900, 0.002100,
  0.001650, 0.001100, 0.000800, 0.000340, 0.000190,
  0.000050, 0.000020, 0.000000, 0.000000, 0.000000,
  0.000000, 0.000000, 0.000000, 0.000000, 0.000000,
  0.000000, 0.000000, 0.000000, 0.000000, 0.000000,
  0.000000
);

vec3 xyzToLinearSrgb(vec3 xyz) {
  vec3 rgb;
  rgb.r =  3.2406 * xyz.x - 1.5372 * xyz.y - 0.4986 * xyz.z;
  rgb.g = -0.9689 * xyz.x + 1.8758 * xyz.y + 0.0415 * xyz.z;
  rgb.b =  0.0557 * xyz.x - 0.2040 * xyz.y + 1.0570 * xyz.z;
  return rgb;
}

float crossedPolarWavelengthIntensity(float wavelengthNm, float retardationNm) {
  float phase = PI * abs(retardationNm) / max(wavelengthNm, 1.0);
  float s = sin(phase);
  return s * s;
}

// 380~780 nm、10 nm 步长的 CIE 1931 光谱积分。
// 返回未做显示 gamma 的线性 sRGB，允许 HDR 值大于 1。
vec3 spectralInterference(float retardationNm) {
  vec3 xyz = vec3(0.0);
  for (int i = 0; i < 41; i++) {
    float wavelengthNm = 380.0 + 10.0 * float(i);
    float intensity = crossedPolarWavelengthIntensity(wavelengthNm, retardationNm);
    xyz += vec3(CMF_X[i], CMF_Y[i], CMF_Z[i]) * intensity;
  }
  xyz.x = xyz.x / CMF_SUM_X * D65_WHITE_XYZ.x;
  xyz.y = xyz.y / CMF_SUM_Y * D65_WHITE_XYZ.y;
  xyz.z = xyz.z / CMF_SUM_Z * D65_WHITE_XYZ.z;
  return max(xyzToLinearSrgb(xyz), vec3(0.0));
}

vec3 encodeSrgb(vec3 linear) {
  vec3 c = clamp(linear, 0.0, 1.0);
  vec3 higher = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  vec3 lower = 12.92 * c;
  return vec3(
    c.r <= 0.0031308 ? lower.r : higher.r,
    c.g <= 0.0031308 ? lower.g : higher.g,
    c.b <= 0.0031308 ? lower.b : higher.b
  );
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 rotatePoint(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float lineSet(vec2 local, float normalAngleDeg, float spacingMm) {
  float a = radians(normalAngleDeg);
  vec2 n = vec2(cos(a), sin(a));
  float g = dot(local, n) / max(spacingMm, 0.012);
  float f = fract(g);
  float distanceMm = min(f, 1.0 - f) * max(spacingMm, 0.012);
  float aa = max(fwidth(distanceMm) * 1.25, 0.0015);
  float lineWidthMm = 0.0038;
  return 1.0 - smoothstep(lineWidthMm, lineWidthMm + aa, distanceMm);
}

float cleavageMask(vec2 local, float pattern, float spacing) {
  float m = 0.0;
  if (pattern > 0.5 && pattern < 1.5) {
    m = lineSet(local, 90.0, spacing);
  } else if (pattern > 1.5 && pattern < 2.5) {
    // 角闪石式 56°/124°：用两组相近斜交纹近似。
    m = max(lineSet(local, 28.0, spacing * 1.25), lineSet(local, -28.0, spacing * 1.25));
  } else if (pattern > 2.5 && pattern < 3.5) {
    // 辉石式近 87°/93° 解理。
    m = max(lineSet(local, 43.5, spacing * 1.15), lineSet(local, -43.5, spacing * 1.15));
  } else if (pattern > 3.5) {
    // 方解石三组菱面体解理。
    m = max(
      lineSet(local, 90.0, spacing * 1.35),
      max(lineSet(local, 30.0, spacing * 1.35), lineSet(local, -30.0, spacing * 1.35))
    );
  }
  return clamp(m, 0.0, 1.0);
}

float fieldMask(vec2 fragCoord, vec2 resolution) {
  float radius = 0.492 * min(resolution.x, resolution.y);
  vec2 q = (fragCoord - 0.5 * resolution) / max(radius, 1.0);
  float d = length(q);
  return 1.0 - smoothstep(0.995, 1.012, d);
}
`;

export const LUT_VERTEX_SHADER = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const LUT_FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;
${SPECTRAL_GLSL}
uniform float uRMax;
in vec2 vUv;
out vec4 outColor;
void main() {
  float retardation = vUv.x * uRMax;
  outColor = vec4(spectralInterference(retardation), 1.0);
}
`;

export const SECTION_VERTEX_SHADER = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPos;
layout(location = 1) in float aGrainId;
layout(location = 2) in vec2 aCenter;
layout(location = 3) in vec4 aOrientation;
layout(location = 4) in vec4 aOptics;
layout(location = 5) in float aTwoV;
layout(location = 6) in vec3 aAbsA;
layout(location = 7) in vec3 aAbsB;
layout(location = 8) in vec3 aTwin;
layout(location = 9) in vec2 aCleavage;
layout(location = 10) in vec4 aMaterial;

uniform vec2 uResolution;
uniform vec2 uSectionCenter;
uniform float uPixelsPerMM;
uniform float uStageDeg;

flat out float vGrainId;
out vec2 vWorld;
out vec2 vCenter;
out vec4 vOrientation;
out vec4 vOptics;
out float vTwoV;
out vec3 vAbsA;
out vec3 vAbsB;
out vec3 vTwin;
out vec2 vCleavage;
out vec4 vMaterial;

vec2 rotatePoint(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

void main() {
  vGrainId = aGrainId;
  vWorld = aPos;
  vCenter = aCenter;
  vOrientation = aOrientation;
  vOptics = aOptics;
  vTwoV = aTwoV;
  vAbsA = aAbsA;
  vAbsB = aAbsB;
  vTwin = aTwin;
  vCleavage = aCleavage;
  vMaterial = aMaterial;

  float stage = radians(uStageDeg);
  vec2 rotated = uSectionCenter + rotatePoint(aPos - uSectionCenter, stage);
  vec2 ndc = (rotated - uSectionCenter) * (2.0 * uPixelsPerMM) / uResolution;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
}
`;

export function sectionFragmentShader(useLut: boolean): string {
  return /* glsl */ `#version 300 es
precision highp float;
${useLut ? '#define USE_LUT 1' : ''}
${SPECTRAL_GLSL}

uniform int uMode;
uniform vec2 uResolution;
uniform float uStageDeg;
uniform float uThicknessMm;
uniform int uAccessory;
uniform float uWedgeRNm;
uniform float uAccessoryAngleDeg;
uniform float uRMax;
uniform int uHighlightId;
uniform float uTime;
uniform float uExposure;
uniform sampler2D uLUT;

flat in float vGrainId;
in vec2 vWorld;
in vec2 vCenter;
in vec4 vOrientation;
in vec4 vOptics;
in float vTwoV;
in vec3 vAbsA;
in vec3 vAbsB;
in vec3 vTwin;
in vec2 vCleavage;
in vec4 vMaterial;

out vec4 outColor;

vec3 interferenceColor(float retardationNm) {
  float r = abs(retardationNm);
#ifdef USE_LUT
  return texture(uLUT, vec2(clamp(r / uRMax, 0.0, 1.0), 0.5)).rgb;
#else
  return spectralInterference(r);
#endif
}

float effectiveBirefringence(float thetaRad) {
  float biref = vOptics.x;
  float nBase = max(vOptics.y, 1.0001);
  float kind = vOptics.z;
  float signValue = vOptics.w >= 0.0 ? 1.0 : -1.0;
  float st = sin(thetaRad);

  if (kind > 0.5 && kind < 1.5) {
    float nE = nBase + signValue * biref;
    float ct = cos(thetaRad);
    float invNeff2 = ct * ct / (nBase * nBase) + st * st / (nE * nE);
    float nEff = inversesqrt(max(invNeff2, 1e-8));
    return abs(nEff - nBase);
  }
  if (kind > 1.5) {
    // 二轴晶切面的近似方向因子；诊断颗粒令 theta≈90°，取主双折射率。
    return biref * (0.18 + 0.82 * st * st);
  }
  return 0.0;
}

void main() {
  float field = fieldMask(gl_FragCoord.xy, uResolution);
  if (field <= 0.01) {
    outColor = vec4(0.004, 0.005, 0.007, 1.0);
    return;
  }

  float phi = vOrientation.x;
  float axisTheta = vOrientation.y;
  float extinctionOffset = vOrientation.w;

  vec2 local = rotatePoint(vWorld - vCenter, -radians(phi));

  float twinParity = 0.0;
  float twinMode = vTwin.x;
  if (twinMode > 0.5 && twinMode < 1.5) {
    float spacing = max(vTwin.y, 0.018);
    float band = floor(local.x / spacing + 0.5);
    twinParity = mod(band, 2.0) * 2.0 - 1.0;
  } else if (twinMode > 1.5) {
    twinParity = local.x >= 0.0 ? 1.0 : -1.0;
  }
  float twinAngle = radians(vTwin.z);
  float vibrationAngle = radians(phi + uStageDeg + extinctionOffset) + twinParity * twinAngle;

  float noiseA = valueNoise(vWorld * 22.0 + vMaterial.z * 0.137);
  float noiseB = valueNoise(vWorld * 95.0 + vMaterial.z);
  float mottle = 0.91 + 0.12 * noiseA + 0.035 * noiseB;
  float cleavage = cleavageMask(local, vCleavage.x, vCleavage.y);

  float polarizerWeight = clamp(cos(vibrationAngle) * cos(vibrationAngle), 0.0, 1.0);
  vec3 body = mix(vAbsB, vAbsA, polarizerWeight) * mottle;
  body *= 1.0 - 0.34 * cleavage;
  body *= mix(0.10, 1.0, vMaterial.x);

  vec3 color;
  if (uMode == 0) {
    color = body * vec3(1.03, 1.0, 0.965);
  } else {
    float kind = vOptics.z;
    float theta = radians(axisTheta);
    float deltaN = effectiveBirefringence(theta);
    float retardation = uThicknessMm * 1000000.0 * deltaN; // mm -> nm
    float extinctionTerm = sin(2.0 * vibrationAngle);
    float brightness = extinctionTerm * extinctionTerm;

    float accessoryR = 0.0;
    if (uAccessory == 1) accessoryR = 550.0;       // 石膏试板，一级红灵敏色
    if (uAccessory == 2) accessoryR = uWedgeRNm;   // 石英楔可调光程差

    float relation = 0.0;
    if (accessoryR > 0.1) {
      // vMaterial.w=1 表示 vibrationAngle 方向为慢光；否则垂直方向为慢光。
      float slowAngle = vibrationAngle + (vMaterial.w > 0.5 ? 0.0 : PI * 0.5);
      float accessoryAngle = radians(uAccessoryAngleDeg);
      relation = cos(2.0 * (slowAngle - accessoryAngle));
      retardation += relation * accessoryR;
    }

    vec3 interference = interferenceColor(retardation);
    vec3 averageBody = mix(vAbsA, vAbsB, 0.5);
    float absorptionMask = clamp((1.0 - dot(averageBody, vec3(0.333))) * 1.7, 0.0, 0.82);
    interference *= mix(vec3(1.0), clamp(averageBody * 1.65, 0.0, 1.0), absorptionMask);
    interference *= mix(0.12, 1.0, vMaterial.x);
    interference *= 1.0 - 0.28 * cleavage;

    if (kind < 0.5 || vMaterial.x < 0.22) {
      color = body * 0.16; // 均质体/不透明矿物正交偏光下近全黑
    } else {
      color = interference * brightness;
    }
  }

  // 目标颗粒脉冲高亮。
  if (uHighlightId >= 0 && abs(vGrainId - float(uHighlightId)) < 0.5) {
    float pulse = 0.5 + 0.5 * sin(uTime * 0.006);
    vec3 highlight = vec3(1.0, 0.76, 0.22);
    color = mix(color, highlight, 0.18 + 0.22 * pulse);
  }

  float edgeVignette = 1.0 - 0.18 * smoothstep(0.72, 1.0, length((gl_FragCoord.xy - 0.5 * uResolution) / (0.492 * min(uResolution.x, uResolution.y))));
  color *= edgeVignette;
  color *= uExposure;
  color = encodeSrgb(acesToneMap(color));
  outColor = vec4(color, 1.0);
}
`;
}

export const LINE_VERTEX_SHADER = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
uniform vec2 uResolution;
uniform vec2 uSectionCenter;
uniform float uPixelsPerMM;
uniform float uStageDeg;

vec2 rotatePoint(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

void main() {
  float stage = radians(uStageDeg);
  vec2 rotated = uSectionCenter + rotatePoint(aPos - uSectionCenter, stage);
  vec2 ndc = (rotated - uSectionCenter) * (2.0 * uPixelsPerMM) / uResolution;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
}
`;

export const LINE_FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;
${SPECTRAL_GLSL}
uniform vec4 uColor;
uniform vec2 uResolution;
out vec4 outColor;
void main() {
  if (fieldMask(gl_FragCoord.xy, uResolution) <= 0.02) discard;
  outColor = uColor;
}
`;

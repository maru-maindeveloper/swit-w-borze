#version 300 es
precision highp float;
in vec2 vNdc;
out vec4 fragColor;

uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec2 uTanFovAspect;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uCloudCover;
uniform float uFogDensity;

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float cloudFbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.07 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 ray = normalize(
    uCamForward +
    vNdc.x * uTanFovAspect.x * uCamRight +
    vNdc.y * uTanFovAspect.y * uCamUp
  );

  float up = clamp(ray.y, -0.2, 1.0);
  float sunDot = max(dot(ray, uSunDir), 0.0);
  float sunElev = clamp(uSunDir.y, 0.02, 1.0);

  vec3 zenithCol = mix(vec3(0.09, 0.20, 0.46), vec3(0.16, 0.36, 0.72), clamp(sunElev * 2.4, 0.0, 1.0));
  vec3 horizonCol = mix(vec3(0.82, 0.62, 0.48), vec3(0.74, 0.74, 0.68), clamp(sunElev * 2.0, 0.0, 1.0));
  vec3 warmGlow = vec3(1.20, 0.72, 0.34);

  float hFactor = pow(1.0 - max(up, 0.0), 3.3);
  vec3 sky = mix(zenithCol, horizonCol, hFactor);
  sky += warmGlow * pow(sunDot, 5.0) * (0.45 + 0.55 * hFactor);
  sky += vec3(1.65, 1.15, 0.62) * pow(sunDot, 46.0) * 0.85;

  float sunDisc = smoothstep(0.99935, 0.99975, dot(ray, uSunDir));
  sky += vec3(5.8, 4.3, 2.4) * sunDisc;

  // Pierzaste i kłębiaste poranne chmury podświetlone od spodu słońcem
  if (ray.y > 0.01 && uCloudCover > 0.01) {
    vec2 windShift = vec2(uTime * 0.008, uTime * 0.0035);
    vec2 cuv = (ray.xz / (ray.y + 0.16)) * 0.42 + windShift;
    float baseN = cloudFbm(cuv);
    float wispN = cloudFbm(cuv * 2.4 - windShift * 1.4);
    float densityRaw = baseN * 0.72 + wispN * 0.28;

    float thresh = mix(0.76, 0.32, clamp(uCloudCover, 0.0, 1.0));
    float cloudAlpha = smoothstep(thresh, thresh + 0.26, densityRaw);
    // Zanik chmur przy samym horyzoncie w porannym zamgleniu
    cloudAlpha *= smoothstep(0.01, 0.16, ray.y);

    float lightSample = cloudFbm(cuv + uSunDir.xz * 0.09);
    float selfShade = clamp((densityRaw - lightSample) * 2.8 + 0.55, 0.0, 1.0);

    vec3 cloudShadowCol = mix(vec3(0.36, 0.43, 0.54), vec3(0.55, 0.58, 0.65), sunElev);
    vec3 cloudLitCol = mix(vec3(1.35, 0.86, 0.50), vec3(1.18, 1.12, 1.02), clamp(sunElev * 2.2, 0.0, 1.0));
    vec3 cloudCol = mix(cloudShadowCol, cloudLitCol, selfShade);
    // Srebrzysto-złote obrzeże chmur blisko słońca
    cloudCol += vec3(1.15, 0.78, 0.40) * pow(sunDot, 8.0) * (1.0 - cloudAlpha * 0.45);

    sky = mix(sky, cloudCol, cloudAlpha * 0.88);
  }

  vec3 fogCool = vec3(0.46, 0.54, 0.60);
  vec3 fogGold = vec3(1.05, 0.78, 0.48);
  vec3 mistBase = mix(fogCool, fogGold, 0.22 + 0.68 * pow(sunDot, 5.0));
  float horizonMist = clamp(uFogDensity * 0.32, 0.0, 0.75) * pow(1.0 - abs(ray.y), 8.0);
  sky = mix(sky, mistBase, horizonMist);

  if (ray.y < 0.0) {
    sky = mix(sky, mistBase, clamp(-ray.y * 5.5, 0.0, 1.0));
  }

  vec3 mapped = pow(acesFilm(sky), vec3(1.0 / 2.2));
  fragColor = vec4(mapped, 1.0);
}

#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vBiome;
out vec4 fragColor;

uniform sampler2D uFloorTex;
uniform sampler2D uCanopyTex;
uniform float uWorldSize;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uFogDensity;

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.0001);

  vec4 detailNear = texture(uFloorTex, vWorldPos.xz * 0.44);
  vec4 detailMid = texture(uFloorTex, vWorldPos.xz * 0.095 + vec2(0.37, 0.71));
  vec4 detailPatch = texture(uFloorTex, vWorldPos.xz * 0.021 + vec2(0.19, 0.53));

  vec2 worldUv = vWorldPos.xz / uWorldSize;
  vec4 canopyHere = texture(uCanopyTex, worldUv);
  float overheadCrown = canopyHere.r;
  float rootZone = canopyHere.g;
  float birchLitterZone = canopyHere.b;

  float mossPat = mix(detailNear.r, detailMid.r, 0.35);
  float needlePat = detailNear.g;
  float sandPat = detailNear.b;

  vec3 N = normalize(vNormal);
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);
  float moisture = vBiome.x;
  float clearing = vBiome.y;

  float sandWeight = smoothstep(0.14, 0.33, slope + (detailMid.b - 0.5) * 0.12);
  float mossWeight = clamp(moisture * 1.12 + (mossPat - 0.44) * 0.58 - sandWeight * 1.35 - rootZone * 0.55, 0.0, 1.0);
  float dryness = clamp(1.0 - moisture * 1.45, 0.0, 1.0);
  float lichenWeight = dryness * (1.0 - birchLitterZone) * smoothstep(0.58, 0.80, detailPatch.r * 0.65 + detailMid.r * 0.35) * (1.0 - sandWeight);
  float heatherPatch = smoothstep(0.46, 0.72, detailPatch.g * 0.65 + detailMid.r * 0.35);
  float heatherWeight = smoothstep(0.24, 0.62, clearing) * clamp(1.1 - moisture * 1.1, 0.0, 1.0) * heatherPatch * (1.0 - overheadCrown * 0.8) * (1.0 - sandWeight);
  float peatWeight = smoothstep(0.66, 0.88, moisture) * smoothstep(0.38, 0.68, 1.0 - detailMid.g) * (1.0 - sandWeight);

  vec3 colPineLitter = mix(vec3(0.082, 0.050, 0.026), vec3(0.155, 0.096, 0.048), needlePat);
  vec3 colBirchLitter = mix(vec3(0.11, 0.075, 0.035), vec3(0.24, 0.165, 0.065), detailNear.b);
  vec3 baseLitter = mix(colPineLitter, colBirchLitter, birchLitterZone * 0.75);
  baseLitter = mix(baseLitter, vec3(0.062, 0.038, 0.022), rootZone * 0.55);

  vec3 colMoss = mix(vec3(0.035, 0.092, 0.024), vec3(0.112, 0.215, 0.050), mossPat);
  colMoss = mix(colMoss, vec3(0.140, 0.238, 0.062), clearing * 0.45);
  vec3 colLichen = mix(vec3(0.24, 0.26, 0.22), vec3(0.38, 0.40, 0.35), detailNear.r);
  vec3 colHeatherStem = vec3(0.055, 0.095, 0.035);
  vec3 colHeatherBloom = mix(vec3(0.24, 0.085, 0.21), vec3(0.38, 0.145, 0.30), detailNear.r);
  vec3 colHeather = mix(colHeatherStem, colHeatherBloom, smoothstep(0.35, 0.72, detailNear.a));
  vec3 colPeat = mix(vec3(0.022, 0.018, 0.015), vec3(0.048, 0.038, 0.030), detailNear.b);
  vec3 colSandyClay = mix(vec3(0.24, 0.17, 0.10), vec3(0.39, 0.29, 0.18), sandPat);

  vec3 albedo = mix(baseLitter, colMoss, mossWeight);
  albedo = mix(albedo, colLichen, lichenWeight * 0.82);
  albedo = mix(albedo, colHeather, heatherWeight * 0.88);
  albedo = mix(albedo, colPeat, peatWeight * 0.85);
  albedo = mix(albedo, colSandyClay, sandWeight);

  float bumpFade = exp(-dist * 0.042);
  float eps = 0.03;
  float hC = detailNear.a + heatherWeight * detailNear.r * 0.35 + rootZone * needlePat * 0.45;
  float hX = texture(uFloorTex, (vWorldPos.xz + vec2(eps, 0.0)) * 0.44).a;
  float hZ = texture(uFloorTex, (vWorldPos.xz + vec2(0.0, eps)) * 0.44).a;
  vec3 bump = vec3((hC - hX) * 1.9, 0.0, (hC - hZ) * 1.9) * bumpFade;
  N = normalize(N + bump);

  vec2 sunProj = uSunDir.xz / max(uSunDir.y, 0.11);
  float crownHitLow = texture(uCanopyTex, (vWorldPos.xz + sunProj * 9.5) / uWorldSize).r;
  float crownHitHigh = texture(uCanopyTex, (vWorldPos.xz + sunProj * 14.5) / uWorldSize).r;
  float trunkHit = texture(uCanopyTex, (vWorldPos.xz + sunProj * 2.0) / uWorldSize).g;
  float dappleNoise = detailMid.g * 0.35 + 0.65;
  float canopyShadow = 1.0 - clamp((crownHitLow * 0.52 + crownHitHigh * 0.58) * dappleNoise + trunkHit * 0.75, 0.0, 0.86);

  float NdotL = max(dot(N, uSunDir), 0.0);
  float horizonShadow = smoothstep(-0.04, 0.16, dot(normalize(vNormal), uSunDir)) * canopyShadow;
  vec3 sunRadiance = vec3(2.65, 1.78, 0.94) * horizonShadow;
  vec3 skyAmbient = mix(vec3(0.052, 0.064, 0.054), vec3(0.115, 0.168, 0.25), N.y * 0.5 + 0.5);
  float ao = mix(0.68, 1.0, detailNear.a) * (1.0 - overheadCrown * 0.32 - rootZone * 0.24);

  vec3 color = albedo * (sunRadiance * NdotL + skyAmbient * ao);

  vec3 H = normalize(uSunDir + V);
  float wetSurface = max(mossWeight, peatWeight * 1.3);
  float wetSpec = pow(max(dot(N, H), 0.0), 46.0) * (0.16 + 0.52 * wetSurface) * horizonShadow;
  vec2 dewCell = floor(vWorldPos.xz * 26.0);
  float dewSparkle = step(0.964, hash21(dewCell)) * pow(max(dot(N, H), 0.0), 140.0) * (mossWeight + heatherWeight * 0.6) * exp(-dist * 0.09);
  color += vec3(1.85, 1.58, 1.15) * (wetSpec * 0.26 + dewSparkle * 2.5 * horizonShadow);

  float avgY = 0.5 * (uCamPos.y + vWorldPos.y);
  float valleyDensity = exp(-max(avgY + 2.5, -2.0) * 0.28);
  float fogAmount = 1.0 - exp(-dist * uFogDensity * (0.0038 + 0.0072 * valleyDensity));
  fogAmount = clamp(fogAmount, 0.0, 0.97);

  float sunScatter = pow(max(dot(-V, uSunDir), 0.0), 6.0);
  vec3 fogCool = vec3(0.46, 0.54, 0.60);
  vec3 fogGold = vec3(1.05, 0.78, 0.48);
  vec3 fogCol = mix(fogCool, fogGold, 0.22 + 0.68 * sunScatter);

  color = mix(color, fogCol, fogAmount);

  vec3 mapped = pow(acesFilm(color), vec3(1.0 / 2.2));
  fragColor = vec4(mapped, 1.0);
}

#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;

// --- Fast deterministic hashes & value noise (100% procedural) ---
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float vnoise1(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(hash12(vec2(i, 1.7)), hash12(vec2(i + 1.0, 1.7)), u);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    value += amp * vnoise(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return value;
}

float fbm3(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    value += amp * vnoise(p);
    p = rot * p * 2.07 + vec2(9.2, 13.4);
    amp *= 0.5;
  }
  return value;
}

// ACES Filmic tone mapping approximation.
vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Organic, non-repeating canopy silhouette combining rolling hills and irregular pine crowns.
float forestRidge(float x, float seed, float hillAmp, float treeAmp) {
  // Broad gentle hills of ziemia łódzka
  float hills =
    vnoise1(x * 0.95 + seed) * 0.55 +
    vnoise1(x * 2.13 + seed * 1.7 + 4.2) * 0.30 +
    vnoise1(x * 4.41 + seed * 2.3 + 9.1) * 0.15;

  // Organic, irregular pine canopy clusters (finer distant spruce/pine grain)
  float wx = x + (vnoise1(x * 7.1 + seed * 3.1) - 0.5) * 0.24;
  float cluster = smoothstep(0.22, 0.88, vnoise1(wx * 4.5 + seed * 2.7 + 12.3));
  float canopyA = vnoise1(wx * 26.0 + seed * 5.1);
  float canopyB = vnoise1(wx * 57.0 + seed * 8.3 + 3.4);
  float canopyC = vnoise1(wx * 118.0 + seed * 11.9 + 7.2);

  // Subtle occasional taller pine crown rising naturally from the canopy
  float spireMask = smoothstep(0.76, 0.98, vnoise1(wx * 11.3 + seed * 4.7));
  float spire = pow(max(0.0, canopyA), 1.6) * spireMask * 0.32;

  float foliage = (canopyA * 0.48 + canopyB * 0.32 + canopyC * 0.20);
  foliage = pow(max(0.0, foliage), 1.15) * (0.48 + 0.52 * cluster) + spire;

  return (hills - 0.45) * hillAmp + foliage * treeAmp;
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 p = (gl_FragCoord.xy - 0.5 * res) / res.y;

  // Camera looking slightly upward across the misty horizon toward the August sunrise.
  vec3 rd = normalize(vec3(p.x * 1.15, p.y + 0.11, 1.35));

  // Gentle low sunrise (subtle living drift).
  float sunElev = 0.088 + 0.008 * sin(uTime * 0.12);
  float sunAzim = 0.14 + 0.018 * cos(uTime * 0.08);
  vec3 sunDir = normalize(vec3(sunAzim, sunElev, 1.0));

  float sunDot = max(dot(rd, sunDir), 0.0);
  float skyH = clamp(rd.y * 1.45, 0.0, 1.0);

  vec2 rdXZ = normalize(rd.xz + vec2(1e-5, 0.0));
  vec2 sunXZ = normalize(sunDir.xz);
  float azimScatter = pow(max(dot(rdXZ, sunXZ), 0.0), 3.2);

  // --- Rich August morning sky (calibrated for ACES linear->sRGB without washing out) ---
  vec3 zenithCol = vec3(0.022, 0.068, 0.215);     // Crisp deep morning blue overhead
  vec3 upperMidCol = vec3(0.075, 0.185, 0.395);   // Clear cerulean
  vec3 lowerMidCol = vec3(0.285, 0.295, 0.375);   // Soft cool twilight-blue transition
  vec3 horizonCool = vec3(0.62, 0.41, 0.32);      // Muted rosy-amber horizon away from sun
  vec3 horizonWarm = vec3(1.12, 0.46, 0.15);      // Glowing August sunrise amber

  vec3 col = mix(horizonCool, lowerMidCol, smoothstep(0.0, 0.20, skyH));
  col = mix(col, upperMidCol, smoothstep(0.14, 0.52, skyH));
  col = mix(col, zenithCol, smoothstep(0.40, 1.0, skyH));

  // Directional warm horizon glow near sunrise azimuth.
  float lowBand = exp(-max(rd.y, 0.0) * 8.2);
  col += horizonWarm * azimScatter * lowBand * 0.85;

  // Delicate rose-gold dawn belt just above the mist.
  float roseBelt = exp(-pow((rd.y - 0.095) * 9.5, 2.0));
  col += vec3(0.38, 0.12, 0.09) * roseBelt * (0.28 + 0.72 * azimScatter);

  // Mie scattering halo + crisp, realistically scaled rising sun disk.
  float mieWide = pow(sunDot, 12.0) * 0.34;
  float mieMid = pow(sunDot, 72.0) * 0.78;
  float mieTight = pow(sunDot, 320.0) * 1.45;
  float sunDisk = smoothstep(0.99935, 0.99982, sunDot) * 5.0;
  col += vec3(1.05, 0.52, 0.18) * mieWide;
  col += vec3(1.25, 0.76, 0.34) * mieMid;
  col += vec3(1.45, 1.06, 0.62) * mieTight;
  col += vec3(2.2, 1.65, 1.05) * sunDisk;

  // --- Layered procedural morning clouds with golden sunlit undersides ---
  if (rd.y > 0.008) {
    float invY = 1.0 / (rd.y + 0.105);
    vec2 cloudUv = rd.xz * invY;

    float fadeHorizon = smoothstep(0.008, 0.11, rd.y) * smoothstep(1.15, 0.28, rd.y);
    float sunProx = pow(sunDot, 3.0);

    // High fine cirrus streaks drifting gently across the blue sky.
    vec2 cirrusUv = cloudUv * vec2(0.75, 2.65) + vec2(uTime * 0.007, -uTime * 0.003);
    float cirrusRaw = fbm(cirrusUv * 1.6 + vec2(0.0, fbm3(cirrusUv * 0.8) * 0.9));
    float cirrusMask = smoothstep(0.50, 0.84, cirrusRaw);
    vec3 cirrusCol = mix(vec3(0.46, 0.44, 0.52), vec3(1.32, 0.72, 0.36), 0.30 + 0.70 * sunProx);
    col = mix(col, cirrusCol, cirrusMask * fadeHorizon * 0.52);

    // Lower soft dawn stratus/cumulus banks with directional rim lighting.
    vec2 stratusUv = cloudUv * vec2(0.58, 1.15) + vec2(uTime * 0.011, 4.7);
    float sBase = fbm(stratusUv * 1.35);
    float sLit = fbm(stratusUv * 1.35 + normalize(sunDir.xz) * 0.12);
    float sMask = smoothstep(0.47, 0.78, sBase);
    float sRim = clamp((sBase - sLit) * 3.4 + 0.45, 0.0, 1.0);

    vec3 cShadow = vec3(0.11, 0.15, 0.28);
    vec3 cMid = vec3(0.42, 0.30, 0.36);
    vec3 cGold = mix(vec3(1.05, 0.58, 0.28), vec3(1.65, 0.98, 0.46), sunProx);
    vec3 stratusCol = mix(cShadow, cMid, smoothstep(0.15, 0.60, sRim));
    stratusCol = mix(stratusCol, cGold, smoothstep(0.52, 0.96, sRim) * (0.45 + 0.55 * sunProx));

    col = mix(col, stratusCol, sMask * fadeHorizon * 0.74);
  }

  // --- Soft crepuscular sunbeams above the canopy ---
  vec2 sunScreen = vec2(sunDir.x / (sunDir.z / 1.35) / 1.15, sunDir.y / (sunDir.z / 1.35) - 0.11);
  vec2 toSun = p - sunScreen;
  float rayAng = atan(toSun.y, toSun.x);
  float rayNoise = fbm3(vec2(rayAng * 6.0 + 2.3, uTime * 0.02));
  float rayBand = smoothstep(0.38, 0.85, rayNoise) * exp(-length(toSun) * 2.1) * smoothstep(-0.04, 0.18, rd.y);
  col += vec3(1.05, 0.58, 0.24) * rayBand * 0.24;

  // --- Organic rolling hills & layered Polish forest silhouette (3 depth planes) ---
  float xW = rd.x * 1.45;

  // Far ridge (fading softly into morning haze, world-Y elevation gradient)
  float ridgeFar = 0.016 + forestRidge(xW, 2.3, 0.052, 0.022);
  float maskFar = smoothstep(ridgeFar + 0.0022, ridgeFar - 0.0022, rd.y);
  float farGrad = smoothstep(0.03, -0.09, rd.y);
  vec3 farCol = mix(vec3(0.24, 0.27, 0.34), vec3(0.58, 0.38, 0.28), azimScatter * 0.72);
  farCol = mix(farCol, vec3(0.40, 0.34, 0.32), farGrad * 0.45);
  col = mix(col, farCol, maskFar * 0.72);

  // Horizontal golden-blue dew mist veil between far & mid forest layers
  float veil1 = exp(-pow((rd.y + 0.016) * 24.0, 2.0)) * (0.76 + 0.24 * fbm3(vec2(xW * 2.2 + uTime * 0.03, 1.5)));
  vec3 veil1Col = mix(vec3(0.36, 0.40, 0.46), vec3(0.92, 0.55, 0.30), azimScatter * 0.72);
  col = mix(col, veil1Col, veil1 * 0.32);

  // Mid ridge (soft dark blue-pine forest with smooth atmospheric height gradient)
  float ridgeMid = -0.026 + forestRidge(xW * 1.25 + 6.1, 11.4, 0.048, 0.034);
  float maskMid = smoothstep(ridgeMid + 0.0018, ridgeMid - 0.0018, rd.y);
  float midGrad = smoothstep(-0.01, -0.15, rd.y);
  vec3 midTop = mix(vec3(0.068, 0.105, 0.125), vec3(0.22, 0.15, 0.12), azimScatter * 0.62);
  vec3 midBot = vec3(0.034, 0.058, 0.064);
  vec3 midCol = mix(midTop, midBot, midGrad);
  col = mix(col, midCol, maskMid * 0.94);

  // Ground-hugging August dew mist drifting lazily across the valley
  float veil2 = exp(-pow((rd.y + 0.082) * 15.0, 2.0)) * (0.62 + 0.38 * fbm3(vec2(xW * 3.1 + uTime * 0.035, rd.y * 5.0 + 7.2)));
  vec3 veil2Col = mix(vec3(0.20, 0.26, 0.29), vec3(0.66, 0.44, 0.28), azimScatter * 0.58);
  col = mix(col, veil2Col, veil2 * 0.44);

  // Near forest edge (deep evergreen silhouette grounding the frame)
  float ridgeNear = -0.095 + forestRidge(xW * 1.55 + 19.3, 27.9, 0.042, 0.044);
  float maskNear = smoothstep(ridgeNear + 0.0016, ridgeNear - 0.0016, rd.y);
  float nearGrad = smoothstep(-0.07, -0.26, rd.y);
  vec3 nearCol = mix(vec3(0.022, 0.046, 0.038), vec3(0.010, 0.022, 0.019), nearGrad);
  // Subtle directional sunlight bleed across upper treetops ONLY right beneath the sun
  nearCol += vec3(0.32, 0.17, 0.08) * pow(max(sunDot, 0.0), 10.0) * smoothstep(-0.14, -0.05, rd.y);
  col = mix(col, nearCol, maskNear * 0.98);

  // Subtle low foreground mist softness near bottom border
  float lowMist = smoothstep(-0.12, -0.32, rd.y) * (0.55 + 0.45 * fbm3(vec2(xW * 4.0 - uTime * 0.028, 3.3)));
  vec3 lowMistCol = mix(vec3(0.08, 0.12, 0.13), vec3(0.28, 0.20, 0.16), azimScatter * 0.55);
  col = mix(col, lowMistCol, lowMist * 0.45);

  // --- Delicate sunlit morning pollen / dew motes ---
  float motes = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 grid = p * (11.0 + fi * 7.0);
    grid += vec2(uTime * (0.038 + fi * 0.014), -uTime * (0.014 + fi * 0.008) + sin(uTime * 0.35 + fi * 2.1) * 0.22);
    vec2 id = floor(grid);
    vec2 f = fract(grid) - 0.5;
    vec2 jitter = (vec2(hash12(id + fi * 7.3), hash12(id * 1.7 + fi * 11.1)) - 0.5) * 0.65;
    float d = length(f - jitter);
    float sparkle = smoothstep(0.055, 0.0, d) * step(0.90, hash12(id + 4.2 + fi * 3.0));
    float twinkle = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (1.1 + hash12(id) * 1.6) + hash12(id + 1.1) * 6.2831));
    motes += sparkle * twinkle * (0.2 + 0.8 * pow(sunDot, 2.0));
  }
  col += vec3(1.15, 0.82, 0.42) * motes * smoothstep(0.18, -0.18, rd.y) * 0.42;

  // Filmic ACES tone mapping & sRGB gamma encoding
  col = acesToneMap(col * 1.12);
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));

  // Very gentle atmospheric vignette (keeps focus centered, zero HUD)
  vec2 q = vUv - 0.5;
  col *= 1.0 - 0.24 * dot(q * vec2(1.02, 0.96), q * vec2(1.02, 0.96));

  // 8-bit anti-banding dither
  float dither = (hash12(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) / 255.0;
  col = clamp(col + dither, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}

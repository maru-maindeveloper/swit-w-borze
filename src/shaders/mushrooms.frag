#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec3 vUvPart;
in float vSpecies;
in float vSeed;

out vec4 fragColor;

uniform sampler2D uCanopyTex;
uniform float uWorldSize;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uFogDensity;

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 37.41);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * vec3(127.1, 311.7, 74.7));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), u.x),
      mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), u.x),
      u.y
    ),
    mix(
      mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), u.x),
      mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), u.x),
      u.y
    ),
    u.z
  );
}

void main() {
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.0001);

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;

  float u = vUvPart.x;
  float v = clamp(vUvPart.y, 0.0, 1.0);
  float part = vUvPart.z;
  float angle = u * 6.2831853;
  float bumpFade = exp(-dist * 0.055);

  vec3 albedo = vec3(0.25);
  float ao = 1.0;
  float subsurface = 0.25;
  float specPower = 48.0;
  float specStrength = 0.25;

  if (vSpecies < 0.5) {
    // 0: BOROWIK SZLACHETNY (pękaty trzon z siateczką + kasztanowy kapelusz + gąbka rurek)
    if (part < 0.5) {
      float netA = abs(sin(angle * 9.0 + v * 22.0 + vSeed));
      float netB = abs(sin(angle * 9.0 - v * 22.0 - vSeed));
      float reticulum = (1.0 - smoothstep(0.04, 0.22, min(netA, netB))) * smoothstep(0.35, 0.85, v);
      vec3 stemBase = mix(vec3(0.55, 0.47, 0.36), vec3(0.76, 0.69, 0.58), v);
      albedo = mix(stemBase, vec3(0.88, 0.84, 0.76), reticulum * 0.55);
      ao = mix(0.55, 0.92, v);
      subsurface = 0.30;
      specStrength = 0.10;
    } else if (part < 1.5) {
      float capN = noise3(vLocalPos * 26.0 + vec3(vSeed));
      float age = fract(vSeed * 0.37);
      vec3 darkCap = mix(vec3(0.14, 0.068, 0.028), vec3(0.24, 0.115, 0.048), age);
      vec3 midCap = mix(vec3(0.26, 0.135, 0.055), vec3(0.36, 0.205, 0.092), capN);
      albedo = mix(darkCap, midCap, smoothstep(0.15, 0.85, v));
      float whiteRim = smoothstep(0.86, 0.99, v);
      albedo = mix(albedo, vec3(0.72, 0.64, 0.50), whiteRim * 0.70);
      N = normalize(N + vec3(capN - 0.5, 0.0, noise3(vLocalPos * 31.0) - 0.5) * 0.18 * bumpFade);
      ao = 0.96;
      subsurface = 0.22;
      specPower = 68.0;
      specStrength = 0.42;
    } else {
      float maturity = fract(vSeed * 0.293);
      float pores = noise3(vLocalPos * 95.0 + vec3(vSeed));
      vec3 youngPores = vec3(0.80, 0.78, 0.68);
      vec3 ripePores = vec3(0.58, 0.56, 0.22);
      albedo = mix(youngPores, ripePores, smoothstep(0.25, 0.85, maturity)) * (0.78 + 0.28 * pores);
      ao = mix(0.42, 0.78, v);
      subsurface = 0.48;
      specStrength = 0.08;
    }

  } else if (vSpecies < 1.5) {
    // 1: KURKA — PIEPRZNIK JADALNY (złocisto-żółta, lejkowata ze zbiegającymi listewkami)
    float chanterelleVar = noise3(vLocalPos * 28.0 + vec3(vSeed));
    vec3 eggGold = vec3(0.86, 0.52, 0.045);
    vec3 apricotGold = vec3(0.94, 0.64, 0.095);
    albedo = mix(eggGold, apricotGold, chanterelleVar);

    if (part < 0.5) {
      albedo = mix(vec3(0.78, 0.48, 0.055), albedo, v);
      ao = mix(0.55, 0.95, v);
    } else if (part > 1.5) {
      float gillWave = sin(angle * 26.0 + sin(v * 12.0 + vSeed) * 1.4);
      float ridge = smoothstep(-0.3, 0.7, gillWave);
      albedo *= mix(0.62, 1.06, ridge);
      vec3 gillTang = vec3(-sin(angle), 0.0, cos(angle));
      N = normalize(N + gillTang * cos(angle * 26.0) * 0.32 * bumpFade);
      ao = mix(0.58, 0.90, v);
    } else {
      float rimShade = smoothstep(0.75, 1.0, v);
      albedo = mix(albedo, vec3(0.96, 0.72, 0.16), rimShade * 0.35);
      ao = mix(0.82, 1.0, v);
    }
    subsurface = 0.68;
    specPower = 44.0;
    specStrength = 0.28;

  } else if (vSpecies < 2.5) {
    // 2: KOŹLARZ BABKA (smukły biały trzon z czarnymi łuseczkami przy brzozach)
    if (part < 0.5) {
      vec2 scabGrid = vec2(u * 18.0, v * 28.0);
      vec2 scabId = floor(scabGrid);
      vec2 scabF = fract(scabGrid) - 0.5;
      float sr = hash21(scabId + floor(vSeed * 11.0));
      float scabDot = (1.0 - smoothstep(0.12, 0.36, length(scabF * vec2(1.4, 0.75)))) * step(0.42, sr);

      vec3 whiteStem = mix(vec3(0.68, 0.66, 0.61), vec3(0.84, 0.82, 0.77), v);
      albedo = mix(whiteStem, vec3(0.09, 0.075, 0.065), scabDot * 0.92);
      ao = mix(0.58, 0.92, v);
      subsurface = 0.26;
      specStrength = 0.09;
    } else if (part < 1.5) {
      float capN = noise3(vLocalPos * 24.0 + vec3(vSeed * 1.7));
      vec3 brownA = vec3(0.22, 0.145, 0.090);
      vec3 brownB = vec3(0.34, 0.235, 0.150);
      albedo = mix(brownA, brownB, capN * 0.7 + v * 0.3);
      ao = 0.96;
      subsurface = 0.20;
      specPower = 54.0;
      specStrength = 0.32;
    } else {
      float pores = noise3(vLocalPos * 90.0);
      albedo = vec3(0.66, 0.63, 0.56) * (0.76 + 0.28 * pores);
      ao = mix(0.40, 0.76, v);
      subsurface = 0.42;
      specStrength = 0.07;
    }

  } else {
    // 3: MUCHOMOR CZERWONY (szkarłatny kapelusz z wypukłymi białymi brodawkami i blaszkami)
    if (part < 0.5) {
      float ringBand = 1.0 - smoothstep(0.0, 0.08, abs(v - 0.72));
      vec3 stemWhite = mix(vec3(0.74, 0.73, 0.67), vec3(0.90, 0.89, 0.84), v);
      albedo = mix(stemWhite, vec3(0.96, 0.94, 0.88), ringBand * 0.7);
      ao = mix(0.58, 0.94, v);
      subsurface = 0.35;
      specStrength = 0.12;
    } else if (part < 1.5) {
      float capN = noise3(vLocalPos * 22.0 + vec3(vSeed));
      vec3 deepScarlet = vec3(0.68, 0.038, 0.018);
      vec3 orangeEdge = vec3(0.84, 0.165, 0.025);
      vec3 redCap = mix(deepScarlet, orangeEdge, smoothstep(0.55, 0.98, v) * 0.75 + capN * 0.25);

      vec2 wartUv = vec2(u * 14.0, v * 6.5);
      vec2 wId = floor(wartUv);
      vec2 wF = fract(wartUv) - 0.5;
      float wr = hash21(wId + floor(vSeed * 19.0));
      vec2 jitter = vec2(fract(wr * 13.7) - 0.5, fract(wr * 29.3) - 0.5) * 0.38;
      float wartDist = length(wF - jitter);
      float hasWart = step(0.34, wr) * smoothstep(0.06, 0.18, v) * (1.0 - smoothstep(0.88, 0.97, v));
      float wartMask = (1.0 - smoothstep(0.14, 0.24, wartDist)) * hasWart;

      albedo = mix(redCap, vec3(0.93, 0.91, 0.83), wartMask);

      vec3 wartBump = normalize(vec3(wF.x - jitter.x, 0.35, wF.y - jitter.y) + vec3(0.001));
      N = normalize(mix(N, wartBump, wartMask * 0.35 * bumpFade));
      ao = 0.97;
      subsurface = mix(0.32, 0.45, wartMask);
      specPower = mix(82.0, 24.0, wartMask);
      specStrength = mix(0.58, 0.12, wartMask);
    } else {
      float gills = sin(angle * 56.0);
      float gillShade = mix(0.68, 1.02, smoothstep(-0.5, 0.6, gills));
      albedo = vec3(0.88, 0.86, 0.80) * gillShade;
      ao = mix(0.45, 0.85, v);
      subsurface = 0.58;
      specStrength = 0.10;
    }
  }

  vec2 sunProj = uSunDir.xz / max(uSunDir.y, 0.11);
  float crownHitLow = texture(uCanopyTex, (vWorldPos.xz + sunProj * 9.5) / uWorldSize).r;
  float crownHitHigh = texture(uCanopyTex, (vWorldPos.xz + sunProj * 14.5) / uWorldSize).r;
  float trunkHit = texture(uCanopyTex, (vWorldPos.xz + sunProj * 2.0) / uWorldSize).g;
  float canopyShadow = 1.0 - clamp(crownHitLow * 0.48 + crownHitHigh * 0.52 + trunkHit * 0.72, 0.0, 0.85);

  float NdotL = max(dot(N, uSunDir), 0.0);
  float wrapDiff = max((dot(N, uSunDir) + 0.35) / 1.35, 0.0);
  vec3 sunRadiance = vec3(2.65, 1.78, 0.94) * canopyShadow;
  vec3 skyAmbient = mix(vec3(0.052, 0.066, 0.054), vec3(0.118, 0.170, 0.25), N.y * 0.5 + 0.5);

  vec3 color = albedo * (sunRadiance * mix(NdotL, wrapDiff, 0.48) * (0.45 + 0.55 * ao) + skyAmbient * ao);

  float backLit = pow(max(dot(-V, uSunDir), 0.0), 2.8) * subsurface * canopyShadow * ao;
  color += albedo * vec3(2.9, 2.05, 0.90) * backLit;

  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), specPower) * specStrength * canopyShadow * exp(-dist * 0.045);
  color += vec3(1.85, 1.60, 1.18) * spec * 0.42;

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

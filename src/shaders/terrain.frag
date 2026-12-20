#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vBiome;
out vec4 fragColor;

uniform sampler2D uFloorTex;
uniform vec3 uCamPos;
uniform vec3 uSunDir;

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

  // Dwie skale próbkowania proceduralnej tekstury runa (eliminuje powtarzalność)
  vec4 detailNear = texture(uFloorTex, vWorldPos.xz * 0.42);
  vec4 detailMacro = texture(uFloorTex, vWorldPos.xz * 0.085 + vec2(0.37, 0.71));

  float mossPat = mix(detailNear.r, detailMacro.r, 0.35);
  float needlePat = detailNear.g;
  float sandPat = detailNear.b;

  vec3 N = normalize(vNormal);
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);
  float moisture = vBiome.x;
  float clearing = vBiome.y;

  // Wagi biomów Ziemi Łódzkiej: mech w nieckach, igliwie na stokach, gliniasty piasek na skarpach
  float sandWeight = smoothstep(0.14, 0.34, slope + (detailMacro.b - 0.5) * 0.12);
  float mossWeight = clamp(moisture * 1.15 + (mossPat - 0.45) * 0.55 - sandWeight * 1.3, 0.0, 1.0);
  mossWeight = mix(mossWeight, mossWeight * 1.25, clearing * 0.4);

  // Kolory organiczne (przestrzeń liniowa HDR)
  vec3 colPineLitter = mix(vec3(0.085, 0.052, 0.028), vec3(0.155, 0.098, 0.050), needlePat);
  vec3 colMoss = mix(vec3(0.038, 0.095, 0.026), vec3(0.115, 0.215, 0.052), mossPat);
  vec3 colMeadowMoss = vec3(0.145, 0.240, 0.065);
  colMoss = mix(colMoss, colMeadowMoss, clearing * 0.55);
  vec3 colSandyClay = mix(vec3(0.24, 0.17, 0.10), vec3(0.38, 0.29, 0.18), sandPat);

  vec3 albedo = mix(colPineLitter, colMoss, mossWeight);
  albedo = mix(albedo, colSandyClay, sandWeight);

  // Mikro-relief 3D podłoża zanikający płynnie z odległością (zero migotania w oddali)
  float bumpFade = exp(-dist * 0.045);
  float eps = 0.03;
  float hC = detailNear.a;
  float hX = texture(uFloorTex, (vWorldPos.xz + vec2(eps, 0.0)) * 0.42).a;
  float hZ = texture(uFloorTex, (vWorldPos.xz + vec2(0.0, eps)) * 0.42).a;
  vec3 bump = vec3((hC - hX) * 1.8, 0.0, (hC - hZ) * 1.8) * bumpFade;
  N = normalize(N + bump);

  // Oświetlenie: niskie złote słońce + chłodne światło nieba + ciepłe odbicie od runa
  float NdotL = max(dot(N, uSunDir), 0.0);
  // Miękkie samo-cieniowanie makro-pagórków o świcie
  float horizonShadow = smoothstep(-0.04, 0.16, dot(normalize(vNormal), uSunDir));
  vec3 sunRadiance = vec3(2.55, 1.72, 0.92) * horizonShadow;

  vec3 skyAmbient = mix(vec3(0.055, 0.065, 0.055), vec3(0.11, 0.16, 0.24), N.y * 0.5 + 0.5);
  float ao = mix(0.68, 1.0, detailNear.a) * mix(0.82, 1.0, clamp((vWorldPos.y + 4.0) * 0.12, 0.0, 1.0));

  vec3 color = albedo * (sunRadiance * NdotL + skyAmbient * ao);

  // Poranna rosa skrząca się na mchu i polankach pod słońce
  vec3 H = normalize(uSunDir + V);
  float wetSpec = pow(max(dot(N, H), 0.0), 42.0) * (0.18 + 0.45 * mossWeight) * horizonShadow;
  vec2 dewCell = floor(vWorldPos.xz * 26.0);
  float dewSparkle = step(0.965, hash21(dewCell)) * pow(max(dot(N, H), 0.0), 140.0) * mossWeight * exp(-dist * 0.09);
  color += vec3(1.8, 1.55, 1.15) * (wetSpec * 0.25 + dewSparkle * 2.4 * horizonShadow);

  // Wolumetryczna mgła radiacyjna — wyraźnie gęstsza w wilgotnych nieckach i parowach!
  float avgY = 0.5 * (uCamPos.y + vWorldPos.y);
  float valleyDensity = exp(-max(avgY + 2.2, -1.5) * 0.34);
  float fogAmount = 1.0 - exp(-dist * (0.0052 + 0.0085 * valleyDensity));
  fogAmount = clamp(fogAmount, 0.0, 0.97);

  float sunScatter = pow(max(dot(-V, uSunDir), 0.0), 6.0);
  vec3 fogCool = vec3(0.46, 0.54, 0.60);
  vec3 fogGold = vec3(1.05, 0.78, 0.48);
  vec3 fogCol = mix(fogCool, fogGold, 0.22 + 0.68 * sunScatter);

  color = mix(color, fogCol, fogAmount);

  vec3 mapped = pow(acesFilm(color), vec3(1.0 / 2.2));
  fragColor = vec4(mapped, 1.0);
}

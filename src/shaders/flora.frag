#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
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
  p += dot(p, p + 41.23);
  return fract(p.x * p.y);
}

void main() {
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.0001);

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;

  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0);
  float absU = abs(u);

  vec3 albedo = vec3(0.08, 0.18, 0.04);
  float subsurface = 0.55;
  float specMask = 0.25;
  float ao = mix(0.42, 1.0, smoothstep(0.0, 0.65, v));

  if (vSpecies < 0.5) {
    // === 0: PAPROĆ LEŚNA (Narecznica / Orlica — pierzaste, ząbkowane listki) ===
    float frondEnv = sin(pow(v, 0.68) * 3.07) * 0.96 + 0.04;
    if (absU > frondEnv) discard;

    float rachisWidth = mix(0.068, 0.016, v);
    if (absU < rachisWidth) {
      // Główna oś liścia paproci (osadka)
      albedo = mix(vec3(0.055, 0.085, 0.025), vec3(0.115, 0.195, 0.045), v);
      subsurface = 0.25;
    } else {
      // Naprzemianległe listki boczne (pinnae) z drobnym karbowaniem
      float sideShift = u > 0.0 ? 0.0 : 0.35;
      float pinnaFreq = 16.5;
      float pinnaCoord = v * pinnaFreq - absU * 1.45 + sideShift;
      float pinnaId = floor(pinnaCoord);
      float pinnaLocal = fract(pinnaCoord) - 0.5;

      float alongPinna = clamp((absU - rachisWidth) / max(frondEnv - rachisWidth, 0.04), 0.0, 1.0);
      float lobe = sin(alongPinna * 24.0) * 0.055 * (1.0 - alongPinna * 0.5);
      float halfWidth = 0.43 * (1.0 - pow(alongPinna, 1.65)) + lobe;

      if (abs(pinnaLocal) > halfWidth) discard;

      float vein = 1.0 - smoothstep(0.0, 0.11, abs(pinnaLocal));
      float ageTint = fract(vSeed * 0.37 + pinnaId * 0.03);
      vec3 deepFern = vec3(0.042, 0.125, 0.026);
      vec3 freshFern = vec3(0.115, 0.255, 0.046);
      albedo = mix(deepFern, freshFern, v * 0.62 + vein * 0.22 + ageTint * 0.16);

      // Sierpniowe lekko rdzawe końcówki starszych liści orlicy
      float autumnTip = smoothstep(0.78, 0.99, v) * step(0.58, fract(vSeed * 0.71));
      albedo = mix(albedo, vec3(0.24, 0.145, 0.042), autumnTip * 0.72);
      subsurface = 0.85;
      specMask = 0.42;
    }

  } else if (vSpecies < 1.5) {
    // === 1: TRAWA LEŚNA (Śmiałek pogięty — smukłe źdźbła ze złotawymi kłosami) ===
    float dryVar = fract(vSeed * 0.53);
    vec3 rootCol = vec3(0.038, 0.088, 0.024);
    vec3 midCol = mix(vec3(0.075, 0.175, 0.038), vec3(0.115, 0.210, 0.050), dryVar);
    vec3 tipCol = mix(vec3(0.18, 0.24, 0.065), vec3(0.34, 0.27, 0.11), smoothstep(0.3, 0.9, dryVar));

    albedo = mix(rootCol, midCol, smoothstep(0.0, 0.55, v));
    albedo = mix(albedo, tipCol, smoothstep(0.62, 1.0, v));
    subsurface = 0.75;
    specMask = 0.50;

  } else if (vSpecies < 2.5) {
    // === 2: KRZEWINKA CZARNEJ JAGODY (zielone łodyżki, jajowate listki i ciemne jagody) ===
    float taper = sin(pow(v, 0.55) * 2.95) * 0.92 + 0.12;
    if (absU > taper) discard;

    // Rozgałęzione zielone kanciaste gałązki jagodziska
    float mainTwig = abs(u - sin(v * 7.5 + vSeed) * 0.14);
    float sideTwig = abs(absU - (v * 0.65 - 0.08));
    bool onStem = (mainTwig < mix(0.055, 0.020, v)) || (v > 0.18 && sideTwig < 0.024);

    // Siatka listków i owoców czarnej jagody
    vec2 grid = vec2(u * 3.6, v * 7.2);
    vec2 cellId = floor(grid);
    vec2 cellF = fract(grid) - 0.5;
    float rnd = hash21(cellId + floor(vSeed * 13.0));

    // Sprawdzenie, czy w tym oczku wisi dojrzała czarna jagoda (z woskowym sinym nalotem!)
    vec2 berryPos = cellF - vec2((rnd - 0.5) * 0.22, -0.08);
    float berryR = length(berryPos);
    bool hasBerry = (v > 0.22 && v < 0.84) && (rnd > 0.74) && (berryR < 0.25);

    if (hasBerry) {
      // Trójwymiarowa normalna kuli jagody dla naturalnego połysku i nalotu woskowego
      float bz = sqrt(max(0.0, 1.0 - (berryR / 0.25) * (berryR / 0.25)));
      vec3 berryLocalN = normalize(vec3(berryPos.x * 2.8, berryPos.y * 2.8, bz));
      N = normalize(mix(N, vec3(berryLocalN.x, berryLocalN.y * 0.6 + 0.4, berryLocalN.z), 0.72));
      float waxyBloom = pow(1.0 - bz, 1.8);
      albedo = mix(vec3(0.016, 0.020, 0.042), vec3(0.085, 0.115, 0.185), waxyBloom * 0.85);
      subsurface = 0.08;
      specMask = 0.65;
      ao = 0.88;
    } else if (onStem) {
      albedo = vec3(0.052, 0.125, 0.032);
      subsurface = 0.22;
    } else {
      // Drobne jajowate listki borówki czernicy
      float ang = (rnd - 0.5) * 1.4;
      float ca = cos(ang), sa = sin(ang);
      vec2 rotUv = mat2(ca, -sa, sa, ca) * cellF;
      float leafDist = length(rotUv * vec2(1.15, 1.65));
      if (leafDist > 0.44 || rnd < 0.16) discard;

      albedo = mix(vec3(0.050, 0.148, 0.032), vec3(0.115, 0.245, 0.052), smoothstep(0.44, 0.05, leafDist) * 0.6 + v * 0.4);
      subsurface = 0.72;
      specMask = 0.35;
    }

  } else {
    // === 3: KĘPA WRZOSU 3D (Calluna vulgaris — zdrewniałe gałązki i liliowe kwiatostany) ===
    float bushEnv = sin(pow(v, 0.6) * 2.9) * 0.90 + 0.12;
    if (absU > bushEnv) discard;

    vec2 hGrid = vec2(u * 5.5, v * 13.0);
    vec2 hId = floor(hGrid);
    vec2 hF = fract(hGrid) - 0.5;
    float hr = hash21(hId + floor(vSeed * 7.0));

    float stemDist = abs(u - sin(v * 9.0 + hr * 2.0) * 0.18);
    if (stemDist > 0.045 && (length(hF) > 0.43 || hr < 0.20)) discard;

    if (v > 0.42 && hr > 0.36 && stemDist >= 0.03) {
      // Drobne dzwoneczkowate kwiaty sierpniowego wrzosu
      albedo = mix(vec3(0.24, 0.075, 0.20), vec3(0.44, 0.165, 0.35), hr);
      subsurface = 0.68;
    } else {
      albedo = mix(vec3(0.048, 0.082, 0.032), vec3(0.078, 0.125, 0.045), v);
      subsurface = 0.30;
    }
  }

  // Zgodność z dynamicznymi cieniami koron i pni drzew z terrain.frag!
  vec2 sunProj = uSunDir.xz / max(uSunDir.y, 0.11);
  float crownHitLow = texture(uCanopyTex, (vWorldPos.xz + sunProj * 9.5) / uWorldSize).r;
  float crownHitHigh = texture(uCanopyTex, (vWorldPos.xz + sunProj * 14.5) / uWorldSize).r;
  float trunkHit = texture(uCanopyTex, (vWorldPos.xz + sunProj * 2.0) / uWorldSize).g;
  float canopyShadow = 1.0 - clamp(crownHitLow * 0.48 + crownHitHigh * 0.52 + trunkHit * 0.72, 0.0, 0.86);

  float NdotL = max(dot(N, uSunDir), 0.0);
  float wrapDiff = max((dot(N, uSunDir) + 0.38) / 1.38, 0.0);
  vec3 sunRadiance = vec3(2.65, 1.78, 0.94) * canopyShadow;
  vec3 skyAmbient = mix(vec3(0.050, 0.064, 0.052), vec3(0.118, 0.170, 0.25), N.y * 0.5 + 0.5);

  vec3 color = albedo * (sunRadiance * mix(NdotL, wrapDiff, 0.55) * (0.45 + 0.55 * ao) + skyAmbient * ao);

  // Prześwietlenie liści paproci, traw i jagód niskim porannym słońcem
  float backLit = pow(max(dot(-V, uSunDir), 0.0), 3.0) * subsurface * canopyShadow * ao;
  color += albedo * vec3(3.3, 2.35, 0.98) * backLit;

  // Subtelny połysk porannej rosy na liściach i jagodach
  vec3 H = normalize(uSunDir + V);
  float dewSpec = pow(max(dot(N, H), 0.0), 52.0) * specMask * canopyShadow * exp(-dist * 0.05);
  color += vec3(1.5, 1.3, 0.95) * dewSpec * 0.38;

  // Identyczna mgła dolinowa jak na terenie i drzewach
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

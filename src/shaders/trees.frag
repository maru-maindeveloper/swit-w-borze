#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vBarkParam;
in vec2 vTubeCoord;
in float vTreeY;
in float vSeed;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uFogDensity;

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash31(vec3 p) {
  p = fract(p * vec3(127.1, 311.7, 74.7));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

// Bezszwowy szum 3D używany na cylindrze pnia (zero szwów UV!)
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

  float part = vBarkParam.x;
  float h01 = clamp(vBarkParam.y, 0.0, 1.0);
  float paramZ = vBarkParam.z;

  vec3 albedo = vec3(0.2);
  float ao = 1.0;
  float subsurface = 0.0;

  if (part < 0.5) {
    // === KORA SOSNY ZWYCZAJNEJ (bezszwowe mapowanie 3D wokół pnia) ===
    vec2 cs = normalize(vTubeCoord + vec2(0.00001));
    float rad = max(paramZ, 0.06);
    float circum = rad * 18.0;

    // Dolna partia: głębokie pionowe bruzdy i grube ciemnoszaro-brunatne płyty
    vec3 cylLow = vec3(cs.x * circum, vTreeY * 1.45, cs.y * circum) + vec3(vSeed * 3.7);
    float ridge1 = abs(noise3(cylLow) * 2.0 - 1.0);
    float ridge2 = abs(noise3(cylLow * 2.3 + vec3(5.2, 1.1, 3.4)) * 2.0 - 1.0);
    float fissure = smoothstep(0.08, 0.52, ridge1 * 0.72 + ridge2 * 0.28);

    vec3 lowCrevice = vec3(0.024, 0.017, 0.014);
    vec3 lowPlate = mix(vec3(0.088, 0.064, 0.050), vec3(0.145, 0.105, 0.082), ridge2);
    vec3 lowerBark = mix(lowCrevice, lowPlate, fissure);

    // Górna partia (>42% wys.): cynamonowo-rdzawa, papierowo łuszcząca się kora sosny
    vec3 cylHigh = vec3(cs.x * circum * 0.85, vTreeY * 3.1, cs.y * circum * 0.85) + vec3(vSeed * 9.1);
    float flake = noise3(cylHigh) * 0.65 + noise3(cylHigh * 2.6) * 0.35;
    float peelEdge = smoothstep(0.32, 0.42, flake) - smoothstep(0.42, 0.50, flake);
    vec3 highBark = mix(vec3(0.42, 0.17, 0.065), vec3(0.68, 0.32, 0.115), smoothstep(0.25, 0.78, flake));
    highBark = mix(highBark, vec3(0.22, 0.09, 0.035), peelEdge * 0.65);

    float upperMask = smoothstep(0.36, 0.66, h01);
    albedo = mix(lowerBark, highBark, upperMask);

    // Zielony mech podchodzący od mchu na korzenie sosny
    float rootMoss = (1.0 - smoothstep(0.0, 0.11, h01)) * smoothstep(0.35, 0.72, noise3(cylLow * 1.6));
    albedo = mix(albedo, vec3(0.055, 0.135, 0.032), rootMoss * 0.82);

    // Subtelne odchylenie normalnej w bruzdach kory (zanika z dystansem)
    float bumpFade = exp(-dist * 0.04);
    vec3 tangent = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(0.0001));
    N = normalize(N + tangent * (ridge1 - 0.5) * 0.55 * bumpFade);
    ao = mix(0.62, 1.0, fissure * 0.6 + 0.4);

  } else if (part > 1.5 && part < 2.5) {
    // === KORA BRZOZY BRODAWKOWATEJ (kredowobiała z przetchlinkami + czarna spękana nasada) ===
    vec2 cs = normalize(vTubeCoord + vec2(0.00001));
    float rad = max(paramZ, 0.05);
    float circum = rad * 22.0;

    // Poziome ciemne przetchlinki (rozciągnięte w poziomie, ściśnięte w pionie!)
    vec3 lentCoord = vec3(cs.x * circum * 0.55, vTreeY * 14.5, cs.y * circum * 0.55) + vec3(vSeed * 5.3);
    float lenticel = smoothstep(0.73, 0.86, noise3(lentCoord));
    float greyBand = noise3(vec3(0.0, vTreeY * 3.8, vSeed * 2.1));

    vec3 whiteBark = mix(vec3(0.78, 0.77, 0.73), vec3(0.90, 0.89, 0.86), greyBand);
    whiteBark = mix(whiteBark, vec3(0.09, 0.08, 0.075), lenticel * 0.88);

    // Spękana czarno-szara kora u podstawy pnia brzozy (0 - 1.3m)
    vec3 baseCoord = vec3(cs.x * circum * 1.2, vTreeY * 2.2, cs.y * circum * 1.2) + vec3(vSeed);
    float baseCrack = noise3(baseCoord);
    float darkBaseMask = 1.0 - smoothstep(0.04, 0.16 + baseCrack * 0.07, h01);
    vec3 darkBase = mix(vec3(0.035, 0.033, 0.032), vec3(0.13, 0.12, 0.11), smoothstep(0.35, 0.75, baseCrack));

    albedo = mix(whiteBark, darkBase, darkBaseMask);
    ao = mix(0.72, 1.0, 1.0 - darkBaseMask * 0.35);

  } else {
    // === AŻUROWE KORONY: IGLIWIE SOSNY (part=1) ORAZ LIŚCIE BRZOZY (part=3) ===
    bool isBirch = part > 2.5;
    float freq = isBirch ? 4.8 : 6.2;
    float tuft = noise3(vWorldPos * freq + vec3(vSeed)) * 0.65 + noise3(vWorldPos * freq * 2.3) * 0.35;

    // Ażurowe prześwity na brzegach kęp liści/igieł (niebo i światło prześwitują przez korony!)
    float edgeMask = vTubeCoord.x;
    if (tuft + edgeMask * 0.52 < 0.54) {
      discard;
    }

    if (!isBirch) {
      // Chłodno-oliwkowa głęboka zieleń sosny zwyczajnej
      albedo = mix(vec3(0.032, 0.078, 0.034), vec3(0.085, 0.165, 0.058), tuft);
      subsurface = 0.42;
    } else {
      // Świetlista, lekko złocisto-zielona korona sierpniowej brzozy
      albedo = mix(vec3(0.075, 0.165, 0.042), vec3(0.195, 0.310, 0.072), tuft);
      subsurface = 0.78;
    }
    ao = clamp(paramZ, 0.32, 1.0);
  }

  // Oświetlenie kierunkowe + rozpraszanie pod słońce w liściach/igliwiu + światło nieba
  float NdotL = max(dot(N, uSunDir), 0.0);
  float wrapDiff = max((dot(N, uSunDir) + 0.30) / 1.30, 0.0);
  float sunFactor = subsurface > 0.01 ? mix(NdotL, wrapDiff, 0.55) : NdotL;

  vec3 sunRadiance = vec3(2.55, 1.72, 0.92);
  vec3 skyAmbient = mix(vec3(0.050, 0.062, 0.052), vec3(0.115, 0.165, 0.245), N.y * 0.5 + 0.5);

  vec3 color = albedo * (sunRadiance * sunFactor * (0.45 + 0.55 * ao) + skyAmbient * ao);

  if (subsurface > 0.01) {
    float backLit = pow(max(dot(-V, uSunDir), 0.0), 3.2) * subsurface * ao;
    color += albedo * vec3(3.1, 2.2, 0.95) * backLit;
  }

  // Identyczna mgła dolinowa jak w terrain.frag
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

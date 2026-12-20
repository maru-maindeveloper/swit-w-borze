#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vLocalPos;
in float vPart;
in float vHeightFrac;
in float vHeightMeters;
in float vPhase;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uSpecies;

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);

  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise3(p);
    p = p * 2.04 + vec3(17.1, 31.7, 11.3);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.0001);
  vec3 N = normalize(vNormal);

  float detailFade = exp(-dist * 0.02);
  vec3 pOff = vLocalPos + vec3(vPhase * 3.1, vPhase * 0.7, vPhase * 2.3);
  float angle = atan(vLocalPos.z, vLocalPos.x);

  vec3 albedo;
  float roughness = 0.85;
  float sssWeight = 0.0;
  float ao = 1.0;
  float foliageGrain = 0.5;

  if (vPart < 0.5) {
    // --- KORA PROCEDURALNA 3D ---
    float contactAO = mix(0.42, 1.0, smoothstep(-0.05, 0.65, vHeightMeters));

    if (uSpecies < 0.5) {
      // Sosna zwyczajna: głęboko spękana szaro-brunatna kora u dołu,
      // płynnie przechodząca powyżej ~50% wysokości w ciepłą cynamonowo-rdzawą łuszczącą się korę
      float groove = fbm3(vec3(angle * 5.8 + vPhase, vLocalPos.y * 0.95, angle * 2.1));
      float ridge = abs(noise3(vec3(angle * 13.5 + vPhase * 2.0, vLocalPos.y * 2.1, pOff.x * 2.5)) - 0.5) * 2.0;
      float plates = smoothstep(0.18, 0.72, ridge);
      float flakes = fbm3(vec3(angle * 6.8 + vPhase, vLocalPos.y * 3.4, pOff.z * 1.8));

      vec3 darkBark = mix(vec3(0.035, 0.029, 0.025), vec3(0.145, 0.112, 0.088), groove * 0.6 + plates * 0.4);
      darkBark *= mix(0.45, 1.18, plates);

      vec3 cinnamonBark = mix(vec3(0.32, 0.118, 0.042), vec3(0.66, 0.27, 0.095), flakes);
      float flakeEdge = smoothstep(0.46, 0.76, noise3(vec3(angle * 9.5, vLocalPos.y * 5.2, vPhase)));
      cinnamonBark = mix(cinnamonBark, vec3(0.76, 0.36, 0.14), flakeEdge * 0.45);

      float transNoise = (noise3(vec3(angle * 2.5, vLocalPos.y * 0.45, vPhase)) - 0.5) * 0.16;
      float upperMask = smoothstep(0.36, 0.56, vHeightFrac + transNoise);
      albedo = mix(darkBark, cinnamonBark, upperMask);

      // Subtelny mech przy korzeniowej nasadzie pnia
      float baseMoss = (1.0 - smoothstep(0.0, 1.45, vHeightMeters)) * smoothstep(0.38, 0.72, groove);
      baseMoss *= clamp(1.0 - max(dot(N, uSunDir), 0.0) * 0.55, 0.35, 1.0);
      albedo = mix(albedo, vec3(0.048, 0.105, 0.026), baseMoss * 0.55);

      ao = mix(0.52, 1.0, plates) * contactAO * mix(0.80, 1.0, smoothstep(0.0, 2.5, vHeightMeters));

      float bAmt = mix(0.52, 0.24, upperMask) * detailFade;
      vec3 tang = normalize(cross(vec3(0.0, 1.0, 0.001), N));
      N = normalize(N + tang * ((plates - 0.5) * 1.8 + (groove - 0.5) * 0.9) * bAmt);
      roughness = mix(0.95, 0.76, upperMask);
    } else {
      // Brzoza brodawkowata: ciemna spękana nasada (0-1.3m), wyżej biała kora z poziomymi czarnymi przetchlinkami
      float baseNoise = (fbm3(vec3(angle * 4.0 + vPhase, vLocalPos.y * 1.8, pOff.z)) - 0.5) * 0.52;
      float darkBaseMask = 1.0 - smoothstep(0.92, 1.38, vHeightMeters + baseNoise);

      float fine = fbm3(vec3(angle * 5.0 + vPhase, vLocalPos.y * 2.8, pOff.x * 2.0));
      vec3 whiteBark = mix(vec3(0.70, 0.68, 0.62), vec3(0.95, 0.93, 0.88), fine);
      whiteBark = mix(whiteBark, vec3(0.82, 0.73, 0.62), smoothstep(0.58, 0.96, vHeightFrac) * 0.14);

      // Wyraźne poziome czarne przetchlinki
      float lentBand = noise3(vec3(angle * 1.25 + vPhase * 1.7, vLocalPos.y * 12.8, pOff.z * 0.7));
      float lentCut = noise3(vec3(angle * 5.2 + vPhase, vLocalPos.y * 4.0, pOff.x * 1.4));
      float lenticel = smoothstep(0.61, 0.76, lentBand) * smoothstep(0.24, 0.58, lentCut);

      // Ciemne rombowe blizny po odpadłych gałązkach
      float scarN = noise3(vec3(angle * 2.2 + vPhase * 3.0, vLocalPos.y * 2.15, 1.7));
      float scar = smoothstep(0.78, 0.87, scarN) * (1.0 - darkBaseMask);

      float markMask = clamp(lenticel * 0.96 + scar * 0.92, 0.0, 1.0);
      whiteBark = mix(whiteBark, vec3(0.035, 0.032, 0.028), markMask);

      // Głęboko spękana ciemna nasada brzozy
      float baseCrack = smoothstep(0.26, 0.66, noise3(vec3(angle * 10.5 + vPhase, vLocalPos.y * 3.8, pOff.x)));
      vec3 birchBase = mix(vec3(0.03, 0.026, 0.024), vec3(0.15, 0.135, 0.118), baseCrack * 0.82 + fine * 0.22);

      albedo = mix(whiteBark, birchBase, darkBaseMask);
      ao = mix(1.0, mix(0.55, 1.0, baseCrack), darkBaseMask) * (1.0 - markMask * 0.25) * contactAO;

      vec3 tang = normalize(cross(vec3(0.0, 1.0, 0.001), N));
      float bumpVal = mix((lenticel - 0.5) * -0.7, (baseCrack - 0.5) * 1.7, darkBaseMask);
      N = normalize(N + tang * bumpVal * 0.28 * detailFade);
      roughness = mix(0.70, 0.93, darkBaseMask);
    }
  } else {
    // --- KORONY (IGLIWIE SOSNY / LIŚCIE BRZOZY) ---
    float nCoarse = fbm3(pOff * 1.55);
    float nMid = noise3(pOff * 5.2);
    float nFine = noise3(pOff * 13.0);
    float grain = nCoarse * 0.45 + nMid * 0.35 + nFine * 0.20;
    foliageGrain = grain;

    if (uSpecies < 0.5) {
      // Głęboka, nasycona zieleń sosny zwyczajnej
      vec3 deepPine = vec3(0.011, 0.034, 0.016);
      vec3 midPine = vec3(0.028, 0.072, 0.024);
      vec3 sunlitTip = vec3(0.062, 0.125, 0.032);
      albedo = mix(deepPine, midPine, smoothstep(0.22, 0.68, grain));
      albedo = mix(albedo, sunlitTip, smoothstep(0.54, 0.92, grain) * smoothstep(-0.15, 0.65, N.y));
      sssWeight = 0.48;
    } else {
      // Świeże złocisto-zielone liście brzozy w sierpniowym świetle
      vec3 shadowLeaf = vec3(0.024, 0.068, 0.018);
      vec3 freshLeaf = vec3(0.078, 0.168, 0.028);
      vec3 goldLeaf = vec3(0.185, 0.238, 0.044);
      albedo = mix(shadowLeaf, freshLeaf, smoothstep(0.18, 0.66, grain));
      float tipGold = smoothstep(0.48, 0.86, nCoarse) * smoothstep(-0.25, 0.72, N.y * 0.55 + vHeightFrac * 0.5);
      albedo = mix(albedo, goldLeaf, tipGold * 0.52);
      sssWeight = 0.85;
    }

    vec3 bumpVec = vec3(
      noise3(pOff * 7.8 + vec3(3.1, 0.0, 0.0)) - 0.5,
      noise3(pOff * 7.8 + vec3(0.0, 5.2, 0.0)) - 0.5,
      noise3(pOff * 7.8 + vec3(0.0, 0.0, 7.4)) - 0.5
    );
    N = normalize(N + bumpVec * mix(0.62, 0.72, uSpecies) * detailFade);

    // Wyraźne samo-cieniowanie spodu kęp i głębi korony (mocna plastyczność 3D!)
    ao = mix(0.38, 1.0, smoothstep(-0.75, 0.68, vNormal.y)) * mix(0.58, 1.0, nCoarse);
    roughness = 0.78;
  }

  // Oświetlenie spójne z terrain.frag: niskie złote słońce + chłodne światło nieba + odbicie z runa
  float rawNdotL = dot(N, uSunDir);
  float wrap = (vPart > 0.5) ? 0.16 : 0.05;
  float NdotL = clamp((rawNdotL + wrap) / (1.0 + wrap), 0.0, 1.0);

  vec3 sunRadiance = vec3(2.55, 1.72, 0.92);
  vec3 groundBounce = vec3(0.058, 0.055, 0.032);
  vec3 skyTop = vec3(0.11, 0.165, 0.245);
  vec3 skyAmbient = mix(groundBounce, skyTop, N.y * 0.5 + 0.5);

  vec3 color = albedo * (sunRadiance * NdotL * (0.38 + 0.62 * ao) + skyAmbient * ao);

  // Prześwitywanie koron pod słońce (subsurface scattering: pow(max(dot(V, -uSunDir), 0.0), 3.0))
  // Skoncentrowane na cieńszych krawędziach kęp, żeby wnętrza koron pozostały głęboko zielone!
  if (vPart > 0.5) {
    float sss = pow(max(dot(V, -uSunDir), 0.0), 3.0);
    float rim = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 1.45);
    float thinness = mix(0.22, 1.0, rim) * mix(0.35, 1.0, foliageGrain);
    vec3 sssTint = mix(vec3(0.16, 0.34, 0.06), vec3(0.68, 0.64, 0.12), uSpecies);
    float sssGain = mix(0.42, 0.68, uSpecies);
    color += sssTint * vec3(2.1, 1.45, 0.65) * sss * sssWeight * thinness * sssGain;
  } else if (uSpecies < 0.5 && vHeightFrac > 0.35) {
    // Ciepły poranny blask na łuszczącej się cynamonowej korze górnej części sosny
    vec3 H = normalize(uSunDir + V);
    float barkRim = pow(max(dot(N, H), 0.0), 16.0) * smoothstep(0.36, 0.58, vHeightFrac);
    color += vec3(1.1, 0.48, 0.18) * barkRim * 0.22;
  } else if (uSpecies >= 0.5) {
    vec3 H = normalize(uSunDir + V);
    float birchRim = pow(max(dot(N, H), 0.0), 22.0) * (1.0 - roughness * 0.7);
    color += vec3(1.1, 0.92, 0.70) * birchRim * 0.12;
  }

  // Wolumetryczna mgła dolinowa — IDENTYCZNA z terrain.frag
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

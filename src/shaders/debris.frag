#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec3 vUvPart;
in float vKind;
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
  float v = vUvPart.y;
  float subPart = vUvPart.z;
  float bumpFade = exp(-dist * 0.045);

  vec3 albedo = vec3(0.15);
  float ao = 1.0;
  float specPower = 36.0;
  float specStrength = 0.12;

  if (vKind < 0.5) {
    // === 0: OMSZALY GLAZ NARZUTOWY (skandynawski granit / gnejs z porostami i czapa mchu) ===
    vec3 sp = vLocalPos * 6.5 + vec3(vSeed * 2.3);
    float grainFine = noise3(sp * 3.8);
    float grainMid = noise3(sp * 1.4);
    float gneissVein = smoothstep(0.46, 0.54, sin(vLocalPos.x * 9.0 + vLocalPos.y * 5.0 + grainMid * 3.5 + vSeed));

    float pinkTint = fract(vSeed * 0.37);
    vec3 graniteBase = mix(vec3(0.19, 0.185, 0.18), vec3(0.27, 0.21, 0.185), pinkTint);
    graniteBase = mix(graniteBase * 0.62, graniteBase * 1.32, grainFine);
    graniteBase = mix(graniteBase, vec3(0.36, 0.34, 0.31), gneissVein * 0.35);

    // Rozetki porostow naskalnych (szaro-oliwkowe)
    float lichenNoise = noise3(sp * 1.9 + vec3(7.1));
    float lichenMask = smoothstep(0.60, 0.76, lichenNoise) * smoothstep(-0.1, 0.55, N.y);
    albedo = mix(graniteBase, vec3(0.24, 0.27, 0.20), lichenMask * 0.75);

    // Gruba aksamitna czapa mchu od gory i wilgotnej nasady glazu
    float mossNoise = noise3(vWorldPos * 4.2 + vec3(vSeed));
    float topMoss = smoothstep(0.30, 0.72, N.y + (mossNoise - 0.5) * 0.42);
    float baseMoss = (1.0 - smoothstep(-0.08, 0.22, vLocalPos.y)) * smoothstep(0.32, 0.68, mossNoise);
    float mossMask = clamp(max(topMoss, baseMoss * 0.85), 0.0, 1.0);

    vec3 mossCol = mix(vec3(0.036, 0.095, 0.024), vec3(0.105, 0.210, 0.046), mossNoise);
    albedo = mix(albedo, mossCol, mossMask);

    vec3 bumpVec = vec3(grainFine - 0.5, (mossNoise - 0.5) * 0.6, grainMid - 0.5) * 0.42 * bumpFade;
    N = normalize(N + bumpVec);
    ao = mix(0.55, 1.0, smoothstep(-0.15, 0.35, vLocalPos.y)) * (0.82 + 0.18 * grainMid);
    specStrength = mix(0.22, 0.34, mossMask);
    specPower = mix(28.0, 56.0, grainFine);

  } else if (vKind < 1.5) {
    // === 1: ZWALONY PROCHNIEJACY PIEN (sosna lub brzoza + pas mchu na grzbiecie) ===
    bool isBirchLog = fract(vSeed * 0.413) > 0.64;

    if (subPart > 0.5) {
      // Przelamany, spruchnialy koniec klody ze slojami
      float r = clamp(v, 0.0, 1.0);
      float ringWobble = noise3(vLocalPos * 9.0 + vec3(vSeed)) * 0.08;
      float rings = sin((r + ringWobble) * 44.0) * 0.5 + 0.5;
      vec3 rotWood = mix(vec3(0.13, 0.075, 0.035), vec3(0.26, 0.165, 0.082), rings);
      float heartRot = 1.0 - smoothstep(0.0, 0.38, r);
      albedo = mix(rotWood, vec3(0.065, 0.035, 0.018), heartRot * 0.65);
      ao = 0.72;
    } else {
      vec3 barkCoord = vec3(vLocalPos.x * 2.2, u * 10.0, v * 10.0) + vec3(vSeed * 3.1);
      float barkN = noise3(barkCoord);
      float crack = smoothstep(0.22, 0.68, abs(noise3(barkCoord * 2.1) * 2.0 - 1.0));

      if (isBirchLog) {
        float lent = smoothstep(0.72, 0.86, noise3(vec3(vLocalPos.x * 13.0, u * 4.5, vSeed)));
        vec3 bCol = mix(vec3(0.62, 0.60, 0.55), vec3(0.78, 0.76, 0.71), barkN);
        bCol = mix(bCol, vec3(0.07, 0.065, 0.06), lent * 0.88);
        float peel = smoothstep(0.64, 0.76, noise3(barkCoord * 0.85 + vec3(4.2)));
        albedo = mix(bCol, vec3(0.14, 0.085, 0.045), peel * 0.85);
      } else {
        vec3 darkBark = mix(vec3(0.032, 0.022, 0.016), vec3(0.125, 0.085, 0.058), crack);
        float rotPatch = smoothstep(0.58, 0.78, barkN);
        albedo = mix(darkBark, vec3(0.18, 0.095, 0.042), rotPatch * 0.55);
      }

      // Gruby kobierzec lesnego mchu wzdluz gornej powierzchni lezacego pnia
      float mossN = noise3(vWorldPos * 4.6 + vec3(vSeed));
      float logMoss = smoothstep(0.34, 0.74, N.y + (mossN - 0.5) * 0.45);
      vec3 mossCol = mix(vec3(0.038, 0.102, 0.026), vec3(0.112, 0.220, 0.048), mossN);
      albedo = mix(albedo, mossCol, logMoss * 0.92);

      N = normalize(N + vec3(0.0, (crack - 0.5) * 0.35, (barkN - 0.5) * 0.35) * bumpFade);
      ao = mix(0.48, 1.0, N.y * 0.5 + 0.5);
      specStrength = mix(0.10, 0.30, logMoss);
    }

  } else if (vKind < 2.5) {
    // === 2: SCIETY LUB ZLAMANY PIENIEK ZE SLOJAMI ROCZNYMI I MCHEM U NASADY ===
    if (subPart > 0.5) {
      float r = clamp(v, 0.0, 1.0);
      float angle = u * 6.2831853;
      float wobble = noise3(vec3(cos(angle) * 2.2, sin(angle) * 2.2, vSeed)) * 0.055;
      float rw = max(0.0, r + wobble);

      float ringWave = sin(rw * 68.0);
      float lateWood = smoothstep(-0.2, 0.75, ringWave);

      vec3 sapWood = mix(vec3(0.46, 0.34, 0.19), vec3(0.30, 0.20, 0.10), lateWood);
      vec3 heartWood = mix(vec3(0.32, 0.19, 0.095), vec3(0.19, 0.105, 0.048), lateWood);
      float heartMask = 1.0 - smoothstep(0.42, 0.62, rw);
      vec3 woodCol = mix(sapWood, heartWood, heartMask);

      float radialCrack = smoothstep(0.94, 0.995, cos(angle * 3.0 + vSeed * 4.0 + rw * 2.5)) * smoothstep(0.12, 0.5, rw);
      woodCol = mix(woodCol, vec3(0.035, 0.022, 0.014), radialCrack * 0.85);

      float weatherAge = fract(vSeed * 0.61);
      woodCol = mix(woodCol, vec3(0.24, 0.22, 0.19), weatherAge * 0.42);

      float barkRim = smoothstep(0.88, 0.96, r);
      albedo = mix(woodCol, vec3(0.075, 0.052, 0.036), barkRim);

      N = normalize(N + vec3(cos(angle), 0.0, sin(angle)) * ringWave * 0.18 * bumpFade);
      ao = mix(0.82, 0.98, r);
      specStrength = 0.16;
    } else {
      vec3 cyl = vec3(cos(u * 6.28318) * 3.2, v * 4.2, sin(u * 6.28318) * 3.2) + vec3(vSeed);
      float ridge = abs(noise3(cyl * 1.8) * 2.0 - 1.0);
      vec3 bark = mix(vec3(0.030, 0.020, 0.015), vec3(0.135, 0.095, 0.068), smoothstep(0.12, 0.62, ridge));

      float mossBase = (1.0 - smoothstep(0.05, 0.58, v)) * smoothstep(0.32, 0.70, noise3(cyl * 2.1));
      albedo = mix(bark, vec3(0.048, 0.135, 0.030), mossBase * 0.88);
      ao = mix(0.52, 0.96, v);
    }

  } else if (vKind < 3.5) {
    // === 3: ROZWIDLONA SUCHA GALAZKA NA IGLIWIU ===
    float n = noise3(vLocalPos * 18.0 + vec3(vSeed));
    vec3 dryBark = mix(vec3(0.095, 0.068, 0.045), vec3(0.21, 0.165, 0.12), n);
    float greyLichen = smoothstep(0.58, 0.82, noise3(vLocalPos * 9.0 + vec3(vSeed * 2.0)));
    albedo = mix(dryBark, vec3(0.28, 0.27, 0.23), greyLichen * 0.55);
    ao = mix(0.65, 1.0, N.y * 0.5 + 0.5);
    specStrength = 0.08;

  } else {
    // === 4: SZYSZKA SOSNOWA (spiralny uklad lusek Fibonacciego 3D) ===
    float angle = atan(vLocalPos.z, vLocalPos.x);
    float h = clamp(v, 0.0, 1.0);
    float sA = sin(angle * 5.0 + h * 22.0);
    float sB = sin(angle * 8.0 - h * 22.0);
    float scaleCell = sA * sB;
    float scaleTip = smoothstep(-0.15, 0.65, scaleCell);
    float crevice = 1.0 - smoothstep(-0.65, -0.05, scaleCell);

    vec3 deepInside = vec3(0.028, 0.016, 0.009);
    vec3 scaleBody = vec3(0.155, 0.088, 0.042);
    vec3 umboTip = vec3(0.29, 0.185, 0.095);

    albedo = mix(scaleBody, umboTip, scaleTip * 0.85);
    albedo = mix(albedo, deepInside, crevice * 0.88);

    vec3 radialOut = normalize(vec3(vLocalPos.x, 0.25, vLocalPos.z) + vec3(0.0001));
    N = normalize(N + radialOut * (scaleCell * 0.45) * bumpFade);
    ao = mix(0.45, 1.0, 1.0 - crevice * 0.65);
    specStrength = 0.18;
  }

  // Cienie od koron i pni z tekstury uCanopyTex (spojne z runem i terenem)
  vec2 sunProj = uSunDir.xz / max(uSunDir.y, 0.11);
  float crownHitLow = texture(uCanopyTex, (vWorldPos.xz + sunProj * 9.5) / uWorldSize).r;
  float crownHitHigh = texture(uCanopyTex, (vWorldPos.xz + sunProj * 14.5) / uWorldSize).r;
  float trunkHit = texture(uCanopyTex, (vWorldPos.xz + sunProj * 2.0) / uWorldSize).g;
  float canopyShadow = 1.0 - clamp(crownHitLow * 0.50 + crownHitHigh * 0.55 + trunkHit * 0.74, 0.0, 0.86);

  float NdotL = max(dot(N, uSunDir), 0.0);
  vec3 sunRadiance = vec3(2.65, 1.78, 0.94) * canopyShadow;
  vec3 skyAmbient = mix(vec3(0.050, 0.064, 0.052), vec3(0.115, 0.168, 0.25), N.y * 0.5 + 0.5);

  vec3 color = albedo * (sunRadiance * NdotL * (0.45 + 0.55 * ao) + skyAmbient * ao);

  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), specPower) * specStrength * canopyShadow * exp(-dist * 0.04);
  color += vec3(1.65, 1.40, 1.02) * spec * 0.35;

  // Identyczna poranna mgla dolinowa jak w terrain.frag i flora.frag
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

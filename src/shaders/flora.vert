#version 300 es
layout(location = 0) in vec3 aFloraPos;
layout(location = 1) in vec3 aFloraNormal;
layout(location = 2) in vec2 aFloraUv;
layout(location = 3) in vec4 aFloraInstPosScale;
layout(location = 4) in vec3 aFloraInstMeta;

uniform mat4 uViewProj;
uniform vec2 uTileOffset;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uWindStrength;
uniform float uFloraDensity;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vSpecies;
out float vSeed;

void main() {
  vec3 baseWorld = vec3(
    aFloraInstPosScale.x + uTileOffset.x,
    aFloraInstPosScale.y,
    aFloraInstPosScale.z + uTileOffset.y
  );

  float yaw = aFloraInstMeta.x;
  float species = aFloraInstMeta.y;
  float seed = aFloraInstMeta.z;

  // Płynne wygaszanie dalekich roślin oraz obsługa suwaka gęstości runa (60 FPS)
  float dist = distance(uCamPos, baseWorld);
  float maxRange = species < 0.5 ? 96.0 : 84.0;
  float distScale = smoothstep(maxRange, maxRange - 24.0, dist);
  float densityGate = step(fract(seed * 0.1731), clamp(uFloraDensity, 0.0, 1.0));
  float lushScale = mix(0.82, 1.16, clamp(uFloraDensity, 0.0, 1.4) / 1.4);
  float finalScale = aFloraInstPosScale.w * distScale * densityGate * lushScale;

  if (finalScale <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec3 p = aFloraPos * finalScale;
  float c = cos(yaw);
  float s = sin(yaw);
  vec3 rotP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  vec3 rotN = normalize(vec3(
    c * aFloraNormal.x - s * aFloraNormal.z,
    aFloraNormal.y,
    s * aFloraNormal.x + c * aFloraNormal.z
  ));

  float tipFactor = aFloraUv.y * aFloraUv.y;

  // Fale porannego wiatru przechodzące przez runo
  float wavePhase = uTime * 1.9 + baseWorld.x * 0.22 + baseWorld.z * 0.17 + seed * 3.1;
  float flex = (species > 0.5 && species < 1.5) ? 0.075 : (species < 0.5 ? 0.055 : 0.024);
  float gust = sin(wavePhase) + 0.45 * sin(wavePhase * 2.3 + aFloraPos.x * 4.0);
  rotP.x += gust * flex * tipFactor * uWindStrength;
  rotP.z += cos(wavePhase * 0.87) * flex * 0.7 * tipFactor * uWindStrength;

  // Naturalne rozchylanie paproci, traw i krzewinek pod nogami idącego grzybiarza
  vec2 away = baseWorld.xz + rotP.xz - uCamPos.xz;
  float dFeet = length(away);
  float verticalProx = 1.0 - smoothstep(0.4, 2.3, abs((uCamPos.y - 1.2) - baseWorld.y));
  if (dFeet < 0.85 && dFeet > 0.001 && verticalProx > 0.01) {
    float push = (1.0 - dFeet / 0.85) * verticalProx * tipFactor * 0.28;
    vec2 pushDir = away / dFeet;
    rotP.x += pushDir.x * push;
    rotP.z += pushDir.y * push;
    rotP.y -= push * 0.35;
  }

  vec3 wp = baseWorld + rotP;
  vWorldPos = wp;
  vNormal = rotN;
  vUv = aFloraUv;
  vSpecies = species;
  vSeed = seed;

  gl_Position = uViewProj * vec4(wp, 1.0);
}

#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aPart;

layout(location = 3) in vec3 aInstPos;
layout(location = 4) in vec2 aInstScale;
layout(location = 5) in float aInstRot;
layout(location = 6) in float aInstPhase;

uniform mat4 uViewProj;
uniform vec2 uTileOffset;
uniform float uTime;
uniform float uSpecies;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vLocalPos;
out float vPart;
out float vHeightFrac;
out float vHeightMeters;
out float vPhase;

void main() {
  float baseH = mix(18.0, 13.0, uSpecies);
  float heightFrac = clamp(aPos.y / baseH, 0.0, 1.0);

  vec3 scaled = vec3(aPos.x * aInstScale.y, aPos.y * aInstScale.x, aPos.z * aInstScale.y);

  float c = cos(aInstRot);
  float s = sin(aInstRot);
  vec3 rotPos = vec3(
    scaled.x * c - scaled.z * s,
    scaled.y,
    scaled.x * s + scaled.z * c
  );

  vec3 wp = rotPos + aInstPos + vec3(uTileOffset.x, 0.0, uTileOffset.y);

  // Kołysanie na porannym wietrze — zakotwiczone w ziemi, mocniejsze w koronach i u smukłych brzóz
  float gustPhase = (aInstPos.x + uTileOffset.x) * 0.045 + (aInstPos.z + uTileOffset.y) * 0.032;
  float gust = 0.65 + 0.35 * sin(uTime * 0.42 + gustPhase);
  float swaySpeed = mix(0.85, 1.32, uSpecies);
  float swayAmp = mix(0.28, 0.48, uSpecies) * aInstScale.x;
  float swayCurve = heightFrac * heightFrac * (0.45 + 0.55 * heightFrac);

  float windX = sin(uTime * swaySpeed + aInstPhase + gustPhase * 0.5) * 0.72
              + sin(uTime * swaySpeed * 2.13 + aInstPhase * 1.7) * 0.28;
  float windZ = cos(uTime * swaySpeed * 0.87 + aInstPhase * 1.3 + gustPhase * 0.3) * 0.65
              + sin(uTime * swaySpeed * 1.71 + aInstPhase * 0.9) * 0.35;

  wp.x += windX * swayCurve * swayAmp * gust;
  wp.z += windZ * swayCurve * swayAmp * 0.75 * gust;

  // Drobne drżenie igliwia i przewieszających się liści brzozy
  if (aPart > 0.5) {
    float leafAmp = mix(0.035, 0.085, uSpecies) * gust;
    float leafFreq = mix(2.3, 3.8, uSpecies);
    float lf = sin(uTime * leafFreq + aInstPhase * 3.1 + aPos.x * 2.2 + aPos.z * 2.6 + aPos.y * 1.5);
    wp.x += lf * leafAmp;
    wp.y += cos(uTime * (leafFreq * 1.17) + aInstPhase * 2.4 + aPos.x * 3.1) * leafAmp * 0.65;
    wp.z += sin(uTime * (leafFreq * 0.93) + aInstPhase * 1.9 + aPos.z * 2.9) * leafAmp;
  }

  vec3 invScaledN = vec3(
    aNormal.x / max(aInstScale.y, 0.01),
    aNormal.y / max(aInstScale.x, 0.01),
    aNormal.z / max(aInstScale.y, 0.01)
  );
  vec3 worldNormal = normalize(vec3(
    invScaledN.x * c - invScaledN.z * s,
    invScaledN.y,
    invScaledN.x * s + invScaledN.z * c
  ));

  vWorldPos = wp;
  vNormal = worldNormal;
  vLocalPos = aPos;
  vPart = aPart;
  vHeightFrac = heightFrac;
  vHeightMeters = scaled.y;
  vPhase = aInstPhase;

  gl_Position = uViewProj * vec4(wp, 1.0);
}

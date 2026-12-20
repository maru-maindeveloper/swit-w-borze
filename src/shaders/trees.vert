#version 300 es
layout(location = 0) in vec3 aLocalPos;
layout(location = 1) in vec3 aLocalNormal;
layout(location = 2) in vec3 aBarkParam;
layout(location = 3) in vec2 aTubeCoord;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec2 aInstRotSeed;

uniform mat4 uViewProj;
uniform vec2 uTileOffset;
uniform float uTime;
uniform float uWindStrength;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vBarkParam;
out vec2 vTubeCoord;
out float vTreeY;
out float vSeed;

void main() {
  float scale = aInstPosScale.w;
  float yaw = aInstRotSeed.x;
  float seed = aInstRotSeed.y;

  vec3 p = aLocalPos * scale;
  float c = cos(yaw);
  float s = sin(yaw);

  vec3 rotP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  vec3 rotN = normalize(vec3(c * aLocalNormal.x - s * aLocalNormal.z, aLocalNormal.y, s * aLocalNormal.x + c * aLocalNormal.z));

  vec3 baseWorld = vec3(aInstPosScale.x + uTileOffset.x, aInstPosScale.y, aInstPosScale.z + uTileOffset.y);

  // Kołysanie koron i smukłych pni na wietrze
  float h01 = aBarkParam.y;
  float isFoliage = (aBarkParam.x > 0.5 && aBarkParam.x < 1.5) || (aBarkParam.x > 2.5) ? 1.0 : 0.0;
  float birchFlex = aBarkParam.x > 1.5 ? 1.45 : 1.0;

  float phase = uTime * 1.35 + seed * 6.1 + baseWorld.x * 0.06 + baseWorld.z * 0.05;
  float trunkBend = pow(h01, 2.2) * 0.16 * uWindStrength * birchFlex;
  rotP.x += sin(phase) * trunkBend;
  rotP.z += cos(phase * 0.83) * trunkBend * 0.65;

  if (isFoliage > 0.5) {
    float flutter = sin(uTime * 3.4 + seed * 17.0 + p.x * 2.3 + p.z * 2.1) * 0.045 * uWindStrength * birchFlex;
    rotP.x += flutter;
    rotP.y += flutter * 0.45;
  }

  vec3 wp = baseWorld + rotP;
  vWorldPos = wp;
  vNormal = rotN;
  vBarkParam = aBarkParam;
  vTubeCoord = aTubeCoord;
  vTreeY = aLocalPos.y;
  vSeed = seed;

  gl_Position = uViewProj * vec4(wp, 1.0);
}

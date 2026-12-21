#version 300 es
layout(location = 0) in vec3 aMushPos;
layout(location = 1) in vec3 aMushNormal;
layout(location = 2) in vec3 aMushUvPart;
layout(location = 3) in vec4 aMushInstPosScale;
layout(location = 4) in vec4 aMushInstRotMeta;

uniform mat4 uViewProj;
uniform vec2 uTileOffset;
uniform vec3 uCamPos;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec3 vUvPart;
out float vSpecies;
out float vSeed;

void main() {
  vec3 baseWorld = vec3(
    aMushInstPosScale.x + uTileOffset.x,
    aMushInstPosScale.y,
    aMushInstPosScale.z + uTileOffset.y
  );

  float scale = aMushInstPosScale.w;
  float yaw = aMushInstRotMeta.x;
  float tilt = aMushInstRotMeta.y;
  float species = aMushInstRotMeta.z;
  float seed = aMushInstRotMeta.w;

  float dist = distance(uCamPos, baseWorld);
  float maxRange = 64.0;
  float distFade = smoothstep(maxRange, maxRange - 14.0, dist);
  float finalScale = scale * distFade;

  if (finalScale <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec3 lp = aMushPos;
  vec3 ln = aMushNormal;

  float maturity = fract(seed * 0.293);
  if (aMushUvPart.z > 0.5) {
    float capSpread = mix(0.86, 1.18, maturity);
    float capWave = 1.0 + 0.06 * sin(aMushUvPart.x * 18.8495 + seed * 3.1);
    lp.x *= capSpread * capWave;
    lp.z *= capSpread * capWave;
  }

  vec3 p = lp * finalScale;

  float ct = cos(tilt);
  float st = sin(tilt);
  vec3 tiltP = vec3(p.x * ct - p.y * st, p.x * st + p.y * ct, p.z);
  vec3 tiltN = vec3(ln.x * ct - ln.y * st, ln.x * st + ln.y * ct, ln.z);

  float cy = cos(yaw);
  float syw = sin(yaw);
  vec3 rotP = vec3(cy * tiltP.x - syw * tiltP.z, tiltP.y, syw * tiltP.x + cy * tiltP.z);
  vec3 rotN = normalize(vec3(cy * tiltN.x - syw * tiltN.z, tiltN.y, syw * tiltN.x + cy * tiltN.z));

  vec3 wp = baseWorld + rotP;
  vWorldPos = wp;
  vLocalPos = aMushPos;
  vNormal = rotN;
  vUvPart = aMushUvPart;
  vSpecies = species;
  vSeed = seed;

  gl_Position = uViewProj * vec4(wp, 1.0);
}

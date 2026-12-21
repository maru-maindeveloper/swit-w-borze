#version 300 es
layout(location = 0) in vec3 aDebrisPos;
layout(location = 1) in vec3 aDebrisNormal;
layout(location = 2) in vec3 aDebrisUvPart;
layout(location = 3) in vec4 aDebrisInstPosScale;
layout(location = 4) in vec4 aDebrisInstRotMeta;

uniform mat4 uViewProj;
uniform vec2 uTileOffset;
uniform vec3 uCamPos;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec3 vUvPart;
out float vKind;
out float vSeed;

void main() {
  vec3 baseWorld = vec3(
    aDebrisInstPosScale.x + uTileOffset.x,
    aDebrisInstPosScale.y,
    aDebrisInstPosScale.z + uTileOffset.y
  );

  float scale = aDebrisInstPosScale.w;
  float yaw = aDebrisInstRotMeta.x;
  float tilt = aDebrisInstRotMeta.y;
  float kind = aDebrisInstRotMeta.z;
  float seed = aDebrisInstRotMeta.w;

  float dist = distance(uCamPos, baseWorld);
  float maxRange = kind < 2.5 ? 210.0 : 54.0;
  float distFade = smoothstep(maxRange, maxRange - (kind < 2.5 ? 32.0 : 12.0), dist);
  float finalScale = scale * distFade;

  if (finalScale <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec3 lp = aDebrisPos;
  vec3 ln = aDebrisNormal;

  // Morfowanie ksztaltu glazu narzutowego per instancja (unikalne bryly polodowcowe)
  if (kind < 0.5) {
    float sx = 1.0 + 0.24 * sin(seed * 3.17);
    float sy = 0.86 + 0.22 * cos(seed * 5.11);
    float sz = 1.0 + 0.24 * cos(seed * 2.43);
    float warp = 1.0 + 0.13 * sin(lp.x * 4.3 + seed * 1.9) * cos(lp.z * 3.8 - seed * 2.7);
    lp = vec3(lp.x * sx, lp.y * sy, lp.z * sz) * warp;
    ln = normalize(vec3(ln.x / sx, ln.y / sy, ln.z / sz));
  }

  vec3 p = lp * finalScale;

  // Pochylenie wzdluzne (dopasowanie klod i glazow do stoku moreny)
  float ct = cos(tilt);
  float st = sin(tilt);
  vec3 tiltP = vec3(p.x * ct - p.y * st, p.x * st + p.y * ct, p.z);
  vec3 tiltN = vec3(ln.x * ct - ln.y * st, ln.x * st + ln.y * ct, ln.z);

  // Obrot wokol osi Y
  float cy = cos(yaw);
  float syw = sin(yaw);
  vec3 rotP = vec3(cy * tiltP.x - syw * tiltP.z, tiltP.y, syw * tiltP.x + cy * tiltP.z);
  vec3 rotN = normalize(vec3(cy * tiltN.x - syw * tiltN.z, tiltN.y, syw * tiltN.x + cy * tiltN.z));

  vec3 wp = baseWorld + rotP;
  vWorldPos = wp;
  vLocalPos = aDebrisPos;
  vNormal = rotN;
  vUvPart = aDebrisUvPart;
  vKind = kind;
  vSeed = seed;

  gl_Position = uViewProj * vec4(wp, 1.0);
}

#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aBiome;

uniform mat4 uViewProj;
uniform vec2 uTileOffset;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vBiome;

void main() {
  vec3 wp = vec3(aPos.x + uTileOffset.x, aPos.y, aPos.z + uTileOffset.y);
  vWorldPos = wp;
  vNormal = aNormal;
  vBiome = aBiome;
  gl_Position = uViewProj * vec4(wp, 1.0);
}

#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

float ihash(ivec2 p, int per) {
  ivec2 w = ivec2(p.x & (per - 1), p.y & (per - 1));
  int n = w.x * 374761393 + w.y * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return float((n ^ (n >> 16)) & 65535) / 65535.0;
}

float pnoise(vec2 uv, int per) {
  vec2 g = uv * float(per);
  ivec2 i = ivec2(floor(g));
  vec2 f = fract(g);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = ihash(i, per);
  float b = ihash(i + ivec2(1, 0), per);
  float c = ihash(i + ivec2(0, 1), per);
  float d = ihash(i + ivec2(1, 1), per);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  // R: Poduszki mchu (rokietnik / bielistka)
  float mossCushion = pnoise(vUv, 16) * 0.55 + pnoise(vUv, 32) * 0.30 + pnoise(vUv, 64) * 0.15;
  mossCushion = smoothstep(0.25, 0.85, mossCushion);

  // G: Krzyżujące się sosnowe igliwie
  float n1 = pnoise(vec2(vUv.x * 4.0 + vUv.y, vUv.y - vUv.x * 0.5), 64);
  float n2 = pnoise(vec2(vUv.x - vUv.y * 3.0, vUv.y * 3.0 + vUv.x), 64);
  float needles = clamp((n1 + n2) * 0.55, 0.0, 1.0);

  // B: Ziarna piaszczysto-gliniastej moreny i drobny żwirek
  float sandGrain = pnoise(vUv, 128) * 0.65 + pnoise(vUv, 64) * 0.35;

  // A: Złożona mapa mikro-wysokości do cieniowania bump 3D
  float microH = mossCushion * 0.50 + needles * 0.30 + sandGrain * 0.20;
  fragColor = vec4(mossCushion, needles, sandGrain, microH);
}

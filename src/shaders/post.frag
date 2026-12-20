#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneColor;
uniform sampler2D uSceneDepth;
uniform vec2 uSunScreenUv;
uniform float uGodRayWeight;

float interleavedGradientNoise(vec2 pix) {
  return fract(52.9829189 * fract(dot(pix, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec3 baseCol = texture(uSceneColor, vUv).rgb;

  if (uGodRayWeight > 0.002) {
    vec2 toSun = uSunScreenUv - vUv;
    float distToSun = length(toSun);
    vec2 rayDelta = (toSun / max(distToSun, 0.0001)) * min(distToSun, 0.78) / 32.0;

    float jitter = interleavedGradientNoise(gl_FragCoord.xy);
    vec2 sampleUv = vUv + rayDelta * jitter;

    float shaftAccum = 0.0;
    float illuminationDecay = 1.0;

    for (int i = 0; i < 32; i++) {
      sampleUv += rayDelta;
      if (sampleUv.x >= 0.0 && sampleUv.x <= 1.0 && sampleUv.y >= 0.0 && sampleUv.y <= 1.0) {
        float d = texture(uSceneDepth, sampleUv).r;
        float skyOpening = step(0.9997, d);
        vec3 sCol = texture(uSceneColor, sampleUv).rgb;
        float luma = dot(sCol, vec3(0.35, 0.45, 0.20));
        shaftAccum += skyOpening * luma * illuminationDecay;
      }
      illuminationDecay *= 0.955;
    }

    float radialFalloff = exp(-distToSun * 1.45);
    float rays = (shaftAccum / 32.0) * uGodRayWeight * (0.45 + 0.85 * radialFalloff);

    vec3 shaftColor = vec3(1.06, 0.78, 0.44) * rays;
    baseCol = 1.0 - (1.0 - baseCol) * (1.0 - clamp(shaftColor, 0.0, 0.82));
  }

  vec2 centered = vUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.24;
  fragColor = vec4(baseCol * vig, 1.0);
}

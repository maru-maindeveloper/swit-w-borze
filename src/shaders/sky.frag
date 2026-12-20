#version 300 es
precision highp float;
in vec2 vNdc;
out vec4 fragColor;

uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec2 uTanFovAspect;
uniform vec3 uSunDir;

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 ray = normalize(
    uCamForward +
    vNdc.x * uTanFovAspect.x * uCamRight +
    vNdc.y * uTanFovAspect.y * uCamUp
  );

  float up = clamp(ray.y, -0.15, 1.0);
  float sunDot = max(dot(ray, uSunDir), 0.0);

  // Sierpniowy poranek ~07:15: chłodny błękit w zenicie, złoto-morelowa mgiełka nad horyzontem
  vec3 zenithCol = vec3(0.16, 0.34, 0.68);
  vec3 horizonCol = vec3(0.76, 0.72, 0.64);
  vec3 warmGlow = vec3(1.15, 0.72, 0.36);

  float hFactor = pow(1.0 - max(up, 0.0), 3.4);
  vec3 sky = mix(zenithCol, horizonCol, hFactor);
  sky += warmGlow * pow(sunDot, 5.0) * (0.45 + 0.55 * hFactor);
  sky += vec3(1.6, 1.15, 0.65) * pow(sunDot, 48.0) * 0.9;

  // Tarcza niskiego porannego słońca
  float sunDisc = smoothstep(0.99935, 0.99975, dot(ray, uSunDir));
  sky += vec3(5.5, 4.2, 2.4) * sunDisc;

  // Dolna półsfera w kolorze przyziemnej mgły
  vec3 mistBase = mix(vec3(0.55, 0.60, 0.62), vec3(0.95, 0.76, 0.52), pow(sunDot, 4.0));
  if (ray.y < 0.0) {
    sky = mix(sky, mistBase, clamp(-ray.y * 6.0, 0.0, 1.0));
  }

  vec3 mapped = pow(acesFilm(sky), vec3(1.0 / 2.2));
  fragColor = vec4(mapped, 1.0);
}

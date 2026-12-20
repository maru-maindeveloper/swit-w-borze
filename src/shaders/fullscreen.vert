#version 300 es
precision highp float;

out vec2 vUv;

// Attribute-less full-screen triangle (covers clip space [-1, 1] with 3 vertices).
void main() {
  vec2 pos = vec2(
    float((gl_VertexID << 1) & 2),
    float(gl_VertexID & 2)
  );
  vUv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}

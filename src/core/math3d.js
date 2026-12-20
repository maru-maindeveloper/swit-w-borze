export function vec3Normalize(x, y, z) {
  const len = Math.hypot(x, y, z) || 1.0;
  return [x / len, y / len, z / len];
}

export function vec3Cross(ax, ay, az, bx, by, bz) {
  return [
    ay * bz - az * by,
    az * bx - ax * bz,
    ax * by - ay * bx
  ];
}

export function mat4Perspective(out, fovyRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovyRad * 0.5);
  const nf = 1.0 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1.0;
  out[14] = (2.0 * far * near) * nf;
  return out;
}

export function mat4LookAt(out, eye, target, up) {
  const zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const z = vec3Normalize(zx, zy, zz);
  const xRaw = vec3Cross(up[0], up[1], up[2], z[0], z[1], z[2]);
  const x = vec3Normalize(xRaw[0], xRaw[1], xRaw[2]);
  const y = vec3Cross(z[0], z[1], z[2], x[0], x[1], x[2]);

  out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
  out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
  out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
  out[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
  out[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
  out[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4Multiply(out, a, b) {
  for (let j = 0; j < 4; j++) {
    const bj0 = b[j * 4], bj1 = b[j * 4 + 1], bj2 = b[j * 4 + 2], bj3 = b[j * 4 + 3];
    for (let i = 0; i < 4; i++) {
      out[j * 4 + i] =
        a[i] * bj0 +
        a[4 + i] * bj1 +
        a[8 + i] * bj2 +
        a[12 + i] * bj3;
    }
  }
  return out;
}

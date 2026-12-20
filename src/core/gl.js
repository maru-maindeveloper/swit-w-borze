export function initGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true });
  if (!gl) throw new Error('WebGL2 jest niedostępny w tej przeglądarce.');
  return gl;
}

export function loadShaderSource(name) {
  if (typeof window !== 'undefined' && window.__SHADERS__ && window.__SHADERS__[name]) {
    return Promise.resolve(window.__SHADERS__[name]);
  }
  return fetch('./src/shaders/' + name).then(r => {
    if (!r.ok) throw new Error('Nie można wczytać shadera: ' + name);
    return r.text();
  });
}

export function compileShader(gl, type, source, label) {
  const cleanSrc = source.trimStart();
  const sh = gl.createShader(type);
  gl.shaderSource(sh, cleanSrc);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    console.error('[BLAD SHADERA ' + label + ']:\n' + log);
    gl.deleteShader(sh);
    throw new Error('Kompilacja shadera ' + label + ' nie powiodła się: ' + log);
  }
  return sh;
}

export function createProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, label + '.vert');
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, label + '.frag');
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    console.error('[BLAD LINKOWANIA ' + label + ']:\n' + log);
    throw new Error('Linkowanie programu ' + label + ' nie powiodło się: ' + log);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

// GPU Bake-on-Load: bezszwowa tekstura 512x512 runa leśnego (mech, igliwie, piasek, mikro-wysokość)
export function bakeProceduralFloorTexture(gl, bakeVs, bakeFs) {
  const size = 512;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  const prog = createProgram(gl, bakeVs, bakeFs, 'bake_floor');
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.viewport(0, 0, size, size);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(prog);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.generateMipmap(gl.TEXTURE_2D);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteVertexArray(vao);
  gl.deleteProgram(prog);
  return tex;
}

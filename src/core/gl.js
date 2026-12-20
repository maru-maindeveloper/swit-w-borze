export function initGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true });
  if (!gl) throw new Error('WebGL2 jest niedostepny w tej przegladarce.');
  return gl;
}

export function loadShaderSource(name) {
  if (typeof window !== 'undefined' && window.__SHADERS__ && window.__SHADERS__[name]) {
    return Promise.resolve(window.__SHADERS__[name]);
  }
  return fetch('./src/shaders/' + name).then((r) => {
    if (!r.ok) throw new Error('Nie mozna wczytac shadera: ' + name);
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
    console.error('BLAD SHADERA ' + label + ':\n' + log);
    gl.deleteShader(sh);
    throw new Error('Kompilacja shadera ' + label + ' nie powiodla sie: ' + log);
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
    console.error('BLAD LINKOWANIA ' + label + ':\n' + log);
    throw new Error('Linkowanie programu ' + label + ' nie powiodlo sie: ' + log);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

function setTexParams(gl, wrapMode, minFilter, magFilter) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapMode);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapMode);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magFilter);
}

export function bakeProceduralFloorTexture(gl, bakeVs, bakeFs) {
  const size = 512;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  setTexParams(gl, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);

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

export function createSceneFramebuffer(gl, width, height) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);

  const colorTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, colorTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  setTexParams(gl, gl.CLAMP_TO_EDGE, gl.LINEAR, gl.LINEAR);

  const depthTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depthTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  setTexParams(gl, gl.CLAMP_TO_EDGE, gl.NEAREST, gl.NEAREST);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);

  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('Niekompletny Scene FBO: ' + status);
  }

  return {
    fbo,
    colorTex,
    depthTex,
    width: w,
    height: h,
    resize(newW, newH) {
      const nw = Math.max(1, newW);
      const nh = Math.max(1, newH);
      if (nw === this.width && nh === this.height) return;
      this.width = nw;
      this.height = nh;
      gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, nw, nh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, nw, nh, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  };
}

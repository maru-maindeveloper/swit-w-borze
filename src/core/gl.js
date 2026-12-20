/**
 * WebGL2 core utilities with detailed shader error line reporting.
 */

export function initGL(canvas, options = {}) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
    ...options,
  });

  if (!gl) {
    console.error('[GL] WebGL2 is not supported in this browser or context.');
    return null;
  }

  return gl;
}

/**
 * Formats shader source with line numbers and highlights error lines parsed from the compiler log.
 */
function formatShaderError(name, typeLabel, source, log) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const errorLines = new Set();

  // Matches standard ANGLE/WebGL2/GLSL error formats such as:
  // "ERROR: 0:42: 'foo' : undeclared identifier"
  const lineRegex = /ERROR:\s*\d+:(\d+):/gi;
  let match;
  while ((match = lineRegex.exec(log)) !== null) {
    errorLines.add(parseInt(match[1], 10));
  }

  const parts = [
    `[GL] ${typeLabel} shader compilation failed: ${name}`,
    `Compiler log:\n${log.trim()}`,
    '--- Source with line numbers ---',
  ];

  const width = String(lines.length).length;
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const isErr = errorLines.has(lineNo);
    const marker = isErr ? '>>>' : '   ';
    const num = String(lineNo).padStart(width, ' ');
    parts.push(`${marker} ${num} | ${lines[i]}`);
  }

  return {
    message: parts.join('\n'),
    errorLines: Array.from(errorLines).sort((a, b) => a - b),
  };
}

export function compileShader(gl, type, source, name = 'unnamed') {
  const shader = gl.createShader(type);
  const typeLabel = type === gl.VERTEX_SHADER ? 'VERTEX' : 'FRAGMENT';

  if (!shader) {
    console.error(`[GL] Failed to allocate ${typeLabel} shader object for "${name}".`);
    return null;
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown compilation error';
    const formatted = formatShaderError(name, typeLabel, source, log);
    console.error(formatted.message);
    if (formatted.errorLines.length > 0) {
      const lines = source.replace(/\r\n/g, '\n').split('\n');
      for (const ln of formatted.errorLines) {
        const text = lines[ln - 1] ?? '<EOF>';
        console.error(`[GL] ${name}:${ln} -> ${text.trim()}`);
      }
    }
    gl.deleteShader(shader);
    return null;
  }

  return shader;
}

export function createProgram(gl, vertSrc, fragSrc, name = 'program') {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSrc, `${name}.vert`);
  if (!vert) return null;

  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc, `${name}.frag`);
  if (!frag) {
    gl.deleteShader(vert);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    console.error(`[GL] Failed to allocate WebGLProgram "${name}".`);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }

  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);

  // Shaders can be safely detached and deleted after linking.
  gl.detachShader(program, vert);
  gl.detachShader(program, frag);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'Unknown link error';
    console.error(`[GL] Program link failed: ${name}\n${log.trim()}`);
    gl.deleteProgram(program);
    return null;
  }

  return program;
}

export function resizeCanvas(gl, dprCap = 2) {
  const canvas = gl.canvas;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    return true;
  }
  return false;
}

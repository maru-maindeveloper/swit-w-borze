import { initGL, createProgram, resizeCanvas } from './core/gl.js';
import { loadShader } from './core/shaders.js';

function showFallbackError(message) {
  console.error(`[App] ${message}`);
  const div = document.createElement('div');
  div.className = 'fallback-error';
  div.textContent = message;
  document.body.appendChild(div);
}

async function start() {
  const canvas = document.getElementById('scene');
  if (!canvas) {
    showFallbackError('Brak elementu <canvas id="scene">.');
    return;
  }

  const gl = initGL(canvas);
  if (!gl) {
    showFallbackError('Ta przeglądarka nie obsługuje WebGL2 wymaganego do uruchomienia „Świt w Borze”.');
    return;
  }

  let vertSrc;
  let fragSrc;
  try {
    [vertSrc, fragSrc] = await Promise.all([
      loadShader('shaders/fullscreen.vert'),
      loadShader('shaders/sky.frag'),
    ]);
  } catch (err) {
    showFallbackError(err instanceof Error ? err.message : String(err));
    return;
  }

  const program = createProgram(gl, vertSrc, fragSrc, 'sky');
  if (!program) {
    showFallbackError('Błąd kompilacji shadera nieba. Sprawdź konsolę (DevTools).');
    return;
  }

  const vao = gl.createVertexArray();
  const uResolution = gl.getUniformLocation(program, 'uResolution');
  const uTime = gl.getUniformLocation(program, 'uTime');

  let contextLost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    console.error('[GL] WebGL2 context lost.');
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    console.info('[GL] WebGL2 context restored — reloading.');
    window.location.reload();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
    }
  });

  const handleResize = () => resizeCanvas(gl, 2);
  window.addEventListener('resize', handleResize);
  handleResize();

  const startTime = performance.now();

  function frame(now) {
    if (!contextLost) {
      resizeCanvas(gl, 2);
      const elapsed = (now - startTime) * 0.001;

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uResolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(uTime, elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

start();

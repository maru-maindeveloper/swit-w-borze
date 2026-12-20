import { CONFIG } from './config.js';
import { vec3Normalize, vec3Cross, mat4Perspective, mat4LookAt, mat4Multiply } from './core/math3d.js';
import { initNoise, getTerrainHeight, findScenicSpawn } from './core/noise.js';
import { initGL, loadShaderSource, createProgram, bakeProceduralFloorTexture } from './core/gl.js';
import { createTerrainMesh, renderTerrain } from './world/terrain.js';
import { createForestTrees, renderTrees, resolveTreeCollisions } from './world/trees.js';

async function startApp() {
  const canvas = document.getElementById('glcanvas');
  const menuEl = document.getElementById('tab-menu');
  const gl = initGL(canvas);

  initNoise(CONFIG.SEED_STRING);

  const [bakeVs, bakeFs, skyVs, skyFs, terVs, terFs, treeVs, treeFs] = await Promise.all([
    loadShaderSource('bake_floor.vert'),
    loadShaderSource('bake_floor.frag'),
    loadShaderSource('sky.vert'),
    loadShaderSource('sky.frag'),
    loadShaderSource('terrain.vert'),
    loadShaderSource('terrain.frag'),
    loadShaderSource('trees.vert'),
    loadShaderSource('trees.frag')
  ]);

  const floorTex = bakeProceduralFloorTexture(gl, bakeVs, bakeFs);
  const skyProg = createProgram(gl, skyVs, skyFs, 'sky');
  const terProg = createProgram(gl, terVs, terFs, 'terrain');
  const treesProg = createProgram(gl, treeVs, treeFs, 'trees');
  const skyVao = gl.createVertexArray();
  const terrainMesh = createTerrainMesh(gl);
  const forestTrees = createForestTrees(gl);

  // Kierunek niskiego sierpniowego słońca (~07:15 rano)
  const az = (CONFIG.SUN_AZIMUTH_DEG * Math.PI) / 180.0;
  const el = (CONFIG.SUN_ELEVATION_DEG * Math.PI) / 180.0;
  const sunDir = vec3Normalize(
    Math.cos(el) * Math.cos(az),
    Math.sin(el),
    Math.cos(el) * Math.sin(az)
  );

  const spawn = findScenicSpawn();
  const state = {
    x: spawn[0],
    z: spawn[1],
    y: getTerrainHeight(spawn[0], spawn[1]) + CONFIG.EYE_HEIGHT,
    yaw: az * 0.85,
    pitch: -0.09,
    menuOpen: false
  };

  const keys = Object.create(null);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab') {
      e.preventDefault();
      state.menuOpen = !state.menuOpen;
      menuEl.style.display = state.menuOpen ? 'block' : 'none';
      if (state.menuOpen && document.pointerLockElement) document.exitPointerLock();
      return;
    }
    keys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('click', () => {
    if (!state.menuOpen && canvas.requestPointerLock) {
      try {
        const res = canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) {
      state.yaw += e.movementX * 0.0022;
      state.pitch = Math.max(-1.42, Math.min(1.42, state.pitch - e.movementY * 0.0022));
    }
  });

  const skyLoc = {
    camForward: gl.getUniformLocation(skyProg, 'uCamForward'),
    camRight: gl.getUniformLocation(skyProg, 'uCamRight'),
    camUp: gl.getUniformLocation(skyProg, 'uCamUp'),
    tanFovAspect: gl.getUniformLocation(skyProg, 'uTanFovAspect'),
    sunDir: gl.getUniformLocation(skyProg, 'uSunDir')
  };

  const terLoc = {
    viewProj: gl.getUniformLocation(terProg, 'uViewProj'),
    tileOffset: gl.getUniformLocation(terProg, 'uTileOffset'),
    floorTex: gl.getUniformLocation(terProg, 'uFloorTex'),
    camPos: gl.getUniformLocation(terProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(terProg, 'uSunDir')
  };

  const treesLoc = {
    viewProj: gl.getUniformLocation(treesProg, 'uViewProj'),
    tileOffset: gl.getUniformLocation(treesProg, 'uTileOffset'),
    time: gl.getUniformLocation(treesProg, 'uTime'),
    camPos: gl.getUniformLocation(treesProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(treesProg, 'uSunDir'),
    species: gl.getUniformLocation(treesProg, 'uSpecies')
  };

  const matProj = new Float32Array(16);
  const matView = new Float32Array(16);
  const matVP = new Float32Array(16);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
  }
  window.addEventListener('resize', resize);
  resize();

  window.__FOREST_DEBUG__ = {
    mode: '3D-WebGL2-Perspective',
    stage: '2A',
    trianglesInScene: (terrainMesh.trianglesPerTile + forestTrees.trianglesPerTile) * 9,
    treesPerTile: forestTrees.totalPerTile,
    pinesPerTile: forestTrees.pineCount,
    birchesPerTile: forestTrees.birchCount,
    birchRatio: Number((forestTrees.birchCount / Math.max(1, forestTrees.totalPerTile)).toFixed(3)),
    frames: 0,
    pos: [state.x, state.y, state.z]
  };

  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) * 0.001);
    lastT = now;
    const t = now * 0.001;

    // Obrót również z klawiszy strzałek (wygodne bez blokady kursora i w testach przeglądarkowych)
    if (keys['ArrowLeft']) state.yaw -= 1.6 * dt;
    if (keys['ArrowRight']) state.yaw += 1.6 * dt;
    if (keys['ArrowUp']) state.pitch = Math.min(1.42, state.pitch + 1.1 * dt);
    if (keys['ArrowDown']) state.pitch = Math.max(-1.42, state.pitch - 1.1 * dt);

    const cosY = Math.cos(state.yaw), sinY = Math.sin(state.yaw);
    let moveF = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
    let moveS = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);

    if (moveF !== 0 || moveS !== 0) {
      const len = Math.hypot(moveF, moveS);
      moveF /= len; moveS /= len;
      const speed = CONFIG.WALK_SPEED * (keys['ShiftLeft'] || keys['ShiftRight'] ? 1.55 : 1.0);
      state.x += (cosY * moveF - sinY * moveS) * speed * dt;
      state.z += (sinY * moveF + cosY * moveS) * speed * dt;
      const W = CONFIG.WORLD_SIZE;
      state.x = ((state.x % W) + W) % W;
      state.z = ((state.z % W) + W) % W;
      resolveTreeCollisions(state, forestTrees.colliders);
    }

    const groundY = getTerrainHeight(state.x, state.z);
    const breath = Math.sin(t * 1.45) * 0.012;
    const targetEyeY = groundY + CONFIG.EYE_HEIGHT + breath;
    state.y += (targetEyeY - state.y) * Math.min(1.0, dt * 14.0);

    const cosP = Math.cos(state.pitch), sinP = Math.sin(state.pitch);
    const camForward = vec3Normalize(cosP * cosY, sinP, cosP * sinY);
    const rightRaw = vec3Cross(camForward[0], camForward[1], camForward[2], 0, 1, 0);
    const camRight = vec3Normalize(rightRaw[0], rightRaw[1], rightRaw[2]);
    const camUp = vec3Cross(camRight[0], camRight[1], camRight[2], camForward[0], camForward[1], camForward[2]);

    const eye = [state.x, state.y, state.z];
    const target = [state.x + camForward[0], state.y + camForward[1], state.z + camForward[2]];

    const aspect = canvas.width / canvas.height;
    const fovy = (CONFIG.FOV_DEG * Math.PI) / 180.0;
    const tanHalf = Math.tan(fovy * 0.5);

    mat4Perspective(matProj, fovy, aspect, CONFIG.NEAR, CONFIG.FAR);
    mat4LookAt(matView, eye, target, [0, 1, 0]);
    mat4Multiply(matVP, matProj, matView);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearDepth(1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Kopuła nieba 3D (zapis głębokości wyłączony)
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.bindVertexArray(skyVao);
    gl.uniform3fv(skyLoc.camForward, camForward);
    gl.uniform3fv(skyLoc.camRight, camRight);
    gl.uniform3fv(skyLoc.camUp, camUp);
    gl.uniform2f(skyLoc.tanFovAspect, tanHalf * aspect, tanHalf);
    gl.uniform3fv(skyLoc.sunDir, sunDir);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Prawdziwa siatka 3D terenu Ziemi Łódzkiej z buforem głębokości Z
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(terProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, floorTex);
    gl.uniform1i(terLoc.floorTex, 0);
    gl.uniformMatrix4fv(terLoc.viewProj, false, matVP);
    gl.uniform3fv(terLoc.camPos, eye);
    gl.uniform3fv(terLoc.sunDir, sunDir);

    renderTerrain(gl, terrainMesh, terLoc.tileOffset, state.x, state.z);

    // 3. Drzewostan 3D (sosny zwyczajne i brzozy brodawkowate, WebGL2 Instancing)
    gl.useProgram(treesProg);
    gl.uniformMatrix4fv(treesLoc.viewProj, false, matVP);
    gl.uniform1f(treesLoc.time, t);
    gl.uniform3fv(treesLoc.camPos, eye);
    gl.uniform3fv(treesLoc.sunDir, sunDir);
    renderTrees(gl, forestTrees, treesLoc, state.x, state.z, camForward);

    window.__FOREST_DEBUG__.frames++;
    window.__FOREST_DEBUG__.pos = [
      Number(state.x.toFixed(2)),
      Number(state.y.toFixed(2)),
      Number(state.z.toFixed(2))
    ];

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

startApp().catch((err) => {
  console.error('[CRITICAL INIT ERROR]:', err);
});

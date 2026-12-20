import { CONFIG } from './config.js';
import { vec3Normalize, vec3Cross, mat4Perspective, mat4LookAt, mat4Multiply } from './core/math3d.js';
import { initNoise, getTerrainHeight, findScenicSpawn } from './core/noise.js';
import { initGL, loadShaderSource, createProgram, bakeProceduralFloorTexture } from './core/gl.js';
import { createTerrainMesh, renderTerrain } from './world/terrain.js';
import { createTreesSystem, renderTrees } from './world/trees.js';
import { createPlayerController, updatePlayerController } from './world/camera.js';

async function startApp() {
  const canvas = document.getElementById('glcanvas');
  const menuEl = document.getElementById('tab-menu');
  const gl = initGL(canvas);

  initNoise(CONFIG.SEED_STRING);

  const [bakeVs, bakeFs, skyVs, skyFs, terVs, terFs, treesVs, treesFs] = await Promise.all([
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
  const treesProg = createProgram(gl, treesVs, treesFs, 'trees');
  const skyVao = gl.createVertexArray();

  const spawn = findScenicSpawn();
  const terrainMesh = createTerrainMesh(gl);
  const treesSys = createTreesSystem(gl, spawn[0], spawn[1]);

  const env = {
    sunElevationDeg: CONFIG.SUN_ELEVATION_DEG,
    sunAzimuthDeg: CONFIG.SUN_AZIMUTH_DEG,
    fogDensity: 1.0,
    windStrength: 1.0,
    cloudCover: 0.45,
    menuOpen: false
  };

  function computeSunDir() {
    const az = (env.sunAzimuthDeg * Math.PI) / 180.0;
    const el = (env.sunElevationDeg * Math.PI) / 180.0;
    return vec3Normalize(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  }

  const player = createPlayerController(spawn[0], spawn[1], (CONFIG.SUN_AZIMUTH_DEG * Math.PI) / 180.0 * 0.85);

  const keys = Object.create(null);
  let mouseRightDown = false;

  // Powiązanie kontrolek w menu Tab
  const uiFlyBtn = document.getElementById('btn-fly');
  const uiBodycamBtn = document.getElementById('btn-bodycam');
  const uiRespawnBtn = document.getElementById('btn-respawn');
  const uiSun = document.getElementById('sl-sun');
  const uiFog = document.getElementById('sl-fog');
  const uiWind = document.getElementById('sl-wind');
  const uiCloud = document.getElementById('sl-cloud');
  const uiBodycam = document.getElementById('sl-bodycam');
  const uiFov = document.getElementById('sl-fov');
  const uiStats = document.getElementById('menu-stats');

  function syncMenuButtons() {
    if (uiFlyBtn) uiFlyBtn.textContent = player.flyMode ? 'Tryb Latania (F): WŁĄCZONY' : 'Tryb Latania (F): WYŁĄCZONY';
    if (uiBodycamBtn) uiBodycamBtn.textContent = player.bodycamEnabled ? 'Bodycam Grzybiarza (B): WŁ.' : 'Bodycam Grzybiarza (B): WYŁ.';
  }

  function toggleFlyMode() {
    player.flyMode = !player.flyMode;
    if (player.flyMode) {
      player.y = Math.max(player.y + 6.0, getTerrainHeight(player.x, player.z) + 12.0);
      player.vy = 0;
    }
    syncMenuButtons();
  }

  if (uiFlyBtn) uiFlyBtn.addEventListener('click', toggleFlyMode);
  if (uiBodycamBtn) uiBodycamBtn.addEventListener('click', () => {
    player.bodycamEnabled = !player.bodycamEnabled;
    syncMenuButtons();
  });
  if (uiRespawnBtn) uiRespawnBtn.addEventListener('click', () => {
    player.x = spawn[0];
    player.z = spawn[1];
    player.y = getTerrainHeight(spawn[0], spawn[1]) + (player.flyMode ? 28.0 : CONFIG.EYE_HEIGHT);
  });
  if (uiSun) uiSun.addEventListener('input', (e) => { env.sunElevationDeg = parseFloat(e.target.value); });
  if (uiFog) uiFog.addEventListener('input', (e) => { env.fogDensity = parseFloat(e.target.value); });
  if (uiWind) uiWind.addEventListener('input', (e) => { env.windStrength = parseFloat(e.target.value); });
  if (uiCloud) uiCloud.addEventListener('input', (e) => { env.cloudCover = parseFloat(e.target.value); });
  if (uiBodycam) uiBodycam.addEventListener('input', (e) => { player.bodycamAmount = parseFloat(e.target.value); });
  if (uiFov) uiFov.addEventListener('input', (e) => { player.baseFovDeg = parseFloat(e.target.value); });
  syncMenuButtons();

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab') {
      e.preventDefault();
      env.menuOpen = !env.menuOpen;
      menuEl.style.display = env.menuOpen ? 'block' : 'none';
      if (env.menuOpen && document.pointerLockElement) document.exitPointerLock();
      return;
    }
    if (!e.repeat && e.code === 'KeyF') {
      toggleFlyMode();
      return;
    }
    if (!e.repeat && e.code === 'KeyB') {
      player.bodycamEnabled = !player.bodycamEnabled;
      syncMenuButtons();
      return;
    }
    keys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) mouseRightDown = true;
    if (e.button === 0 && !env.menuOpen && canvas.requestPointerLock) canvas.requestPointerLock();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 2) mouseRightDown = false; });
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) {
      const sens = 0.0021 * (1.0 - 0.35 * player.zoomBlend);
      player.yaw += e.movementX * sens;
      player.pitch = Math.max(-1.46, Math.min(1.46, player.pitch - e.movementY * sens));
    }
  });

  const skyLoc = {
    camForward: gl.getUniformLocation(skyProg, 'uCamForward'),
    camRight: gl.getUniformLocation(skyProg, 'uCamRight'),
    camUp: gl.getUniformLocation(skyProg, 'uCamUp'),
    tanFovAspect: gl.getUniformLocation(skyProg, 'uTanFovAspect'),
    sunDir: gl.getUniformLocation(skyProg, 'uSunDir'),
    time: gl.getUniformLocation(skyProg, 'uTime'),
    cloudCover: gl.getUniformLocation(skyProg, 'uCloudCover'),
    fogDensity: gl.getUniformLocation(skyProg, 'uFogDensity')
  };

  const terLoc = {
    viewProj: gl.getUniformLocation(terProg, 'uViewProj'),
    tileOffset: gl.getUniformLocation(terProg, 'uTileOffset'),
    floorTex: gl.getUniformLocation(terProg, 'uFloorTex'),
    camPos: gl.getUniformLocation(terProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(terProg, 'uSunDir'),
    fogDensity: gl.getUniformLocation(terProg, 'uFogDensity')
  };

  const treesLoc = {
    viewProj: gl.getUniformLocation(treesProg, 'uViewProj'),
    tileOffset: gl.getUniformLocation(treesProg, 'uTileOffset'),
    camPos: gl.getUniformLocation(treesProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(treesProg, 'uSunDir'),
    time: gl.getUniformLocation(treesProg, 'uTime'),
    windStrength: gl.getUniformLocation(treesProg, 'uWindStrength'),
    fogDensity: gl.getUniformLocation(treesProg, 'uFogDensity')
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
    stage: '2A-SeamlessBark-FlyMode-Clouds',
    worldSizeMeters: CONFIG.WORLD_SIZE,
    treesPerTile: treesSys.treesPerTile,
    pinesPerTile: treesSys.pinesPerTile,
    birchesPerTile: treesSys.birchesPerTile,
    trianglesInScene: 0,
    fps: 60,
    frames: 0,
    pos: [player.x, player.y, player.z]
  };

  let lastT = performance.now();
  let fpsAccum = 0, fpsCount = 0, smoothFps = 60;

  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) * 0.001);
    lastT = now;
    const t = now * 0.001;

    fpsAccum += dt;
    fpsCount++;
    if (fpsAccum >= 0.5) {
      smoothFps = Math.round(fpsCount / fpsAccum);
      fpsAccum = 0;
      fpsCount = 0;
    }

    if (!env.menuOpen) {
      updatePlayerController(player, keys, mouseRightDown, dt, t, treesSys);
    }

    const totalPitch = Math.max(-1.48, Math.min(1.48, player.pitch + player.pitchOffset));
    const cosP = Math.cos(totalPitch), sinP = Math.sin(totalPitch);
    const cosY = Math.cos(player.yaw), sinY = Math.sin(player.yaw);

    const camForward = vec3Normalize(cosP * cosY, sinP, cosP * sinY);
    const worldUp = vec3Normalize(
      -sinY * Math.sin(player.rollOffset),
      Math.cos(player.rollOffset),
      cosY * Math.sin(player.rollOffset)
    );
    const rightRaw = vec3Cross(camForward[0], camForward[1], camForward[2], worldUp[0], worldUp[1], worldUp[2]);
    const camRight = vec3Normalize(rightRaw[0], rightRaw[1], rightRaw[2]);
    const camUp = vec3Cross(camRight[0], camRight[1], camRight[2], camForward[0], camForward[1], camForward[2]);

    const eye = [player.x, player.y, player.z];
    const target = [player.x + camForward[0], player.y + camForward[1], player.z + camForward[2]];
    const sunDir = computeSunDir();

    const aspect = canvas.width / canvas.height;
    const fovy = (player.currentFovDeg * Math.PI) / 180.0;
    const tanHalf = Math.tan(fovy * 0.5);

    mat4Perspective(matProj, fovy, aspect, CONFIG.NEAR, CONFIG.FAR);
    mat4LookAt(matView, eye, target, worldUp);
    mat4Multiply(matVP, matProj, matView);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearDepth(1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Niebo z porannymi chmurami
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.bindVertexArray(skyVao);
    gl.uniform3fv(skyLoc.camForward, camForward);
    gl.uniform3fv(skyLoc.camRight, camRight);
    gl.uniform3fv(skyLoc.camUp, camUp);
    gl.uniform2f(skyLoc.tanFovAspect, tanHalf * aspect, tanHalf);
    gl.uniform3fv(skyLoc.sunDir, sunDir);
    gl.uniform1f(skyLoc.time, t);
    gl.uniform1f(skyLoc.cloudCover, env.cloudCover);
    gl.uniform1f(skyLoc.fogDensity, env.fogDensity);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Teren 3D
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
    gl.uniform1f(terLoc.fogDensity, env.fogDensity);
    renderTerrain(gl, terrainMesh, terLoc.tileOffset, player.x, player.z);

    // 3. Sosny zwyczajne i Brzozy brodawkowate (WebGL2 Hardware Instancing)
    gl.useProgram(treesProg);
    gl.uniformMatrix4fv(treesLoc.viewProj, false, matVP);
    gl.uniform3fv(treesLoc.camPos, eye);
    gl.uniform3fv(treesLoc.sunDir, sunDir);
    gl.uniform1f(treesLoc.time, t);
    gl.uniform1f(treesLoc.windStrength, env.windStrength);
    gl.uniform1f(treesLoc.fogDensity, env.fogDensity);
    const treeTilesDrawn = renderTrees(gl, treesSys, treesLoc.tileOffset, player.x, player.z, camForward);

    const activeTris = terrainMesh.trianglesPerTile * 9 + treesSys.trisPerTile * treeTilesDrawn;
    window.__FOREST_DEBUG__.trianglesInScene = activeTris;
    window.__FOREST_DEBUG__.fps = smoothFps;
    window.__FOREST_DEBUG__.frames++;
    window.__FOREST_DEBUG__.pos = [
      Number(player.x.toFixed(1)),
      Number(player.y.toFixed(1)),
      Number(player.z.toFixed(1))
    ];

    if (env.menuOpen && uiStats) {
      uiStats.textContent = `FPS: ${smoothFps} | Pozycja: (${player.x.toFixed(0)}, ${player.y.toFixed(1)}m, ${player.z.toFixed(0)}) | Trójkąty w kadrze: ${(activeTris / 1000).toFixed(0)} tys.`;
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

startApp().catch((err) => {
  console.error('[CRITICAL INIT ERROR]:', err);
});

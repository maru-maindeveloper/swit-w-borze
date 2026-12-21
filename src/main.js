async function startApp() {
  const canvas = document.getElementById('glcanvas');
  const menuEl = document.getElementById('tab-menu');
  const gl = initGL(canvas);

  initNoise(CONFIG.SEED_STRING);

  const [
    bakeVs, bakeFs,
    skyVs, skyFs,
    terVs, terFs,
    treesVs, treesFs,
    debrisVs, debrisFs,
    mushVs, mushFs,
    floraVs, floraFs,
    postVs, postFs
  ] = await Promise.all(Array.of(
    loadShaderSource('bake_floor.vert'),
    loadShaderSource('bake_floor.frag'),
    loadShaderSource('sky.vert'),
    loadShaderSource('sky.frag'),
    loadShaderSource('terrain.vert'),
    loadShaderSource('terrain.frag'),
    loadShaderSource('trees.vert'),
    loadShaderSource('trees.frag'),
    loadShaderSource('debris.vert'),
    loadShaderSource('debris.frag'),
    loadShaderSource('mushrooms.vert'),
    loadShaderSource('mushrooms.frag'),
    loadShaderSource('flora.vert'),
    loadShaderSource('flora.frag'),
    loadShaderSource('post.vert'),
    loadShaderSource('post.frag')
  ));

  const floorTex = bakeProceduralFloorTexture(gl, bakeVs, bakeFs);
  const skyProg = createProgram(gl, skyVs, skyFs, 'sky');
  const terProg = createProgram(gl, terVs, terFs, 'terrain');
  const treesProg = createProgram(gl, treesVs, treesFs, 'trees');
  const debrisProg = createProgram(gl, debrisVs, debrisFs, 'debris');
  const mushProg = createProgram(gl, mushVs, mushFs, 'mushrooms');
  const floraProg = createProgram(gl, floraVs, floraFs, 'flora');
  const postProg = createProgram(gl, postVs, postFs, 'post');
  const fullscreenVao = gl.createVertexArray();

  const [spawnX, spawnZ] = findScenicSpawn();
  const terrainMesh = createTerrainMesh(gl);
  const treesSys = createTreesSystem(gl, spawnX, spawnZ);
  const debrisSys = createDebrisSystem(gl, treesSys, spawnX, spawnZ);
  const mushroomsSys = createMushroomsSystem(gl, treesSys, spawnX, spawnZ);
  const floraSys = createFloraSystem(gl, treesSys);

  const env = {
    sunElevationDeg: CONFIG.SUN_ELEVATION_DEG,
    sunAzimuthDeg: CONFIG.SUN_AZIMUTH_DEG,
    fogDensity: 1.0,
    godRaysStrength: 0.85,
    floraDensity: 1.0,
    windStrength: 1.0,
    cloudCover: 0.45,
    menuOpen: false
  };

  function computeSunDir() {
    const az = (env.sunAzimuthDeg * Math.PI) / 180.0;
    const el = (env.sunElevationDeg * Math.PI) / 180.0;
    return vec3Normalize(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  }

  const player = createPlayerController(spawnX, spawnZ, (CONFIG.SUN_AZIMUTH_DEG * Math.PI) / 180.0 * 0.92);

  const keys = Object.create(null);
  let mouseRightDown = false;

  const uiFlyBtn = document.getElementById('btn-fly');
  const uiBodycamBtn = document.getElementById('btn-bodycam');
  const uiRespawnBtn = document.getElementById('btn-respawn');
  const uiSun = document.getElementById('sl-sun');
  const uiFog = document.getElementById('sl-fog');
  const uiGodRays = document.getElementById('sl-godrays');
  const uiFlora = document.getElementById('sl-flora');
  const uiWind = document.getElementById('sl-wind');
  const uiCloud = document.getElementById('sl-cloud');
  const uiBodycam = document.getElementById('sl-bodycam');
  const uiFov = document.getElementById('sl-fov');
  const uiStats = document.getElementById('menu-stats');

  function syncMenuButtons() {
    if (uiFlyBtn) uiFlyBtn.textContent = player.flyMode ? 'Tryb Latania (F): WLACZONY' : 'Tryb Latania (F): WYLACZONY';
    if (uiBodycamBtn) uiBodycamBtn.textContent = player.bodycamEnabled ? 'Bodycam Grzybiarza (B): WL.' : 'Bodycam Grzybiarza (B): WYL.';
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
    player.x = spawnX;
    player.z = spawnZ;
    player.y = getTerrainHeight(spawnX, spawnZ) + (player.flyMode ? 28.0 : CONFIG.EYE_HEIGHT);
  });
  if (uiSun) uiSun.addEventListener('input', (e) => { env.sunElevationDeg = parseFloat(e.target.value); });
  if (uiFog) uiFog.addEventListener('input', (e) => { env.fogDensity = parseFloat(e.target.value); });
  if (uiGodRays) uiGodRays.addEventListener('input', (e) => { env.godRaysStrength = parseFloat(e.target.value); });
  if (uiFlora) uiFlora.addEventListener('input', (e) => { env.floraDensity = parseFloat(e.target.value); });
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
    canopyTex: gl.getUniformLocation(terProg, 'uCanopyTex'),
    worldSize: gl.getUniformLocation(terProg, 'uWorldSize'),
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

  const debrisLoc = {
    viewProj: gl.getUniformLocation(debrisProg, 'uViewProj'),
    tileOffset: gl.getUniformLocation(debrisProg, 'uTileOffset'),
    canopyTex: gl.getUniformLocation(debrisProg, 'uCanopyTex'),
    worldSize: gl.getUniformLocation(debrisProg, 'uWorldSize'),
    camPos: gl.getUniformLocation(debrisProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(debrisProg, 'uSunDir'),
    fogDensity: gl.getUniformLocation(debrisProg, 'uFogDensity')
  };

  const mushLoc = {
    viewProj: gl.getUniformLocation(mushProg, 'uViewProj'),
    tileOffset: gl.getUniformLocation(mushProg, 'uTileOffset'),
    canopyTex: gl.getUniformLocation(mushProg, 'uCanopyTex'),
    worldSize: gl.getUniformLocation(mushProg, 'uWorldSize'),
    camPos: gl.getUniformLocation(mushProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(mushProg, 'uSunDir'),
    fogDensity: gl.getUniformLocation(mushProg, 'uFogDensity')
  };

  const floraLoc = {
    viewProj: gl.getUniformLocation(floraProg, 'uViewProj'),
    tileOffset: gl.getUniformLocation(floraProg, 'uTileOffset'),
    canopyTex: gl.getUniformLocation(floraProg, 'uCanopyTex'),
    worldSize: gl.getUniformLocation(floraProg, 'uWorldSize'),
    camPos: gl.getUniformLocation(floraProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(floraProg, 'uSunDir'),
    time: gl.getUniformLocation(floraProg, 'uTime'),
    windStrength: gl.getUniformLocation(floraProg, 'uWindStrength'),
    floraDensity: gl.getUniformLocation(floraProg, 'uFloraDensity'),
    fogDensity: gl.getUniformLocation(floraProg, 'uFogDensity')
  };

  const postLoc = {
    sceneColor: gl.getUniformLocation(postProg, 'uSceneColor'),
    sceneDepth: gl.getUniformLocation(postProg, 'uSceneDepth'),
    sunScreenUv: gl.getUniformLocation(postProg, 'uSunScreenUv'),
    godRayWeight: gl.getUniformLocation(postProg, 'uGodRayWeight')
  };

  const matProj = new Float32Array(16);
  const matView = new Float32Array(16);
  const matVP = new Float32Array(16);

  function getTargetSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    return Array.of(
      Math.max(1, Math.floor(window.innerWidth * dpr)),
      Math.max(1, Math.floor(window.innerHeight * dpr))
    );
  }

  const [initW, initH] = getTargetSize();
  canvas.width = initW;
  canvas.height = initH;
  const sceneFbo = createSceneFramebuffer(gl, canvas.width, canvas.height);

  window.addEventListener('resize', () => {
    const [szW, szH] = getTargetSize();
    canvas.width = szW;
    canvas.height = szH;
    sceneFbo.resize(szW, szH);
  });

  window.__FOREST_DEBUG__ = {
    mode: '3D-WebGL2-Mushrooms-Mycorrhiza-GodRays',
    stage: '3A-Mushrooms-Mycorrhiza-Complete',
    worldSizeMeters: CONFIG.WORLD_SIZE,
    treesPerTile: treesSys.treesPerTile,
    debrisPerTile: debrisSys.debrisPerTile,
    mushroomsPerTile: mushroomsSys.mushroomsPerTile,
    floraPerTile: floraSys.floraPerTile,
    trianglesInScene: 0,
    fps: 60,
    frames: 0,
    pos: Array.of(player.x, player.y, player.z)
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
    const [cfx, cfy, cfz] = camForward;
    const worldUp = vec3Normalize(
      -sinY * Math.sin(player.rollOffset),
      Math.cos(player.rollOffset),
      cosY * Math.sin(player.rollOffset)
    );
    const [wux, wuy, wuz] = worldUp;
    const [rrx, rry, rrz] = vec3Cross(cfx, cfy, cfz, wux, wuy, wuz);
    const camRight = vec3Normalize(rrx, rry, rrz);
    const [crx, cry, crz] = camRight;
    const camUp = vec3Cross(crx, cry, crz, cfx, cfy, cfz);

    const eye = Array.of(player.x, player.y, player.z);
    const target = Array.of(player.x + cfx, player.y + cfy, player.z + cfz);
    const sunDir = computeSunDir();
    const [sdx, sdy, sdz] = sunDir;

    const aspect = canvas.width / canvas.height;
    const fovy = (player.currentFovDeg * Math.PI) / 180.0;
    const tanHalf = Math.tan(fovy * 0.5);

    mat4Perspective(matProj, fovy, aspect, CONFIG.NEAR, CONFIG.FAR);
    mat4LookAt(matView, eye, target, worldUp);
    mat4Multiply(matVP, matProj, matView);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo.fbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearDepth(1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.bindVertexArray(fullscreenVao);
    gl.uniform3fv(skyLoc.camForward, camForward);
    gl.uniform3fv(skyLoc.camRight, camRight);
    gl.uniform3fv(skyLoc.camUp, camUp);
    gl.uniform2f(skyLoc.tanFovAspect, tanHalf * aspect, tanHalf);
    gl.uniform3fv(skyLoc.sunDir, sunDir);
    gl.uniform1f(skyLoc.time, t);
    gl.uniform1f(skyLoc.cloudCover, env.cloudCover);
    gl.uniform1f(skyLoc.fogDensity, env.fogDensity);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(terProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, floorTex);
    gl.uniform1i(terLoc.floorTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, treesSys.canopyTex);
    gl.uniform1i(terLoc.canopyTex, 1);
    gl.uniform1f(terLoc.worldSize, CONFIG.WORLD_SIZE);
    gl.uniformMatrix4fv(terLoc.viewProj, false, matVP);
    gl.uniform3fv(terLoc.camPos, eye);
    gl.uniform3fv(terLoc.sunDir, sunDir);
    gl.uniform1f(terLoc.fogDensity, env.fogDensity);
    renderTerrain(gl, terrainMesh, terLoc.tileOffset, player.x, player.z);

    gl.useProgram(treesProg);
    gl.uniformMatrix4fv(treesLoc.viewProj, false, matVP);
    gl.uniform3fv(treesLoc.camPos, eye);
    gl.uniform3fv(treesLoc.sunDir, sunDir);
    gl.uniform1f(treesLoc.time, t);
    gl.uniform1f(treesLoc.windStrength, env.windStrength);
    gl.uniform1f(treesLoc.fogDensity, env.fogDensity);
    const treeTilesDrawn = renderTrees(gl, treesSys, treesLoc.tileOffset, player.x, player.z, camForward);

    gl.useProgram(debrisProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, treesSys.canopyTex);
    gl.uniform1i(debrisLoc.canopyTex, 0);
    gl.uniform1f(debrisLoc.worldSize, CONFIG.WORLD_SIZE);
    gl.uniformMatrix4fv(debrisLoc.viewProj, false, matVP);
    gl.uniform3fv(debrisLoc.camPos, eye);
    gl.uniform3fv(debrisLoc.sunDir, sunDir);
    gl.uniform1f(debrisLoc.fogDensity, env.fogDensity);
    const debrisTrisDrawn = renderDebris(gl, debrisSys, debrisLoc.tileOffset, player.x, player.z, camForward);

    gl.useProgram(mushProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, treesSys.canopyTex);
    gl.uniform1i(mushLoc.canopyTex, 0);
    gl.uniform1f(mushLoc.worldSize, CONFIG.WORLD_SIZE);
    gl.uniformMatrix4fv(mushLoc.viewProj, false, matVP);
    gl.uniform3fv(mushLoc.camPos, eye);
    gl.uniform3fv(mushLoc.sunDir, sunDir);
    gl.uniform1f(mushLoc.fogDensity, env.fogDensity);
    const mushTrisDrawn = renderMushrooms(gl, mushroomsSys, mushLoc.tileOffset, player.x, player.z, camForward);

    gl.useProgram(floraProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, treesSys.canopyTex);
    gl.uniform1i(floraLoc.canopyTex, 0);
    gl.uniform1f(floraLoc.worldSize, CONFIG.WORLD_SIZE);
    gl.uniformMatrix4fv(floraLoc.viewProj, false, matVP);
    gl.uniform3fv(floraLoc.camPos, eye);
    gl.uniform3fv(floraLoc.sunDir, sunDir);
    gl.uniform1f(floraLoc.time, t);
    gl.uniform1f(floraLoc.windStrength, env.windStrength);
    gl.uniform1f(floraLoc.floraDensity, env.floraDensity);
    gl.uniform1f(floraLoc.fogDensity, env.fogDensity);
    const floraTrisDrawn = renderFlora(gl, floraSys, floraLoc.tileOffset, player.x, player.z, camForward, env.floraDensity);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);

    const sx = player.x + sdx * 1000.0;
    const sy = player.y + sdy * 1000.0;
    const sz = player.z + sdz * 1000.0;
    const clipX = matVP.at(0) * sx + matVP.at(4) * sy + matVP.at(8) * sz + matVP.at(12);
    const clipY = matVP.at(1) * sx + matVP.at(5) * sy + matVP.at(9) * sz + matVP.at(13);
    const clipW = matVP.at(3) * sx + matVP.at(7) * sy + matVP.at(11) * sz + matVP.at(15);

    const sunDotFwd = cfx * sdx + cfy * sdy + cfz * sdz;
    let sunUvX = 0.5, sunUvY = 0.5, rayWeight = 0.0;
    if (clipW > 0.001 && sunDotFwd > -0.05) {
      sunUvX = (clipX / clipW) * 0.5 + 0.5;
      sunUvY = (clipY / clipW) * 0.5 + 0.5;
      const facingFade = Math.min(1.0, Math.max(0.0, (sunDotFwd + 0.05) / 0.55));
      const mistBoost = Math.min(1.35, 0.55 + env.fogDensity * 0.45);
      rayWeight = env.godRaysStrength * facingFade * mistBoost;
    }

    gl.useProgram(postProg);
    gl.bindVertexArray(fullscreenVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneFbo.colorTex);
    gl.uniform1i(postLoc.sceneColor, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sceneFbo.depthTex);
    gl.uniform1i(postLoc.sceneDepth, 1);
    gl.uniform2f(postLoc.sunScreenUv, sunUvX, sunUvY);
    gl.uniform1f(postLoc.godRayWeight, rayWeight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    const activeTris = terrainMesh.trianglesPerTile * 9 + treesSys.trisPerTile * treeTilesDrawn + debrisTrisDrawn + mushTrisDrawn + floraTrisDrawn;
    window.__FOREST_DEBUG__.trianglesInScene = activeTris;
    window.__FOREST_DEBUG__.fps = smoothFps;
    window.__FOREST_DEBUG__.frames++;
    window.__FOREST_DEBUG__.pos = Array.of(
      Number(player.x.toFixed(1)),
      Number(player.y.toFixed(1)),
      Number(player.z.toFixed(1))
    );

    if (env.menuOpen && uiStats) {
      uiStats.textContent = `FPS: ${smoothFps} | Grzyby na kafelku: ${mushroomsSys.mushroomsPerTile} | Trojkaty: ${(activeTris / 1000).toFixed(0)} tys.`;
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

startApp().catch((err) => {
  console.error('CRITICAL INIT ERROR:', err);
});

import { CONFIG } from '../config.js';
import { getTerrainHeight } from '../core/noise.js';
import { resolveTreeCollisions } from './trees.js';

export function createPlayerController(spawnX, spawnZ, initialYaw) {
  const groundY = getTerrainHeight(spawnX, spawnZ);
  return {
    x: spawnX,
    z: spawnZ,
    y: groundY + CONFIG.EYE_HEIGHT,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: initialYaw,
    pitch: -0.05,
    flyMode: false,
    bodycamAmount: 0.75,
    bodycamEnabled: true,
    stepPhase: 0.0,
    crouchBlend: 0.0,
    zoomBlend: 0.0,
    rollOffset: 0.0,
    pitchOffset: 0.0,
    baseFovDeg: CONFIG.FOV_DEG,
    currentFovDeg: CONFIG.FOV_DEG
  };
}

export function updatePlayerController(player, keys, mouseRightDown, dt, timeSec, treesSys) {
  if (keys['ArrowLeft']) player.yaw -= 1.65 * dt;
  if (keys['ArrowRight']) player.yaw += 1.65 * dt;
  if (keys['ArrowUp']) player.pitch = Math.min(1.46, player.pitch + 1.15 * dt);
  if (keys['ArrowDown']) player.pitch = Math.max(-1.46, player.pitch - 1.15 * dt);

  const cosY = Math.cos(player.yaw);
  const sinY = Math.sin(player.yaw);
  const cosP = Math.cos(player.pitch);
  const sinP = Math.sin(player.pitch);

  const moveF = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
  const moveS = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
  const sprint = (keys['ShiftLeft'] || keys['ShiftRight']) ? 1 : 0;
  const W = CONFIG.WORLD_SIZE;

  // Skupienie wzroku (PPM lub klawisz Z)
  const wantZoom = (mouseRightDown || keys['KeyZ']) ? 1.0 : 0.0;
  player.zoomBlend += (wantZoom - player.zoomBlend) * Math.min(1.0, dt * 8.5);
  player.currentFovDeg = player.baseFovDeg + (CONFIG.ZOOM_FOV_DEG - player.baseFovDeg) * player.zoomBlend;

  if (player.flyMode) {
    // === TRYB LATANIA NAD LASEM (klawisz F) ===
    const flyUp = (keys['Space'] || keys['KeyE'] ? 1 : 0) - (keys['KeyC'] || keys['KeyQ'] || keys['ControlLeft'] ? 1 : 0);
    const maxFlySpeed = CONFIG.FLY_SPEED * (sprint ? 2.4 : 1.0);

    let dirX = (cosP * cosY) * moveF - sinY * moveS;
    let dirY = sinP * moveF + flyUp * 0.9;
    let dirZ = (cosP * sinY) * moveF + cosY * moveS;
    const len = Math.hypot(dirX, dirY, dirZ);
    if (len > 1.0) { dirX /= len; dirY /= len; dirZ /= len; }

    const accel = Math.min(1.0, dt * 7.5);
    player.vx += (dirX * maxFlySpeed - player.vx) * accel;
    player.vy += (dirY * maxFlySpeed - player.vy) * accel;
    player.vz += (dirZ * maxFlySpeed - player.vz) * accel;

    player.x = (((player.x + player.vx * dt) % W) + W) % W;
    player.z = (((player.z + player.vz * dt) % W) + W) % W;
    const minGround = getTerrainHeight(player.x, player.z) + 0.65;
    player.y = Math.max(minGround, Math.min(240.0, player.y + player.vy * dt));

    player.rollOffset *= Math.max(0.0, 1.0 - dt * 8.0);
    player.pitchOffset *= Math.max(0.0, 1.0 - dt * 8.0);
    return;
  }

  // === TRYB SPACERU GRZYBIARZA (Bodycam + Kucanie w runo) ===
  const wantCrouch = (keys['KeyC'] || keys['ControlLeft']) ? 1.0 : 0.0;
  player.crouchBlend += (wantCrouch - player.crouchBlend) * Math.min(1.0, dt * 7.0);

  let wishX = 0, wishZ = 0;
  if (moveF !== 0 || moveS !== 0) {
    const l = Math.hypot(moveF, moveS);
    const nf = moveF / l, ns = moveS / l;
    wishX = cosY * nf - sinY * ns;
    wishZ = sinY * nf + cosY * ns;
  }

  const crouchSlow = 1.0 - 0.52 * player.crouchBlend;
  const speed = CONFIG.WALK_SPEED * (sprint ? 1.52 : 1.0) * crouchSlow;

  // Lekkie spowolnienie przy stromym podchodzeniu pod morenowy pagórek
  const hNow = getTerrainHeight(player.x, player.z);
  const hAhead = getTerrainHeight(player.x + wishX * 0.8, player.z + wishZ * 0.8);
  const uphillFactor = Math.max(0.62, Math.min(1.08, 1.0 - (hAhead - hNow) * 0.55));

  const actualSpeed = speed * uphillFactor;
  player.x = (((player.x + wishX * actualSpeed * dt) % W) + W) % W;
  player.z = (((player.z + wishZ * actualSpeed * dt) % W) + W) % W;

  resolveTreeCollisions(player, treesSys);

  const groundY = getTerrainHeight(player.x, player.z);
  const eyeBase = CONFIG.EYE_HEIGHT + (CONFIG.CROUCH_HEIGHT - CONFIG.EYE_HEIGHT) * player.crouchBlend;

  const moving = (moveF !== 0 || moveS !== 0) ? 1.0 : 0.0;
  const bcAmt = player.bodycamEnabled ? player.bodycamAmount : 0.0;

  if (moving > 0.5) {
    player.stepPhase += dt * actualSpeed * 2.55;
  }

  // Organiczna fizyka kroku po miękkim mchu i oddechu
  const stepDip = moving * Math.abs(Math.sin(player.stepPhase)) * -0.042 * bcAmt;
  const stepRoll = moving * Math.sin(player.stepPhase) * 0.014 * bcAmt;
  const breathY = Math.sin(timeSec * 1.45) * 0.011 * (0.35 + 0.65 * bcAmt);
  const breathPitch = Math.cos(timeSec * 1.45) * 0.0025 * bcAmt;

  const targetY = groundY + eyeBase + stepDip + breathY;
  player.y += (targetY - player.y) * Math.min(1.0, dt * 13.5);
  player.rollOffset += (stepRoll - player.rollOffset) * Math.min(1.0, dt * 10.0);
  player.pitchOffset += (breathPitch - player.pitchOffset) * Math.min(1.0, dt * 10.0);
}

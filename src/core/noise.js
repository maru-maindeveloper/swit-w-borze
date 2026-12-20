import { CONFIG } from '../config.js';
import { vec3Normalize } from './math3d.js';

let perm = new Uint8Array(512);

export function initNoise(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = h || 1;
  for (let i = 255; i > 0; i--) {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const r = ((t ^ (t >>> 14)) >>> 0) % (i + 1);
    const tmp = p[i]; p[i] = p[r]; p[r] = tmp;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}

function fade(t) {
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

// Sciśle okresowy szum 2D na torze [0..period)
function periodicNoise2D(ux, uz, period, salt) {
  const gx = ((ux % 1.0) + 1.0) % 1.0 * period;
  const gz = ((uz % 1.0) + 1.0) % 1.0 * period;
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const fx = gx - x0;
  const fz = gz - z0;
  const ix0 = ((x0 % period) + period) % period;
  const iz0 = ((z0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iz1 = (iz0 + 1) % period;

  const h00 = perm[(perm[(ix0 + salt) & 255] + iz0) & 255] / 255.0;
  const h10 = perm[(perm[(ix1 + salt) & 255] + iz0) & 255] / 255.0;
  const h01 = perm[(perm[(ix0 + salt) & 255] + iz1) & 255] / 255.0;
  const h11 = perm[(perm[(ix1 + salt) & 255] + iz1) & 255] / 255.0;

  const u = fade(fx);
  const v = fade(fz);
  const nx0 = h00 + u * (h10 - h00);
  const nx1 = h01 + u * (h11 - h01);
  return (nx0 + v * (nx1 - nx0)) * 2.0 - 1.0;
}

// Pagórkowaty krajobraz polodowcowy Ziemi Łódzkiej (200x200m bez szwów)
export function getTerrainHeight(x, z) {
  const W = CONFIG.WORLD_SIZE;
  const ux = x / W;
  const uz = z / W;

  // Łagodne wały morenowe
  const hills =
    periodicNoise2D(ux, uz, 3, 11) * 4.6 +
    periodicNoise2D(ux, uz, 6, 37) * 2.1 +
    periodicNoise2D(ux, uz, 12, 73) * 0.85;

  // Piaszczysto-gliniasty parów (erozyjne wcięcie)
  const gullyRaw = Math.abs(periodicNoise2D(ux, uz, 4, 109));
  const gully = -Math.pow(Math.max(0.0, 1.0 - gullyRaw * 3.2), 2.2) * 2.6;

  // Drobne kępy mchu i mikro-nierówności pod butami
  const micro =
    periodicNoise2D(ux, uz, 28, 151) * 0.24 +
    periodicNoise2D(ux, uz, 64, 197) * 0.08;

  return hills + gully + micro;
}

export function getTerrainNormal(x, z) {
  const e = 0.35;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  return vec3Normalize(hL - hR, 2.0 * e, hD - hU);
}

export function getTerrainBiome(x, z, height, normalY) {
  const W = CONFIG.WORLD_SIZE;
  const ux = x / W;
  const uz = z / W;
  const wetNoise = periodicNoise2D(ux, uz, 5, 211) * 0.5 + 0.5;
  // Wilgotność wyższa w nieckach i cieniach
  const moisture = Math.min(1.0, Math.max(0.0, (-height * 0.14 + 0.45) * 0.65 + wetNoise * 0.35));
  // Śródleśne polanki
  const clearRaw = periodicNoise2D(ux, uz, 4, 241) * 0.5 + 0.5;
  const clearing = Math.min(1.0, Math.max(0.0, (clearRaw - 0.58) * 3.0)) * Math.min(1.0, normalY * 1.1);
  return [moisture, clearing];
}

// Znajduje malownicze wzgórze z widokiem na zamgloną nieckę o świcie
export function findScenicSpawn() {
  let bestX = 40.0, bestZ = 40.0, bestScore = -999;
  for (let gx = 10; gx < 190; gx += 10) {
    for (let gz = 10; gz < 190; gz += 10) {
      const hHere = getTerrainHeight(gx, gz);
      const hAhead = getTerrainHeight(gx + 28, gz + 6);
      const score = (hHere - hAhead) + (hHere > 1.0 && hHere < 4.5 ? 2.0 : 0.0);
      if (score > bestScore) {
        bestScore = score;
        bestX = gx;
        bestZ = gz;
      }
    }
  }
  return [bestX, bestZ];
}

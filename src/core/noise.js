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

export function hash2D(ix, iz, salt) {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295.0;
}

function fade(t) {
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

function periodicNoise2D(ux, uz, period, salt) {
  const gx = (((ux % 1.0) + 1.0) % 1.0) * period;
  const gz = (((uz % 1.0) + 1.0) % 1.0) * period;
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

// Pagórkowaty krajobraz polodowcowy Ziemi Łódzkiej na torze 400x400m
export function getTerrainHeight(x, z) {
  const W = CONFIG.WORLD_SIZE;
  const ux = x / W;
  const uz = z / W;

  const macroMoraine = periodicNoise2D(ux, uz, 3, 5) * 6.4;
  const hills =
    periodicNoise2D(ux, uz, 6, 11) * 4.2 +
    periodicNoise2D(ux, uz, 12, 37) * 1.9 +
    periodicNoise2D(ux, uz, 24, 73) * 0.82;

  const gullyRaw = Math.abs(periodicNoise2D(ux, uz, 7, 109));
  const gully = -Math.pow(Math.max(0.0, 1.0 - gullyRaw * 3.4), 2.2) * 3.1;

  const micro =
    periodicNoise2D(ux, uz, 56, 151) * 0.24 +
    periodicNoise2D(ux, uz, 112, 197) * 0.08;

  return macroMoraine + hills + gully + micro;
}

export function getTerrainNormal(x, z) {
  const e = 0.4;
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
  const wetNoise = periodicNoise2D(ux, uz, 9, 211) * 0.5 + 0.5;
  const moisture = Math.min(1.0, Math.max(0.0, (-height * 0.10 + 0.46) * 0.65 + wetNoise * 0.35));
  const clearRaw = periodicNoise2D(ux, uz, 7, 241) * 0.5 + 0.5;
  const clearing = Math.min(1.0, Math.max(0.0, (clearRaw - 0.59) * 3.1)) * Math.min(1.0, normalY * 1.1);
  return [moisture, clearing];
}

export function findScenicSpawn() {
  const W = CONFIG.WORLD_SIZE;
  let bestX = 80.0, bestZ = 80.0, bestScore = -999;
  for (let gx = 24; gx < W - 24; gx += 16) {
    for (let gz = 24; gz < W - 24; gz += 16) {
      const hHere = getTerrainHeight(gx, gz);
      const hAhead = getTerrainHeight(gx + 34, gz + 8);
      const score = (hHere - hAhead) + (hHere > 1.5 && hHere < 6.5 ? 2.5 : 0.0);
      if (score > bestScore) {
        bestScore = score;
        bestX = gx;
        bestZ = gz;
      }
    }
  }
  return [bestX, bestZ];
}

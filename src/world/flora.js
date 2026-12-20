import { CONFIG } from '../config.js';
import { vec3Normalize } from '../core/math3d.js';
import { getTerrainHeight, getTerrainNormal, getTerrainBiome, hash2D } from '../core/noise.js';

function pushFloraVertex(verts, x, y, z, nx, ny, nz, u, v) {
  verts.push(x, y, z, nx, ny, nz, u, v);
}

function createFernPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const frondCount = 7;
  const segs = 3;

  for (let f = 0; f < frondCount; f++) {
    const baseAng = (f / frondCount) * Math.PI * 2.0 + Math.sin(f * 2.3) * 0.18;
    const ca = Math.cos(baseAng);
    const sa = Math.sin(baseAng);
    const lenScale = 0.68 + (f % 3) * 0.09;
    const archH = 0.46 + (f % 2) * 0.08;

    const baseVert = verts.length / 8;
    for (let s = 0; s <= segs; s++) {
      const v = s / segs;
      const r = 0.03 + v * lenScale;
      const y = 0.02 + Math.sin(v * 1.48) * archH - v * v * 0.11;
      const halfW = (0.04 + Math.sin(Math.pow(v, 0.65) * 2.95) * 0.16) * lenScale;
      const vFold = 0.028 * (1.0 - v * 0.4);

      const cx = ca * r;
      const cz = sa * r;
      const tx = -sa;
      const tz = ca;

      const [nlx, nly, nlz] = vec3Normalize(-ca * 0.25 - tx * 0.35, 0.90, -sa * 0.25 - tz * 0.35);
      const [ncx, ncy, ncz] = vec3Normalize(-ca * 0.22, 0.97, -sa * 0.22);
      const [nrx, nry, nrz] = vec3Normalize(-ca * 0.25 + tx * 0.35, 0.90, -sa * 0.25 + tz * 0.35);

      pushFloraVertex(verts, cx - tx * halfW, y + vFold, cz - tz * halfW, nlx, nly, nlz, -1.0, v);
      pushFloraVertex(verts, cx, y, cz, ncx, ncy, ncz, 0.0, v);
      pushFloraVertex(verts, cx + tx * halfW, y + vFold, cz + tz * halfW, nrx, nry, nrz, 1.0, v);
    }

    for (let s = 0; s < segs; s++) {
      const r0 = baseVert + s * 3;
      const r1 = baseVert + (s + 1) * 3;
      idxs.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
      idxs.push(r0 + 1, r1 + 1, r1 + 2, r0 + 1, r1 + 2, r0 + 2);
    }
  }

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idxs), gl.STATIC_DRAW);

  return { vbo, ebo, indexCount: idxs.length, tris: idxs.length / 3 };
}

function createGrassPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const blades = 8;

  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI * 2.0 + Math.cos(b * 3.1) * 0.28;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const tx = -sa;
    const tz = ca;

    const h = 0.26 + ((b * 37) % 10) * 0.024;
    const spread = 0.09 + ((b * 19) % 7) * 0.022;
    const r0 = 0.02 + (b % 3) * 0.015;
    const w0 = 0.014;
    const w1 = 0.009;

    const baseVert = verts.length / 8;
    const [n0x, n0y, n0z] = vec3Normalize(ca * 0.45, 0.88, sa * 0.45);
    const [n1x, n1y, n1z] = vec3Normalize(ca * 0.65, 0.75, sa * 0.65);

    pushFloraVertex(verts, ca * r0 - tx * w0, -0.01, sa * r0 - tz * w0, n0x, n0y, n0z, -1.0, 0.0);
    pushFloraVertex(verts, ca * r0 + tx * w0, -0.01, sa * r0 + tz * w0, n0x, n0y, n0z, 1.0, 0.0);

    const rMid = r0 + spread * 0.48;
    const yMid = h * 0.64;
    pushFloraVertex(verts, ca * rMid - tx * w1, yMid, sa * rMid - tz * w1, n1x, n1y, n1z, -0.7, 0.55);
    pushFloraVertex(verts, ca * rMid + tx * w1, yMid, sa * rMid + tz * w1, n1x, n1y, n1z, 0.7, 0.55);

    const rTip = r0 + spread;
    pushFloraVertex(verts, ca * rTip, h * 0.96, sa * rTip, n1x, n1y, n1z, 0.0, 1.0);

    idxs.push(baseVert, baseVert + 2, baseVert + 3);
    idxs.push(baseVert, baseVert + 3, baseVert + 1);
    idxs.push(baseVert + 2, baseVert + 4, baseVert + 3);
  }

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idxs), gl.STATIC_DRAW);

  return { vbo, ebo, indexCount: idxs.length, tris: idxs.length / 3 };
}

function createShrubPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const boughs = 4;

  for (let b = 0; b < boughs; b++) {
    const ang = (b / boughs) * Math.PI * 2.0 + 0.38;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const tx = -sa;
    const tz = ca;

    const baseVert = verts.length / 8;
    const steps = Array.of(
      { v: 0.0, r: 0.02, y: -0.01, hw: 0.08 },
      { v: 0.52, r: 0.13, y: 0.21, hw: 0.15 },
      { v: 1.0, r: 0.24, y: 0.32, hw: 0.13 }
    );

    for (let s = 0; s < steps.length; s++) {
      const st = steps[s];
      const [nx, ny, nz] = vec3Normalize(ca * 0.38, 0.92, sa * 0.38);
      pushFloraVertex(verts, ca * st.r - tx * st.hw, st.y, sa * st.r - tz * st.hw, nx, ny, nz, -1.0, st.v);
      pushFloraVertex(verts, ca * st.r + tx * st.hw, st.y, sa * st.r + tz * st.hw, nx, ny, nz, 1.0, st.v);
    }

    idxs.push(baseVert, baseVert + 2, baseVert + 3, baseVert, baseVert + 3, baseVert + 1);
    idxs.push(baseVert + 2, baseVert + 4, baseVert + 5, baseVert + 2, baseVert + 5, baseVert + 3);
  }

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idxs), gl.STATIC_DRAW);

  return { vbo, ebo, indexCount: idxs.length, tris: idxs.length / 3 };
}

function uploadFloraBatchVao(gl, proto, instArray) {
  const instanceCount = instArray.length / 7;
  if (instanceCount === 0) return null;

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, proto.vbo);
  const vStride = 8 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, vStride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, vStride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, vStride, 6 * 4);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instArray), gl.STATIC_DRAW);

  const iStride = 7 * 4;
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, iStride, 0);
  gl.vertexAttribDivisor(3, 1);

  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 3, gl.FLOAT, false, iStride, 4 * 4);
  gl.vertexAttribDivisor(4, 1);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, proto.ebo);
  gl.bindVertexArray(null);

  return {
    vao,
    indexCount: proto.indexCount,
    instanceCount,
    tris: instanceCount * proto.tris
  };
}

export function createFloraSystem(gl, treesSys) {
  const W = CONFIG.WORLD_SIZE;
  const sectorGrid = 4;
  const sectorSize = W / sectorGrid;

  const bucketN = 40;
  const bucketSize = W / bucketN;
  const buckets = Array.from({ length: bucketN * bucketN }, () => Array.of());
  for (let i = 0; i < treesSys.colliders.length; i++) {
    const c = treesSys.colliders[i];
    const bx = Math.min(bucketN - 1, Math.floor(c.x / bucketSize));
    const bz = Math.min(bucketN - 1, Math.floor(c.z / bucketSize));
    buckets[bz * bucketN + bx].push(c);
  }

  function nearestTrunkInfo(x, z) {
    const bx = Math.floor(x / bucketSize);
    const bz = Math.floor(z / bucketSize);
    let minClearance = 999.0;
    for (let dz = -1; dz <= 1; dz++) {
      const nz = ((bz + dz) % bucketN + bucketN) % bucketN;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = ((bx + dx) % bucketN + bucketN) % bucketN;
        const arr = buckets[nz * bucketN + nx];
        for (let k = 0; k < arr.length; k++) {
          let ddx = Math.abs(x - arr[k].x);
          let ddz = Math.abs(z - arr[k].z);
          if (ddx > W * 0.5) ddx = W - ddx;
          if (ddz > W * 0.5) ddz = W - ddz;
          const d = Math.hypot(ddx, ddz) - arr[k].r;
          if (d < minClearance) minClearance = d;
        }
      }
    }
    return minClearance;
  }

  const sectors = Array.of();
  for (let sz = 0; sz < sectorGrid; sz++) {
    for (let sx = 0; sx < sectorGrid; sx++) {
      sectors.push({
        cx: (sx + 0.5) * sectorSize,
        cz: (sz + 0.5) * sectorSize,
        ferns: Array.of(),
        grass: Array.of(),
        shrubs: Array.of()
      });
    }
  }

  let totalFerns = 0, totalGrass = 0, totalBilberries = 0, totalHeather = 0;

  const cell = 2.05;
  const gridN = Math.floor(W / cell);

  for (let gz = 0; gz < gridN; gz++) {
    for (let gx = 0; gx < gridN; gx++) {
      const rPick = hash2D(gx, gz, 311);
      if (rPick < 0.24) continue;

      const x = (((gx + hash2D(gx, gz, 331)) * cell) % W + W) % W;
      const z = (((gz + hash2D(gx, gz, 353)) * cell) % W + W) % W;

      const y = getTerrainHeight(x, z);
      const [nx, ny, nz] = getTerrainNormal(x, z);
      if (ny < 0.84) continue;

      const clearance = nearestTrunkInfo(x, z);
      if (clearance < 0.16) continue;

      const [moisture, clearing] = getTerrainBiome(x, z, y, ny);

      const sx = Math.min(sectorGrid - 1, Math.floor(x / sectorSize));
      const sz = Math.min(sectorGrid - 1, Math.floor(z / sectorSize));
      const sec = sectors[sz * sectorGrid + sx];

      const yaw = hash2D(gx, gz, 379) * Math.PI * 2.0;
      const seed = hash2D(gx, gz, 401) * 100.0;
      const rSpecies = hash2D(gx, gz, 433);
      const clumpNoise = hash2D(Math.floor(gx / 4), Math.floor(gz / 4), 461);

      const nearTreeBonus = clearance < 3.4 ? 0.22 : 0.0;

      const fernSuit = (moisture > 0.38 ? (moisture - 0.30) * 1.15 : 0.0) + nearTreeBonus - clearing * 0.45;
      const heatherSuit = (clearing > 0.26 && moisture < 0.56) ? clearing * 1.35 * clumpNoise : 0.0;
      const bilberrySuit = (moisture > 0.26 && moisture < 0.78 && clearing < 0.55) ? (0.42 + clumpNoise * 0.45 + nearTreeBonus * 0.5) : 0.0;

      if (heatherSuit > 0.32 && rSpecies < 0.62) {
        const sc = 0.78 + hash2D(gx, gz, 487) * 0.52;
        sec.shrubs.push(x, y, z, sc, yaw, 3.0, seed);
        totalHeather++;
      } else if (fernSuit > 0.36 && rSpecies < 0.38 + fernSuit * 0.28) {
        const sc = 0.75 + hash2D(gx, gz, 503) * 0.65;
        sec.ferns.push(x, y, z, sc, yaw, 0.0, seed);
        totalFerns++;
      } else if (bilberrySuit > 0.48 && rSpecies < 0.68) {
        const sc = 0.80 + hash2D(gx, gz, 521) * 0.48;
        sec.shrubs.push(x, y, z, sc, yaw, 2.0, seed);
        totalBilberries++;
      } else {
        const grassProb = 0.45 + clearing * 0.45;
        if (hash2D(gx, gz, 547) < grassProb) {
          const sc = 0.75 + hash2D(gx, gz, 563) * 0.72;
          sec.grass.push(x, y, z, sc, yaw, 1.0, seed);
          totalGrass++;
        }
      }
    }
  }

  const fernProto = createFernPrototype(gl);
  const grassProto = createGrassPrototype(gl);
  const shrubProto = createShrubPrototype(gl);

  const gpuSectors = sectors.map((sec) => ({
    cx: sec.cx,
    cz: sec.cz,
    fernBatch: uploadFloraBatchVao(gl, fernProto, sec.ferns),
    grassBatch: uploadFloraBatchVao(gl, grassProto, sec.grass),
    shrubBatch: uploadFloraBatchVao(gl, shrubProto, sec.shrubs)
  }));

  return {
    gpuSectors,
    totalFerns,
    totalGrass,
    totalBilberries,
    totalHeather,
    floraPerTile: totalFerns + totalGrass + totalBilberries + totalHeather
  };
}

export function renderFlora(gl, floraSys, uTileOffsetLoc, playerX, playerZ, camForward, floraDensity) {
  if (floraDensity <= 0.01) return 0;

  const W = CONFIG.WORLD_SIZE;
  const baseTileX = Math.floor(playerX / W);
  const baseTileZ = Math.floor(playerZ / W);
  const [cfx, cfy, cfz] = camForward;

  gl.disable(gl.CULL_FACE);

  let trisDrawn = 0;
  for (let tz = -1; tz <= 1; tz++) {
    for (let tx = -1; tx <= 1; tx++) {
      const ox = (baseTileX + tx) * W;
      const oz = (baseTileZ + tz) * W;

      for (let i = 0; i < floraSys.gpuSectors.length; i++) {
        const sec = floraSys.gpuSectors[i];
        const dx = (ox + sec.cx) - playerX;
        const dz = (oz + sec.cz) - playerZ;
        const dist = Math.hypot(dx, dz);

        if (dist > 168.0) continue;
        if (dist > 76.0) {
          const dotFwd = (dx * cfx + dz * cfz) / dist;
          if (dotFwd < -0.32) continue;
        }

        gl.uniform2f(uTileOffsetLoc, ox, oz);

        if (sec.fernBatch) {
          gl.bindVertexArray(sec.fernBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.fernBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.fernBatch.instanceCount);
          trisDrawn += sec.fernBatch.tris;
        }
        if (sec.grassBatch) {
          gl.bindVertexArray(sec.grassBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.grassBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.grassBatch.instanceCount);
          trisDrawn += sec.grassBatch.tris;
        }
        if (sec.shrubBatch) {
          gl.bindVertexArray(sec.shrubBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.shrubBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.shrubBatch.instanceCount);
          trisDrawn += sec.shrubBatch.tris;
        }
      }
    }
  }

  gl.bindVertexArray(null);
  gl.enable(gl.CULL_FACE);
  return trisDrawn;
}

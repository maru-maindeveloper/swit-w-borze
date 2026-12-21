function pushDebrisVertex(verts, x, y, z, nx, ny, nz, u, v, subPart) {
  verts.push(x, y, z, nx, ny, nz, u, v, subPart);
}

function addDebrisTube(verts, idxs, points, radii, sides, subPart, capEnds) {
  const baseVertex = verts.length / 9;
  const rings = points.length;

  for (let r = 0; r < rings; r++) {
    const [px, py, pz] = points[r];
    const [p0x, p0y, p0z] = points[Math.max(0, r - 1)];
    const [p1x, p1y, p1z] = points[Math.min(rings - 1, r + 1)];
    const [ax, ay, az] = vec3Normalize(p1x - p0x, p1y - p0y, p1z - p0z);
    const [rx, ry, rz] = Math.abs(ay) < 0.92 ? Array.of(0, 1, 0) : Array.of(1, 0, 0);
    const [urx, ury, urz] = vec3Cross(rx, ry, rz, ax, ay, az);
    const [ux, uy, uz] = vec3Normalize(urx, ury, urz);
    const [wx, wy, wz] = vec3Cross(ax, ay, az, ux, uy, uz);

    const rad = radii[r];
    const vCoord = r / Math.max(1, rings - 1);

    for (let s = 0; s < sides; s++) {
      const uCoord = s / sides;
      const ang = uCoord * Math.PI * 2.0;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const nx = ux * ca + wx * sa;
      const ny = uy * ca + wy * sa;
      const nz = uz * ca + wz * sa;
      pushDebrisVertex(
        verts,
        px + nx * rad, py + ny * rad, pz + nz * rad,
        nx, ny, nz,
        uCoord, vCoord, subPart
      );
    }
  }

  for (let r = 0; r < rings - 1; r++) {
    const rowA = baseVertex + r * sides;
    const rowB = baseVertex + (r + 1) * sides;
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      idxs.push(rowA + s, rowB + s, rowB + sNext);
      idxs.push(rowA + s, rowB + sNext, rowA + sNext);
    }
  }

  if (capEnds) {
    const ends = Array.of(0, rings - 1);
    for (let e = 0; e < ends.length; e++) {
      const rIdx = ends[e];
      const [cx, cy, cz] = points[rIdx];
      const [n0x, n0y, n0z] = points[Math.max(0, rIdx - 1)];
      const [n1x, n1y, n1z] = points[Math.min(rings - 1, rIdx + 1)];
      const dirSign = rIdx === 0 ? -1.0 : 1.0;
      const [ax, ay, az] = vec3Normalize((n1x - n0x) * dirSign, (n1y - n0y) * dirSign, (n1z - n0z) * dirSign);
      const [rx, ry, rz] = Math.abs(ay) < 0.92 ? Array.of(0, 1, 0) : Array.of(1, 0, 0);
      const [urx, ury, urz] = vec3Cross(rx, ry, rz, ax, ay, az);
      const [ux, uy, uz] = vec3Normalize(urx, ury, urz);
      const [wx, wy, wz] = vec3Cross(ax, ay, az, ux, uy, uz);
      const rad = radii[rIdx];

      const centerVert = verts.length / 9;
      pushDebrisVertex(verts, cx, cy, cz, ax, ay, az, 0.5, 0.0, 1.0);
      for (let s = 0; s < sides; s++) {
        const uCoord = s / sides;
        const ang = uCoord * Math.PI * 2.0;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const jag = 0.88 + 0.16 * Math.sin(ang * 3.0 + rIdx * 2.1);
        const vx = cx + (ux * ca + wx * sa) * rad * jag;
        const vy = cy + (uy * ca + wy * sa) * rad * jag;
        const vz = cz + (uz * ca + wz * sa) * rad * jag;
        pushDebrisVertex(verts, vx, vy, vz, ax, ay, az, uCoord, 1.0, 1.0);
      }
      for (let s = 0; s < sides; s++) {
        const sNext = (s + 1) % sides;
        if (dirSign > 0) {
          idxs.push(centerVert, centerVert + 1 + s, centerVert + 1 + sNext);
        } else {
          idxs.push(centerVert, centerVert + 1 + sNext, centerVert + 1 + s);
        }
      }
    }
  }
}

function finalizeDebrisProto(gl, verts, idxs) {
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idxs), gl.STATIC_DRAW);

  return { vbo, ebo, indexCount: idxs.length, tris: idxs.length / 3 };
}

function createErraticBoulderPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const latSteps = 6;
  const lonSteps = 10;

  for (let lat = 0; lat <= latSteps; lat++) {
    const v = lat / latSteps;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let lon = 0; lon < lonSteps; lon++) {
      const u = lon / lonSteps;
      const theta = u * Math.PI * 2.0;
      const ux = sinP * Math.cos(theta);
      const uy = cosP;
      const uz = sinP * Math.sin(theta);

      const facet =
        1.0 +
        0.14 * Math.sin(ux * 3.1 + uz * 2.7) +
        0.09 * Math.cos(uy * 4.2 - ux * 2.3) +
        0.06 * Math.sin((ux - uz) * 5.0);

      const px = ux * 0.62 * facet;
      const rawY = uy * 0.46 * facet;
      const py = rawY < -0.14 ? -0.14 + (rawY + 0.14) * 0.25 : rawY + 0.16;
      const pz = uz * 0.56 * facet;

      const [nx, ny, nz] = vec3Normalize(ux * 0.9, uy * 1.15 + 0.1, uz * 0.95);
      pushDebrisVertex(verts, px, py, pz, nx, ny, nz, u, v, 0.0);
    }
  }

  for (let lat = 0; lat < latSteps; lat++) {
    const rowA = lat * lonSteps;
    const rowB = (lat + 1) * lonSteps;
    for (let lon = 0; lon < lonSteps; lon++) {
      const lonNext = (lon + 1) % lonSteps;
      idxs.push(rowA + lon, rowB + lon, rowB + lonNext);
      idxs.push(rowA + lon, rowB + lonNext, rowA + lonNext);
    }
  }

  return finalizeDebrisProto(gl, verts, idxs);
}

function createFallenLogPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();

  const mainPts = Array.of(
    Array.of(-1.85, 0.13, 0.03),
    Array.of(-1.10, 0.15, -0.04),
    Array.of(-0.30, 0.16, 0.02),
    Array.of(0.55, 0.15, 0.05),
    Array.of(1.25, 0.13, -0.02),
    Array.of(1.85, 0.11, -0.05)
  );
  const mainRadii = Array.of(0.21, 0.195, 0.18, 0.165, 0.15, 0.13);
  addDebrisTube(verts, idxs, mainPts, mainRadii, 8, 0.0, true);

  const stubA = Array.of(
    Array.of(-0.55, 0.22, 0.04),
    Array.of(-0.42, 0.38, 0.18),
    Array.of(-0.34, 0.48, 0.25)
  );
  addDebrisTube(verts, idxs, stubA, Array.of(0.075, 0.052, 0.035), 5, 0.0, true);

  const stubB = Array.of(
    Array.of(0.78, 0.19, 0.02),
    Array.of(0.95, 0.29, -0.20),
    Array.of(1.06, 0.34, -0.30)
  );
  addDebrisTube(verts, idxs, stubB, Array.of(0.065, 0.045, 0.028), 5, 0.0, true);

  return finalizeDebrisProto(gl, verts, idxs);
}

function createTreeStumpPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const rings = 5;
  const sides = 12;
  const height = 0.44;

  for (let r = 0; r < rings; r++) {
    const v = r / (rings - 1);
    const y = -0.08 + v * (height + 0.08);
    const rootFlare = Math.pow(1.0 - v, 2.2) * 0.18;

    for (let s = 0; s < sides; s++) {
      const u = s / sides;
      const ang = u * Math.PI * 2.0;
      const lobe = (0.5 + 0.5 * Math.cos(ang * 5.0 + 0.4)) * Math.pow(1.0 - v, 1.7) * 0.13;
      const rad = 0.24 + rootFlare + lobe - v * 0.025;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const [nx, ny, nz] = vec3Normalize(ca, 0.22 * (1.0 - v), sa);
      pushDebrisVertex(verts, ca * rad, y, sa * rad, nx, ny, nz, u, v, 0.0);
    }
  }

  for (let r = 0; r < rings - 1; r++) {
    const rowA = r * sides;
    const rowB = (r + 1) * sides;
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      idxs.push(rowA + s, rowB + s, rowB + sNext);
      idxs.push(rowA + s, rowB + sNext, rowA + sNext);
    }
  }

  const centerIdx = verts.length / 9;
  const topY = height;
  pushDebrisVertex(verts, 0.0, topY + 0.008, 0.0, 0.04, 0.998, 0.02, 0.5, 0.0, 1.0);

  for (let s = 0; s < sides; s++) {
    const u = s / sides;
    const ang = u * Math.PI * 2.0;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const rad = 0.215 + 0.012 * Math.sin(ang * 3.0);
    const tiltCut = ca * 0.014;
    pushDebrisVertex(verts, ca * rad, topY + tiltCut, sa * rad, 0.04, 0.998, 0.02, u, 1.0, 1.0);
  }

  for (let s = 0; s < sides; s++) {
    const sNext = (s + 1) % sides;
    idxs.push(centerIdx, centerIdx + 1 + sNext, centerIdx + 1 + s);
  }

  return finalizeDebrisProto(gl, verts, idxs);
}

function createDryTwigPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();

  const mainStem = Array.of(
    Array.of(-0.36, 0.012, -0.03),
    Array.of(-0.12, 0.024, 0.02),
    Array.of(0.10, 0.020, 0.00),
    Array.of(0.34, 0.032, 0.06)
  );
  addDebrisTube(verts, idxs, mainStem, Array.of(0.018, 0.015, 0.012, 0.007), 5, 0.0, false);

  const forkBranch = Array.of(
    Array.of(0.02, 0.021, 0.01),
    Array.of(0.16, 0.042, -0.11),
    Array.of(0.28, 0.055, -0.19)
  );
  addDebrisTube(verts, idxs, forkBranch, Array.of(0.011, 0.008, 0.004), 4, 0.0, false);

  return finalizeDebrisProto(gl, verts, idxs);
}

function createPineConePrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const rings = 6;
  const sides = 7;

  const profileR = Array.of(0.012, 0.040, 0.048, 0.041, 0.026, 0.005);
  const profileY = Array.of(0.005, 0.022, 0.048, 0.076, 0.100, 0.118);

  for (let r = 0; r < rings; r++) {
    const v = r / (rings - 1);
    const rad = profileR[r];
    const py = profileY[r];
    for (let s = 0; s < sides; s++) {
      const u = s / sides;
      const ang = u * Math.PI * 2.0 + r * 0.45;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const lx = ca * rad + py * 0.48 - 0.025;
      const ly = py * 0.72 + (1.0 - ca) * rad * 0.22;
      const lz = sa * rad;
      const [nx, ny, nz] = vec3Normalize(ca * 0.85, 0.45 + v * 0.35, sa * 0.85);
      pushDebrisVertex(verts, lx, ly, lz, nx, ny, nz, u, v, 0.0);
    }
  }

  for (let r = 0; r < rings - 1; r++) {
    const rowA = r * sides;
    const rowB = (r + 1) * sides;
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      idxs.push(rowA + s, rowB + s, rowB + sNext);
      idxs.push(rowA + s, rowB + sNext, rowA + sNext);
    }
  }

  return finalizeDebrisProto(gl, verts, idxs);
}

function uploadDebrisBatchVao(gl, proto, instArray) {
  const instanceCount = instArray.length / 8;
  if (instanceCount === 0) return null;

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, proto.vbo);
  const vStride = 9 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, vStride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, vStride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, vStride, 6 * 4);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instArray), gl.STATIC_DRAW);

  const iStride = 8 * 4;
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, iStride, 0);
  gl.vertexAttribDivisor(3, 1);

  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, iStride, 4 * 4);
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

function createDebrisSystem(gl, treesSys, spawnX, spawnZ) {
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

  function nearestTreeClearance(x, z) {
    const bx = Math.floor(x / bucketSize);
    const bz = Math.floor(z / bucketSize);
    let minClear = 999.0;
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
          if (d < minClear) minClear = d;
        }
      }
    }
    return minClear;
  }

  function distToSpawn(x, z) {
    let dx = Math.abs(x - spawnX);
    let dz = Math.abs(z - spawnZ);
    if (dx > W * 0.5) dx = W - dx;
    if (dz > W * 0.5) dz = W - dz;
    return Math.hypot(dx, dz);
  }

  const macroBoulders = Array.of();
  const macroLogs = Array.of();
  const macroStumps = Array.of();

  const microSectors = Array.of();
  for (let sz = 0; sz < sectorGrid; sz++) {
    for (let sx = 0; sx < sectorGrid; sx++) {
      microSectors.push({
        cx: (sx + 0.5) * sectorSize,
        cz: (sz + 0.5) * sectorSize,
        twigs: Array.of(),
        cones: Array.of()
      });
    }
  }

  const macroCell = 15.5;
  const macroN = Math.floor(W / macroCell);

  for (let gz = 0; gz < macroN; gz++) {
    for (let gx = 0; gx < macroN; gx++) {
      const rRoll = hash2D(gx, gz, 601);
      if (rRoll < 0.34) continue;

      const x = (((gx + 0.15 + hash2D(gx, gz, 613) * 0.70) * macroCell) % W + W) % W;
      const z = (((gz + 0.15 + hash2D(gx, gz, 619) * 0.70) * macroCell) % W + W) % W;

      if (distToSpawn(x, z) < 5.5) continue;
      if (nearestTreeClearance(x, z) < 0.95) continue;

      const y = getTerrainHeight(x, z);
      const [nx, ny, nz] = getTerrainNormal(x, z);
      if (ny < 0.76) continue;

      const [moisture, clearing] = getTerrainBiome(x, z, y, ny);
      const yaw = hash2D(gx, gz, 631) * Math.PI * 2.0;
      const seed = hash2D(gx, gz, 643) * 60.0;
      const rType = hash2D(gx, gz, 653);

      const dirX = Math.cos(yaw);
      const dirZ = Math.sin(yaw);
      const hFront = getTerrainHeight(x + dirX * 1.1, z + dirZ * 1.1);
      const hBack = getTerrainHeight(x - dirX * 1.1, z - dirZ * 1.1);
      const slopeTilt = Math.atan2(hFront - hBack, 2.2);

      if (rType < 0.32) {
        const scale = 0.68 + hash2D(gx, gz, 661) * 1.05;
        macroBoulders.push(x, y - 0.05 * scale, z, scale, yaw, slopeTilt * 0.55, 0.0, seed);
        treesSys.colliders.push({ x, z, r: 0.48 * scale });
      } else if (rType < 0.68) {
        if (ny < 0.83) continue;
        const scale = 0.82 + hash2D(gx, gz, 673) * 0.50;
        macroLogs.push(x, y - 0.03, z, scale, yaw, slopeTilt * 0.88, 1.0, seed);
        const stepOff = 1.15 * scale;
        treesSys.colliders.push({ x, z, r: 0.24 * scale });
        treesSys.colliders.push({
          x: ((x + dirX * stepOff) % W + W) % W,
          z: ((z + dirZ * stepOff) % W + W) % W,
          r: 0.22 * scale
        });
        treesSys.colliders.push({
          x: ((x - dirX * stepOff) % W + W) % W,
          z: ((z - dirZ * stepOff) % W + W) % W,
          r: 0.22 * scale
        });
      } else {
        if (clearing > 0.68 && hash2D(gx, gz, 677) < 0.5) continue;
        const scale = 0.78 + hash2D(gx, gz, 683) * 0.52;
        macroStumps.push(x, y - 0.02, z, scale, yaw, slopeTilt * 0.35, 2.0, seed);
        treesSys.colliders.push({ x, z, r: 0.26 * scale });
      }
    }
  }

  const microCell = 3.35;
  const microN = Math.floor(W / microCell);
  let totalTwigs = 0;
  let totalCones = 0;

  for (let gz = 0; gz < microN; gz++) {
    for (let gx = 0; gx < microN; gx++) {
      const rPick = hash2D(gx, gz, 701);
      if (rPick < 0.42) continue;

      const x = (((gx + hash2D(gx, gz, 709)) * microCell) % W + W) % W;
      const z = (((gz + hash2D(gx, gz, 719)) * microCell) % W + W) % W;

      const y = getTerrainHeight(x, z);
      const [nx, ny, nz] = getTerrainNormal(x, z);
      if (ny < 0.82) continue;

      const treeDist = nearestTreeClearance(x, z);
      if (treeDist < 0.18 || treeDist > 7.5) continue;

      const [moisture, clearing] = getTerrainBiome(x, z, y, ny);
      if (clearing > 0.52 && hash2D(gx, gz, 727) < 0.75) continue;

      const sx = Math.min(sectorGrid - 1, Math.floor(x / sectorSize));
      const sz = Math.min(sectorGrid - 1, Math.floor(z / sectorSize));
      const sec = microSectors[sz * sectorGrid + sx];

      const yaw = hash2D(gx, gz, 733) * Math.PI * 2.0;
      const seed = hash2D(gx, gz, 739) * 80.0;
      const tilt = (hash2D(gx, gz, 743) - 0.5) * 0.16;

      const coneSuit = (treeDist < 4.2 ? 0.62 : 0.28) * (moisture < 0.68 ? 1.0 : 0.45);
      if (hash2D(gx, gz, 751) < coneSuit) {
        const sc = 0.85 + hash2D(gx, gz, 757) * 0.55;
        sec.cones.push(x, y + 0.005, z, sc, yaw, tilt, 4.0, seed);
        totalCones++;
      } else {
        const sc = 0.75 + hash2D(gx, gz, 761) * 0.70;
        sec.twigs.push(x, y + 0.006, z, sc, yaw, tilt, 3.0, seed);
        totalTwigs++;
      }
    }
  }

  const boulderProto = createErraticBoulderPrototype(gl);
  const logProto = createFallenLogPrototype(gl);
  const stumpProto = createTreeStumpPrototype(gl);
  const twigProto = createDryTwigPrototype(gl);
  const coneProto = createPineConePrototype(gl);

  const boulderBatch = uploadDebrisBatchVao(gl, boulderProto, macroBoulders);
  const logBatch = uploadDebrisBatchVao(gl, logProto, macroLogs);
  const stumpBatch = uploadDebrisBatchVao(gl, stumpProto, macroStumps);

  const gpuMicroSectors = microSectors.map((sec) => ({
    cx: sec.cx,
    cz: sec.cz,
    twigBatch: uploadDebrisBatchVao(gl, twigProto, sec.twigs),
    coneBatch: uploadDebrisBatchVao(gl, coneProto, sec.cones)
  }));

  const bouldersCount = macroBoulders.length / 8;
  const logsCount = macroLogs.length / 8;
  const stumpsCount = macroStumps.length / 8;

  return {
    boulderBatch,
    logBatch,
    stumpBatch,
    gpuMicroSectors,
    bouldersCount,
    logsCount,
    stumpsCount,
    totalTwigs,
    totalCones,
    debrisPerTile: bouldersCount + logsCount + stumpsCount + totalTwigs + totalCones
  };
}

function renderDebris(gl, debrisSys, uTileOffsetLoc, playerX, playerZ, camForward) {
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

      let drawMacro = true;
      if (tx !== 0 || tz !== 0) {
        const centerDx = (ox + W * 0.5) - playerX;
        const centerDz = (oz + W * 0.5) - playerZ;
        const dist = Math.hypot(centerDx, centerDz);
        const dotFwd = (centerDx * cfx + centerDz * cfz) / Math.max(dist, 1.0);
        if (dist > 340.0 || (dist > 180.0 && dotFwd < -0.35)) {
          drawMacro = false;
        }
      }

      if (drawMacro) {
        gl.uniform2f(uTileOffsetLoc, ox, oz);
        if (debrisSys.boulderBatch) {
          gl.bindVertexArray(debrisSys.boulderBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, debrisSys.boulderBatch.indexCount, gl.UNSIGNED_SHORT, 0, debrisSys.boulderBatch.instanceCount);
          trisDrawn += debrisSys.boulderBatch.tris;
        }
        if (debrisSys.logBatch) {
          gl.bindVertexArray(debrisSys.logBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, debrisSys.logBatch.indexCount, gl.UNSIGNED_SHORT, 0, debrisSys.logBatch.instanceCount);
          trisDrawn += debrisSys.logBatch.tris;
        }
        if (debrisSys.stumpBatch) {
          gl.bindVertexArray(debrisSys.stumpBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, debrisSys.stumpBatch.indexCount, gl.UNSIGNED_SHORT, 0, debrisSys.stumpBatch.instanceCount);
          trisDrawn += debrisSys.stumpBatch.tris;
        }
      }

      for (let i = 0; i < debrisSys.gpuMicroSectors.length; i++) {
        const sec = debrisSys.gpuMicroSectors[i];
        const dx = (ox + sec.cx) - playerX;
        const dz = (oz + sec.cz) - playerZ;
        const dist = Math.hypot(dx, dz);

        if (dist > 118.0) continue;
        if (dist > 55.0) {
          const dotFwd = (dx * cfx + dz * cfz) / dist;
          if (dotFwd < -0.30) continue;
        }

        gl.uniform2f(uTileOffsetLoc, ox, oz);
        if (sec.twigBatch) {
          gl.bindVertexArray(sec.twigBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.twigBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.twigBatch.instanceCount);
          trisDrawn += sec.twigBatch.tris;
        }
        if (sec.coneBatch) {
          gl.bindVertexArray(sec.coneBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.coneBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.coneBatch.instanceCount);
          trisDrawn += sec.coneBatch.tris;
        }
      }
    }
  }

  gl.bindVertexArray(null);
  gl.enable(gl.CULL_FACE);
  return trisDrawn;
}

function pushMushroomVertex(verts, x, y, z, nx, ny, nz, u, v, part) {
  verts.push(x, y, z, nx, ny, nz, u, v, part);
}

function addLatheSection(verts, idxs, profR, profY, profPart, sides, bendX) {
  const baseVert = verts.length / 9;
  const rings = profR.length;

  for (let r = 0; r < rings; r++) {
    const rad = profR[r];
    const py = profY[r];
    const part = profPart[r];

    let rStart = r;
    while (rStart > 0 && profPart[rStart - 1] === part) rStart--;
    let rEnd = r;
    while (rEnd < rings - 1 && profPart[rEnd + 1] === part) rEnd++;
    const localV = rEnd > rStart ? (r - rStart) / (rEnd - rStart) : 0.5;

    const rPrev = Math.max(0, r - 1);
    const rNext = Math.min(rings - 1, r + 1);
    const dR = profR[rNext] - profR[rPrev];
    const dY = profY[rNext] - profY[rPrev];

    const shiftX = bendX * py * py;

    for (let s = 0; s < sides; s++) {
      const u = s / sides;
      const ang = u * Math.PI * 2.0;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      const vx = ca * rad + shiftX;
      const vy = py;
      const vz = sa * rad;

      const outR = dY;
      const outY = -dR;
      const [nx, ny, nz] = vec3Normalize(ca * outR, outY, sa * outR);
      pushMushroomVertex(verts, vx, vy, vz, nx, ny, nz, u, localV, part);
    }
  }

  for (let r = 0; r < rings - 1; r++) {
    const rowA = baseVert + r * sides;
    const rowB = baseVert + (r + 1) * sides;
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      idxs.push(rowA + s, rowB + s, rowB + sNext);
      idxs.push(rowA + s, rowB + sNext, rowA + sNext);
    }
  }
}

function finalizeMushroomProto(gl, verts, idxs) {
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idxs), gl.STATIC_DRAW);

  return { vbo, ebo, indexCount: idxs.length, tris: idxs.length / 3 };
}

function createBoletusPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const profR = Array.of(
    0.022, 0.035, 0.033, 0.024, 0.019,
    0.020, 0.048, 0.072, 0.074,
    0.070, 0.056, 0.032, 0.001
  );
  const profY = Array.of(
    -0.012, 0.022, 0.052, 0.082, 0.102,
    0.101, 0.097, 0.098, 0.104,
    0.116, 0.132, 0.144, 0.149
  );
  const profPart = Array.of(
    0.0, 0.0, 0.0, 0.0, 0.0,
    2.0, 2.0, 2.0, 1.0,
    1.0, 1.0, 1.0, 1.0
  );
  addLatheSection(verts, idxs, profR, profY, profPart, 12, 0.25);
  return finalizeMushroomProto(gl, verts, idxs);
}

function createChanterellePrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const sides = 12;
  const profR = Array.of(0.009, 0.012, 0.016, 0.026, 0.042, 0.052, 0.049, 0.030, 0.012, 0.001);
  const profY = Array.of(-0.010, 0.016, 0.036, 0.054, 0.070, 0.082, 0.085, 0.076, 0.068, 0.065);
  const profPart = Array.of(0.0, 0.0, 0.0, 2.0, 2.0, 2.0, 1.0, 1.0, 1.0, 1.0);

  const rings = profR.length;
  for (let r = 0; r < rings; r++) {
    const baseR = profR[r];
    const baseY = profY[r];
    const part = profPart[r];
    const rimFactor = (r >= 4 && r <= 7) ? 1.0 : 0.2;

    let rStart = r;
    while (rStart > 0 && profPart[rStart - 1] === part) rStart--;
    let rEnd = r;
    while (rEnd < rings - 1 && profPart[rEnd + 1] === part) rEnd++;
    const localV = rEnd > rStart ? (r - rStart) / (rEnd - rStart) : 0.5;

    const rPrev = Math.max(0, r - 1);
    const rNext = Math.min(rings - 1, r + 1);
    const dR = profR[rNext] - profR[rPrev];
    const dY = profY[rNext] - profY[rPrev];

    for (let s = 0; s < sides; s++) {
      const u = s / sides;
      const ang = u * Math.PI * 2.0;
      const wave = 1.0 + 0.14 * rimFactor * Math.sin(ang * 5.0 + 0.6);
      const yWave = 0.005 * rimFactor * Math.cos(ang * 5.0);
      const rad = baseR * wave;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      const [nx, ny, nz] = vec3Normalize(ca * dY, -dR, sa * dY);
      pushMushroomVertex(verts, ca * rad, baseY + yWave, sa * rad, nx, ny, nz, u, localV, part);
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

  return finalizeMushroomProto(gl, verts, idxs);
}

function createBirchBoletePrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const profR = Array.of(
    0.018, 0.021, 0.017, 0.014, 0.012,
    0.013, 0.038, 0.060, 0.062,
    0.058, 0.045, 0.025, 0.001
  );
  const profY = Array.of(
    -0.012, 0.028, 0.072, 0.115, 0.148,
    0.147, 0.144, 0.145, 0.150,
    0.163, 0.178, 0.190, 0.195
  );
  const profPart = Array.of(
    0.0, 0.0, 0.0, 0.0, 0.0,
    2.0, 2.0, 2.0, 1.0,
    1.0, 1.0, 1.0, 1.0
  );
  addLatheSection(verts, idxs, profR, profY, profPart, 11, 0.45);
  return finalizeMushroomProto(gl, verts, idxs);
}

function createFlyAgaricPrototype(gl) {
  const verts = Array.of();
  const idxs = Array.of();
  const profR = Array.of(
    0.026, 0.018, 0.015, 0.025, 0.014, 0.013,
    0.014, 0.048, 0.082, 0.085,
    0.078, 0.058, 0.032, 0.001
  );
  const profY = Array.of(
    -0.012, 0.025, 0.075, 0.108, 0.116, 0.146,
    0.145, 0.140, 0.136, 0.141,
    0.154, 0.168, 0.178, 0.182
  );
  const profPart = Array.of(
    0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
    2.0, 2.0, 2.0, 1.0,
    1.0, 1.0, 1.0, 1.0
  );
  addLatheSection(verts, idxs, profR, profY, profPart, 12, 0.22);
  return finalizeMushroomProto(gl, verts, idxs);
}

function uploadMushroomBatchVao(gl, proto, instArray) {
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

function collectMycorrhizalTrees(spawnX, spawnZ) {
  const W = CONFIG.WORLD_SIZE;
  const cell = 9.2;
  const gridN = Math.floor(W / cell);
  const pines = Array.of();
  const birches = Array.of();

  for (let gz = 0; gz < gridN; gz++) {
    for (let gx = 0; gx < gridN; gx++) {
      if (hash2D(gx, gz, 17) < 0.16) continue;

      const jx = (hash2D(gx, gz, 31) - 0.5) * cell * 0.84;
      const jz = (hash2D(gx, gz, 47) - 0.5) * cell * 0.84;
      const x = ((gx + 0.5) * cell + jx + W) % W;
      const z = ((gz + 0.5) * cell + jz + W) % W;

      let dxSpawn = Math.abs(x - spawnX);
      let dzSpawn = Math.abs(z - spawnZ);
      if (dxSpawn > W * 0.5) dxSpawn = W - dxSpawn;
      if (dzSpawn > W * 0.5) dzSpawn = W - dzSpawn;
      if (dxSpawn * dxSpawn + dzSpawn * dzSpawn < 49.0) continue;

      const y = getTerrainHeight(x, z);
      const [nx, ny, nz] = getTerrainNormal(x, z);
      if (ny < 0.78) continue;

      const [moisture, clearing] = getTerrainBiome(x, z, y, ny);
      if (clearing > 0.42 && hash2D(gx, gz, 59) < 0.88) continue;

      const scale = 0.78 + hash2D(gx, gz, 71) * 0.50;
      const birchChance = (moisture > 0.52 ? 0.44 : 0.10) + (clearing > 0.22 ? 0.25 : 0.0);
      const isBirch = hash2D(gx, gz, 113) < birchChance;

      if (isBirch) {
        birches.push({ x, y, z, scale, moisture, clearing });
      } else {
        pines.push({ x, y, z, scale, moisture, clearing });
      }
    }
  }

  return { pines, birches };
}

function createMushroomsSystem(gl, treesSys, spawnX, spawnZ) {
  const W = CONFIG.WORLD_SIZE;
  const sectorGrid = 4;
  const sectorSize = W / sectorGrid;

  const bucketN = 40;
  const bucketSize = W / bucketN;
  const colBuckets = Array.from({ length: bucketN * bucketN }, () => Array.of());
  for (let i = 0; i < treesSys.colliders.length; i++) {
    const c = treesSys.colliders[i];
    const bx = Math.min(bucketN - 1, Math.floor(c.x / bucketSize));
    const bz = Math.min(bucketN - 1, Math.floor(c.z / bucketSize));
    colBuckets[bz * bucketN + bx].push(c);
  }

  function isClearOfObstacles(x, z, pad) {
    const bx = Math.floor(x / bucketSize);
    const bz = Math.floor(z / bucketSize);
    for (let dz = -1; dz <= 1; dz++) {
      const nz = ((bz + dz) % bucketN + bucketN) % bucketN;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = ((bx + dx) % bucketN + bucketN) % bucketN;
        const arr = colBuckets[nz * bucketN + nx];
        for (let k = 0; k < arr.length; k++) {
          let ddx = Math.abs(x - arr[k].x);
          let ddz = Math.abs(z - arr[k].z);
          if (ddx > W * 0.5) ddx = W - ddx;
          if (ddz > W * 0.5) ddz = W - ddz;
          if (Math.hypot(ddx, ddz) < arr[k].r + pad) return false;
        }
      }
    }
    return true;
  }

  const sectors = Array.of();
  for (let sz = 0; sz < sectorGrid; sz++) {
    for (let sx = 0; sx < sectorGrid; sx++) {
      sectors.push({
        cx: (sx + 0.5) * sectorSize,
        cz: (sz + 0.5) * sectorSize,
        boletus: Array.of(),
        chanterelle: Array.of(),
        birchBolete: Array.of(),
        flyAgaric: Array.of()
      });
    }
  }

  const specimens = Array.of();
  let countBoletus = 0, countChanterelle = 0, countBirchBolete = 0, countFlyAgaric = 0;

  function placeMushroom(xRaw, zRaw, scale, yaw, tilt, species, seed) {
    const x = ((xRaw % W) + W) % W;
    const z = ((zRaw % W) + W) % W;
    if (!isClearOfObstacles(x, z, 0.14)) return false;

    const y = getTerrainHeight(x, z);
    const [nx, ny, nz] = getTerrainNormal(x, z);
    if (ny < 0.84) return false;

    const sx = Math.min(sectorGrid - 1, Math.floor(x / sectorSize));
    const sz = Math.min(sectorGrid - 1, Math.floor(z / sectorSize));
    const sec = sectors[sz * sectorGrid + sx];

    if (species === 0) {
      sec.boletus.push(x, y, z, scale, yaw, tilt, 0.0, seed);
      countBoletus++;
    } else if (species === 1) {
      sec.chanterelle.push(x, y, z, scale, yaw, tilt, 1.0, seed);
      countChanterelle++;
    } else if (species === 2) {
      sec.birchBolete.push(x, y, z, scale, yaw, tilt, 2.0, seed);
      countBirchBolete++;
    } else {
      sec.flyAgaric.push(x, y, z, scale, yaw, tilt, 3.0, seed);
      countFlyAgaric++;
    }

    specimens.push({ x, y, z, scale, species, seed });
    return true;
  }

  const { pines, birches } = collectMycorrhizalTrees(spawnX, spawnZ);

  // 1. Mikoryza sosnowa: Borowiki szlachetne oraz gniazda złocistych kurek w mchu
  for (let treeIdx = 0; treeIdx < pines.length; treeIdx++) {
    const tr = pines[treeIdx];
    const rTree = hash2D(treeIdx, 11, 811);

    if (rTree < 0.40 && tr.moisture > 0.18 && tr.moisture < 0.78) {
      const familyCount = hash2D(treeIdx, 17, 821) < 0.58 ? 2 : (hash2D(treeIdx, 19, 823) < 0.25 ? 3 : 1);
      const baseAng = hash2D(treeIdx, 23, 827) * Math.PI * 2.0;
      const baseDist = (0.95 + hash2D(treeIdx, 29, 829) * 2.15) * tr.scale;

      for (let m = 0; m < familyCount; m++) {
        const ang = baseAng + m * 0.34 + (hash2D(treeIdx, m + 31, 839) - 0.5) * 0.25;
        const dist = baseDist + (m === 0 ? 0.0 : (hash2D(treeIdx, m + 37, 853) - 0.3) * 0.55);
        const mx = tr.x + Math.cos(ang) * dist;
        const mz = tr.z + Math.sin(ang) * dist;
        const sc = m === 0
          ? (0.90 + hash2D(treeIdx, 41, 857) * 0.55)
          : (0.48 + hash2D(treeIdx, m + 43, 859) * 0.45);
        const yaw = hash2D(treeIdx, m + 47, 863) * Math.PI * 2.0;
        const tilt = (hash2D(treeIdx, m + 53, 877) - 0.5) * 0.22;
        const seed = hash2D(treeIdx, m + 59, 881) * 90.0;
        placeMushroom(mx, mz, sc, yaw, tilt, 0, seed);
      }
    }

    const rChan = hash2D(treeIdx, 61, 883);
    if (rChan < 0.34 && tr.moisture > 0.34 && tr.clearing < 0.55) {
      const clusterCount = 4 + Math.floor(hash2D(treeIdx, 67, 887) * 5);
      const cAng = hash2D(treeIdx, 71, 907) * Math.PI * 2.0;
      const cDist = 1.4 + hash2D(treeIdx, 73, 911) * 2.6;
      const cx = tr.x + Math.cos(cAng) * cDist;
      const cz = tr.z + Math.sin(cAng) * cDist;

      for (let k = 0; k < clusterCount; k++) {
        const subAng = (k / clusterCount) * Math.PI * 2.0 + hash2D(treeIdx, k + 79, 919) * 0.9;
        const subR = 0.08 + hash2D(treeIdx, k + 83, 929) * 0.62;
        const mx = cx + Math.cos(subAng) * subR;
        const mz = cz + Math.sin(subAng) * subR;
        const sc = 0.68 + hash2D(treeIdx, k + 89, 937) * 0.68;
        const yaw = hash2D(treeIdx, k + 97, 941) * Math.PI * 2.0;
        const tilt = (hash2D(treeIdx, k + 101, 947) - 0.5) * 0.26;
        const seed = hash2D(treeIdx, k + 103, 953) * 90.0;
        placeMushroom(mx, mz, sc, yaw, tilt, 1, seed);
      }
    }
  }

  // 2. Mikoryza brzozowa: Koźlarze babki oraz Muchomory czerwone pod brzozami
  for (let bIdx = 0; bIdx < birches.length; bIdx++) {
    const br = birches[bIdx];

    if (hash2D(bIdx, 13, 967) < 0.46 && br.moisture > 0.24) {
      const count = hash2D(bIdx, 17, 971) < 0.52 ? 2 : 1;
      const baseAng = hash2D(bIdx, 19, 977) * Math.PI * 2.0;
      const baseDist = (0.85 + hash2D(bIdx, 23, 983) * 2.1) * br.scale;

      for (let m = 0; m < count; m++) {
        const ang = baseAng + m * 0.42;
        const dist = baseDist + m * 0.35;
        const mx = br.x + Math.cos(ang) * dist;
        const mz = br.z + Math.sin(ang) * dist;
        const sc = (m === 0 ? 0.88 : 0.60) + hash2D(bIdx, m + 29, 991) * 0.45;
        const yaw = hash2D(bIdx, m + 31, 997) * Math.PI * 2.0;
        const tilt = (hash2D(bIdx, m + 37, 1009) - 0.5) * 0.24;
        const seed = hash2D(bIdx, m + 41, 1013) * 90.0;
        placeMushroom(mx, mz, sc, yaw, tilt, 2, seed);
      }
    }

    if (hash2D(bIdx, 43, 1019) < 0.36) {
      const count = 1 + Math.floor(hash2D(bIdx, 47, 1021) * 2.7);
      const baseAng = hash2D(bIdx, 53, 1031) * Math.PI * 2.0;
      const baseDist = (1.1 + hash2D(bIdx, 59, 1033) * 2.4) * br.scale;

      for (let m = 0; m < count; m++) {
        const ang = baseAng + m * 0.32 + (hash2D(bIdx, m + 61, 1039) - 0.5) * 0.22;
        const dist = baseDist + (hash2D(bIdx, m + 67, 1049) - 0.4) * 0.55;
        const mx = br.x + Math.cos(ang) * dist;
        const mz = br.z + Math.sin(ang) * dist;
        const sc = (m === 0 ? 0.92 : 0.55) + hash2D(bIdx, m + 71, 1051) * 0.48;
        const yaw = hash2D(bIdx, m + 73, 1061) * Math.PI * 2.0;
        const tilt = (hash2D(bIdx, m + 79, 1063) - 0.5) * 0.20;
        const seed = hash2D(bIdx, m + 83, 1069) * 90.0;
        placeMushroom(mx, mz, sc, yaw, tilt, 3, seed);
      }
    }
  }

  const boletusProto = createBoletusPrototype(gl);
  const chanterelleProto = createChanterellePrototype(gl);
  const birchBoleteProto = createBirchBoletePrototype(gl);
  const flyAgaricProto = createFlyAgaricPrototype(gl);

  const gpuSectors = sectors.map((sec) => ({
    cx: sec.cx,
    cz: sec.cz,
    boletusBatch: uploadMushroomBatchVao(gl, boletusProto, sec.boletus),
    chanterelleBatch: uploadMushroomBatchVao(gl, chanterelleProto, sec.chanterelle),
    birchBoleteBatch: uploadMushroomBatchVao(gl, birchBoleteProto, sec.birchBolete),
    flyAgaricBatch: uploadMushroomBatchVao(gl, flyAgaricProto, sec.flyAgaric)
  }));

  return {
    gpuSectors,
    specimens,
    countBoletus,
    countChanterelle,
    countBirchBolete,
    countFlyAgaric,
    mushroomsPerTile: specimens.length
  };
}

function renderMushrooms(gl, mushroomsSys, uTileOffsetLoc, playerX, playerZ, camForward) {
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

      for (let i = 0; i < mushroomsSys.gpuSectors.length; i++) {
        const sec = mushroomsSys.gpuSectors[i];
        const dx = (ox + sec.cx) - playerX;
        const dz = (oz + sec.cz) - playerZ;
        const dist = Math.hypot(dx, dz);

        if (dist > 132.0) continue;
        if (dist > 58.0) {
          const dotFwd = (dx * cfx + dz * cfz) / dist;
          if (dotFwd < -0.30) continue;
        }

        gl.uniform2f(uTileOffsetLoc, ox, oz);

        if (sec.boletusBatch) {
          gl.bindVertexArray(sec.boletusBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.boletusBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.boletusBatch.instanceCount);
          trisDrawn += sec.boletusBatch.tris;
        }
        if (sec.chanterelleBatch) {
          gl.bindVertexArray(sec.chanterelleBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.chanterelleBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.chanterelleBatch.instanceCount);
          trisDrawn += sec.chanterelleBatch.tris;
        }
        if (sec.birchBoleteBatch) {
          gl.bindVertexArray(sec.birchBoleteBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.birchBoleteBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.birchBoleteBatch.instanceCount);
          trisDrawn += sec.birchBoleteBatch.tris;
        }
        if (sec.flyAgaricBatch) {
          gl.bindVertexArray(sec.flyAgaricBatch.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, sec.flyAgaricBatch.indexCount, gl.UNSIGNED_SHORT, 0, sec.flyAgaricBatch.instanceCount);
          trisDrawn += sec.flyAgaricBatch.tris;
        }
      }
    }
  }

  gl.bindVertexArray(null);
  gl.enable(gl.CULL_FACE);
  return trisDrawn;
}

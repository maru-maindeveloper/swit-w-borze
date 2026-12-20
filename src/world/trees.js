import { CONFIG } from '../config.js';
import { vec3Normalize, vec3Cross } from '../core/math3d.js';
import { getTerrainHeight, getTerrainNormal, getTerrainBiome, hash2D } from '../core/noise.js';

function pushTreeVertex(verts, x, y, z, nx, ny, nz, part, h01, paramZ, tx, ty) {
  verts.push(x, y, z, nx, ny, nz, part, h01, paramZ, tx, ty);
}

// Zwężająca się rura 3D (pień lub konar) z ciągłymi współrzędnymi cylindrycznymi (cos, sin)
function addTaperedTube(verts, idxs, points, radii, partType, totalTreeHeight, sides) {
  const baseVertex = verts.length / 11;
  const rings = points.length;

  for (let r = 0; r < rings; r++) {
    const p = points[r];
    const pPrev = points[Math.max(0, r - 1)];
    const pNext = points[Math.min(rings - 1, r + 1)];
    const axis = vec3Normalize(pNext[0] - pPrev[0], pNext[1] - pPrev[1], pNext[2] - pPrev[2]);
    const ref = Math.abs(axis[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0];
    const uRaw = vec3Cross(ref[0], ref[1], ref[2], axis[0], axis[1], axis[2]);
    const U = vec3Normalize(uRaw[0], uRaw[1], uRaw[2]);
    const W = vec3Cross(axis[0], axis[1], axis[2], U[0], U[1], U[2]);

    const rad = radii[r];
    const h01 = Math.min(1.0, Math.max(0.0, p[1] / totalTreeHeight));

    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2.0;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const nx = U[0] * ca + W[0] * sa;
      const ny = U[1] * ca + W[1] * sa;
      const nz = U[2] * ca + W[2] * sa;
      pushTreeVertex(
        verts,
        p[0] + nx * rad, p[1] + ny * rad, p[2] + nz * rad,
        nx, ny, nz,
        partType, h01, rad,
        ca, sa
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
}

// Zdeformowana bryła kępy igliwia/liści z cieniowaniem AO i maską ażurowego brzegu
function addFoliageCluster(verts, idxs, cx, cy, cz, rx, ry, rz, partType, totalTreeHeight, seedPhase) {
  const baseVertex = verts.length / 11;
  const latSteps = 3;
  const lonSteps = 6;

  for (let lat = 0; lat <= latSteps; lat++) {
    const v = lat / latSteps;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let lon = 0; lon < lonSteps; lon++) {
      const theta = (lon / lonSteps) * Math.PI * 2.0;
      const ux = sinP * Math.cos(theta);
      const uy = cosP;
      const uz = sinP * Math.sin(theta);

      const lump = 0.80 + 0.28 * Math.sin(ux * 3.7 + uz * 4.1 + seedPhase) + 0.14 * Math.cos(uy * 5.3 - seedPhase);
      const px = cx + ux * rx * lump;
      const py = cy + uy * ry * lump;
      const pz = cz + uz * rz * lump;

      const n = vec3Normalize(ux / rx, uy / ry, uz / rz);
      const h01 = Math.min(1.0, Math.max(0.0, py / totalTreeHeight));
      const ao = Math.min(1.0, Math.max(0.34, 0.62 + 0.38 * uy));
      // Brzegi kępy są bardziej ażurowe, środek gęstszy
      const coreSolidness = (lat === 0 || lat === latSteps) ? 0.55 : 0.18;

      pushTreeVertex(verts, px, py, pz, n[0], n[1], n[2], partType, h01, ao, coreSolidness, 0.0);
    }
  }

  for (let lat = 0; lat < latSteps; lat++) {
    const rowA = baseVertex + lat * lonSteps;
    const rowB = baseVertex + (lat + 1) * lonSteps;
    for (let lon = 0; lon < lonSteps; lon++) {
      const lonNext = (lon + 1) % lonSteps;
      idxs.push(rowA + lon, rowB + lon, rowB + lonNext);
      idxs.push(rowA + lon, rowB + lonNext, rowA + lonNext);
    }
  }
}

function buildSpeciesGeometry(gl, isBirch, instData, instanceCount) {
  const verts = [];
  const idxs = [];

  if (!isBirch) {
    // SOSNA ZWYCZAJNA: wysokość bazowa 17.5m, nabieg korzeniowy, lekka krzywizna, tylce i parasolowata korona
    const H = 17.5;
    const trunkPts = [
      [0.0, -0.35, 0.0],
      [0.02, 0.65, 0.01],
      [0.14, 4.2, -0.08],
      [0.26, 8.6, 0.06],
      [0.12, 12.8, 0.16],
      [-0.06, 15.8, 0.05],
      [-0.10, 17.3, 0.0]
    ];
    const trunkRadii = [0.40, 0.27, 0.22, 0.18, 0.13, 0.08, 0.03];
    addTaperedTube(verts, idxs, trunkPts, trunkRadii, 0.0, H, 7);

    // Suche dolne tylce sosnowe + grube konary w koronie
    addTaperedTube(verts, idxs, [[0.19, 6.2, -0.02], [0.75, 6.0, -0.35]], [0.055, 0.015], 0.0, H, 4);
    addTaperedTube(verts, idxs, [[0.23, 8.9, 0.06], [-0.55, 8.75, 0.55]], [0.06, 0.015], 0.0, H, 4);
    addTaperedTube(verts, idxs, [[0.14, 12.6, 0.15], [1.65, 13.5, 0.65], [2.35, 13.7, 0.90]], [0.10, 0.06, 0.02], 0.0, H, 5);
    addTaperedTube(verts, idxs, [[0.08, 13.6, 0.12], [-1.55, 14.4, -0.55], [-2.20, 14.6, -0.85]], [0.09, 0.05, 0.02], 0.0, H, 5);
    addTaperedTube(verts, idxs, [[-0.02, 14.8, 0.08], [0.25, 15.7, -1.55]], [0.08, 0.025], 0.0, H, 5);

    // Spłaszczone, wielopiętrowe poduchy sosnowego igliwia
    addFoliageCluster(verts, idxs, 2.05, 13.9, 0.80, 1.85, 0.78, 1.75, 1.0, H, 1.1);
    addFoliageCluster(verts, idxs, -1.95, 14.8, -0.75, 1.80, 0.76, 1.70, 1.0, H, 2.4);
    addFoliageCluster(verts, idxs, 0.30, 15.8, -1.55, 1.75, 0.75, 1.65, 1.0, H, 3.7);
    addFoliageCluster(verts, idxs, -0.55, 15.4, 1.45, 1.70, 0.74, 1.65, 1.0, H, 4.9);
    addFoliageCluster(verts, idxs, 0.85, 16.6, 0.25, 1.95, 0.82, 1.85, 1.0, H, 5.8);
    addFoliageCluster(verts, idxs, -0.35, 17.3, -0.15, 1.85, 0.80, 1.80, 1.0, H, 0.4);
  } else {
    // BRZOZA BRODAWKOWATA: wys. bazowa 13.5m, smukły jasny pień i przewieszająca się ażurowa korona
    const H = 13.5;
    const trunkPts = [
      [0.0, -0.30, 0.0],
      [0.04, 0.80, 0.02],
      [0.18, 3.6, 0.10],
      [0.36, 6.8, 0.16],
      [0.24, 9.8, 0.04],
      [0.08, 12.2, -0.08],
      [0.0, 13.3, -0.12]
    ];
    const trunkRadii = [0.24, 0.16, 0.13, 0.10, 0.075, 0.045, 0.02];
    addTaperedTube(verts, idxs, trunkPts, trunkRadii, 2.0, H, 7);

    addTaperedTube(verts, idxs, [[0.30, 5.8, 0.14], [1.25, 7.6, 0.75], [1.65, 7.1, 1.05]], [0.065, 0.035, 0.015], 2.0, H, 5);
    addTaperedTube(verts, idxs, [[0.34, 7.2, 0.12], [-1.15, 9.2, -0.60], [-1.55, 8.7, -0.95]], [0.06, 0.03, 0.015], 2.0, H, 5);
    addTaperedTube(verts, idxs, [[0.22, 9.6, 0.04], [0.45, 11.4, -1.15]], [0.05, 0.02], 2.0, H, 5);

    addFoliageCluster(verts, idxs, 1.45, 7.4, 0.90, 1.35, 1.65, 1.35, 3.0, H, 1.5);
    addFoliageCluster(verts, idxs, -1.35, 8.9, -0.80, 1.40, 1.75, 1.35, 3.0, H, 2.9);
    addFoliageCluster(verts, idxs, 0.45, 10.9, -1.10, 1.35, 1.60, 1.30, 3.0, H, 4.1);
    addFoliageCluster(verts, idxs, -0.35, 10.6, 1.05, 1.30, 1.55, 1.30, 3.0, H, 5.3);
    addFoliageCluster(verts, idxs, 0.15, 12.3, 0.05, 1.55, 1.70, 1.50, 3.0, H, 0.7);
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

  const stride = 11 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 6 * 4);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 9 * 4);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ARRAY_BUFFER, instData, gl.STATIC_DRAW);

  const iStride = 6 * 4;
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, iStride, 0);
  gl.vertexAttribDivisor(4, 1);

  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 2, gl.FLOAT, false, iStride, 4 * 4);
  gl.vertexAttribDivisor(5, 1);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idxs), gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  return {
    vao,
    indexCount: idxs.length,
    instanceCount,
    trisPerInstance: idxs.length / 3
  };
}

export function createTreesSystem(gl, spawnX, spawnZ) {
  const W = CONFIG.WORLD_SIZE;
  const cell = 9.2;
  const gridN = Math.floor(W / cell);

  const pineList = [];
  const birchList = [];
  const colliders = [];

  for (let gz = 0; gz < gridN; gz++) {
    for (let gx = 0; gx < gridN; gx++) {
      const rProb = hash2D(gx, gz, 17);
      if (rProb < 0.16) continue;

      const jx = (hash2D(gx, gz, 31) - 0.5) * cell * 0.84;
      const jz = (hash2D(gx, gz, 47) - 0.5) * cell * 0.84;
      const x = ((gx + 0.5) * cell + jx + W) % W;
      const z = ((gz + 0.5) * cell + jz + W) % W;

      // Otwarta przestrzeń widokowa bezpośrednio w punkcie startu
      let dxSpawn = Math.abs(x - spawnX);
      let dzSpawn = Math.abs(z - spawnZ);
      if (dxSpawn > W * 0.5) dxSpawn = W - dxSpawn;
      if (dzSpawn > W * 0.5) dzSpawn = W - dzSpawn;
      if (dxSpawn * dxSpawn + dzSpawn * dzSpawn < 7.0 * 7.0) continue;

      const y = getTerrainHeight(x, z);
      const n = getTerrainNormal(x, z);
      if (n[1] < 0.78) continue;

      const biome = getTerrainBiome(x, z, y, n[1]);
      const moisture = biome[0];
      const clearing = biome[1];

      // Naturalne śródleśne polany
      if (clearing > 0.42 && hash2D(gx, gz, 59) < 0.88) continue;

      const scale = 0.78 + hash2D(gx, gz, 71) * 0.50;
      const yaw = hash2D(gx, gz, 83) * Math.PI * 2.0;
      const seed = hash2D(gx, gz, 97) * 50.0;

      const birchChance = (moisture > 0.52 ? 0.44 : 0.10) + (clearing > 0.22 ? 0.25 : 0.0);
      const isBirch = hash2D(gx, gz, 113) < birchChance;

      if (isBirch) {
        birchList.push(x, y, z, scale, yaw, seed);
        colliders.push({ x, z, r: 0.18 * scale });
      } else {
        pineList.push(x, y, z, scale, yaw, seed);
        colliders.push({ x, z, r: 0.28 * scale });
      }
    }
  }

  const pineMesh = buildSpeciesGeometry(gl, false, new Float32Array(pineList), pineList.length / 6);
  const birchMesh = buildSpeciesGeometry(gl, true, new Float32Array(birchList), birchList.length / 6);

  return {
    pineMesh,
    birchMesh,
    colliders,
    pinesPerTile: pineMesh.instanceCount,
    birchesPerTile: birchMesh.instanceCount,
    treesPerTile: pineMesh.instanceCount + birchMesh.instanceCount,
    trisPerTile:
      pineMesh.instanceCount * pineMesh.trisPerInstance +
      birchMesh.instanceCount * birchMesh.trisPerInstance
  };
}

export function renderTrees(gl, treesSys, uTileOffsetLoc, playerX, playerZ, camForward) {
  const W = CONFIG.WORLD_SIZE;
  const baseTileX = Math.floor(playerX / W);
  const baseTileZ = Math.floor(playerZ / W);

  gl.disable(gl.CULL_FACE);

  let tilesDrawn = 0;
  for (let tz = -1; tz <= 1; tz++) {
    for (let tx = -1; tx <= 1; tx++) {
      const ox = (baseTileX + tx) * W;
      const oz = (baseTileZ + tz) * W;

      // Szybkie odrzucanie kafelków znajdujących się daleko za plecami kamery
      if (tx !== 0 || tz !== 0) {
        const centerDx = (ox + W * 0.5) - playerX;
        const centerDz = (oz + W * 0.5) - playerZ;
        const dist = Math.hypot(centerDx, centerDz);
        const dotFwd = (centerDx * camForward[0] + centerDz * camForward[2]) / Math.max(dist, 1.0);
        if (dist > W * 0.85 && dotFwd < -0.35) continue;
      }

      tilesDrawn++;
      gl.uniform2f(uTileOffsetLoc, ox, oz);

      gl.bindVertexArray(treesSys.pineMesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, treesSys.pineMesh.indexCount, gl.UNSIGNED_SHORT, 0, treesSys.pineMesh.instanceCount);

      gl.bindVertexArray(treesSys.birchMesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, treesSys.birchMesh.indexCount, gl.UNSIGNED_SHORT, 0, treesSys.birchMesh.instanceCount);
    }
  }

  gl.bindVertexArray(null);
  gl.enable(gl.CULL_FACE);
  return tilesDrawn;
}

export function resolveTreeCollisions(state, treesSys) {
  const W = CONFIG.WORLD_SIZE;
  const playerR = 0.34;
  const cols = treesSys.colliders;
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    let dx = state.x - c.x;
    let dz = state.z - c.z;
    if (dx > W * 0.5) dx -= W;
    else if (dx < -W * 0.5) dx += W;
    if (dz > W * 0.5) dz -= W;
    else if (dz < -W * 0.5) dz += W;

    const minDist = c.r + playerR;
    const d2 = dx * dx + dz * dz;
    if (d2 < minDist * minDist && d2 > 0.00001) {
      const d = Math.sqrt(d2);
      const push = minDist - d;
      state.x = (((state.x + (dx / d) * push) % W) + W) % W;
      state.z = (((state.z + (dz / d) * push) % W) + W) % W;
    }
  }
}

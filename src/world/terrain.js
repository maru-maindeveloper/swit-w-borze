import { CONFIG } from '../config.js';
import { getTerrainHeight, getTerrainNormal, getTerrainBiome } from '../core/noise.js';

export function createTerrainMesh(gl) {
  const res = CONFIG.GRID_RES;
  const W = CONFIG.WORLD_SIZE;
  const vertsPerSide = res + 1;
  const vertCount = vertsPerSide * vertsPerSide;

  // 8 floatów na wierzchołek: pos(3) + normal(3) + biome(2)
  const data = new Float32Array(vertCount * 8);
  let ptr = 0;

  for (let iz = 0; iz <= res; iz++) {
    const z = (iz / res) * W;
    for (let ix = 0; ix <= res; ix++) {
      const x = (ix / res) * W;
      const y = getTerrainHeight(x, z);
      const n = getTerrainNormal(x, z);
      const b = getTerrainBiome(x, z, y, n[1]);

      data[ptr++] = x;
      data[ptr++] = y;
      data[ptr++] = z;
      data[ptr++] = n[0];
      data[ptr++] = n[1];
      data[ptr++] = n[2];
      data[ptr++] = b[0];
      data[ptr++] = b[1];
    }
  }

  const indices = new Uint32Array(res * res * 6);
  let iPtr = 0;
  for (let iz = 0; iz < res; iz++) {
    for (let ix = 0; ix < res; ix++) {
      const a = iz * vertsPerSide + ix;
      const b = (iz + 1) * vertsPerSide + ix;
      const c = (iz + 1) * vertsPerSide + (ix + 1);
      const d = iz * vertsPerSide + (ix + 1);
      // Orientacja CCW patrząc z góry (+Y)
      indices[iPtr++] = a;
      indices[iPtr++] = b;
      indices[iPtr++] = c;
      indices[iPtr++] = a;
      indices[iPtr++] = c;
      indices[iPtr++] = d;
    }
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

  const stride = 8 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 6 * 4);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  gl.bindVertexArray(null);
  return { vao, indexCount: indices.length, trianglesPerTile: indices.length / 3 };
}

// Renderuje bezszwową siatkę 3x3 kafelków 200x200m wokół gracza (nieskończony las bez krawędzi)
export function renderTerrain(gl, mesh, uTileOffsetLoc, playerX, playerZ) {
  const W = CONFIG.WORLD_SIZE;
  const baseTileX = Math.floor(playerX / W);
  const baseTileZ = Math.floor(playerZ / W);

  gl.bindVertexArray(mesh.vao);
  for (let tz = -1; tz <= 1; tz++) {
    for (let tx = -1; tx <= 1; tx++) {
      gl.uniform2f(uTileOffsetLoc, (baseTileX + tx) * W, (baseTileZ + tz) * W);
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    }
  }
  gl.bindVertexArray(null);
}

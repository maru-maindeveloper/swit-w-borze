import { CONFIG } from '../config.js';
import { vec3Normalize, vec3Cross } from '../core/math3d.js';
import { getTerrainHeight, getTerrainNormal, getTerrainBiome, findScenicSpawn } from '../core/noise.js';

function createTreeRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let s = h || 1;
  return function nextRand() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function treeWrappedDist(x1, z1, x2, z2, W) {
  let dx = x1 - x2;
  let dz = z1 - z2;
  if (dx > W * 0.5) dx -= W;
  else if (dx < -W * 0.5) dx += W;
  if (dz > W * 0.5) dz -= W;
  else if (dz < -W * 0.5) dz += W;
  return Math.hypot(dx, dz);
}

// Prosty deterministyczny szum trygonometryczny 3D do deformacji kęp igliwia/liści
function treeDeformNoise(x, y, z, seed) {
  return (
    Math.sin(x * 2.13 + z * 1.47 + seed) * 0.42 +
    Math.sin(y * 3.07 - x * 1.83 + seed * 1.7) * 0.30 +
    Math.sin(z * 4.19 + y * 2.31 - seed * 0.8) * 0.28
  );
}

// Buduje gładką rurę (pień, gałąź, suchy tylec) wzdłuż tablicy punktów krzywej
function appendTreeTube(builder, points, radii, radialSegs, part, flareAmp, flareLobes, flarePhase) {
  const baseIdx = builder.positions.length / 3;
  const rings = points.length;

  for (let i = 0; i < rings; i++) {
    const p = points[i];
    const pPrev = points[Math.max(0, i - 1)];
    const pNext = points[Math.min(rings - 1, i + 1)];
    const tan = vec3Normalize(pNext[0] - pPrev[0], pNext[1] - pPrev[1], pNext[2] - pPrev[2]);

    const ref = Math.abs(tan[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
    const sideRaw = vec3Cross(ref[0], ref[1], ref[2], tan[0], tan[1], tan[2]);
    const side = vec3Normalize(sideRaw[0], sideRaw[1], sideRaw[2]);
    const fwd = vec3Cross(tan[0], tan[1], tan[2], side[0], side[1], side[2]);

    const tRing = i / Math.max(1, rings - 1);
    const flareWeight = flareAmp > 0 ? Math.pow(Math.max(0, 1.0 - tRing * 4.5), 2.0) : 0.0;

    for (let j = 0; j < radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2.0;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const lobe = flareWeight > 0 ? (1.0 + flareAmp * flareWeight * Math.cos(flareLobes * ang + flarePhase)) : 1.0;
      const r = radii[i] * lobe;

      const nx = side[0] * ca + fwd[0] * sa;
      const ny = side[1] * ca + fwd[1] * sa;
      const nz = side[2] * ca + fwd[2] * sa;

      builder.positions.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r);
      builder.normals.push(nx, ny, nz);
      builder.parts.push(part);
    }
  }

  for (let i = 0; i < rings - 1; i++) {
    const r0 = baseIdx + i * radialSegs;
    const r1 = baseIdx + (i + 1) * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const jn = (j + 1) % radialSegs;
      const a = r0 + j;
      const b = r0 + jn;
      const c = r1 + jn;
      const d = r1 + j;
      // CCW patrząc z zewnątrz
      builder.indices.push(a, b, c, a, c, d);
    }
  }

  // Zamknięcie końca gałęzi / czubka pnia
  const tipCenterIdx = builder.positions.length / 3;
  const pLast = points[rings - 1];
  const pPrev = points[Math.max(0, rings - 2)];
  const tipN = vec3Normalize(pLast[0] - pPrev[0], pLast[1] - pPrev[1], pLast[2] - pPrev[2]);
  builder.positions.push(pLast[0] + tipN[0] * 0.02, pLast[1] + tipN[1] * 0.02, pLast[2] + tipN[2] * 0.02);
  builder.normals.push(tipN[0], tipN[1], tipN[2]);
  builder.parts.push(part);
  const lastRingStart = baseIdx + (rings - 1) * radialSegs;
  for (let j = 0; j < radialSegs; j++) {
    const jn = (j + 1) % radialSegs;
    builder.indices.push(lastRingStart + j, lastRingStart + jn, tipCenterIdx);
  }
}

// Buduje zdeformowaną szumem kępę igliwia (spłaszczona) lub przewieszających się liści (wydłużona w dół)
function appendFoliageCluster(builder, cx, cy, cz, rx, ry, rz, latSegs, lonSegs, seed, mode) {
  const baseIdx = builder.positions.length / 3;
  const vertCount = (latSegs + 1) * (lonSegs + 1);
  const localPos = new Float32Array(vertCount * 3);
  const localNormAcc = new Float32Array(vertCount * 3);

  let k = 0;
  for (let i = 0; i <= latSegs; i++) {
    const v = i / latSegs;
    const phi = v * Math.PI; // 0 = góra, PI = dół
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);

    for (let j = 0; j <= lonSegs; j++) {
      const u = j / lonSegs;
      const theta = u * Math.PI * 2.0;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);

      let dx = sp * ct;
      let dy = cp;
      let dz = sp * st;

      const n = treeDeformNoise(dx * 1.4, dy * 1.4, dz * 1.4, seed);
      const n2 = treeDeformNoise(dx * 3.1, dy * 2.6, dz * 3.1, seed * 2.3 + 4.1);

      let px, py, pz;
      if (mode === 'pine') {
        // Spłaszczona, organicznie pofalowana poduszka igliwia sosnowego (gładkie łuki bez ostrych kantów)
        const flatBot = dy < 0.0 ? (1.0 - 0.36 * (-dy)) : (1.0 + 0.16 * dy);
        const lobeWave = 1.0 + 0.11 * Math.sin(theta * 4.0 + seed * 1.9) + 0.07 * Math.cos(theta * 7.0 - seed * 2.7);
        const rimBump = lobeWave * (1.0 + n * 0.18 + n2 * 0.09);
        px = dx * rx * rimBump;
        py = dy * ry * flatBot * (1.0 + n * 0.20 + n2 * 0.08);
        pz = dz * rz * rimBump;
      } else {
        // Przewieszająca się, miękka kępa drobnych liści brzozy
        const droop = Math.max(0.0, -dy);
        const taper = dy > 0.0 ? (1.0 - 0.30 * dy) : (1.0 - 0.24 * droop * droop);
        const swayX = droop * droop * 0.18 * Math.sin(seed * 1.7);
        const swayZ = droop * droop * 0.18 * Math.cos(seed * 2.1);
        const ruffle = 1.0 + 0.10 * Math.sin(theta * 5.0 + phi * 2.0 + seed) + n * 0.17 + n2 * 0.10;
        px = (dx * rx * taper + swayX) * ruffle;
        py = dy * ry * (1.0 + n * 0.14);
        pz = (dz * rz * taper + swayZ) * ruffle;
      }

      localPos[k * 3] = cx + px;
      localPos[k * 3 + 1] = cy + py;
      localPos[k * 3 + 2] = cz + pz;
      k++;
    }
  }

  const stride = lonSegs + 1;
  const tris = [];
  for (let i = 0; i < latSegs; i++) {
    for (let j = 0; j < lonSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);

      // Orientacja CCW patrząc z zewnątrz:
      // Na górnym biegunie (i == 0) a==d (zdegenerowany jest a,d,c), zostaje a,c,b.
      // Na dolnym biegunie (i == latSegs-1) b==c (zdegenerowany jest a,c,b), zostaje a,d,c.
      if (i < latSegs - 1) tris.push(a, c, b);
      if (i > 0) tris.push(a, d, c);
    }
  }

  for (let t = 0; t < tris.length; t += 3) {
    const ia = tris[t], ib = tris[t + 1], ic = tris[t + 2];
    const ax = localPos[ia * 3], ay = localPos[ia * 3 + 1], az = localPos[ia * 3 + 2];
    const e1x = localPos[ib * 3] - ax, e1y = localPos[ib * 3 + 1] - ay, e1z = localPos[ib * 3 + 2] - az;
    const e2x = localPos[ic * 3] - ax, e2y = localPos[ic * 3 + 1] - ay, e2z = localPos[ic * 3 + 2] - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    localNormAcc[ia * 3] += nx; localNormAcc[ia * 3 + 1] += ny; localNormAcc[ia * 3 + 2] += nz;
    localNormAcc[ib * 3] += nx; localNormAcc[ib * 3 + 1] += ny; localNormAcc[ib * 3 + 2] += nz;
    localNormAcc[ic * 3] += nx; localNormAcc[ic * 3 + 1] += ny; localNormAcc[ic * 3 + 2] += nz;
  }

  for (let i = 0; i < vertCount; i++) {
    const px = localPos[i * 3];
    const py = localPos[i * 3 + 1];
    const pz = localPos[i * 3 + 2];
    builder.positions.push(px, py, pz);

    // Mieszamy normalną siatki z gładkim wektorem od środka kępy — miękkie objętościowe cieniowanie koron
    const fn = vec3Normalize(localNormAcc[i * 3], localNormAcc[i * 3 + 1], localNormAcc[i * 3 + 2]);
    const on = vec3Normalize(px - cx, (py - cy) * (mode === 'pine' ? 1.8 : 1.15), pz - cz);
    const blend = mode === 'pine' ? 0.58 : 0.62;
    const n = vec3Normalize(
      fn[0] * (1.0 - blend) + on[0] * blend,
      fn[1] * (1.0 - blend) + on[1] * blend,
      fn[2] * (1.0 - blend) + on[2] * blend
    );
    builder.normals.push(n[0], n[1], n[2]);
    builder.parts.push(1.0);
  }

  for (let t = 0; t < tris.length; t++) {
    builder.indices.push(baseIdx + tris[t]);
  }
}

// Sosna zwyczajna — kanoniczna wysokość 18m (skalowana per instancja na 14-22m)
function buildPineGeometry() {
  const b = { positions: [], normals: [], parts: [], indices: [] };

  const trunkPts = [];
  const trunkRadii = [];
  const rings = 11;
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const y = -0.75 + t * 17.35; // zagłębiony w ziemi o 0.75m -> nigdy nie wisi na stoku
    const bendX = Math.sin(t * 2.5) * 0.34 + t * t * 0.28;
    const bendZ = Math.cos(t * 2.1 + 0.6) * 0.22 - 0.14;
    trunkPts.push([bendX, y, bendZ]);

    let r;
    if (y < 1.8) {
      const f = Math.max(0, (1.8 - y) / 2.55);
      r = 0.255 + f * f * 0.19; // rozszerzenie korzeniowe przy ziemi
    } else {
      const hT = (y - 1.8) / 14.8;
      r = 0.255 * Math.pow(1.0 - hT * 0.78, 1.08);
    }
    trunkRadii.push(r);
  }
  appendTreeTube(b, trunkPts, trunkRadii, 8, 0.0, 0.24, 5, 0.4);

  const sampleTrunk = (yTarget) => {
    const t = Math.max(0, Math.min(1, (yTarget + 0.75) / 17.35));
    return [
      Math.sin(t * 2.5) * 0.34 + t * t * 0.28,
      yTarget,
      Math.cos(t * 2.1 + 0.6) * 0.22 - 0.14
    ];
  };

  // Krótkie, naturalnie wygięte suche dolne tylce (charakterystyczne dla polskich sosen borowych)
  const stubs = [
    { y: 5.4, ang: 0.45, len: 0.56, lift: 0.14, r0: 0.068 },
    { y: 6.9, ang: 2.35, len: 0.72, lift: -0.06, r0: 0.074 },
    { y: 8.3, ang: 4.15, len: 0.48, lift: 0.18, r0: 0.062 },
    { y: 9.4, ang: 1.18, len: 0.78, lift: 0.08, r0: 0.078 },
    { y: 10.3, ang: 5.20, len: 0.64, lift: 0.20, r0: 0.068 }
  ];
  for (const st of stubs) {
    const o = sampleTrunk(st.y);
    const ca = Math.cos(st.ang), sa = Math.sin(st.ang);
    const sCa = Math.cos(st.ang + 0.45), sSa = Math.sin(st.ang + 0.45);
    appendTreeTube(b, [
      [o[0], o[1], o[2]],
      [o[0] + ca * st.len * 0.52, o[1] + st.lift * 0.28 - 0.04, o[2] + sa * st.len * 0.52],
      [o[0] + ca * st.len * 0.85 + sCa * 0.12, o[1] + st.lift, o[2] + sa * st.len * 0.85 + sSa * 0.12]
    ], [st.r0, st.r0 * 0.56, 0.016], 4, 0.0, 0, 0, 0);
  }

  // Wysoko osadzona, nieregularna korona: 7 spłaszczonych kęp igliwia + wygięte konary
  const clumps = [
    { y: 12.1, ang: 0.25, dist: 2.25, cy: 13.0, rx: 2.45, ry: 0.92, rz: 2.15, seed: 1.2 },
    { y: 12.6, ang: 2.35, dist: 2.45, cy: 13.55, rx: 2.65, ry: 0.98, rz: 2.25, seed: 3.7 },
    { y: 13.3, ang: 4.25, dist: 2.15, cy: 14.35, rx: 2.35, ry: 0.90, rz: 2.15, seed: 6.1 },
    { y: 14.0, ang: 1.18, dist: 2.05, cy: 15.15, rx: 2.30, ry: 0.88, rz: 2.00, seed: 9.4 },
    { y: 14.6, ang: 3.35, dist: 1.85, cy: 15.85, rx: 2.15, ry: 0.86, rz: 2.10, seed: 12.2 },
    { y: 15.1, ang: 5.38, dist: 1.55, cy: 16.35, rx: 2.05, ry: 0.82, rz: 1.90, seed: 15.8 },
    // Czapa szczytowa
    { y: 16.4, ang: 0.8, dist: 0.35, cy: 17.15, rx: 2.75, ry: 1.10, rz: 2.45, seed: 19.3 }
  ];

  for (let i = 0; i < clumps.length; i++) {
    const cl = clumps[i];
    const ca = Math.cos(cl.ang), sa = Math.sin(cl.ang);
    const o = sampleTrunk(cl.y);
    const tx = o[0] + ca * cl.dist;
    const tz = o[2] + sa * cl.dist;
    const ty = cl.cy - cl.ry * 0.28;

    if (i < clumps.length - 1) {
      const midX = o[0] + ca * cl.dist * 0.52;
      const midZ = o[2] + sa * cl.dist * 0.52;
      const midY = o[1] + (ty - o[1]) * 0.32 - 0.12;
      appendTreeTube(b, [
        [o[0], o[1], o[2]],
        [midX, midY, midZ],
        [tx * 0.86 + o[0] * 0.14, ty, tz * 0.86 + o[2] * 0.14]
      ], [0.115 - i * 0.008, 0.072 - i * 0.005, 0.032], 5, 0.0, 0, 0, 0);
    }

    appendFoliageCluster(b, tx, cl.cy, tz, cl.rx, cl.ry, cl.rz, 7, 12, cl.seed, 'pine');
  }

  return b;
}

// Brzoza brodawkowata — kanoniczna wysokość 13m (skalowana per instancja na 10-16m)
function buildBirchGeometry() {
  const b = { positions: [], normals: [], parts: [], indices: [] };

  const trunkPts = [];
  const trunkRadii = [];
  const rings = 10;
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const y = -0.65 + t * 12.65; // zagłębiona w ziemi o 0.65m
    const leanX = t * t * 0.68 + Math.sin(t * 3.1) * 0.16;
    const leanZ = Math.sin(t * 2.2) * 0.24;
    trunkPts.push([leanX, y, leanZ]);

    let r;
    if (y < 1.35) {
      const f = Math.max(0, (1.35 - y) / 2.0);
      r = 0.145 + f * f * 0.095;
    } else {
      const hT = (y - 1.35) / 10.65;
      r = 0.145 * Math.pow(1.0 - hT * 0.84, 1.05);
    }
    trunkRadii.push(r);
  }
  appendTreeTube(b, trunkPts, trunkRadii, 7, 0.0, 0.16, 4, 1.1);

  const sampleTrunk = (yTarget) => {
    const t = Math.max(0, Math.min(1, (yTarget + 0.65) / 12.65));
    return [
      t * t * 0.68 + Math.sin(t * 3.1) * 0.16,
      yTarget,
      Math.sin(t * 2.2) * 0.24
    ];
  };

  // Smukłe wznoszące się konary brzozy z ażurowym ulistnieniem
  const branches = [
    { y: 4.5, ang: 0.35, len: 2.35, rise: 2.05, r0: 0.056, seed: 2.1 },
    { y: 5.2, ang: 2.45, len: 2.55, rise: 2.25, r0: 0.058, seed: 4.4 },
    { y: 6.1, ang: 4.45, len: 2.25, rise: 2.15, r0: 0.052, seed: 6.9 },
    { y: 7.0, ang: 1.42, len: 2.05, rise: 2.10, r0: 0.048, seed: 9.2 },
    { y: 7.9, ang: 3.42, len: 1.85, rise: 2.05, r0: 0.044, seed: 11.7 },
    { y: 8.8, ang: 5.42, len: 1.55, rise: 1.95, r0: 0.040, seed: 14.1 },
    { y: 9.8, ang: 0.95, len: 1.15, rise: 1.85, r0: 0.034, seed: 16.6 }
  ];

  for (let i = 0; i < branches.length; i++) {
    const br = branches[i];
    const ca = Math.cos(br.ang), sa = Math.sin(br.ang);
    const o = sampleTrunk(br.y);
    const p1 = [o[0] + ca * br.len * 0.52, o[1] + br.rise * 0.62, o[2] + sa * br.len * 0.52];
    const p2 = [o[0] + ca * br.len, o[1] + br.rise * 0.88, o[2] + sa * br.len];
    appendTreeTube(b, [o, p1, p2], [br.r0, br.r0 * 0.58, 0.014], 4, 0.0, 0, 0, 0);

    // Przewieszające się drobne kępy liści (ażurowe, zwiewne zasłony)
    appendFoliageCluster(
      b,
      p2[0], p2[1] - 0.56, p2[2],
      0.66, 1.30, 0.62,
      5, 8, br.seed, 'birch'
    );
    const sAng = br.ang + 0.58;
    appendFoliageCluster(
      b,
      p1[0] + Math.cos(sAng) * 0.56, p1[1] - 0.44, p1[2] + Math.sin(sAng) * 0.56,
      0.58, 1.08, 0.56,
      5, 8, br.seed + 3.3, 'birch'
    );
  }

  // Górna ażurowa partia korony brzozy
  const topO = sampleTrunk(11.6);
  appendFoliageCluster(b, topO[0] + 0.14, topO[1] + 0.60, topO[2] - 0.08, 0.84, 1.48, 0.78, 5, 8, 21.4, 'birch');
  appendFoliageCluster(b, topO[0] - 0.52, topO[1] - 0.18, topO[2] + 0.44, 0.66, 1.18, 0.62, 5, 8, 25.1, 'birch');

  return b;
}

function uploadTreeMesh(gl, geo, instancesFloat32, instanceCount) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vertCount = geo.positions.length / 3;
  const interleaved = new Float32Array(vertCount * 7);
  for (let i = 0; i < vertCount; i++) {
    interleaved[i * 7 + 0] = geo.positions[i * 3 + 0];
    interleaved[i * 7 + 1] = geo.positions[i * 3 + 1];
    interleaved[i * 7 + 2] = geo.positions[i * 3 + 2];
    interleaved[i * 7 + 3] = geo.normals[i * 3 + 0];
    interleaved[i * 7 + 4] = geo.normals[i * 3 + 1];
    interleaved[i * 7 + 5] = geo.normals[i * 3 + 2];
    interleaved[i * 7 + 6] = geo.parts[i];
  }

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW);

  const vStride = 7 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, vStride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, vStride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, vStride, 6 * 4);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  const indices = new Uint16Array(geo.indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  // Bufor instancji: pos(3) + scale(2) + rotY(1) + windPhase(1) = 7 floatów
  const instVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
  gl.bufferData(gl.ARRAY_BUFFER, instancesFloat32, gl.STATIC_DRAW);

  const iStride = 7 * 4;
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 3, gl.FLOAT, false, iStride, 0);
  gl.vertexAttribDivisor(3, 1);

  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 2, gl.FLOAT, false, iStride, 3 * 4);
  gl.vertexAttribDivisor(4, 1);

  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 1, gl.FLOAT, false, iStride, 5 * 4);
  gl.vertexAttribDivisor(5, 1);

  gl.enableVertexAttribArray(6);
  gl.vertexAttribPointer(6, 1, gl.FLOAT, false, iStride, 6 * 4);
  gl.vertexAttribDivisor(6, 1);

  gl.bindVertexArray(null);

  return {
    vao,
    indexCount: indices.length,
    instanceCount,
    trianglesPerInstance: indices.length / 3
  };
}

export function createForestTrees(gl) {
  const W = CONFIG.WORLD_SIZE;
  const rng = createTreeRng(CONFIG.SEED_STRING + '-DRZEWOSTAN-2A');
  const spawn = findScenicSpawn();

  const pineData = [];
  const birchData = [];
  const colliders = [];

  // Siatka 30x30 z losowym przesunięciem -> ~680-730 drzew na kafelek po wykluczeniu polan
  const gridN = 30;
  const cell = W / gridN;

  for (let gz = 0; gz < gridN; gz++) {
    for (let gx = 0; gx < gridN; gx++) {
      const jitterX = (rng() - 0.5) * cell * 0.84;
      const jitterZ = (rng() - 0.5) * cell * 0.84;
      const x = (((gx + 0.5) * cell + jitterX) % W + W) % W;
      const z = (((gz + 0.5) * cell + jitterZ) % W + W) % W;

      // Drobna naturalna zmienność zagęszczenia (~88% przeżywa)
      if (rng() > 0.88) continue;

      // Nie stawiaj pnia w promieniu 5m wokół miejsca startowego
      if (treeWrappedDist(x, z, spawn[0], spawn[1], W) < 5.0) continue;

      const groundY = getTerrainHeight(x, z);
      const n = getTerrainNormal(x, z);
      const biome = getTerrainBiome(x, z, groundY, n[1]);
      const moisture = biome[0];
      const clearing = biome[1];

      // Omiń otwarte polanki
      if (clearing > 0.45) continue;

      // Unikaj skrajnie stromych skarp
      if (n[1] < 0.72) continue;

      // Brzoza brodawkowata (~22%): wilgotne niecki (moisture > 0.52) i skraje polan
      const isClearingEdge = clearing > 0.05 && clearing <= 0.45;
      const isMoistHollow = moisture > 0.52;
      let birchChance = 0.0;
      if (isClearingEdge) birchChance = 0.56;
      else if (isMoistHollow) birchChance = 0.46;

      const isBirch = rng() < birchChance;
      const rotY = rng() * Math.PI * 2.0;
      const windPhase = rng() * Math.PI * 2.0;

      if (isBirch) {
        const targetH = 10.0 + rng() * 6.0; // 10-16m
        const heightScale = targetH / 13.0;
        const radiusScale = Math.max(0.76, Math.min(1.24, heightScale * (0.90 + rng() * 0.24)));
        birchData.push(x, groundY, z, heightScale, radiusScale, rotY, windPhase);
        colliders.push({ x, z, r: 0.16 * radiusScale });
      } else {
        const targetH = 14.0 + rng() * 8.0; // 14-22m
        const heightScale = targetH / 18.0;
        const radiusScale = Math.max(0.78, Math.min(1.28, heightScale * (0.92 + rng() * 0.24)));
        pineData.push(x, groundY, z, heightScale, radiusScale, rotY, windPhase);
        colliders.push({ x, z, r: 0.26 * radiusScale });
      }
    }
  }

  const pineGeo = buildPineGeometry();
  const birchGeo = buildBirchGeometry();

  const pineCount = pineData.length / 7;
  const birchCount = birchData.length / 7;

  const pineMesh = uploadTreeMesh(gl, pineGeo, new Float32Array(pineData), pineCount);
  const birchMesh = uploadTreeMesh(gl, birchGeo, new Float32Array(birchData), birchCount);

  return {
    pineMesh,
    birchMesh,
    pineCount,
    birchCount,
    totalPerTile: pineCount + birchCount,
    trianglesPerTile: pineCount * pineMesh.trianglesPerInstance + birchCount * birchMesh.trianglesPerInstance,
    colliders
  };
}

// Renderuje drzewa na siatce 3x3 kafelków 200x200m (z konserwatywnym odrzucaniem kafelków za kamerą)
export function renderTrees(gl, forest, loc, playerX, playerZ, camForward) {
  const W = CONFIG.WORLD_SIZE;
  const baseTileX = Math.floor(playerX / W);
  const baseTileZ = Math.floor(playerZ / W);
  const halfW = W * 0.5;
  const fx = camForward[0], fz = camForward[2];

  // Sosny (uSpecies = 0.0)
  gl.uniform1f(loc.species, 0.0);
  gl.bindVertexArray(forest.pineMesh.vao);
  for (let tz = -1; tz <= 1; tz++) {
    for (let tx = -1; tx <= 1; tx++) {
      const ox = (baseTileX + tx) * W;
      const oz = (baseTileZ + tz) * W;
      // Kafelek w całości za plecami kamery (połowa przekątnej ~141m + zapas na korony)
      const dx = ox + halfW - playerX;
      const dz = oz + halfW - playerZ;
      if (dx * fx + dz * fz < -162.0) continue;
      gl.uniform2f(loc.tileOffset, ox, oz);
      gl.drawElementsInstanced(gl.TRIANGLES, forest.pineMesh.indexCount, gl.UNSIGNED_SHORT, 0, forest.pineMesh.instanceCount);
    }
  }

  // Brzozy (uSpecies = 1.0)
  gl.uniform1f(loc.species, 1.0);
  gl.bindVertexArray(forest.birchMesh.vao);
  for (let tz = -1; tz <= 1; tz++) {
    for (let tx = -1; tx <= 1; tx++) {
      const ox = (baseTileX + tx) * W;
      const oz = (baseTileZ + tz) * W;
      const dx = ox + halfW - playerX;
      const dz = oz + halfW - playerZ;
      if (dx * fx + dz * fz < -162.0) continue;
      gl.uniform2f(loc.tileOffset, ox, oz);
      gl.drawElementsInstanced(gl.TRIANGLES, forest.birchMesh.indexCount, gl.UNSIGNED_SHORT, 0, forest.birchMesh.instanceCount);
    }
  }

  gl.bindVertexArray(null);
}

// Płynna kolizja kołowa gracza z pniami w bieżącym kafelku (promień pnia + 0.32m, zawijanie na krawędziach)
export function resolveTreeCollisions(state, colliders) {
  const W = CONFIG.WORLD_SIZE;
  const halfW = W * 0.5;
  const playerRadius = 0.32;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      let dx = state.x - c.x;
      let dz = state.z - c.z;
      if (dx > halfW) dx -= W;
      else if (dx < -halfW) dx += W;
      if (dz > halfW) dz -= W;
      else if (dz < -halfW) dz += W;

      const minDist = c.r + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = (minDist - dist) / dist;
          state.x += dx * push;
          state.z += dz * push;
        } else {
          state.x += minDist;
        }
        state.x = ((state.x % W) + W) % W;
        state.z = ((state.z % W) + W) % W;
      }
    }
  }
}

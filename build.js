const fs = require('fs');
const path = require('path');

const shaderFiles = [
  'bake_floor.vert',
  'bake_floor.frag',
  'sky.vert',
  'sky.frag',
  'terrain.vert',
  'terrain.frag',
  'trees.vert',
  'trees.frag',
  'flora.vert',
  'flora.frag',
  'post.vert',
  'post.frag'
];

const jsFiles = [
  'src/config.js',
  'src/core/math3d.js',
  'src/core/noise.js',
  'src/core/gl.js',
  'src/world/terrain.js',
  'src/world/trees.js',
  'src/world/flora.js',
  'src/world/camera.js',
  'src/main.js'
];

const shadersMap = {};
for (const sf of shaderFiles) {
  shadersMap[sf] = fs.readFileSync(path.join(__dirname, 'src', 'shaders', sf), 'utf8').trimStart();
}

let bundledJS = '(function(){\n"use strict";\n';
bundledJS += 'window.__SHADERS__ = ' + JSON.stringify(shadersMap) + ';\n\n';

for (const jf of jsFiles) {
  let code = fs.readFileSync(path.join(__dirname, jf), 'utf8');
  code = code.replace(/^\s*import\s+[\s\S]*?from\s+['"].*?['"];?\s*$/gm, '');
  code = code.replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|class\b)/gm, '');
  bundledJS += '// --- ' + jf + ' ---\n' + code.trim() + '\n\n';
}
bundledJS += '})();\n';

const devHtml = fs.readFileSync(path.join(__dirname, 'dev.html'), 'utf8');
const outHtml = devHtml.replace(
  /<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/,
  '<script>\n' + bundledJS + '</script>'
);

fs.writeFileSync(path.join(__dirname, 'index.html'), outHtml, 'utf8');
console.log('Zbudowano pojedynczy plik index.html (' + (Buffer.byteLength(outHtml) / 1024).toFixed(1) + ' KB)');

const fs = require('fs');
const path = require('path');

const shaderFiles = Array.of(
  'bake_floor.vert',
  'bake_floor.frag',
  'sky.vert',
  'sky.frag',
  'terrain.vert',
  'terrain.frag',
  'trees.vert',
  'trees.frag',
  'debris.vert',
  'debris.frag',
  'mushrooms.vert',
  'mushrooms.frag',
  'flora.vert',
  'flora.frag',
  'post.vert',
  'post.frag'
);

const jsFiles = Array.of(
  'src/config.js',
  'src/core/math3d.js',
  'src/core/noise.js',
  'src/core/gl.js',
  'src/world/terrain.js',
  'src/world/trees.js',
  'src/world/debris.js',
  'src/world/mushrooms.js',
  'src/world/flora.js',
  'src/world/camera.js',
  'src/main.js'
);

const shaders = {};
for (const sf of shaderFiles) {
  const fullPath = path.join(__dirname, 'src', 'shaders', sf);
  shaders[sf] = fs.readFileSync(fullPath, 'utf8');
}

let bundle = '(function(){\n"use strict";\n';
bundle += 'window.__SHADERS__ = ' + JSON.stringify(shaders) + ';\n';

for (const jf of jsFiles) {
  const fullPath = path.join(__dirname, jf);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const cleaned = raw
    .split(/\r?\n/)
    .filter((line) => !/^\s*import\b/.test(line))
    .map((line) => line.replace(/^\s*export\s+(default\s+)?/, ''))
    .join('\n');
  bundle += '\n// --- ' + jf + ' ---\n' + cleaned + '\n';
}

bundle += '\n})();';

const htmlTemplate = `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Świt w Borze — Polski Las (Demoscene 3D)</title>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0a0d0a; font-family: system-ui, -apple-system, sans-serif; user-select: none; }
    canvas { display: block; width: 100vw; height: 100vh; cursor: crosshair; }
    #tab-menu {
      display: none; position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      background: rgba(12, 18, 13, 0.88); color: #e8f0e6; padding: 20px 24px; border-radius: 12px;
      border: 1px solid rgba(195, 220, 180, 0.25); backdrop-filter: blur(10px);
      width: 425px; max-width: 92vw; max-height: 88vh; overflow-y: auto; z-index: 10;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
    }
    #tab-menu h2 { margin: 0 0 4px 0; font-size: 17px; color: #f4cb89; letter-spacing: 0.03em; }
    .sub { font-size: 12px; color: #9ab096; margin-bottom: 8px; }
    .ver-box {
      background: rgba(28, 42, 30, 0.72); border: 1px solid rgba(244, 203, 137, 0.28);
      border-radius: 8px; padding: 7px 10px; margin-bottom: 12px; font-size: 11.5px; line-height: 1.42;
    }
    .ver-title { color: #f4cb89; font-weight: 700; margin-bottom: 2px; }
    .ver-log { color: #c4d6bf; margin: 0; padding-left: 15px; }
    .btn-row { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    button {
      flex: 1; min-width: 140px; padding: 8px 10px; border-radius: 7px; border: 1px solid rgba(244, 203, 137, 0.35);
      background: rgba(34, 48, 36, 0.85); color: #f1f6ef; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    button:hover { background: rgba(54, 76, 56, 0.95); }
    .ctrl { margin: 7px 0; }
    .ctrl label { display: flex; justify-content: space-between; font-size: 12px; color: #cfe0ca; margin-bottom: 2px; }
    .ctrl input[type="range"] { width: 100%; accent-color: #e6b86e; cursor: pointer; }
    .keys { margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(195, 220, 180, 0.16); font-size: 12px; line-height: 1.5; color: #b8cab3; }
    #menu-stats { margin-top: 8px; font-size: 11px; color: #8fa68a; font-family: monospace; }
  </style>
</head>
<body>
  <canvas id="glcanvas"></canvas>
  <div id="tab-menu">
    <h2>Świt w Borze — Polski Las 3D</h2>
    <div class="sub">Ziemia Łódzka (400×400 m • Mikoryza, Detale Dna Lasu &amp; God Rays)</div>

    <div class="ver-box">
      <div class="ver-title">Wersja: Etap 3A (grzyby 3D i mikoryza)</div>
      <ul class="ver-log">
        <li><b>3A</b>: Borowiki i kurki pod sosnami, koźlarze i muchomory przy brzozach</li>
        <li><b>2C</b>: Omszałe głazy narzutowe, zwalone kłody, pieńki ze słojami i szyszki</li>
        <li><b>2B</b>: Runo 3D (paprocie, jagody, wrzosy), chmury i promienie God Rays</li>
      </ul>
    </div>

    <div class="btn-row">
      <button id="btn-fly">Tryb Latania (F): WYLACZONY</button>
      <button id="btn-bodycam">Bodycam Grzybiarza (B): WL.</button>
    </div>
    <div class="btn-row">
      <button id="btn-respawn">Wróć na wzgórze startowe</button>
    </div>

    <div class="ctrl">
      <label><span>Pora poranka (wysokość słońca + cienie)</span></label>
      <input id="sl-sun" type="range" min="3" max="38" step="0.5" value="14.5">
    </div>
    <div class="ctrl">
      <label><span>Promienie słońca (God Rays)</span></label>
      <input id="sl-godrays" type="range" min="0" max="1.6" step="0.05" value="0.85">
    </div>
    <div class="ctrl">
      <label><span>Gęstość runa 3D (paprocie, trawy, jagody)</span></label>
      <input id="sl-flora" type="range" min="0" max="1.4" step="0.05" value="1.0">
    </div>
    <div class="ctrl">
      <label><span>Gęstość mgły w dolinach</span></label>
      <input id="sl-fog" type="range" min="0" max="2.2" step="0.05" value="1.0">
    </div>
    <div class="ctrl">
      <label><span>Pokrycie nieba chmurami</span></label>
      <input id="sl-cloud" type="range" min="0" max="1.0" step="0.02" value="0.45">
    </div>
    <div class="ctrl">
      <label><span>Siła wiatru w koronach i trawach</span></label>
      <input id="sl-wind" type="range" min="0" max="2.2" step="0.05" value="1.0">
    </div>
    <div class="ctrl">
      <label><span>Intensywność kamery Bodycam</span></label>
      <input id="sl-bodycam" type="range" min="0" max="1.2" step="0.05" value="0.75">
    </div>
    <div class="ctrl">
      <label><span>Pole widzenia (FOV)</span></label>
      <input id="sl-fov" type="range" min="50" max="90" step="1" value="65">
    </div>

    <div class="keys">
      <b>Klik LPM w las</b>: rozglądanie myszką • <b>PPM / Z</b>: skupienie wzroku<br>
      <b>WASD + Shift</b>: spacer / szybki lot • <b>C</b>: kucanie w runo (w locie: w dół)<br>
      <b>F</b>: przełącz Tryb Latania (<b>Spacja/E</b> w górę, <b>C/Q</b> w dół)<br>
      <b>B</b>: włącz/wyłącz Bodycam • <b>Tab</b>: zamknij to menu
    </div>
    <div id="menu-stats">FPS: --</div>
  </div>
  <script>
__BUNDLE__
  </script>
</body>
</html>
`;

const finalHtml = htmlTemplate.replace('__BUNDLE__', () => bundle);
fs.writeFileSync(path.join(__dirname, 'index.html'), finalHtml, 'utf8');
console.log('Zbudowano index.html (' + finalHtml.length + ' bajtow).');

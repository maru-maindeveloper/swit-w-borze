#!/usr/bin/env node
/**
 * Zero-dependency bundler for "Świt w Borze (Polski Las — Demoscene Edition)".
 * Bundles src/ (ES modules, CSS, and .vert/.frag shaders) into a single
 * self-contained ./index.html file in the repository root.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
const SRC_DIR = path.join(ROOT, 'src');
const ENTRY_FILE = path.join(SRC_DIR, 'main.js');
const CSS_FILE = path.join(SRC_DIR, 'style.css');
const OUT_FILE = path.join(ROOT, 'index.html');

const FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23101d1c'/%3E%3Ccircle cx='16' cy='15' r='7' fill='%23f2a65a'/%3E%3Cpath d='M4 26 L10 14 L15 24 L20 12 L28 26 Z' fill='%230d261c'/%3E%3C/svg%3E";

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function collectFiles(dir, extensions, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, extensions, out);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function escapeForInlineScript(str) {
  return str.replace(/<\/(script)/gi, '<\\/$1');
}

function escapeForInlineStyle(str) {
  return str.replace(/<\/(style)/gi, '<\\/$1');
}

function collectShaders() {
  const files = collectFiles(SRC_DIR, ['.vert', '.frag']).sort();
  const shaders = {};
  for (const file of files) {
    const rel = toPosix(path.relative(SRC_DIR, file));
    shaders[rel] = fs.readFileSync(file, 'utf8');
  }
  return shaders;
}

function resolveModulePath(fromFile, specifier) {
  if (!specifier.startsWith('.')) {
    throw new Error(
      `External or bare import "${specifier}" in ${toPosix(path.relative(ROOT, fromFile))} is forbidden by AGENTS.md.`
    );
  }
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [base, `${base}.js`, path.join(base, 'index.js')];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  throw new Error(
    `Cannot resolve module "${specifier}" imported from ${toPosix(path.relative(ROOT, fromFile))}.`
  );
}

/**
 * Masks comments, string literals, and template literals with spaces while
 * keeping exact character indices and newlines intact, so top-level regex
 * transforms never accidentally touch code inside strings or comments.
 */
function maskNonCode(source) {
  const chars = source.split('');
  const len = chars.length;
  let i = 0;

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      chars[i] = ' ';
      chars[i + 1] = ' ';
      i += 2;
      while (i < len && source[i] !== '\n') {
        chars[i] = ' ';
        i++;
      }
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      chars[i] = ' ';
      chars[i + 1] = ' ';
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] !== '\n') chars[i] = ' ';
        i++;
      }
      if (i < len) {
        chars[i] = ' ';
        chars[i + 1] = ' ';
        i += 2;
      }
      continue;
    }

    // Single or double quoted string (keep outer quote delimiters so import/from regexes match masked text)
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < len) {
          if (source[i] !== '\n') chars[i] = ' ';
          if (source[i + 1] !== '\n') chars[i + 1] = ' ';
          i += 2;
          continue;
        }
        if (source[i] !== '\n') chars[i] = ' ';
        i++;
      }
      if (i < len) {
        i++;
      }
      continue;
    }

    // Template literal
    if (ch === '`') {
      chars[i] = ' ';
      i++;
      while (i < len && source[i] !== '`') {
        if (source[i] === '\\' && i + 1 < len) {
          if (source[i] !== '\n') chars[i] = ' ';
          if (source[i + 1] !== '\n') chars[i + 1] = ' ';
          i += 2;
          continue;
        }
        if (source[i] !== '\n') chars[i] = ' ';
        i++;
      }
      if (i < len) {
        chars[i] = ' ';
        i++;
      }
      continue;
    }

    i++;
  }

  return chars.join('');
}

function parseImportClause(clause, modVar) {
  const trimmed = clause.trim();
  if (!trimmed) return '';

  const lines = [];
  // Namespace import: * as ns
  const nsMatch = trimmed.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
  if (nsMatch) {
    lines.push(`const ${nsMatch[1]} = ${modVar};`);
    return lines.join(' ');
  }

  // Default + optional named imports: def, { a, b as c }
  const braceStart = trimmed.indexOf('{');
  if (braceStart !== -1) {
    const braceEnd = trimmed.lastIndexOf('}');
    const before = trimmed.slice(0, braceStart).replace(/,\s*$/, '').trim();
    const inside = trimmed.slice(braceStart + 1, braceEnd).trim();
    if (before) {
      lines.push(`const ${before} = (${modVar} && ${modVar}.__esDefault ? ${modVar}.default : ${modVar});`);
    }
    if (inside) {
      const bindings = inside
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((part) => {
          const asMatch = part.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
          return asMatch ? `${asMatch[1]}: ${asMatch[2]}` : part;
        });
      if (bindings.length > 0) {
        lines.push(`const { ${bindings.join(', ')} } = ${modVar};`);
      }
    }
    return lines.join(' ');
  }

  // Default-only import
  lines.push(`const ${trimmed} = (${modVar} && ${modVar}.__esDefault ? ${modVar}.default : ${modVar});`);
  return lines.join(' ');
}

function transformModule(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
  const masked = maskNonCode(raw);
  const deps = [];
  const replacements = [];
  const exportFooter = [];

  // 1. Transform import statements at line starts
  const importRegex = /^import\s+(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]\s*;?/gm;
  let m;
  while ((m = importRegex.exec(masked)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const original = raw.slice(start, end);
    const quoteMatch = original.match(/from\s+(['"])([^'"]+)\1\s*;?$/) || original.match(/^import\s+(['"])([^'"]+)\1\s*;?$/);
    if (!quoteMatch) continue;

    const spec = quoteMatch[2];
    const depFile = resolveModulePath(filePath, spec);
    const depId = toPosix(path.relative(SRC_DIR, depFile));
    deps.push(depFile);

    const hasFrom = /^import\s+[\s\S]*?\s+from\s+['"]/.test(original);
    if (!hasFrom) {
      replacements.push({ start, end, text: `__require(${JSON.stringify(depId)});` });
    } else {
      const clause = original.slice('import'.length, original.lastIndexOf('from')).trim();
      const tmpVar = `__dep_${replacements.length}`;
      const decl = parseImportClause(clause, tmpVar);
      replacements.push({ start, end, text: `const ${tmpVar} = __require(${JSON.stringify(depId)}); ${decl}` });
    }
  }

  // 2. Transform export statements at line starts
  const exportRegex = /^export\s+(default\s+|(?:async\s+)?function\*?\s+([A-Za-z_$][\w$]*)|class\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)|\{([^}]*)\}\s*;?)/gm;
  while ((m = exportRegex.exec(masked)) !== null) {
    const start = m.index;
    const full = m[0];
    const origMatch = raw.slice(start, start + full.length);

    if (origMatch.startsWith('export default')) {
      const defLen = origMatch.match(/^export\s+default\s+/)[0].length;
      replacements.push({
        start,
        end: start + defLen,
        text: '__exports.__esDefault = true; __exports.default = ',
      });
    } else if (m[2]) {
      // export [async] function name
      const expLen = origMatch.match(/^export\s+/)[0].length;
      replacements.push({ start, end: start + expLen, text: '' });
      exportFooter.push(`__exports.${m[2]} = ${m[2]};`);
    } else if (m[3]) {
      // export class Name
      const expLen = origMatch.match(/^export\s+/)[0].length;
      replacements.push({ start, end: start + expLen, text: '' });
      exportFooter.push(`__exports.${m[3]} = ${m[3]};`);
    } else if (m[4]) {
      // export const|let|var name
      const expLen = origMatch.match(/^export\s+/)[0].length;
      replacements.push({ start, end: start + expLen, text: '' });
      exportFooter.push(`__exports.${m[4]} = ${m[4]};`);
    } else if (typeof m[5] === 'string') {
      // export { a, b as c }
      const rawInside = origMatch.slice(origMatch.indexOf('{') + 1, origMatch.lastIndexOf('}'));
      const items = rawInside
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const assigns = items.map((item) => {
        const asMatch = item.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
        return asMatch
          ? `__exports.${asMatch[2]} = ${asMatch[1]};`
          : `__exports.${item} = ${item};`;
      });
      replacements.push({ start, end: start + full.length, text: assigns.join(' ') });
    }
  }

  // Apply replacements from end to start so offsets stay valid.
  replacements.sort((a, b) => b.start - a.start);
  let transformed = raw;
  for (const r of replacements) {
    transformed = transformed.slice(0, r.start) + r.text + transformed.slice(r.end);
  }

  if (exportFooter.length > 0) {
    transformed += `\n${exportFooter.join('\n')}\n`;
  }

  return {
    id: toPosix(path.relative(SRC_DIR, filePath)),
    code: transformed,
    deps,
  };
}

function buildModuleGraph(entryFile) {
  const visited = new Map();
  const ordered = [];

  function visit(file) {
    const abs = path.resolve(file);
    if (visited.has(abs)) return;
    visited.set(abs, true);

    const mod = transformModule(abs);
    for (const dep of mod.deps) {
      visit(dep);
    }
    ordered.push(mod);
  }

  visit(entryFile);
  return ordered;
}

function build() {
  const shaders = collectShaders();
  const css = fs.existsSync(CSS_FILE) ? fs.readFileSync(CSS_FILE, 'utf8') : '';
  const modules = buildModuleGraph(ENTRY_FILE);
  const entryId = toPosix(path.relative(SRC_DIR, ENTRY_FILE));

  const moduleEntries = modules
    .map(
      (mod) =>
        `  ${JSON.stringify(mod.id)}: function(__exports, __require) {\n${mod.code}\n  }`
    )
    .join(',\n');

  const bundleJs = [
    '(function() {',
    '  "use strict";',
    `  window.__SHADERS__ = ${JSON.stringify(shaders)};`,
    '  const __modules = {',
    moduleEntries,
    '  };',
    '  const __cache = Object.create(null);',
    '  function __require(id) {',
    '    if (__cache[id]) return __cache[id];',
    '    const factory = __modules[id];',
    '    if (!factory) throw new Error("[Bundle] Missing module: " + id);',
    '    const exports = Object.create(null);',
    '    __cache[id] = exports;',
    '    factory(exports, __require);',
    '    return exports;',
    '  }',
    `  __require(${JSON.stringify(entryId)});`,
    '})();',
  ].join('\n');

  // Verify bundled JS parses cleanly before emitting index.html.
  new vm.Script(bundleJs, { filename: 'index.html (bundled JS)' });

  const html = [
    '<!doctype html>',
    '<html lang="pl">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '  <title>Świt w Borze — Polski Las (Demoscene Edition)</title>',
    `  <link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}">`,
    '  <style>',
    escapeForInlineStyle(css.trim()),
    '  </style>',
    '</head>',
    '<body>',
    '  <canvas id="scene"></canvas>',
    '  <script>',
    escapeForInlineScript(bundleJs),
    '  </script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');

  fs.writeFileSync(OUT_FILE, html, 'utf8');

  const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(2);
  console.log(
    `[build] Built ./index.html (${sizeKb} KB) | ${modules.length} module(s), ${Object.keys(shaders).length} shader(s).`
  );
}

build();

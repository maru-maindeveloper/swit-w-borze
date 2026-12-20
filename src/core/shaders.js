/**
 * Loads GLSL shader source seamlessly in both modes:
 * - Production bundle (index.html): reads from window.__SHADERS__ injected by build.js
 * - Development mode (dev.html): fetches directly from ./src/<path>
 */
export async function loadShader(relativePath) {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\.\//, '');

  if (typeof window !== 'undefined' && window.__SHADERS__ && normalized in window.__SHADERS__) {
    return window.__SHADERS__[normalized];
  }

  const response = await fetch(`./src/${normalized}`);
  if (!response.ok) {
    throw new Error(`[Shaders] Failed to load "${normalized}" (HTTP ${response.status})`);
  }
  return response.text();
}

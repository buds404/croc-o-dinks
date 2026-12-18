import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

/**
 * Stamps the service worker with a hash of this build's files and the list of files
 * to precache. A new deploy gets a new cache name, so the old cache (and every stale
 * hashed file in it) is deleted when the new worker takes over, and the whole game
 * is available offline right after the first visit.
 */
function serviceWorkerVersion() {
  let outDir = 'dist';
  let files = [];
  return {
    name: 'cod-sw-version',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    generateBundle(_, bundle) {
      // Only what the game needs up front; .woff fonts are fallbacks that modern browsers skip.
      files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.endsWith('.woff'));
    },
    closeBundle() {
      const sw = join(outDir, 'sw.js');
      if (!existsSync(sw)) return;
      const version = createHash('sha256').update(files.sort().join('|')).digest('hex').slice(0, 10);
      const precache = JSON.stringify(['./', './manifest.webmanifest', ...files.filter((f) => f !== 'index.html').map((f) => `./${f}`)]);
      const src = readFileSync(sw, 'utf8').replace("'__BUILD__'", JSON.stringify(version)).replace("['__PRECACHE__']", precache);
      writeFileSync(sw, src);
    },
  };
}

// Relative base so the build works from any folder, e.g. GitHub Pages at /croc-o-dinks/.
export default defineConfig({
  base: './',
  plugins: [serviceWorkerVersion()],
  build: {
    target: 'es2022', // top-level await for the staged loading screen
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined),
      },
    },
  },
});

import { defineConfig } from 'vite';

// Relative base so the build works from any folder, e.g. GitHub Pages at /croc-o-dinks/.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined),
      },
    },
  },
});

import { defineConfig } from 'vite';

// Relative base so the build works from any folder, e.g. GitHub Pages at /croc-o-dinks/.
export default defineConfig({
  base: './',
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

import { localizedPages } from './scripts/site/pages.mjs';
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  plugins: [localizedPages()],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
        },
      },
    },
  },
});

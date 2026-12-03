import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base path defaults to '/' locally and '/dice-builder/' on GitHub Pages.
export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react()],
  optimizeDeps: {
    // Keep manifold-3d's wasm loader intact during Vite pre-bundling.
    exclude: ['manifold-3d'],
  },
  worker: {
    format: 'es',
  },
});

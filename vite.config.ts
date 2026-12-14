import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `vite build --mode pages` targets GitHub Pages at /tanker-line/.
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/tanker-line/' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        site: resolve(import.meta.dirname, 'index.html'),
        play: resolve(import.meta.dirname, 'play/index.html'),
        arcade: resolve(import.meta.dirname, 'arcade/index.html'),
        capture: resolve(import.meta.dirname, 'capture/index.html'),
      },
    },
  },
}));

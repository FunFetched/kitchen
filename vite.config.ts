import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: true, allowedHosts: ['josh-desktop'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});

import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base ensures the static build works on any external host
  // (GitHub Pages subpaths, Cloudflare Pages, Netlify, Vercel, S3, or local file server).
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});

#!/usr/bin/env node
/**
 * Bundles the built Vite output (`dist/`) into a single portable, offline-ready
 * HTML file (`dist-single/tablecraft-studio.html`) that non-technical users can
 * double-click directly in any modern browser or host anywhere as a single file.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(__dirname, '..');
const distDir = resolve(webRoot, 'dist');
const outDir = resolve(webRoot, 'dist-single');
const outFile = resolve(outDir, 'tablecraft-studio.html');

let html = readFileSync(resolve(distDir, 'index.html'), 'utf8');

// Allow the single-file inline module script while keeping connect-src restricted to Google AI Studio API.
html = html.replace(
  "script-src 'self';",
  () => "script-src 'self' 'unsafe-inline';"
);

// Inline <link rel="stylesheet" ... href="./assets/..."> tags
html = html.replace(
  /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
  (_match, href) => {
    const cleanRel = href.replace(/^\.\//, '').replace(/^\//, '');
    const cssPath = resolve(distDir, cleanRel);
    const css = readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style>\n${css}\n</style>`;
  }
);

// Inline <script type="module" ... src="./assets/..."></script> tags
html = html.replace(
  /<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
  (_match, src) => {
    const cleanRel = src.replace(/^\.\//, '').replace(/^\//, '');
    const jsPath = resolve(distDir, cleanRel);
    const js = readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
    return `<script type="module">\n${js}\n</script>`;
  }
);

mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, html, 'utf8');
console.log(`Bundled single-file studio -> ${outFile} (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} kB)`);

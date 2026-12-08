import react from '@vitejs/plugin-react';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { samples } from '../src/catalog/samples';

const here = path.dirname(fileURLToPath(import.meta.url));
// ygg-ui is used from the sibling checkout: clone the two side by side and build ygg-ui first.
const ui = path.resolve(here, '../../ygg-ui');
if (!existsSync(path.join(ui, 'dist/ygg.js'))) throw new Error('Build ygg-ui first: it is expected at ../ygg-ui with a dist folder.');

// GitHub Pages has no server-side routing: give every route its own copy of the app shell.
const staticRoutes = (): Plugin => ({
  name: 'static-routes',
  apply: 'build',
  closeBundle() {
    const dist = path.join(here, 'dist');
    const shell = path.join(dist, 'index.html');
    for (const route of ['charts', 'theming', 'guide', ...samples.map((s) => `charts/${s.id}`)]) {
      mkdirSync(path.join(dist, route), { recursive: true });
      copyFileSync(shell, path.join(dist, route, 'index.html'));
    }
    copyFileSync(shell, path.join(dist, '404.html'));
    copyFileSync(path.join(here, '../CHARTS.md'), path.join(dist, 'llms.txt'));
  },
});

export default defineConfig({
  root: here,
  // https://mozabes.github.io/ygg-charts/ (set SITE_BASE=/ for a root deploy)
  base: process.env.SITE_BASE ?? '/ygg-charts/',
  plugins: [react(), staticRoutes()],
  resolve: {
    alias: [
      { find: /^@mozabes\/ygg-ui$/, replacement: path.join(ui, 'dist/ygg.js') },
      { find: /^@mozabes\/ygg-ui\/styles$/, replacement: path.join(ui, 'dist/ygg.css') },
    ],
    dedupe: ['react', 'react-dom'],
  },
  server: { port: 5193, fs: { allow: ['..', ui] } },
  preview: { port: 5193 },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});

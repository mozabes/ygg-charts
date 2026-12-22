/// <reference types="vitest/config" />
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));

// Let headless Chromium reach a real GPU where there is one. Without one the charts under test
// fall back to Canvas 2D, and the WebGPU-only checks say they were skipped.
const gpuFlags = ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--use-angle=vulkan', '--disable-vulkan-surface'];

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      // The root has no dependencies; each wrapper imports only its own framework.
      entry: Object.fromEntries(
        Object.entries({ index: 'index', react: 'react/index', vue: 'vue/index', solid: 'solid/index', svelte: 'svelte/index' }).map(([name, file]) => [name, path.resolve(here, `src/${file}.ts`)]),
      ),
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rollupOptions: { external: [/^react(\/|$|-dom)/, /^vue(\/|$)/, /^solid-js(\/|$)/, /^@solidjs\/web(\/|$)/] },
    sourcemap: true,
  },
  test: {
    projects: [
      { extends: true, test: { name: 'unit', environment: 'node', include: ['test/*.test.ts'] } },
      {
        extends: true,
        plugins: [svelte()],
        optimizeDeps: { include: ['vue', 'solid-js', '@solidjs/web', 'react-dom/client'] },
        test: {
          name: 'wrappers',
          include: ['test/wrappers/*.test.ts'],
          browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: 'chromium' }] },
        },
      },
      {
        extends: true,
        plugins: [storybookTest({ configDir: path.join(here, '.storybook') })],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({ launchOptions: { args: gpuFlags } }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});

import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { expect, it } from 'vitest';
import { charts } from '../src/registry';

const src = fileURLToPath(new URL('../src', import.meta.url));

/** An app's bundle, with everything it doesn't use dropped. */
async function bundle(code: string): Promise<string> {
  const id = 'virtual:app';
  const out = await build({
    configFile: false,
    root: src,
    logLevel: 'silent',
    plugins: [{ name: 'app', resolveId: (i) => (i === id ? id : null), load: (i) => (i === id ? code : null) }],
    build: { write: false, minify: false, rollupOptions: { input: id, external: [/^react(\/|$)/, /^vue/, /^solid-js/, /^@solidjs\/web/] } },
  });
  return (Array.isArray(out) ? out[0] : (out as any)).output.map((o: any) => o.code ?? '').join('\n');
}

// Each chart's definition names it, so a name in the bundle means the chart came along.
it.each([['react', 'Sparkline'], ['vue', 'Sparkline'], ['solid', 'Sparkline'], ['svelte', 'sparkline']])('importing one chart from %s leaves the others out', async (wrapper, name) => {
  const code = await bundle(`import { ${name} } from '${src}/${wrapper}/index'; globalThis.used = ${name};`);
  expect(Object.keys(charts).filter((c) => code.includes(`name: "${c}"`) || code.includes(`name: '${c}'`))).toEqual(['Sparkline']);
}, 30_000);

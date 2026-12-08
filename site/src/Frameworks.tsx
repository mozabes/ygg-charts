import { Code, Stack, ToggleGroup } from '@mozabes/ygg-ui';
import { useState } from 'react';
import * as library from '../../src';
import { charts } from '../../src/registry';

const NAMES = ['React', 'Vue', 'Solid', 'Svelte', 'Plain JS', 'JSON'] as const;
type Framework = (typeof NAMES)[number];

/** `label="a" data={rows} trend` as the entries of an object literal. */
function asObject(jsx: string, name: string): string {
  const inner = jsx.slice(name.length + 1, jsx.lastIndexOf('/>')).trim();
  const entries: string[] = [];
  let at = 0;
  while (at < inner.length) {
    const found = /^\s*([A-Za-z]+)(=)?/.exec(inner.slice(at));
    if (!found) break;
    const [all, key, equals] = found;
    at += all.length;
    if (!equals) {
      entries.push(`${key}: true`);
      continue;
    }
    if (inner[at] === '"') {
      const end = inner.indexOf('"', at + 1);
      entries.push(`${key}: '${inner.slice(at + 1, end).replace(/'/g, "\\'")}'`);
      at = end + 1;
      continue;
    }
    let depth = 0;
    let end = at;
    do {
      if (inner[end] === '{') depth++;
      if (inner[end] === '}') depth--;
      end++;
    } while (depth && end < inner.length);
    const value = inner.slice(at + 1, end - 1);
    entries.push(value === key ? key : `${key}: ${value}`);
    at = end;
  }
  return `{ ${entries.join(', ')} }`;
}

/** `data={rows}` in JSX is `:data="rows"` in a Vue template. */
const asVue = (jsx: string) => jsx.replace(/(\w+)=\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g, (_, key, value) => `:${key}="${value.replace(/"/g, "'")}"`);

function example(framework: Framework, name: string, code: string, spec: object): [string, string] {
  const styles = "import '@mozabes/ygg-charts/styles';";
  const lower = name[0].toLowerCase() + name.slice(1);
  const def = DEFS[name];
  switch (framework) {
    case 'React':
      return ['tsx', `${styles}\nimport { ${name} } from '@mozabes/ygg-charts/react';\n\n${code}`];
    case 'Solid':
      return ['tsx', `${styles}\nimport { ${name} } from '@mozabes/ygg-charts/solid';\n\n${code}`];
    case 'Vue':
      return ['vue', `<script setup>\n${styles}\nimport { ${name} } from '@mozabes/ygg-charts/vue';\n</script>\n\n<template>\n  ${asVue(code)}\n</template>`];
    case 'Svelte':
      return ['svelte', `<script>\n  ${styles}\n  import { ${lower} } from '@mozabes/ygg-charts/svelte';\n</script>\n\n<div use:${lower}={${asObject(code, name)}}></div>`];
    case 'Plain JS':
      return ['ts', `${styles}\nimport { mountChart, ${def} } from '@mozabes/ygg-charts';\n\nmountChart(element, ${def}, ${asObject(code, name)});`];
    default:
      return ['json', JSON.stringify(spec)];
  }
}

const DEFS = Object.fromEntries(Object.entries(charts).map(([name, def]) => [name, Object.entries(library).find(([, v]) => v === def)![0]]));

export function Frameworks({ name, code, spec }: { name: string; code: string; spec: object }) {
  const [framework, setFramework] = useState<Framework>('React');
  const [language, text] = example(framework, name, code, spec);
  return (
    <Stack gap="small">
      <ToggleGroup aria-label="Framework" value={framework} onChange={(v) => v && setFramework(v as Framework)} options={NAMES.map((n) => ({ value: n, label: n }))} />
      <Code block language={language} copyable wrap>{text}</Code>
    </Stack>
  );
}

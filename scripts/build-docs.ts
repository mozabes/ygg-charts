/** Reads the chart prop types and writes the site's props tables and CHARTS.md. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { samples } from '../src/catalog/samples';
import { checkSpec } from '../src/spec';
import { common, own, type Prop } from './props';

writeFileSync('site/src/props.json', JSON.stringify({ common, own }, null, 1));

// An example of each chart as plain JSON: what an agent, or a server, would write.
function jsonSpec(sample: (typeof samples)[number]) {
  const { height: _height, ...rest } = JSON.parse(JSON.stringify(sample.props)) as Record<string, unknown>;
  const spec: Record<string, unknown> = { chart: sample.name, ...rest };
  // A few rows show the shape. Keep trimming only while the chart still has something to draw.
  if (sample.name === 'MapChart') {
    // Two regions show the shape of the GeoJSON.
    const { type, features } = spec.shapes as { type: string; features: { id: string }[] };
    const few = features.slice(0, 2);
    return { ...spec, shapes: { type, features: few }, data: (spec.data as { id: string }[]).filter((d) => few.some((f) => f.id === d.id)) };
  }
  if (Array.isArray(spec.data) && spec.data.length > 6) {
    const short = { ...spec, data: spec.data.slice(0, 6) };
    if (checkSpec(short as never).ok) return short;
  }
  return spec;
}

const table = (rows: Prop[]) => rows.map((p) => `- \`${p.name}${p.optional ? '?' : ''}\`: \`${p.type}\`${p.doc ? ` — ${p.doc}` : ''}`).join('\n');
const lower = (name: string) => name[0].toLowerCase() + name.slice(1);

const pages = samples.map((s) => {
  const spec = jsonSpec(s);
  const report = checkSpec(spec as never);
  if (!report.ok) throw new Error(`The ${s.name} example spec fails: ${[...report.errors, ...report.warnings].join(' ')}`);
  const markdown = `# ${s.name}

${s.note}

## Use

\`\`\`tsx
import { ${s.name} } from '@mozabes/ygg-charts/react'; // or /vue, /solid
import '@mozabes/ygg-charts/styles';

${s.code}
\`\`\`

Svelte: \`import { ${lower(s.name)} } from '@mozabes/ygg-charts/svelte'\`, then \`<div use:${lower(s.name)}={props}></div>\`.

## As JSON

Check it with \`ygg-charts check\`, draw it with \`mountSpec(element, spec)\`.

\`\`\`json
${JSON.stringify(spec)}
\`\`\`

## Props

${table(own[s.name])}

## Props every chart takes

${table(common)}
`;
  return { id: s.id, name: s.name, family: s.family, note: s.note, code: s.code, spec, markdown };
});

const families = [...new Set(samples.map((s) => s.family))];
const index = `# ygg-charts index

One line per chart, for whoever (or whichever agent) is building with it. \`ygg-charts docs <Name>\` gives props.

- Components: \`@mozabes/ygg-charts/react\`, \`/vue\`, \`/solid\`; Svelte actions: \`/svelte\`. Import \`@mozabes/ygg-charts/styles\` once.
- No framework: \`mountChart(element, lineDef, props)\` or \`mountSpec(element, { chart: 'LineChart', ... })\` from \`@mozabes/ygg-charts\`.
- Every chart needs \`label\`: its accessible name.
- Data is plain arrays. Accessors (\`x\`, \`y\`, \`value\`...) are a key or a function.
- Dates are \`YYYY-MM-DD\` strings; with a time, \`YYYY-MM-DDTHH:mm\`, drawn in UTC.
- \`xLabel\` and \`yLabel\` title the axes. \`format\` (\`"USD"\`, \`"percent"\`, \`{ suffix: " km" }\`) writes the numbers.
- \`annotations\` adds reference lines, shaded ranges and notes; \`facet\` draws one panel per group; \`zoom\` lets a reader pick a stretch of x.
- \`MapChart\` needs GeoJSON for its regions; the library ships none.
- \`LayerChart\` draws bars, lines, areas, points and candles on top of each other, with a right axis if needed. Charts with the same \`link\` share a cursor.
- Not here: word clouds.
- Width follows the container; set \`height\` in pixels to override the default.
- Theme with \`--yggc-*\` CSS variables; \`@mozabes/ygg-charts/themes/paper.css\` is a ready theme.

## Index
${families.map((f) => `\n### ${f}\n${samples.filter((s) => s.family === f).map((s) => `- **${s.name}** — ${s.note}\n  \`${s.code}\``).join('\n')}`).join('\n')}
`;
writeFileSync('CHARTS.md', index);

const SITE = 'https://mozabes.github.io/ygg-charts';
const llms = `# ygg-charts

> Dependency-free charts (@mozabes/ygg-charts) drawn with WebGPU or Canvas 2D, with React, Vue, Solid and Svelte wrappers, built for people and coding agents.

## Docs
- [Everything in one file](${SITE}/llms-full.txt)
- [Guide for agents](${SITE}/docs/AGENTS.md)
- [Storybook](${SITE}/storybook/index.html)
- [Source](https://github.com/mozabes/ygg-charts)

## Charts
${pages.map((p) => `- [${p.name}](${SITE}/docs/${p.id}.md): ${p.note}`).join('\n')}
`;
const agents = readFileSync('AGENTS.md', 'utf8');
// The same files ship in the package (for the command line) and on the site (for a URL).
for (const dir of ['dist/docs', 'site/public/docs']) {
  mkdirSync(dir, { recursive: true });
  for (const p of pages) writeFileSync(`${dir}/${p.id}.md`, p.markdown);
}
writeFileSync('dist/docs/index.json', JSON.stringify(pages.map(({ markdown: _markdown, ...rest }) => rest)));
writeFileSync('site/public/docs/AGENTS.md', agents);
writeFileSync('site/public/llms.txt', llms);
writeFileSync('site/public/llms-full.txt', [agents, index, ...pages.map((p) => p.markdown)].join('\n---\n\n'));
console.log(`docs: ${samples.length} charts`);

/** Reads the chart prop types and writes the site's props tables and CHARTS.md. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
import { samples } from '../src/catalog/samples';
import { checkSpec } from '../src/spec';

const program = ts.createProgram(['src/index.ts'], { strict: true, target: ts.ScriptTarget.ES2022, moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext, types: ['@webgpu/types'] });
const checker = program.getTypeChecker();
const entry = checker.getSymbolAtLocation(program.getSourceFile('src/index.ts')!)!;
const exported = new Map(checker.getExportsOfModule(entry).map((s) => [s.name, s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s]));

interface Prop { name: string; type: string; optional: boolean; doc: string }

/** For props whose meaning is the same everywhere they appear without their own comment. */
const COMMON: Record<string, string> = {
  data: 'The rows to plot.',
  x: 'Reads each row\u2019s x. A key or a function; default "x".',
  y: 'Reads each row\u2019s y. A key or a function; default "y".',
  z: 'Reads each row\u2019s depth. A key or a function; default "z".',
  value: 'Reads each row\u2019s number. A key or a function; default "value".',
  series: 'Splits the data into one series per value, with a legend.',
  name: 'Reads each row\u2019s name.',
  formatValue: 'How values are written on axes, readouts and the table.',
  formatX: 'How x values are written.',
  domain: 'Fixed [low, high] for the value axis. Default: fitted to the data.',
  xDomain: 'Fixed [low, high] for x. Default: fitted to the data.',
  yDomain: 'Fixed [low, high] for y. Default: fitted to the data.',
  start: 'Reads where each item begins.',
  end: 'Reads where each item ends.',
  startLabel: 'Name of the first value.',
  endLabel: 'Name of the second value.',
  horizontal: 'Lay categories down the side.',
  target: 'A reference line at this value.',
  min: 'Low end of the scale. Default 0.',
  max: 'High end of the scale.',
  points: 'Mark each data point.',
  step: 'Draw steps instead of straight segments.',
  levels: 'How many levels to draw.',
  values: 'Write the values on the chart.',
  midpoint: 'Where the two hues meet. Default 0.',
  legend: 'Set false to hide the legend.',
  animate: 'Set false to turn off transitions.',
  xLabel: 'Name of the x axis.',
  yLabel: 'Name of the height axis.',
  zLabel: 'Name of the depth axis.',
};

function propsOf(type: ts.Type): Prop[] {
  return checker.getPropertiesOfType(type).map((p) => {
    const declaration = p.valueDeclaration ?? p.declarations![0];
    const node = (declaration as ts.PropertySignature).type;
    return {
      name: p.name,
      type: node ? node.getText().replace(/\s+/g, ' ') : checker.typeToString(checker.getTypeOfSymbolAtLocation(p, declaration), declaration),
      optional: Boolean(p.flags & ts.SymbolFlags.Optional),
      doc: ts.displayPartsToString(p.getDocumentationComment(checker)).replace(/\s+/g, ' ') || (COMMON[p.name] ?? ''),
    };
  });
}

const common = propsOf(checker.getDeclaredTypeOfSymbol(exported.get('CommonProps')!));
const shared = new Set(common.map((p) => p.name));
const own: Record<string, Prop[]> = {};
for (const sample of samples) {
  // Each `xyzDef` is a ChartDef<Props>; its type argument is the chart's props.
  const defName = Object.entries(await import('../src/index')).find(([, v]) => v === sample.def)![0];
  const symbol = exported.get(defName)!;
  const type = checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration!) as ts.TypeReference;
  const [props] = type.aliasTypeArguments ?? checker.getTypeArguments(type);
  own[sample.name] = propsOf(props).filter((p) => !shared.has(p.name));
}
writeFileSync('site/src/props.json', JSON.stringify({ common, own }, null, 1));

// An example of each chart as plain JSON: what an agent, or a server, would write.
function jsonSpec(sample: (typeof samples)[number]) {
  const { height: _height, ...rest } = JSON.parse(JSON.stringify(sample.props)) as Record<string, unknown>;
  const spec: Record<string, unknown> = { chart: sample.name, ...rest };
  // A few rows show the shape. Keep trimming only while the chart still has something to draw.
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
  return { id: s.id, name: s.name, family: s.family, note: s.note, code: s.code, spec, markdown, props: [...own[s.name], ...common].map((p) => p.name), accessors: own[s.name].filter((p) => p.type.startsWith('Accessor')).map((p) => p.name) };
});

const families = [...new Set(samples.map((s) => s.family))];
const index = `# ygg-charts index

One line per chart, for whoever (or whichever agent) is building with it. \`ygg-charts docs <Name>\` gives props.

- Components: \`@mozabes/ygg-charts/react\`, \`/vue\`, \`/solid\`; Svelte actions: \`/svelte\`. Import \`@mozabes/ygg-charts/styles\` once.
- No framework: \`mountChart(element, lineDef, props)\` or \`mountSpec(element, { chart: 'LineChart', ... })\` from \`@mozabes/ygg-charts\`.
- Every chart needs \`label\`: its accessible name.
- Data is plain arrays. Accessors (\`x\`, \`y\`, \`value\`...) are a key or a function.
- Dates are \`YYYY-MM-DD\` strings.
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

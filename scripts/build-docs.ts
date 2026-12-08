/** Reads the chart prop types and writes the site's props tables and CHARTS.md. */
import { writeFileSync } from 'node:fs';
import ts from 'typescript';
import { samples } from '../src/catalog/samples';

const program = ts.createProgram(['src/core.ts'], { strict: true, target: ts.ScriptTarget.ES2022, moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext, types: ['@webgpu/types'] });
const checker = program.getTypeChecker();
const entry = checker.getSymbolAtLocation(program.getSourceFile('src/core.ts')!)!;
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
  const defName = Object.entries(await import('../src/core')).find(([, v]) => v === sample.def)![0];
  const symbol = exported.get(defName)!;
  const type = checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration!) as ts.TypeReference;
  const [props] = type.aliasTypeArguments ?? checker.getTypeArguments(type);
  own[sample.name] = propsOf(props).filter((p) => !shared.has(p.name));
}
writeFileSync('site/src/props.json', JSON.stringify({ common, own }, null, 1));

const families = [...new Set(samples.map((s) => s.family))];
const index = `# ygg-charts index

One line per chart, for whoever (or whichever agent) is building with it.

- Import from \`@mozabes/ygg-charts\`, and \`@mozabes/ygg-charts/styles\` once.
- Every chart needs \`label\`: its accessible name.
- Data is plain arrays. Accessors (\`x\`, \`y\`, \`value\`...) are a key or a function.
- Dates are \`YYYY-MM-DD\` strings.
- Width follows the container; set \`height\` in pixels to override the default.
- Theme with \`--yggc-*\` CSS variables; \`@mozabes/ygg-charts/themes/atlas.css\` is a ready theme.
- Without React, use \`mountChart(element, lineDef, props)\` from \`@mozabes/ygg-charts/core\`.

## Index
${families.map((f) => `\n### ${f}\n${samples.filter((s) => s.family === f).map((s) => `- **${s.name}** — ${s.note}\n  \`${s.code}\``).join('\n')}`).join('\n')}

## Props every chart takes

${common.map((p) => `- \`${p.name}${p.optional ? '?' : ''}\`: \`${p.type}\`${p.doc ? ` — ${p.doc}` : ''}`).join('\n')}

## Props by chart

${samples.map((s) => `### ${s.name}\n${own[s.name].map((p) => `- \`${p.name}${p.optional ? '?' : ''}\`: \`${p.type}\`${p.doc ? ` — ${p.doc}` : ''}`).join('\n')}`).join('\n\n')}
`;
writeFileSync('CHARTS.md', index);
console.log(`docs: ${samples.length} charts`);

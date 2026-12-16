/** Reads the chart prop types with the TypeScript compiler. Imports none of the library, so it can run before it. */
import ts from 'typescript';
import type { PropType } from '../src/fields';

export interface Prop { name: string; type: string; optional: boolean; doc: string }

/** For props whose meaning is the same everywhere they appear without their own comment. */
const COMMON: Record<string, string> = {
  data: 'The rows to plot.',
  x: 'Reads each row\u2019s x. A key or a function; default "x".',
  y: 'Reads each row\u2019s y. A key or a function; default "y".',
  z: 'Reads each row\u2019s depth. A key or a function; default "z".',
  value: 'Reads each row\u2019s number. A key or a function; default "value".',
  series: 'Splits the data into one series per value, with a legend.',
  name: 'Reads each row\u2019s name.',
  formatValue: 'How values are written on axes, readouts and the table. `format` does the common cases without a function.',
  formatX: 'How x values are written.',
  domain: 'Fixed [low, high] for the value axis. Default: fitted to the data.',
  xDomain: 'Fixed [low, high] for x. Default: fitted to the data.',
  yDomain: 'Fixed [low, high] for y. Default: fitted to the data. What falls outside is cut off.',
  yScale: '`log` suits values that span several powers of ten.',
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
  onShaderError: 'A shader or effect failed to compile; the chart draws without it.',
};

const program = ts.createProgram(['src/index.ts'], { strict: true, target: ts.ScriptTarget.ES2022, moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext, types: ['@webgpu/types'] });
const checker = program.getTypeChecker();
const entry = checker.getSymbolAtLocation(program.getSourceFile('src/index.ts')!)!;
const exported = new Map(checker.getExportsOfModule(entry).map((s) => [s.name, s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s]));

function propsOf(type: ts.Type): Prop[] {
  return checker.getPropertiesOfType(type).map((p) => {
    const declaration = p.valueDeclaration ?? p.declarations![0];
    const node = (declaration as ts.PropertySignature).type;
    const text = ts.isMethodSignature(declaration)
      ? `(${declaration.parameters.map((a) => a.getText()).join(', ')}) => ${node?.getText() ?? 'void'}`
      : node
        ? node.getText()
        : checker.typeToString(checker.getTypeOfSymbolAtLocation(p, declaration), declaration);
    return {
      name: p.name,
      type: text.replace(/\s+/g, ' '),
      optional: Boolean(p.flags & ts.SymbolFlags.Optional),
      doc: ts.displayPartsToString(p.getDocumentationComment(checker)).replace(/\s+/g, ' ') || (COMMON[p.name] ?? ''),
    };
  });
}

/** Props every chart takes. */
export const common = propsOf(checker.getDeclaredTypeOfSymbol(exported.get('CommonProps')!));
const shared = new Set(common.map((p) => p.name));

/** Each chart's own props, by chart name. */
export const own: Record<string, Prop[]> = {};
const charts = exported.get('charts')!;
for (const chart of checker.getPropertiesOfType(checker.getTypeOfSymbolAtLocation(charts, charts.valueDeclaration!))) {
  // Every entry is a ChartDef<Props>; its type argument is the chart's props.
  const type = checker.getTypeOfSymbolAtLocation(chart, charts.valueDeclaration!) as ts.TypeReference;
  const [props] = type.aliasTypeArguments ?? checker.getTypeArguments(type);
  own[chart.name] = propsOf(props).filter((p) => !shared.has(p.name));
}

const NAMED: Record<string, PropType> = {
  string: 'string',
  number: 'number',
  boolean: 'boolean',
  'number | null': 'number?',
  'string | number': 'value',
  'number[]': 'numbers',
  'string[]': 'strings',
  '[number, number]': 'pair',
  NumberFormat: 'format',
  'Annotation[]': 'annotations',
  'Accessor<T>': 'accessor',
  GeoShapes: 'shapes',
  'Layer[]': 'layers',
};

/** The part of a prop's type that a JSON value can be checked against. */
export function propType({ name, type }: Prop): PropType {
  if (Object.hasOwn(NAMED, type)) return name === 'data' ? 'rows' : NAMED[type];
  if (type.includes('=>')) return 'function';
  if (type.endsWith('[]')) return 'rows';
  if (/^('[^']*'|\d+)( \| ('[^']*'|\d+))+$/.test(type)) return type.split(' | ').map((t) => (t.startsWith("'") ? t.slice(1, -1) : Number(t)));
  throw new Error(`scripts/props.ts does not know how to check a prop of type ${type} (${name}).`);
}

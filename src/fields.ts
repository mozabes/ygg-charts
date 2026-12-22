/** What a chart reads from its rows, and how to tell when the rows don't have it. */
import { accessor, looksLikeTime, num, parseTime } from './core/math';
import type { ChartName } from './registry';

/** What a prop accepts: a list is the allowed values. */
export type PropType = 'string' | 'number' | 'number?' | 'boolean' | 'value' | 'numbers' | 'strings' | 'pair' | 'format' | 'annotations' | 'accessor' | 'function' | 'rows' | 'shapes' | 'layers' | (string | number)[];

type Kind = 'number' | 'x' | 'day' | 'text';

/** Columns a chart can't do without: the prop that names each, the key it reads by default, and what belongs there. */
const xy: Field[] = [['x', 'x', 'x'], ['y', 'y', 'number']];
const value: Field[] = [['value', 'value', 'number']];
const named: Field[] = [['name', 'label', 'text'], ['value', 'value', 'number']];
const pair: Field[] = [['name', 'label', 'text'], ['start', 'start', 'number'], ['end', 'end', 'number']];
const link: Field[] = [['source', 'source', 'text'], ['target', 'target', 'text'], ['value', 'value', 'number']];
type Field = [prop: string, key: string, kind: Kind];

const REQUIRED: Record<ChartName, Field[]> = {
  LineChart: xy,
  AreaChart: xy,
  Streamgraph: xy,
  BarChart: xy,
  LollipopChart: [['x', 'x', 'text'], ['y', 'y', 'number']],
  Waterfall: [['x', 'x', 'text'], ['y', 'y', 'number']],
  Histogram: value,
  Sparkline: value,
  ScatterChart: xy,
  Hexbin: [['x', 'x', 'number'], ['y', 'y', 'number']],
  ContourPlot: [['x', 'x', 'number'], ['y', 'y', 'number']],
  ParallelCoordinates: [],
  BoxPlot: value,
  ViolinPlot: value,
  Beeswarm: value,
  DensityPlot: value,
  DumbbellChart: pair,
  SlopeChart: pair,
  BulletChart: [['', 'label', 'text'], ['', 'value', 'number']],
  CalendarHeatmap: [['date', 'date', 'day'], ['value', 'value', 'number']],
  MatrixHeatmap: [['x', 'x', 'text'], ['y', 'y', 'text'], ['value', 'value', 'number']],
  Timeline: [['name', 'label', 'text'], ['start', 'start', 'x'], ['end', 'end', 'x']],
  Candlestick: [['x', 'date', 'x'], ['', 'open', 'number'], ['', 'high', 'number'], ['', 'low', 'number'], ['', 'close', 'number']],
  DonutChart: named,
  RoseChart: named,
  ProgressRings: [['', 'label', 'text'], ['', 'value', 'number']],
  Gauge: [],
  RadarChart: [['axis', 'axis', 'text'], ['value', 'value', 'number']],
  Treemap: [],
  Sunburst: [],
  Sankey: link,
  ChordDiagram: link,
  ForceGraph: link.slice(0, 2),
  SurfacePlot: [],
  FunnelChart: named,
  MarimekkoChart: [['x', 'x', 'text'], ['y', 'y', 'number'], ['series', 'series', 'text']],
  WaffleChart: named,
  DivergingBar: [['x', 'x', 'text'], ['y', 'y', 'number'], ['series', 'series', 'text']],
  BumpChart: [['x', 'x', 'x'], ['y', 'y', 'number'], ['series', 'series', 'text']],
  IntervalPlot: [['name', 'label', 'text'], ['value', 'value', 'number'], ['low', 'low', 'number'], ['high', 'high', 'number']],
  RidgelinePlot: value,
  CumulativePlot: value,
  IcicleChart: [],
  TreeDiagram: [],
  // Each layer is checked as the chart it is.
  LayerChart: [],
  CirclePacking: [],
  ArcDiagram: link,
  HorizonChart: xy,
  // Its rows hold lists; checked on their own below.
  UpSetPlot: [],
  ScatterMatrix: [],
  TernaryPlot: [['a', 'a', 'number'], ['b', 'b', 'number'], ['c', 'c', 'number']],
  VectorField: [['x', 'x', 'number'], ['y', 'y', 'number'], ['u', 'u', 'number'], ['v', 'v', 'number']],
  MapChart: [['region', 'id', 'text'], ['value', 'value', 'number']],
  PointCloud: [['x', 'x', 'number'], ['y', 'y', 'number'], ['z', 'z', 'number']],
};

/** Optional columns that hold numbers. The rest hold names. */
const NUMBERS = new Set(['low', 'high', 'size']);
/** Charts whose rows hold rows. */
const TREES = new Set(['Treemap', 'Sunburst', 'IcicleChart', 'TreeDiagram', 'CirclePacking']);
/** Charts whose rows may be bare numbers. */
const BARE = new Set(['Histogram', 'Sparkline']);

const show = (v: unknown) => {
  const text = v instanceof Date ? v.toISOString() : typeof v === 'string' ? `"${v}"` : (JSON.stringify(v) ?? String(v));
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
};
const rowsOf = (n: number) => `${n} row${n === 1 ? '' : 's'}`;

interface Report {
  errors: string[];
  warnings: string[];
}

/** Values of one column, sorted into what the chart can use and what it would drop without a word. */
function checkColumn(what: string, key: string, rows: unknown[], read: (d: any, i: number) => unknown, kind: Kind, report: Report) {
  let absent = 0;
  let times = 0;
  let others = 0;
  const bad: unknown[] = [];
  const impossible: unknown[] = [];
  const foreign: unknown[] = [];
  rows.forEach((d, i) => {
    const v = read(d, i);
    if (v === undefined) absent++;
    else if (v === null) {
      if (kind !== 'number') bad.push(v);
    } else if (kind === 'number') {
      if ((typeof v !== 'number' && typeof v !== 'string') || num(v) === null) bad.push(v);
    } else if (typeof v === 'object' && !(v instanceof Date)) bad.push(v);
    else if (kind !== 'text') {
      if (looksLikeTime(v)) {
        times++;
        if (parseTime(v) === null) impossible.push(v);
      } else {
        others++;
        if (typeof v === 'string' && /^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/.test(v)) foreign.push(v);
      }
    }
  });
  if (absent === rows.length) {
    const keys = rows.find((d) => d && typeof d === 'object');
    report.errors.push(`${what} reads "${key}", but no row has it.${keys ? ` Keys: ${Object.keys(keys).join(', ')}.` : ''}`);
    return;
  }
  if (absent) report.warnings.push(`${rowsOf(absent)} of ${rows.length} ${absent === 1 ? 'has' : 'have'} no "${key}" (${what}). Use null for a value that is missing on purpose.`);
  if (bad.length) {
    const wanted = kind === 'number' ? `not ${bad.length === 1 ? 'a number' : 'numbers'}` : 'not text, a number or a date';
    report.warnings.push(`${what}: ${bad.length} of ${rows.length} values ${bad.length === 1 ? 'is' : 'are'} ${wanted}, such as ${show(bad[0])}, and ${bad.length === 1 ? 'is' : 'are'} left out.${kind === 'number' && typeof bad[0] === 'string' ? ' Give plain numbers; `format` adds currency, percent and separators.' : ''}`);
  }
  if (impossible.length) report.warnings.push(`${what}: ${show(impossible[0])} is not a real date${impossible.length > 1 ? `, nor are ${impossible.length - 1} others` : ''}, so ${impossible.length === 1 ? 'its row is' : 'their rows are'} left out.`);
  if (kind === 'day' && others) report.warnings.push(`${what}: ${others} of ${rows.length} values ${others === 1 ? 'is not a date' : 'are not dates'} and ${others === 1 ? 'is' : 'are'} left out. Write dates as YYYY-MM-DD.`);
  else if (foreign.length) report.warnings.push(`${what}: ${show(foreign[0])} looks like a date but is drawn as a category. Write dates as YYYY-MM-DD, or YYYY-MM-DDTHH:mm with a time.`);
  else if (times && others) report.warnings.push(`${what} mixes dates with other values, so all of them are drawn as categories, evenly spaced.`);
}

function checkTree(nodes: unknown, path: string, report: Report, sized: boolean) {
  if (!Array.isArray(nodes)) {
    report.errors.push(`${path} must be a list of { label, value } or { label, children }.`);
    return;
  }
  for (const [i, n] of nodes.entries()) {
    if (report.errors.length + report.warnings.length > 5) return;
    const at = `${path}[${i}]`;
    if (!n || typeof n !== 'object') report.errors.push(`${at} must be an object with a label.`);
    else if (typeof n.label !== 'string') report.errors.push(`${at} has no label. Keys: ${Object.keys(n).join(', ')}.`);
    else if (n.children !== undefined) checkTree(n.children, `${at}.children`, report, sized);
    else if (sized && (typeof n.value !== 'number' || !Number.isFinite(n.value))) report.warnings.push(`${at} ("${n.label}") has no number as its value, so it is left out.`);
  }
}

/** Reports rows the chart would misread or drop. */
export function checkRows(chart: ChartName, props: Record<string, unknown>, types: Record<string, PropType>, report: Report) {
  const rows = props.data;
  if (!('data' in types) || (chart === 'LayerChart' && rows === undefined)) return;
  if (!Array.isArray(rows)) {
    report.errors.push(`\`data\` must be a list${rows === undefined ? ', and is missing' : `, not ${show(rows)}`}.`);
    return;
  }
  if (!rows.length) return;
  if (TREES.has(chart)) return checkTree(rows, 'data', report, chart !== 'TreeDiagram');
  if (chart === 'SurfacePlot') {
    const wide = Array.isArray(rows[0]) ? rows[0].length : 0;
    if (!rows.every((r) => Array.isArray(r) && r.length === wide && r.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v))))) report.errors.push('`data` must be rows of numbers, all the same length. Use null for a hole.');
    return;
  }
  if (BARE.has(chart) && props.value === undefined && rows.some((d) => typeof d !== 'object' || d === null)) {
    const bad = rows.filter((d) => d !== null && typeof d !== 'object' && num(d) === null);
    if (bad.length) report.warnings.push(`data: ${bad.length} of ${rows.length} values ${bad.length === 1 ? 'is' : 'are'} not numbers, such as ${show(bad[0])}, and left out.`);
    return;
  }
  const odd = rows.findIndex((d) => !d || typeof d !== 'object' || Array.isArray(d));
  if (odd >= 0) {
    report.errors.push(`Every row in \`data\` must be an object, but data[${odd}] is ${show(rows[odd])}.`);
    return;
  }
  const seen = new Set<string>();
  if (chart === 'UpSetPlot') {
    seen.add('sets');
    const read = accessor<any>(props.sets as string, 'sets');
    if (rows.every((d, i) => read(d, i) === undefined)) {
      report.errors.push(`\`sets\`${props.sets === undefined ? ' (not set)' : ''} reads "${String(props.sets ?? 'sets')}", but no row has it. It holds the list of sets a row is in, such as ["Swims", "Cycles"].`);
      return;
    }
  }
  for (const [prop, key, kind] of REQUIRED[chart]) {
    const given = prop ? props[prop] : undefined;
    if (prop) seen.add(prop);
    // A Waterfall's total rows have no change of their own.
    const own = chart === 'Waterfall' && prop === 'y' ? rows.filter((d, i) => !accessor<any>(props.total as string, 'total')(d, i)) : rows;
    if (own.length) checkColumn(`\`${prop || key}\`${prop && given === undefined ? ' (not set)' : ''}`, typeof given === 'string' ? given : key, own, accessor<any>(given as string, key), kind, report);
  }
  for (const [prop, type] of Object.entries(types)) {
    const given = props[prop];
    if (type !== 'accessor' || given === undefined || seen.has(prop) || prop === 'total') continue;
    checkColumn(`\`${prop}\``, String(given), rows, accessor<any>(given as string, prop), NUMBERS.has(prop) ? 'number' : 'text', report);
  }
  for (const prop of ['dimensions', 'lines']) {
    if (!Array.isArray(props[prop]) || !(prop in types)) continue;
    for (const key of props[prop] as string[]) checkColumn(`\`${prop}\``, key, rows, accessor<any>(key, key), 'number', report);
  }
}

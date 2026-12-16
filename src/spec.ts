/**
 * Charts as data: `{ chart: 'BarChart', label, data }`. Agents and servers can write one, check it
 * without a browser, and hand it to the page to draw.
 */
import { buildScene, chartHeight } from './core/build';
import { numberFormat, type NumberFormat } from './core/math';
import { textWidth } from './core/palette';
import type { ChartDef, CommonProps, Scene } from './core/types';
import { checkRows, type PropType } from './fields';
import { LAYER_KINDS } from './charts/layers';
import { mountChart, type ChartHandle } from './host/mount';
import { charts, type ChartName } from './registry';
import { chartProps, commonProps } from './schema';
import { renderSvg, type SvgOptions } from './svg';

export interface ChartSpec {
  chart: ChartName;
  /** The chart's accessible name. */
  label: string;
  [prop: string]: unknown;
}

export interface SpecReport {
  /** Nothing to report: no errors and no warnings. */
  ok: boolean;
  /** What stops the chart from being drawn as asked. */
  errors: string[];
  /** What the chart would drop, merge or show in a way that may mislead. */
  warnings: string[];
  /** The sentence a screen reader hears. */
  summary: string;
  /** The data as the chart read it. */
  table: Scene['table'];
  /** Height in pixels at the checked width. */
  height: number;
}

function lookUp(spec: ChartSpec): ChartDef<CommonProps> {
  const name = String(spec?.chart);
  if (!Object.hasOwn(charts, name)) {
    const near = Object.keys(charts).filter((n) => n.toLowerCase().includes(name.toLowerCase().replace(/chart|plot|graph/g, '')));
    throw new Error(`No chart called "${name}".${near.length && near.length < 8 ? ` Did you mean ${near.join(', ')}?` : ''}`);
  }
  return charts[name as ChartName] as unknown as ChartDef<CommonProps>;
}

const propsOf = ({ chart: _chart, ...rest }: ChartSpec) => rest as unknown as CommonProps;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const scalar = (v: unknown) => finite(v) || typeof v === 'string';

/** What a value should have been, or null when it is fine. */
function mismatch(type: PropType, v: unknown): string | null {
  if (Array.isArray(type)) return type.includes(v as never) ? null : `one of ${type.map((t) => JSON.stringify(t)).join(', ')}`;
  switch (type) {
    case 'string':
      return typeof v === 'string' ? null : 'text';
    case 'number':
      return finite(v) ? null : 'a number';
    case 'number?':
      return finite(v) || v === null ? null : 'a number or null';
    case 'boolean':
      return typeof v === 'boolean' ? null : 'true or false, without quotes';
    case 'value':
      return scalar(v) ? null : 'text or a number';
    case 'numbers':
      return Array.isArray(v) && v.every(finite) ? null : 'a list of numbers';
    case 'strings':
      return Array.isArray(v) && v.every((s) => typeof s === 'string') ? null : 'a list of text';
    case 'pair':
      return Array.isArray(v) && v.length === 2 && v.every(finite) && v[0] < v[1] ? null : '[low, high], two numbers with the lower first';
    case 'accessor':
      return typeof v === 'string' || typeof v === 'number' || typeof v === 'function' ? null : 'the name of a key in the rows';
    case 'function':
      return typeof v === 'function' ? null : 'a function, which JSON cannot carry. `format` covers currency, percent, compact numbers, decimals and units';
    case 'annotations':
      return Array.isArray(v) &&
        v.every((a) => a && typeof a === 'object' && (a.x === undefined || scalar(a.x) || (Array.isArray(a.x) && a.x.length === 2 && a.x.every(scalar))) && (a.y === undefined || finite(a.y) || (Array.isArray(a.y) && a.y.length === 2 && a.y.every(finite))))
        ? null
        : 'a list such as [{ "y": 45, "label": "Goal" }, { "x": ["2025-03-01", "2025-03-08"] }]';
    case 'format':
      if (typeof v !== 'string' && (!v || typeof v !== 'object' || Array.isArray(v))) return '"percent", "compact", "integer", a currency code or an object';
      try {
        numberFormat(v as NumberFormat)(1);
        return null;
      } catch {
        return '"percent", "compact", "integer", a currency code such as "USD", or { currency, percent, compact, decimals, prefix, suffix }';
      }
    case 'shapes':
      return Array.isArray((v as { features?: unknown })?.features) ? null : 'a GeoJSON FeatureCollection of Polygon or MultiPolygon features';
    case 'layers':
      return Array.isArray(v) && v.length && v.every((l) => l && typeof l === 'object' && LAYER_KINDS.includes(l.chart)) ? null : `a list such as [{ "chart": "BarChart", "y": "rain" }, { "chart": "LineChart", "y": "temperature", "axis": "right" }]. A layer can be ${LAYER_KINDS.join(', ')}`;
    default:
      return null;
  }
}

/** Letters to change to turn one word into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Unknown names and values of the wrong kind. */
function checkTypes(chart: ChartName, props: Record<string, unknown>, types: Record<string, PropType>, report: Pick<SpecReport, 'errors' | 'warnings'>) {
  for (const [name, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (!Object.hasOwn(types, name)) {
      const near = Object.keys(types).filter((t) => distance(t.toLowerCase(), name.toLowerCase()) <= 2);
      report.warnings.push(`${chart} has no prop called "${name}", so it is ignored.${near.length ? ` Did you mean ${near.join(' or ')}?` : ''}`);
      continue;
    }
    const wanted = mismatch(types[name], v);
    if (wanted && name !== 'data') report.errors.push(`\`${name}\` must be ${wanted}. It is ${JSON.stringify(v)?.slice(0, 60)}.`);
  }
}

/** What only a layer takes. */
const LAYER_PROPS: Record<string, PropType> = { chart: 'string', axis: ['left', 'right'], color: 'number' };

/** Each layer, checked as the chart it is, with the rows and x it takes from the whole. */
function checkLayers({ layers, data, x }: Record<string, unknown>, report: SpecReport) {
  if (mismatch('layers', layers)) return;
  for (const [i, layer] of (layers as Record<string, unknown>[]).entries()) {
    const chart = layer.chart as ChartName;
    const found = { errors: [] as string[], warnings: [] as string[] };
    const types = { ...commonProps, ...chartProps[chart], ...LAYER_PROPS };
    checkTypes(chart, layer, types, found);
    const { label: _label, axis: _axis, color: _color, chart: _chart, ...own } = layer;
    checkRows(chart, { data, ...(x === undefined ? {} : { x }), ...own }, types, found);
    for (const kind of ['errors', 'warnings'] as const) report[kind].push(...found[kind].map((text) => `layers[${i}]: ${text}`));
  }
}

function checkProps(chart: ChartName, props: Record<string, unknown>, report: SpecReport): Record<string, PropType> {
  const types = { ...commonProps, ...chartProps[chart] };
  checkTypes(chart, props, types, report);
  if (!props.label) report.errors.push('`label` is required: it is the chart’s accessible name.');
  if (chart === 'ParallelCoordinates' && props.dimensions === undefined) report.errors.push('`dimensions` is required: the keys to draw, one axis each.');
  if (chart === 'Gauge' && props.value === undefined) report.errors.push('`value` is required.');
  if (chart === 'DivergingBar' && props.left === undefined) report.errors.push('`left` is required: the series that go to the left of the middle.');
  if (chart === 'MapChart' && props.shapes === undefined) report.errors.push('`shapes` is required: a GeoJSON FeatureCollection of the regions.');
  if (chart === 'LayerChart') {
    if (props.layers === undefined) report.errors.push('`layers` is required: the charts to draw on top of each other.');
    else checkLayers(props, report);
  }
  if (props.zoom && props.facet !== undefined) report.warnings.push('`zoom` does nothing together with `facet`.');
  return types;
}

/** Runs the chart's layout with no DOM and says what it would show, and what it would get wrong. */
export function checkSpec(spec: ChartSpec, { width = 640 }: { width?: number } = {}): SpecReport {
  const report: SpecReport = { ok: false, errors: [], warnings: [], summary: '', table: { columns: [], rows: [] }, height: 0 };
  try {
    const def = lookUp(spec);
    const given = propsOf(spec);
    const props = given as unknown as Record<string, unknown>;
    checkRows(spec.chart, props, checkProps(spec.chart, props, report), report);
    try {
      report.height = chartHeight(def, given, width);
      const scene = buildScene(def, given, {
        width,
        height: report.height,
        view: { yaw: 0.7, pitch: 0.45 },
        metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: 11, measure: (text) => textWidth(text, 11) },
      });
      report.summary = scene.summary;
      report.table = { columns: scene.table.columns, rows: scene.table.rows };
      report.warnings.push(...(scene.warnings ?? []));
      if (props.zoom && !scene.xAxis && !scene.empty && props.facet === undefined) report.warnings.push(props.horizontal ? '`zoom` does nothing on a horizontal chart.' : '`zoom` does nothing here: it needs dates or numbers along x, not names.');
      if (given.link !== undefined && !scene.xs && !scene.empty) report.warnings.push(`\`link\` does nothing on ${spec.chart}: it has no x to share.`);
      if ((scene.legend?.length ?? 0) > 8) report.warnings.push(`${scene.legend!.length} colours are needed and there are 8, so some repeat. Group the smallest into "Other", or use \`facet\` where the chart has it.`);
      const unfilled = Array.isArray(props.data) && !props.data.length;
      if ((scene.empty || !scene.marks.length) && (unfilled || !report.errors.length)) report.warnings.push('The chart would be empty. Check that `data` has rows and that the accessor props name keys that exist in them.');
    } catch (error) {
      // A wrong prop already explains why the layout failed.
      if (!report.errors.length) throw error;
    }
  } catch (error) {
    report.errors.push(error instanceof Error ? error.message : String(error));
  }
  report.ok = !report.errors.length && !report.warnings.length;
  return report;
}

/** Draws a spec to an SVG string, with no browser. */
export const renderSpec = (spec: ChartSpec, options?: SvgOptions): string => renderSvg(lookUp(spec), propsOf(spec), options);

/** Draws a spec into an element. */
export function mountSpec(container: HTMLElement, spec: ChartSpec): ChartHandle<ChartSpec> {
  const def = lookUp(spec);
  const handle = mountChart(container, def, propsOf(spec));
  return {
    ...handle,
    update(next) {
      if (next.chart !== spec.chart) throw new Error('A mounted chart cannot change type. Destroy it and mount the new one.');
      handle.update(propsOf(next));
    },
  } as ChartHandle<ChartSpec>;
}

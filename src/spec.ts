/**
 * Charts as data: `{ chart: 'BarChart', label, data }`. Agents and servers can write one, check it
 * without a browser, and hand it to the page to draw.
 */
import type { ChartDef, CommonProps, Scene } from './core/types';
import { mountChart, type ChartHandle } from './host/mount';
import { charts, type ChartName } from './registry';

export interface ChartSpec {
  chart: ChartName;
  /** The chart's accessible name. */
  label: string;
  [prop: string]: unknown;
}

export interface SpecReport {
  ok: boolean;
  errors: string[];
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

/** Runs the chart's layout with no DOM and says what it would show. */
export function checkSpec(spec: ChartSpec, { width = 640 }: { width?: number } = {}): SpecReport {
  const report: SpecReport = { ok: false, errors: [], warnings: [], summary: '', table: { columns: [], rows: [] }, height: 0 };
  try {
    const def = lookUp(spec);
    const { chart: _chart, ...props } = spec;
    if (!props.label) report.errors.push('`label` is required: it is the chart’s accessible name.');
    const given = props as unknown as CommonProps;
    report.height = given.height ?? (typeof def.defaultHeight === 'function' ? def.defaultHeight(width, given) : def.defaultHeight);
    const scene = def.build(given, {
      width,
      height: report.height,
      view: { yaw: 0.7, pitch: 0.45 },
      metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: 11, measure: (text) => text.length * 6 },
    });
    report.summary = scene.summary;
    report.table = { columns: scene.table.columns, rows: scene.table.rows };
    if (scene.empty || !scene.marks.length) report.warnings.push('The chart would be empty. Check that `data` has rows and that the accessor props name keys that exist in them.');
  } catch (error) {
    report.errors.push(error instanceof Error ? error.message : String(error));
  }
  report.ok = !report.errors.length && !report.warnings.length;
  return report;
}

/** Draws a spec into an element. */
export function mountSpec(container: HTMLElement, spec: ChartSpec): ChartHandle<ChartSpec> {
  const def = lookUp(spec);
  const props = ({ chart: _chart, ...rest }: ChartSpec) => rest as unknown as CommonProps;
  const handle = mountChart(container, def, props(spec));
  return {
    ...handle,
    update(next) {
      if (next.chart !== spec.chart) throw new Error('A mounted chart cannot change type. Destroy it and mount the new one.');
      handle.update(props(next));
    },
  } as ChartHandle<ChartSpec>;
}

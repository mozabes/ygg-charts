/** Every pair of several measures as its own small scatter. */
import { axisLine, emptyScene, gridLine, plotArea } from '../core/frame';
import { accessor, axisFormat, extent, formatNumber, linear, maxOf, niceDomain, num, ticks, type Accessor } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Label, type Panel, type Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { SYMBOLS } from './points';
import { describe, groups, seriesColor, seriesLegend } from './shared';

export interface ScatterMatrixProps<T = any> extends CommonProps {
  data: T[];
  /** Keys of the numeric columns to compare. Up to about six can be read. */
  dimensions: string[];
  series?: Accessor<T>;
  name?: Accessor<T>;
  formatValue?: (v: number) => string;
}

/** Pearson's r, or null when one of the two never changes. */
export function correlation(pairs: [number, number][]): number | null {
  const n = pairs.length;
  if (n < 3) return null;
  let [mx, my] = [0, 0];
  for (const [x, y] of pairs) {
    mx += x / n;
    my += y / n;
  }
  let [xy, xx, yy] = [0, 0, 0];
  for (const [x, y] of pairs) {
    xy += (x - mx) * (y - my);
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
  }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

const written = (r: number) => `${r < 0 ? '−' : ''}${Math.abs(r).toFixed(2)}`;

function buildMatrixOfScatters(props: ScatterMatrixProps, ctx: BuildContext): Scene {
  const dims = props.dimensions ?? [];
  const data = (props.data ?? []) as Record<string, unknown>[];
  if (!data.length || dims.length < 2) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const sets = groups(data, props.series === undefined ? null : accessor<any>(props.series, 'series'));
  const getName = accessor<any>(props.name, 'name');
  const domains = dims.map((key) => niceDomain(extent(data.map((d) => num(d[key]))) ?? [0, 1], 3));
  const marked = domains.map((d) => {
    const values = ticks(d, 2);
    return { values, write: props.formatValue ?? axisFormat(values) };
  });
  const left = maxOf(marked.flatMap(({ values, write }) => values.map((v) => ctx.metrics.measure(write(v))))) + 10;
  const plot = plotArea(ctx, { left, right: 2, top: 2, bottom: ctx.metrics.fontSize + 12 });
  const GAP = 6;
  const n = dims.length;
  const w = (plot.width - GAP * (n - 1)) / n;
  const h = (plot.height - GAP * (n - 1)) / n;
  const cell = (column: number, row: number) => [plot.left + column * (w + GAP), plot.top + row * (h + GAP)] as const;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const panels: Panel[] = [];
  const r = Math.max(1.5, Math.min(ctx.metrics.pointSize, 2 + 60 / Math.sqrt(data.length)) * (w < 120 ? 0.7 : 1));
  const readings = (d: Record<string, unknown>, keys: string[]) => keys.map((key) => ({ label: key, value: num(d[key]) === null ? '—' : format(num(d[key])!) }));
  let closest: { a: string; b: string; r: number } | null = null;
  dims.forEach((yKey, row) => {
    dims.forEach((xKey, column) => {
      const [x0, y0] = cell(column, row);
      if (column === row) {
        labels.push({ x: x0 + w / 2, y: y0 + h / 2, text: xKey, anchor: 'middle', baseline: 'middle', kind: 'label', maxWidth: w - 4 });
        return;
      }
      if (column > row) return;
      const x = linear(domains[column], [x0 + 3, x0 + w - 3]);
      const y = linear(domains[row], [y0 + h - 3, y0 + 3]);
      for (const v of marked[column].values) marks.push(gridLine([x(v), y0, x(v), y0 + h]));
      for (const v of marked[row].values) marks.push(gridLine([x0, y(v), x0 + w, y(v)]));
      marks.push(axisLine([x0, y0, x0, y0 + h, x0 + w, y0 + h]));
      const from = hits.length;
      const pairs: [number, number][] = [];
      for (const set of sets) {
        set.items.forEach((d, i) => {
          const [a, b] = [num(d[xKey]), num(d[yKey])];
          if (a === null || b === null) return;
          pairs.push([a, b]);
          const name = String(getName(d, i) ?? (set.name || 'Point'));
          marks.push({ type: 'point', x: x(a), y: y(b), r, fill: seriesColor(set.index), opacity: 0.7, symbol: SYMBOLS[set.index % 8], series: set.index, key: `${row}/${column}/${set.name}/${i}` });
          hits.push({ x: x(a), y: y(b), radius: r, title: name, rows: readings(d, [xKey, yKey]), datum: d });
        });
      }
      const how = correlation(pairs);
      if (how !== null && (!closest || Math.abs(how) > Math.abs(closest.r))) closest = { a: xKey, b: yKey, r: how };
      panels.push({ title: `${xKey} against ${yKey}${how === null ? '' : `, correlation ${written(how)}`}`, box: [x0, y0, w, h], from, to: hits.length });
      // The same pair the other way round would say nothing new, so its place holds how closely the two go together.
      const [mx, my] = cell(row, column);
      if (how !== null) labels.push({ x: mx + w / 2, y: my + h / 2, text: `r ${written(how)}`, anchor: 'middle', baseline: 'middle', kind: 'value', maxWidth: w - 4 });
    });
  });
  // Values along the outside only: every small plot in a row or column shares them.
  let [taken, above] = [-Infinity, -Infinity];
  marked.forEach(({ values, write }, i) => {
    const [x0, y0] = cell(i, i);
    const half = (v: number) => ctx.metrics.measure(write(v)) / 2;
    const x = linear(domains[i], [x0 + 3, x0 + w - 3]);
    if (i < n - 1) {
      for (const v of values) {
        // Moved inside the chart if it would run off the edge, as every label is.
        const from = Math.max(0, x(v) - half(v));
        if (from < taken + 6) continue;
        taken = from + half(v) * 2;
        labels.push({ x: x(v), y: plot.bottom + 6, text: write(v), anchor: 'middle', baseline: 'top' });
      }
    }
    const y = linear(domains[i], [y0 + h - 3, y0 + 3]);
    if (i > 0) {
      for (const v of [...values].reverse()) {
        if (y(v) < above + ctx.metrics.fontSize + 3) continue;
        above = y(v);
        labels.push({ x: plot.left - 6, y: y(v), text: write(v), anchor: 'end', baseline: 'middle' });
      }
    }
  });
  const best = closest as { a: string; b: string; r: number } | null;
  const rows = sets.flatMap((s) => s.items.map((d) => ({ name: s.name, d })));
  return {
    marks,
    labels,
    hits,
    panels,
    legend: seriesLegend(sets.map((s) => s.name), 'circle')?.map((l, i) => ({ ...l, symbol: SYMBOLS[i % 8] })),
    table: lazyTable(['Series', ...dims], rows.length, (i) => [rows[i].name || '—', ...readings(rows[i].d, dims).map((c) => c.value)]),
    summary: describe(props.label, data.length, 'row', ` across ${n} measures, each pair plotted${best ? `. ${best.a} and ${best.b} go together most closely, with a correlation of ${written(best.r)}` : ''}`),
  };
}

export const splomDef: ChartDef<ScatterMatrixProps> = { name: 'ScatterMatrix', build: buildMatrixOfScatters, defaultHeight: (w) => Math.min(w, 520) };

/** Density, box plot, violin and beeswarm. */
import { bandAxisX, emptyScene, numberAxisX, plotArea, valueFrame } from '../core/frame';
import { accessor, density, extent, formatNumber, linear, linspace, niceDomain, num, quantile, type Accessor, maxOf } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, groups, seriesColor, seriesLegend } from './shared';

export interface DistributionProps<T = any> extends CommonProps {
  data: T[];
  /** The number being measured. Default `"value"`. */
  value?: Accessor<T>;
  /** One box, violin, swarm or curve per group. Default `"group"`. */
  group?: Accessor<T>;
  domain?: [number, number];
  formatValue?: (v: number) => string;
}

interface Sample {
  name: string;
  index: number;
  values: number[];
  rows: { v: number; datum: unknown }[];
}

function samples(props: DistributionProps): Sample[] {
  const getValue = accessor(props.value, 'value');
  const getGroup = accessor(props.group, 'group');
  const data = props.data ?? [];
  const grouped = data.length && (props.group !== undefined || (data[0] as any)?.group !== undefined);
  return groups(data, grouped ? getGroup : null)
    .map((g) => {
      const rows = g.items
        .map((d, i) => ({ v: num(getValue(d, i)), datum: d as unknown }))
        .filter((r): r is { v: number; datum: unknown } => r.v !== null)
        .sort((a, b) => a.v - b.v);
      return { name: g.name || 'All', index: g.index, rows, values: rows.map((r) => r.v) };
    })
    .filter((s) => s.values.length);
}

function stats(s: Sample) {
  const q1 = quantile(s.values, 0.25);
  const median = quantile(s.values, 0.5);
  const q3 = quantile(s.values, 0.75);
  const reach = (q3 - q1) * 1.5;
  const low = s.values.find((v) => v >= q1 - reach)!;
  const high = [...s.values].reverse().find((v) => v <= q3 + reach)!;
  return { q1, median, q3, low, high, outliers: s.values.filter((v) => v < low || v > high) };
}

function statTable(list: Sample[], format: (v: number) => string) {
  return {
    columns: ['Group', 'Count', 'Min', 'Lower quartile', 'Median', 'Upper quartile', 'Max'],
    rows: list.map((s) => {
      const t = stats(s);
      return [s.name, s.values.length, format(s.values[0]), format(t.q1), format(t.median), format(t.q3), format(s.values[s.values.length - 1])];
    }),
  };
}

const statRows = (s: Sample, format: (v: number) => string) => {
  const t = stats(s);
  return [
    { label: 'Median', value: format(t.median), color: seriesColor(s.index) },
    { label: 'Middle half', value: `${format(t.q1)} to ${format(t.q3)}` },
    { label: 'Count', value: String(s.values.length) },
  ];
};

function buildBox(props: DistributionProps, ctx: BuildContext): Scene {
  const list = samples(props);
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const frame = valueFrame(ctx, { y: { data: extent(list.flatMap((s) => s.values))!, domain: props.domain, format } });
  const axis = bandAxisX(frame.plot, list.map((s) => s.name), ctx);
  const marks: Mark[] = [...frame.marks];
  const w = Math.min(48, axis.step * 0.6);
  const hits: Hit[] = list.map((s, i) => {
    const t = stats(s);
    const cx = axis.center(i);
    const color = seriesColor(s.index);
    const y = frame.y;
    marks.push({ type: 'line', points: [cx, y(t.high), cx, y(t.q3)], width: 1.25, stroke: 'ink' });
    marks.push({ type: 'line', points: [cx, y(t.q1), cx, y(t.low)], width: 1.25, stroke: 'ink' });
    for (const end of [t.high, t.low]) marks.push({ type: 'line', points: [cx - w / 4, y(end), cx + w / 4, y(end)], width: 1.25, stroke: 'ink' });
    marks.push({ type: 'rect', x: cx - w / 2, y: y(t.q3), w, h: Math.max(1, y(t.q1) - y(t.q3)), fill: color, stroke: 'ink', strokeWidth: 1, series: s.index, pattern: 'auto', key: s.name });
    marks.push({ type: 'line', points: [cx - w / 2, y(t.median), cx + w / 2, y(t.median)], width: 2.5, stroke: 'ink' });
    for (const o of t.outliers) marks.push({ type: 'point', x: cx, y: y(o), r: 2.5, symbol: 'ring', stroke: color, series: s.index });
    return { x: cx, y: y(t.median), box: [cx - w / 2, y(t.high), w, Math.max(4, y(t.low) - y(t.high))], title: s.name, rows: statRows(s, format), datum: s.rows.map((r) => r.datum) };
  });
  return { marks, labels: [...frame.labels, ...axis.labels], hits, table: statTable(list, format), summary: describe(props.label, list.length, 'group') };
}

function buildViolin(props: DistributionProps, ctx: BuildContext): Scene {
  const list = samples(props);
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const found = extent(list.flatMap((s) => s.values))!;
  const frame = valueFrame(ctx, { y: { data: found, domain: props.domain, format } });
  const axis = bandAxisX(frame.plot, list.map((s) => s.name), ctx);
  const marks: Mark[] = [...frame.marks];
  const at = linspace(frame.domain[0], frame.domain[1], 60);
  const curves = list.map((s) => density(s.values, at));
  const peak = Math.max(maxOf(curves.flat()), 1e-12);
  const hits: Hit[] = list.map((s, i) => {
    const cx = axis.center(i);
    const half = (axis.step * 0.42) / peak;
    const left = at.flatMap((v, k) => [cx - curves[i][k] * half, frame.y(v)]);
    const right = at.flatMap((v, k) => [cx + curves[i][k] * half, frame.y(v)]);
    marks.push({ type: 'band', top: left, bottom: right, fill: seriesColor(s.index), opacity: 0.8, series: s.index, pattern: 'auto', key: s.name });
    const t = stats(s);
    marks.push({ type: 'line', points: [cx, frame.y(t.q1), cx, frame.y(t.q3)], width: 5, stroke: 'ink' });
    marks.push({ type: 'point', x: cx, y: frame.y(t.median), r: 2.5, fill: 'surface' });
    return { x: cx, y: frame.y(t.median), box: [cx - axis.step * 0.42, frame.plot.top, axis.step * 0.84, frame.plot.height], title: s.name, rows: statRows(s, format), datum: s.rows.map((r) => r.datum) };
  });
  return { marks, labels: [...frame.labels, ...axis.labels], hits, table: statTable(list, format), summary: describe(props.label, list.length, 'group') };
}

function buildBeeswarm(props: DistributionProps, ctx: BuildContext): Scene {
  const list = samples(props);
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const frame = valueFrame(ctx, { y: { data: extent(list.flatMap((s) => s.values))!, domain: props.domain, format } });
  const axis = bandAxisX(frame.plot, list.map((s) => s.name), ctx);
  const marks: Mark[] = [...frame.marks];
  const total = list.reduce((n, s) => n + s.values.length, 0);
  const r = total > 300 ? 2 : ctx.metrics.pointSize;
  const hits: Hit[] = [];
  list.forEach((s, i) => {
    const cx = axis.center(i);
    const placed: [number, number][] = [];
    const limit = axis.step * 0.46;
    s.rows.forEach((row, k) => {
      const y = frame.y(row.v);
      const near = placed.filter(([, py]) => Math.abs(py - y) < r * 2);
      let dx = 0;
      // Step out from the centre until the dot touches nothing.
      for (let n = 0; Math.abs(dx) <= limit; n++) {
        dx = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * r * 0.9;
        if (near.every(([px, py]) => Math.hypot(px - dx, py - y) >= r * 1.9)) break;
      }
      dx = Math.max(-limit, Math.min(limit, dx));
      placed.push([dx, y]);
      marks.push({ type: 'point', x: cx + dx, y, r, fill: seriesColor(s.index), series: s.index, key: `${s.name}${k}` });
      hits.push({ x: cx + dx, y, radius: r, title: s.name, rows: [{ label: 'Value', value: format(row.v), color: seriesColor(s.index) }], datum: row.datum });
    });
  });
  return {
    marks,
    labels: [...frame.labels, ...axis.labels],
    hits,
    table: { columns: ['Group', 'Value'], rows: list.flatMap((s) => s.values.map((v) => [s.name, format(v)])) },
    summary: describe(props.label, total, 'value', ` in ${list.length} groups`),
  };
}

function buildDensity(props: DistributionProps, ctx: BuildContext): Scene {
  const list = samples(props);
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const found = extent(list.flatMap((s) => s.values))!;
  const pad = (found[1] - found[0]) * 0.1 || 1;
  const domain = props.domain ?? niceDomain([found[0] - pad, found[1] + pad]);
  const at = linspace(domain[0], domain[1], 120);
  const curves = list.map((s) => density(s.values, at));
  const plot = plotArea(ctx, { bottom: ctx.metrics.fontSize + 12 });
  const x = linear(domain, [plot.left, plot.right]);
  const y = linear([0, maxOf(curves.flat()) * 1.05 || 1], [plot.bottom, plot.top]);
  const marks: Mark[] = [];
  curves.forEach((curve, i) => {
    const top = at.flatMap((v, k) => [x(v), y(curve[k])]);
    const bottom = at.flatMap((v) => [x(v), plot.bottom]);
    marks.push({ type: 'band', top, bottom, fill: seriesColor(i), opacity: 0.22, series: i, key: list[i].name });
    marks.push({ type: 'line', points: top, width: ctx.metrics.lineWidth, stroke: seriesColor(i), series: i, key: list[i].name });
  });
  const axis = numberAxisX(plot, x, ctx, format);
  return {
    marks: [...marks, ...axis.marks],
    labels: axis.labels,
    hits: at.filter((_, k) => k % 3 === 0).map((v, k) => ({
      x: x(v),
      y: y(curves[0][k * 3]),
      title: format(v),
      rows: list.map((s, i) => ({ label: s.name, value: curves[i][k * 3].toPrecision(2), color: seriesColor(i) })),
    })),
    legend: seriesLegend(list.map((s) => s.name), 'line'),
    table: statTable(list, format),
    summary: describe(props.label, list.length, 'distribution'),
    crosshair: 'x',
  };
}

export const boxDef: ChartDef<DistributionProps> = { name: 'BoxPlot', build: buildBox, defaultHeight: 260 };
export const violinDef: ChartDef<DistributionProps> = { name: 'ViolinPlot', build: buildViolin, defaultHeight: 260 };
export const beeswarmDef: ChartDef<DistributionProps> = { name: 'Beeswarm', build: buildBeeswarm, defaultHeight: 280 };
export const densityDef: ChartDef<DistributionProps> = { name: 'DensityPlot', build: buildDensity, defaultHeight: 220 };

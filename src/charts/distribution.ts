/** Density, box plot, violin, beeswarm, ridgeline and cumulative share. */
import { axisLine, bandAxisX, emptyScene, numberAxisX, plotArea, titleLabels, titleRoom, valueFrame } from '../core/frame';
import { accessor, density, extent, formatNumber, linear, linspace, logScale, niceDomain, niceLogDomain, num, quantile, type Accessor, maxOf } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import { thinPolyline } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { describe, groups, percent, seriesColor, seriesLegend, trim, type AxisLabelProps } from './shared';

export interface DistributionProps<T = any> extends CommonProps, AxisLabelProps {
  data: T[];
  /** The number being measured. Default `"value"`. */
  value?: Accessor<T>;
  /** One box, violin, swarm or curve per group. Default `"group"`. */
  group?: Accessor<T>;
  domain?: [number, number];
  formatValue?: (v: number) => string;
}

export interface BoxPlotProps<T = any> extends DistributionProps<T> {
  /** `log` suits values that span several powers of ten, such as durations. It can't show zero or less. */
  yScale?: 'linear' | 'log';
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

function buildBox(props: BoxPlotProps, ctx: BuildContext): Scene {
  const all = samples(props);
  if (!all.length) return emptyScene(`${props.label}. No data.`);
  const log = props.yScale === 'log';
  const list = log ? all.map((s) => ({ ...s, values: s.values.filter((v) => v > 0), rows: s.rows.filter((r) => r.v > 0) })).filter((s) => s.values.length) : all;
  const lost = all.reduce((n, s) => n + s.values.length, 0) - list.reduce((n, s) => n + s.values.length, 0);
  const warnings = lost ? [`${lost} value${lost === 1 ? ' is' : 's are'} zero or less, which a log scale can't show, so ${lost === 1 ? 'it is' : 'they are'} left out.`] : [];
  if (!list.length) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const format = props.formatValue ?? formatNumber;
  const frame = valueFrame(ctx, { y: { data: extent(list.flatMap((s) => s.values))!, domain: props.domain, format: props.formatValue, log }, xLabel: props.xLabel, yLabel: props.yLabel });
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
    return { x: cx, y: y(t.median), box: [cx - w / 2, y(t.high), w, Math.max(4, y(t.low) - y(t.high))], title: s.name, amount: t.median, rows: statRows(s, format), datum: s.rows.map((r) => r.datum) };
  });
  return trim({ marks, labels: [...frame.labels, ...axis.labels], hits, table: statTable(list, format), summary: describe(props.label, list.length, 'group'), warnings }, frame.plot, props.domain !== undefined);
}

function buildViolin(props: DistributionProps, ctx: BuildContext): Scene {
  const list = samples(props);
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const found = extent(list.flatMap((s) => s.values))!;
  const frame = valueFrame(ctx, { y: { data: found, domain: props.domain, format: props.formatValue }, xLabel: props.xLabel, yLabel: props.yLabel });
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
    return { x: cx, y: frame.y(t.median), box: [cx - axis.step * 0.42, frame.plot.top, axis.step * 0.84, frame.plot.height], title: s.name, amount: t.median, rows: statRows(s, format), datum: s.rows.map((r) => r.datum) };
  });
  return trim({ marks, labels: [...frame.labels, ...axis.labels], hits, table: statTable(list, format), summary: describe(props.label, list.length, 'group') }, frame.plot, props.domain !== undefined);
}

function buildBeeswarm(props: DistributionProps, ctx: BuildContext): Scene {
  const list = samples(props);
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const frame = valueFrame(ctx, { y: { data: extent(list.flatMap((s) => s.values))!, domain: props.domain, format: props.formatValue }, xLabel: props.xLabel, yLabel: props.yLabel });
  const axis = bandAxisX(frame.plot, list.map((s) => s.name), ctx);
  const marks: Mark[] = [...frame.marks];
  const total = list.reduce((n, s) => n + s.values.length, 0);
  const r = total > 300 ? 2 : ctx.metrics.pointSize;
  const hits: Hit[] = [];
  let crowded = 0;
  list.forEach((s, i) => {
    const cx = axis.center(i);
    const limit = axis.step * 0.46;
    // Placed dots by cell, so a dot is only compared with the few that could touch it.
    const cell = r * 2;
    const grid = new Map<number, [number, number][]>();
    const key = (gx: number, gy: number) => gy * 4096 + gx;
    const free = (dx: number, y: number) => {
      const gx = Math.floor(dx / cell);
      const gy = Math.floor(y / cell);
      for (let a = gx - 1; a <= gx + 1; a++) {
        for (let b = gy - 1; b <= gy + 1; b++) {
          for (const [px, py] of grid.get(key(a, b)) ?? []) if (Math.hypot(px - dx, py - y) < r * 1.9) return false;
        }
      }
      return true;
    };
    // Where the swarm was last found full. Rows come in value order, so those just after it are full too.
    let full = Infinity;
    s.rows.forEach((row, k) => {
      const y = frame.y(row.v);
      let dx = 0;
      let found = false;
      // Step out from the centre until the dot touches nothing.
      for (let n = 0; Math.abs(y - full) >= r / 2; n++) {
        dx = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * r * 0.9;
        if (Math.abs(dx) > limit) {
          full = y;
          break;
        }
        if (free(dx, y)) {
          found = true;
          break;
        }
      }
      if (found) {
        const at = key(Math.floor(dx / cell), Math.floor(y / cell));
        const near = grid.get(at);
        if (near) near.push([dx, y]);
        else grid.set(at, [[dx, y]]);
      } else {
        // No room left at this height. Scatter it over the row, the same way every time, rather than pile up at the edge.
        crowded++;
        dx = (((k * 0.618034) % 1) * 2 - 1) * limit;
      }
      marks.push({ type: 'point', x: cx + dx, y, r, fill: seriesColor(s.index), series: s.index, key: `${s.name}${k}` });
      hits.push({ x: cx + dx, y, radius: r, title: s.name, amount: row.v, rows: [{ label: 'Value', value: format(row.v), color: seriesColor(s.index) }], datum: row.datum });
    });
  });
  const scene: Scene = {
    marks,
    labels: [...frame.labels, ...axis.labels],
    hits,
    table: { columns: ['Group', 'Value'], rows: list.flatMap((s) => s.values.map((v) => [s.name, format(v)])) },
    summary: describe(props.label, total, 'value', ` in ${list.length} groups`),
    warnings: crowded ? [`${crowded} of ${total} dots have no room of their own and overlap others. A ViolinPlot or BoxPlot suits this many values.`] : undefined,
  };
  return trim(scene, frame.plot, props.domain !== undefined, false);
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
  const titles = { xLabel: props.xLabel, yLabel: props.yLabel };
  const room = titleRoom(ctx, titles);
  const plot = plotArea(ctx, { top: 8 + room.top, bottom: ctx.metrics.fontSize + 12 + room.bottom });
  const x = linear(domain, [plot.left, plot.right]);
  const y = linear([0, maxOf(curves.flat()) * 1.05 || 1], [plot.bottom, plot.top]);
  const marks: Mark[] = [];
  curves.forEach((curve, i) => {
    const top = at.flatMap((v, k) => [x(v), y(curve[k])]);
    const bottom = at.flatMap((v) => [x(v), plot.bottom]);
    marks.push({ type: 'band', top, bottom, fill: seriesColor(i), opacity: 0.22, series: i, key: list[i].name });
    marks.push({ type: 'line', points: top, width: ctx.metrics.lineWidth, stroke: seriesColor(i), series: i, key: list[i].name });
  });
  const axis = numberAxisX(plot, x, ctx, props.formatValue);
  return {
    marks: [...marks, ...axis.marks],
    labels: [...axis.labels, ...titleLabels(ctx, plot, titles)],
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

function buildRidgeline(props: DistributionProps, ctx: BuildContext): Scene {
  const list = samples(props);
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const found = extent(list.flatMap((s) => s.values))!;
  const pad = (found[1] - found[0]) * 0.1 || 1;
  const domain = props.domain ?? niceDomain([found[0] - pad, found[1] + pad]);
  const at = linspace(domain[0], domain[1], 120);
  const curves = list.map((s) => density(s.values, at));
  const peak = Math.max(maxOf(curves.map(maxOf)), 1e-12);
  const titles = { xLabel: props.xLabel, yLabel: props.yLabel };
  const room = titleRoom(ctx, titles);
  const left = Math.min(ctx.width * 0.3, maxOf(list.map((s) => ctx.metrics.measure(s.name))) + 14);
  const plot = plotArea(ctx, { left, top: 8 + room.top, bottom: ctx.metrics.fontSize + 12 + room.bottom });
  const x = linear(domain, [plot.left, plot.right]);
  // Each curve may rise into the rows above it. The first has nothing above, so it gets the room.
  const overlap = 1.7;
  const step = plot.height / (list.length - 1 + overlap);
  // The rows are named, so a colour each would say nothing.
  const marks: Mark[] = [];
  const labels: Label[] = titleLabels(ctx, plot, titles);
  const hits: Hit[] = list.map((s, i) => {
    const base = plot.top + step * (overlap + i);
    const top = at.flatMap((v, k) => [x(v), base - (curves[i][k] / peak) * step * overlap]);
    marks.push({ type: 'band', top, bottom: at.flatMap((v) => [x(v), base]), fill: seriesColor(0), opacity: 0.82, series: 0, key: s.name });
    marks.push({ type: 'line', points: top, width: 1.5, stroke: 'surface' });
    marks.push(axisLine([plot.left, base, plot.right, base]));
    labels.push({ x: plot.left - 8, y: base, text: s.name, anchor: 'end', baseline: 'bottom', kind: 'label', maxWidth: left - 8 });
    return { x: x(stats(s).median), y: base - step / 2, box: [plot.left, base - step, plot.width, step], title: s.name, amount: stats(s).median, rows: statRows({ ...s, index: 0 }, format), datum: s.rows.map((r) => r.datum) };
  });
  const axis = numberAxisX(plot, x, ctx, props.formatValue);
  return { marks: [...marks, ...axis.marks], labels: [...labels, ...axis.labels], hits, table: statTable(list, format), summary: describe(props.label, list.length, 'distribution', ' on one scale') };
}

export interface CumulativeProps<T = any> extends DistributionProps<T> {
  /** `log` suits values that span several powers of ten, such as response times. */
  xScale?: 'linear' | 'log';
}

/** How many of the sorted values are at or below v. */
function below(sorted: number[], v: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function buildCumulative(props: CumulativeProps, ctx: BuildContext): Scene {
  const log = props.xScale === 'log';
  const all = samples(props);
  const list = log ? all.map((s) => ({ ...s, values: s.values.filter((v) => v > 0) })).filter((s) => s.values.length) : all;
  const lost = all.reduce((n, s) => n + s.values.length, 0) - list.reduce((n, s) => n + s.values.length, 0);
  const warnings = lost ? [`${lost} value${lost === 1 ? ' is' : 's are'} zero or less, which a log scale can't show, so ${lost === 1 ? 'it is' : 'they are'} left out.`] : [];
  if (!list.length) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const format = props.formatValue ?? formatNumber;
  const found = extent(list.flatMap((s) => [s.values[0], s.values[s.values.length - 1]]))!;
  const domain = props.domain && (!log || props.domain[0] > 0) ? props.domain : (log ? niceLogDomain : niceDomain)(found);
  const frame = valueFrame(ctx, { y: { data: [0, 1], domain: [0, 1], format: percent }, xLabel: props.xLabel, yLabel: props.yLabel });
  const { plot } = frame;
  const x = (log ? logScale : linear)(domain, [plot.left, plot.right]);
  const marks: Mark[] = [...frame.marks];
  for (const s of list) {
    const n = s.values.length;
    const line = [x(domain[0]), frame.y(below(s.values, domain[0]) / n)];
    for (let i = 0; i < n; i++) {
      const v = s.values[i];
      if (v <= domain[0] || v > domain[1] || v === s.values[i + 1]) continue;
      // Straight along to the next value, then up by the rows that have it.
      line.push(x(v), line[line.length - 1], x(v), frame.y((i + 1) / n));
    }
    line.push(x(domain[1]), line[line.length - 1]);
    marks.push({ type: 'line', points: thinPolyline(line), width: ctx.metrics.lineWidth, stroke: seriesColor(s.index), series: s.index, dash: s.index % 2 ? [7, 3] : undefined, key: s.name });
  }
  const axis = numberAxisX(plot, x, ctx, props.formatValue, log);
  const stops = linspace(plot.left, plot.right, 61).map((px) => x.invert(px));
  const levels = [0.1, 0.25, 0.5, 0.75, 0.9, 0.99];
  return {
    marks: [...marks, ...axis.marks],
    labels: [...frame.labels, ...axis.labels],
    hits: stops.map((v) => ({ x: x(v), y: frame.y(below(list[0].values, v) / list[0].values.length), title: `${format(Number(v.toPrecision(3)))} or less`, rows: list.map((s) => ({ label: s.name, value: percent(below(s.values, v) / s.values.length), color: seriesColor(s.index) })) })),
    legend: seriesLegend(list.map((s) => s.name), 'line'),
    table: { columns: ['Group', 'Count', ...levels.map((q) => `${percent(q)} are at most`)], rows: list.map((s) => [s.name, s.values.length, ...levels.map((q) => format(quantile(s.values, q)))]) },
    summary: describe(props.label, list.length, 'group', `. Half are at most ${list.slice(0, 4).map((s) => `${format(quantile(s.values, 0.5))}${list.length > 1 ? ` in ${s.name}` : ''}`).join(', ')}`),
    crosshair: 'x',
    warnings,
  };
}

export const boxDef: ChartDef<BoxPlotProps> = { name: 'BoxPlot', build: buildBox, defaultHeight: 260 };
export const violinDef: ChartDef<DistributionProps> = { name: 'ViolinPlot', build: buildViolin, defaultHeight: 260 };
export const beeswarmDef: ChartDef<DistributionProps> = { name: 'Beeswarm', build: buildBeeswarm, defaultHeight: 280 };
export const densityDef: ChartDef<DistributionProps> = { name: 'DensityPlot', build: buildDensity, defaultHeight: 220 };
export const ridgelineDef: ChartDef<DistributionProps> = {
  name: 'RidgelinePlot',
  build: buildRidgeline,
  defaultHeight: (_w, p) => Math.max(200, new Set((p.data ?? []).map(accessor<any>(p.group as string, 'group'))).size * 42 + 60),
};
export const cumulativeDef: ChartDef<CumulativeProps> = { name: 'CumulativePlot', build: buildCumulative, defaultHeight: 260 };

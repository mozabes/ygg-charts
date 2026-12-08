/** Bar, lollipop, waterfall, histogram and sparkline. */
import { axisLine, emptyScene, gridLine, numberAxisX, plotArea, valueDomain, valueFrame, type Plot } from '../core/frame';
import { accessor, bins, extent, formatNumber, linear, num, sum, ticks, unique, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, groups, seriesColor, seriesLegend, xValues } from './shared';

export interface BarChartProps<T = any> extends CommonProps {
  data: T[];
  /** Category (or date) of each bar. Default `"x"`. */
  x?: Accessor<T>;
  /** Default `"y"`. */
  y?: Accessor<T>;
  series?: Accessor<T>;
  /** How several series share a category. */
  mode?: 'grouped' | 'stacked';
  horizontal?: boolean;
  /** Write each bar's value beside it. */
  values?: boolean;
  target?: number;
  yDomain?: [number, number];
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

/** The category axis and value axis for either orientation. */
function categoryFrame(ctx: BuildContext, names: string[], data: [number, number], opts: { horizontal?: boolean; domain?: [number, number]; format: (v: number) => string; valueRoom?: number }) {
  if (!opts.horizontal) {
    const frame = valueFrame(ctx, { y: { data, zero: true, domain: opts.domain, format: opts.format }, top: opts.valueRoom });
    const step = frame.plot.width / names.length;
    const widest = Math.max(...names.map((n) => ctx.metrics.measure(n))) + 8;
    const every = Math.max(1, Math.ceil(widest / step));
    const labels: Label[] = [
      ...frame.labels,
      ...names.flatMap((text, i) =>
        i % every ? [] : [{ x: frame.plot.left + step * (i + 0.5), y: frame.plot.bottom + 7, text, anchor: 'middle' as const, baseline: 'top' as const }],
      ),
    ];
    return { plot: frame.plot, scale: frame.y, step, start: (i: number) => frame.plot.left + step * i, marks: frame.marks, labels, domain: frame.domain };
  }
  const domain = valueDomain({ data, zero: true, domain: opts.domain });
  const left = Math.min(ctx.width * 0.4, Math.max(...names.map((n) => ctx.metrics.measure(n))) + 10);
  const plot: Plot = plotArea(ctx, { left, bottom: ctx.metrics.fontSize + 12, right: opts.valueRoom ?? 14 });
  const scale = linear(domain, [plot.left, plot.right]);
  const step = plot.height / names.length;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  for (const v of ticks(domain, Math.max(2, Math.floor(plot.width / 70)))) {
    marks.push(gridLine([scale(v), plot.top, scale(v), plot.bottom]));
    labels.push({ x: scale(v), y: plot.bottom + 7, text: opts.format(v), anchor: 'middle', baseline: 'top' });
  }
  const zero = scale(Math.max(domain[0], Math.min(domain[1], 0)));
  marks.push(axisLine([zero, plot.top, zero, plot.bottom]));
  names.forEach((text, i) => labels.push({ x: plot.left - 6, y: plot.top + step * (i + 0.5), text, anchor: 'end', baseline: 'middle', maxWidth: left - 6 }));
  return { plot, scale, step, start: (i: number) => plot.top + step * i, marks, labels, domain };
}

function buildBar(props: BarChartProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const data = props.data ?? [];
  const x = xValues(data.map(getX), props.formatX);
  const categories = unique(data.map((d, i) => String(getX(d, i))));
  if (x.kind === 'date' || x.kind === 'number') categories.sort((a, b) => (x.kind === 'number' ? Number(a) - Number(b) : a.localeCompare(b)));
  const sets = groups(data, props.series ? accessor(props.series, 'series') : null);
  const cell = sets.map((s) => {
    const map = new Map<string, { v: number; datum: unknown }>();
    s.items.forEach((d, i) => {
      const v = num(getY(d, i));
      if (v !== null) map.set(String(getX(d, i)), { v, datum: d });
    });
    return map;
  });
  if (!categories.length || !cell.some((m) => m.size)) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const names = categories.map((c) => (x.kind === 'date' ? x.format(x.at(c)!) : x.kind === 'number' ? x.format(Number(c)) : x.format(x.at(c)!)));
  const stacked = props.mode === 'stacked' && sets.length > 1;

  const totals = categories.flatMap((c) => {
    const vs = cell.map((m) => m.get(c)?.v ?? 0);
    return stacked ? [sum(vs.filter((v) => v > 0)), sum(vs.filter((v) => v < 0))] : vs;
  });
  const data2 = extent([...totals, props.target ?? null])!;
  const valueRoom = props.values ? (props.horizontal ? Math.max(...totals.map((v) => ctx.metrics.measure(format(v)))) + 12 : ctx.metrics.fontSize + 8) : undefined;
  const frame = categoryFrame(ctx, names, data2, { horizontal: props.horizontal, domain: props.yDomain, format, valueRoom });
  const marks: Mark[] = [...frame.marks];
  const labels: Label[] = [...frame.labels];
  const hits: Hit[] = [];
  const gap = Math.min(frame.step * 0.25, 14);
  const band = Math.max(1, frame.step - gap);
  const each = stacked ? band : band / sets.length;
  const zero = frame.scale(Math.max(frame.domain[0], Math.min(frame.domain[1], 0)));

  categories.forEach((category, i) => {
    let up = 0;
    let down = 0;
    sets.forEach((set, s) => {
      const entry = cell[s].get(category);
      if (!entry) return;
      const from = stacked ? (entry.v >= 0 ? up : down) : 0;
      const to = from + entry.v;
      if (stacked) {
        if (entry.v >= 0) up = to;
        else down = to;
      }
      const a = stacked ? frame.scale(from) : zero;
      const b = frame.scale(to);
      const offset = frame.start(i) + gap / 2 + (stacked ? 0 : each * s);
      const thickness = Math.max(1, each - (stacked || sets.length === 1 ? 0 : 1));
      const lo = Math.min(a, b);
      const length = Math.max(0, Math.abs(b - a) - (stacked && from ? 1 : 0));
      const rect: [number, number, number, number] = props.horizontal ? [lo, offset, length, thickness] : [offset, lo, thickness, length];
      marks.push({ type: 'rect', x: rect[0], y: rect[1], w: rect[2], h: rect[3], radius: stacked ? 0 : ctx.metrics.radius, fill: seriesColor(s), series: s, pattern: 'auto', from: props.horizontal ? 'left' : 'bottom', key: `${set.name}|${category}`, value: frame.domain[1] ? Math.max(0, entry.v / frame.domain[1]) : 0 });
      hits.push({
        x: props.horizontal ? b : offset + thickness / 2,
        y: props.horizontal ? offset + thickness / 2 : b,
        box: rect,
        title: names[i],
        rows: [{ label: set.name || 'Value', value: format(entry.v), color: seriesColor(s) }],
        datum: entry.datum,
      });
      if (props.values && !stacked) {
        const text = format(entry.v);
        if (props.horizontal) labels.push({ x: b + (entry.v >= 0 ? 4 : -4), y: offset + thickness / 2, text, anchor: entry.v >= 0 ? 'start' : 'end', baseline: 'middle', kind: 'value' });
        else if (ctx.metrics.measure(text) <= each + gap) labels.push({ x: offset + thickness / 2, y: b + (entry.v >= 0 ? -3 : 3), text, anchor: 'middle', baseline: entry.v >= 0 ? 'bottom' : 'top', kind: 'value' });
      }
    });
    if (props.values && stacked) {
      const total = up + down;
      const end = frame.scale(up);
      if (props.horizontal) labels.push({ x: end + 4, y: frame.start(i) + frame.step / 2, text: format(total), anchor: 'start', baseline: 'middle', kind: 'value' });
      else labels.push({ x: frame.start(i) + frame.step / 2, y: end - 3, text: format(total), anchor: 'middle', baseline: 'bottom', kind: 'value' });
    }
  });

  if (props.target !== undefined) {
    const t = frame.scale(props.target);
    const { plot } = frame;
    marks.push({ type: 'line', points: props.horizontal ? [t, plot.top, t, plot.bottom] : [plot.left, t, plot.right, t], width: 1.5, stroke: 'ink', dash: [6, 4], chrome: true });
  }

  return {
    marks,
    labels,
    hits,
    legend: seriesLegend(sets.map((s) => s.name)),
    table: {
      columns: [typeof props.x === 'string' ? props.x : 'x', ...sets.map((s) => s.name || 'Value')],
      rows: categories.map((c, i) => [names[i], ...cell.map((m) => (m.has(c) ? format(m.get(c)!.v) : '—'))]),
    },
    summary: describe(props.label, categories.length, 'bar group', sets.length > 1 ? ` of ${sets.length} series` : ''),
    stepY: sets.length,
    stepX: 1,
  };
}

/* ---- lollipop ---- */

export interface LollipopProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  horizontal?: boolean;
  yDomain?: [number, number];
  formatValue?: (v: number) => string;
}

function buildLollipop(props: LollipopProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const rows = (props.data ?? []).map((d, i) => ({ name: String(getX(d, i)), v: num(getY(d, i)), datum: d })).filter((r) => r.v !== null) as { name: string; v: number; datum: unknown }[];
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const frame = categoryFrame(ctx, rows.map((r) => r.name), extent(rows.map((r) => r.v))!, { horizontal: props.horizontal, domain: props.yDomain, format });
  const marks: Mark[] = [...frame.marks];
  const zero = frame.scale(Math.max(frame.domain[0], Math.min(frame.domain[1], 0)));
  const hits: Hit[] = rows.map((r, i) => {
    const along = frame.start(i) + frame.step / 2;
    const end = frame.scale(r.v);
    const [px, py] = props.horizontal ? [end, along] : [along, end];
    marks.push({ type: 'line', points: props.horizontal ? [zero, along, end, along] : [along, zero, along, end], width: 2, stroke: seriesColor(0), key: r.name });
    marks.push({ type: 'point', x: px, y: py, r: ctx.metrics.pointSize * 1.5, fill: seriesColor(0), key: r.name });
    return { x: px, y: py, radius: ctx.metrics.pointSize * 1.5, title: r.name, rows: [{ label: 'Value', value: format(r.v) }], datum: r.datum };
  });
  return {
    marks,
    labels: frame.labels,
    hits,
    table: { columns: ['Name', 'Value'], rows: rows.map((r) => [r.name, format(r.v)]) },
    summary: describe(props.label, rows.length, 'value'),
  };
}

/* ---- waterfall ---- */

export interface WaterfallProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  /** The change at each step. Default `"y"`. */
  y?: Accessor<T>;
  /** True for a step that shows the running total instead of a change. */
  total?: Accessor<T>;
  formatValue?: (v: number) => string;
}

function buildWaterfall(props: WaterfallProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const isTotal = accessor(props.total, 'total');
  let running = 0;
  const rows = (props.data ?? []).map((d, i) => {
    const total = Boolean(isTotal(d, i));
    const change = num(getY(d, i)) ?? 0;
    const from = total ? 0 : running;
    const to = total ? running : running + change;
    running = to;
    return { name: String(getX(d, i)), from, to, change: total ? to : change, total, datum: d };
  });
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const signed = (v: number) => (v > 0 ? `+${format(v)}` : format(v));
  const frame = categoryFrame(ctx, rows.map((r) => r.name), extent(rows.flatMap((r) => [r.from, r.to]))!, { format, valueRoom: ctx.metrics.fontSize + 8 });
  const marks: Mark[] = [...frame.marks];
  const labels: Label[] = [...frame.labels];
  const band = frame.step * 0.7;
  const hits: Hit[] = rows.map((r, i) => {
    const left = frame.start(i) + (frame.step - band) / 2;
    const top = Math.min(frame.scale(r.from), frame.scale(r.to));
    const h = Math.max(1, Math.abs(frame.scale(r.to) - frame.scale(r.from)));
    const color = r.total ? 'muted' : r.change >= 0 ? 'positive' : 'negative';
    marks.push({ type: 'rect', x: left, y: top, w: band, h, radius: 1, fill: color, pattern: !r.total && r.change < 0 ? 'auto' : 'none', series: 1, key: r.name });
    if (i < rows.length - 1) {
      const y = frame.scale(r.to);
      marks.push({ type: 'line', points: [left + band, y, left + frame.step, y], width: 1, stroke: 'muted', dash: [3, 3], chrome: true });
    }
    const text = r.total ? format(r.to) : signed(r.change);
    if (ctx.metrics.measure(text) <= frame.step) labels.push({ x: left + band / 2, y: top - 3, text, anchor: 'middle', baseline: 'bottom', kind: 'value' });
    return { x: left + band / 2, y: top, box: [left, top, band, h], title: r.name, rows: [{ label: r.total ? 'Total' : 'Change', value: text, color }, ...(r.total ? [] : [{ label: 'Running', value: format(r.to) }])], datum: r.datum };
  });
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Step', 'Change', 'Running total'], rows: rows.map((r) => [r.name, r.total ? '—' : signed(r.change), format(r.to)]) },
    summary: describe(props.label, rows.length, 'step', `, ending at ${format(running)}`),
  };
}

/* ---- histogram ---- */

export interface HistogramProps<T = any> extends CommonProps {
  /** Numbers, or records read with `value`. */
  data: T[];
  value?: Accessor<T>;
  /** Roughly how many bins. */
  bins?: number;
  domain?: [number, number];
  formatValue?: (v: number) => string;
}

export function numbers<T>(data: T[], value: Accessor<T> | undefined): number[] {
  const get = value !== undefined ? accessor<T>(value, 'value') : (d: T) => (typeof d === 'object' && d !== null ? (d as any).value : d);
  return data.map((d, i) => num(get(d, i))).filter((v): v is number => v !== null);
}

function buildHistogram(props: HistogramProps, ctx: BuildContext): Scene {
  const values = numbers(props.data ?? [], props.value);
  const found = bins(values, props.bins, props.domain);
  if (!found.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const frame = valueFrame(ctx, { y: { data: [0, Math.max(...found.map((b) => b.count))], zero: true } });
  const x = linear([found[0].x0, found[found.length - 1].x1], [frame.plot.left, frame.plot.right]);
  const axis = numberAxisX(frame.plot, x, ctx, format);
  const marks: Mark[] = [...frame.marks];
  const hits: Hit[] = found.map((b) => {
    const left = x(b.x0) + 0.5;
    const w = Math.max(1, x(b.x1) - x(b.x0) - 1);
    const top = frame.y(b.count);
    marks.push({ type: 'rect', x: left, y: top, w, h: frame.plot.bottom - top, fill: seriesColor(0), pattern: 'auto', from: 'bottom', key: String(b.x0) });
    return { x: left + w / 2, y: top, box: [left, top, w, Math.max(4, frame.plot.bottom - top)], title: `${format(b.x0)} to ${format(b.x1)}`, rows: [{ label: 'Count', value: String(b.count) }], datum: b };
  });
  return {
    marks: [...marks, ...axis.marks],
    labels: [...frame.labels, ...axis.labels],
    hits,
    table: { columns: ['From', 'To', 'Count'], rows: found.map((b) => [format(b.x0), format(b.x1), b.count]) },
    summary: describe(props.label, values.length, 'value', ` in ${found.length} bins`),
  };
}

/* ---- sparkline ---- */

export interface SparklineProps<T = any> extends CommonProps {
  /** Numbers (null for a gap), or records read with `value`. */
  data: T[];
  value?: Accessor<T>;
  variant?: 'line' | 'area' | 'bar';
  domain?: [number, number];
  formatValue?: (v: number) => string;
}

function buildSparkline(props: SparklineProps, ctx: BuildContext): Scene {
  const get = props.value !== undefined ? accessor(props.value, 'value') : (d: any) => (typeof d === 'object' && d !== null ? d.value : d);
  const values = (props.data ?? []).map((d, i) => num(get(d, i)));
  const found = extent(values);
  if (!found) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const bar = props.variant === 'bar';
  const domain = props.domain ?? (bar ? [Math.min(0, found[0]), Math.max(0, found[1])] : found);
  const pad = bar ? 1 : 3;
  const x = linear([0, Math.max(1, values.length - 1)], [pad, ctx.width - pad]);
  const y = linear(domain as [number, number], [ctx.height - pad, pad]);
  const marks: Mark[] = [];
  const step = ctx.width / values.length;
  if (bar) {
    values.forEach((v, i) => {
      if (v === null) return;
      const zero = y(Math.max(domain[0], 0));
      marks.push({ type: 'rect', x: i * step + 0.5, y: Math.min(zero, y(v)), w: Math.max(1, step - 1), h: Math.max(1, Math.abs(zero - y(v))), fill: seriesColor(0), from: 'bottom' });
    });
  } else {
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 4) {
        if (props.variant === 'area') {
          const bottom = run.map((v, i) => (i % 2 ? ctx.height - pad : v));
          marks.push({ type: 'band', top: run, bottom, fill: seriesColor(0), opacity: 0.25 });
        }
        marks.push({ type: 'line', points: run, width: Math.min(ctx.metrics.lineWidth, 1.75), stroke: seriesColor(0) });
      }
      run = [];
    };
    values.forEach((v, i) => (v === null ? flush() : run.push(x(i), y(v))));
    flush();
    const last = values.reduce<number>((at, v, i) => (v === null ? at : i), -1);
    marks.push({ type: 'point', x: x(last), y: y(values[last]!), r: 2.5, fill: seriesColor(0) });
  }
  return {
    marks,
    labels: [],
    hits: values.flatMap((v, i) =>
      v === null ? [] : [{ x: bar ? i * step + step / 2 : x(i), y: y(v), radius: 2.5, title: `${i + 1} of ${values.length}`, rows: [{ label: 'Value', value: format(v) }], datum: props.data[i] }],
    ),
    table: { columns: ['#', 'Value'], rows: values.map((v, i) => [i + 1, v === null ? '—' : format(v)]) },
    summary: describe(props.label, values.length, 'point', `, between ${format(found[0])} and ${format(found[1])}`),
    crosshair: 'x',
  };
}

export const barDef: ChartDef<BarChartProps> = {
  name: 'BarChart',
  build: buildBar,
  defaultHeight: (_width, p) => (p.horizontal ? Math.max(160, new Set((p.data ?? []).map((d: any, i: number) => String(accessor<any>(p.x, 'x')(d, i)))).size * 28 + 30) : 240),
};
export const lollipopDef: ChartDef<LollipopProps> = { name: 'LollipopChart', build: buildLollipop, defaultHeight: (_w, p) => (p.horizontal ? Math.max(160, (p.data?.length ?? 0) * 26 + 30) : 240) };
export const waterfallDef: ChartDef<WaterfallProps> = { name: 'Waterfall', build: buildWaterfall, defaultHeight: 240 };
export const histogramDef: ChartDef<HistogramProps> = { name: 'Histogram', build: buildHistogram, defaultHeight: 220 };
export const sparklineDef: ChartDef<SparklineProps> = { name: 'Sparkline', build: buildSparkline, defaultHeight: 36 };

/** Bar, lollipop, waterfall, histogram and sparkline. */
import { axisLine, emptyScene, gridLine, numberAxisX, plotArea, spacedNames, ticksX, titleLabels, titleRoom, valueDomain, valueFrame, type AxisTitles, type Plot } from '../core/frame';
import { accessor, bins, extent, formatNumber, linear, num, sum, unique, type Accessor, maxOf } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, LegendItem, Readout, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { annotate, annotatedValues, type AnnotationProps } from './annotate';
import { faceted } from './facet';
import { describe, groups, mergedWarning, percent, seriesColor, seriesLegend, slotSize, trim, xScale, xValues, type AxisLabelProps, type FacetProps, type XValues } from './shared';

export interface BarChartProps<T = any> extends CommonProps, AxisLabelProps, AnnotationProps, FacetProps<T> {
  data: T[];
  /** Category (or date) of each bar. Default `"x"`. */
  x?: Accessor<T>;
  /** Default `"y"`. Rows with the same x and series are added together. */
  y?: Accessor<T>;
  series?: Accessor<T>;
  /** How several series share a category. `percent` stacks each category to 100%. */
  mode?: 'grouped' | 'stacked' | 'percent';
  /** Keys of columns drawn as lines over the bars, on the same axis, such as a target or forecast. */
  lines?: string[];
  /** Low end of each bar's error bar. Not for stacks. */
  low?: Accessor<T>;
  /** High end of each bar's error bar. Not for stacks. */
  high?: Accessor<T>;
  horizontal?: boolean;
  /** Write each bar's value beside it. */
  values?: boolean;
  target?: number;
  yDomain?: [number, number];
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

/** The category axis and value axis for either orientation. `names` and `values` title the two axes. */
function categoryFrame(
  ctx: BuildContext,
  names: string[],
  data: [number, number],
  opts: { horizontal?: boolean; domain?: [number, number]; format?: (v: number) => string; valueRoom?: number; at?: { x: XValues; slots: number[] } } & AxisTitles,
) {
  if (!opts.horizontal) {
    // As one layer of several, bars stand at their x on the shared axis.
    if (ctx.frame && opts.at) {
      const { slots } = opts.at;
      const { plot, y, domain, marks, labels } = valueFrame(ctx, { y: { data } });
      const axis = xScale(opts.at.x, slots, plot, ctx);
      const size = slotSize(opts.at.x, slots);
      const step = opts.at.x.kind === 'category' ? plot.width / Math.max(1, opts.at.x.names.length) : axis.scale(size) - axis.scale(0);
      return { plot, scale: y, step, start: (i: number) => axis.scale(slots[i]) - step / 2, marks, labels, domain };
    }
    const frame = valueFrame(ctx, { y: { data, zero: true, domain: opts.domain, format: opts.format }, top: opts.valueRoom, xLabel: opts.xLabel, yLabel: opts.yLabel });
    const step = frame.plot.width / names.length;
    const { every, maxWidth } = spacedNames(names, step, ctx);
    const labels: Label[] = [
      ...frame.labels,
      ...names.flatMap((text, i) =>
        i % every ? [] : [{ x: frame.plot.left + step * (i + 0.5), y: frame.plot.bottom + 7, text, anchor: 'middle' as const, baseline: 'top' as const, maxWidth }],
      ),
    ];
    return { plot: frame.plot, scale: frame.y, step, start: (i: number) => frame.plot.left + step * i, marks: frame.marks, labels, domain: frame.domain };
  }
  // On their side, the category title goes above the names and the value title under the ticks.
  const titles = { xLabel: opts.yLabel, yLabel: opts.xLabel };
  const room = titleRoom(ctx, titles);
  const domain = valueDomain({ data, zero: true, domain: opts.domain ?? ctx.share?.y });
  const left = Math.min(ctx.width * 0.4, maxOf(names.map((n) => ctx.metrics.measure(n))) + 10);
  const plot: Plot = plotArea(ctx, { left, top: 8 + room.top, bottom: ctx.metrics.fontSize + 12 + room.bottom, right: opts.valueRoom ?? 14 });
  const scale = linear(domain, [plot.left, plot.right]);
  const step = plot.height / names.length;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const { values, write } = ticksX(scale, ctx, opts.format);
  for (const v of values) {
    marks.push(gridLine([scale(v), plot.top, scale(v), plot.bottom]));
    labels.push({ x: scale(v), y: plot.bottom + 7, text: write(v), anchor: 'middle', baseline: 'top' });
  }
  const zero = scale(Math.max(domain[0], Math.min(domain[1], 0)));
  marks.push(axisLine([zero, plot.top, zero, plot.bottom]));
  names.forEach((text, i) => labels.push({ x: plot.left - 6, y: plot.top + step * (i + 0.5), text, anchor: 'end', baseline: 'middle', maxWidth: left - 6 }));
  labels.push(...titleLabels(ctx, plot, titles));
  return { plot, scale, step, start: (i: number) => plot.top + step * i, marks, labels, domain };
}

interface Cell {
  v: number;
  low: number | null;
  high: number | null;
  data: unknown[];
}

function buildBar(props: BarChartProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const getLow = props.low === undefined ? null : accessor(props.low, 'low');
  const getHigh = props.high === undefined ? null : accessor(props.high, 'high');
  const data = props.data ?? [];
  const raw = ctx.share?.xs ?? data.map(getX);
  const x = xValues(raw, props.formatX);
  const slots = unique((ctx.frame ? data.map(getX) : raw).map(x.at).filter((p): p is number => p !== null));
  if (x.kind !== 'category') slots.sort((a, b) => a - b);
  const slotOf = new Map(slots.map((p, i) => [p, i]));
  const sets = groups(data, props.series !== undefined ? accessor(props.series, 'series') : null, ctx.share?.series);
  const share = props.mode === 'percent';
  const stacked = (props.mode === 'stacked' && sets.length > 1) || share;
  const warnings: string[] = [];

  const repeated: string[] = [];
  const cell = sets.map((s) => {
    const map = new Map<number, Cell>();
    s.items.forEach((d, i) => {
      const v = num(getY(d, i));
      const at = x.at(getX(d, i));
      if (v === null || at === null) return;
      const old = map.get(at);
      const low = getLow && !stacked ? num(getLow(d, i)) : null;
      const high = getHigh && !stacked ? num(getHigh(d, i)) : null;
      if (!old) map.set(at, { v, low, high, data: [d] });
      else {
        old.v += v;
        // Error ranges don't add up the way values do.
        old.low = old.high = null;
        old.data.push(d);
        repeated.push(x.format(at));
      }
    });
    return map;
  });
  if (repeated.length) warnings.push(mergedWarning(repeated));
  if (stacked && (getLow || getHigh)) warnings.push('`low` and `high` are not drawn on stacked bars.');
  if (!slots.length || !cell.some((m) => m.size)) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const names = slots.map(x.format);

  // Lines over the bars: one value per category, from the first row there that has one.
  const keys = share ? [] : (props.lines ?? []);
  if (share && props.lines?.length) warnings.push('`lines` are not drawn over 100% stacks, which have a different axis.');
  const lines = keys.map((key, k) => {
    const values: (number | null)[] = slots.map(() => null);
    for (const [i, d] of data.entries()) {
      const at = slotOf.get(x.at(getX(d, i)) ?? NaN);
      if (at !== undefined) values[at] ??= num(d?.[key]);
    }
    return { key, values, color: seriesColor(sets.length + k) };
  });

  const weight = slots.map((p) => sum(cell.map((m) => Math.abs(m.get(p)?.v ?? 0))));
  const drawnValue = (entry: Cell, i: number) => (share ? (weight[i] ? entry.v / weight[i] : 0) : entry.v);
  const totals = slots.flatMap((p, i) => {
    const vs = cell.map((m) => (m.has(p) ? drawnValue(m.get(p)!, i) : 0));
    return stacked ? [sum(vs.filter((v) => v > 0)), sum(vs.filter((v) => v < 0))] : vs;
  });
  const ranges = cell.flatMap((m) => [...m.values()].flatMap((e) => [e.low, e.high]));
  const reach = extent([...totals, ...ranges, ...lines.flatMap((l) => l.values), ...annotatedValues(props.annotations), props.target ?? null])!;
  const write = share ? percent : format;
  const valueRoom = props.values ? (props.horizontal ? maxOf(totals.map((v) => ctx.metrics.measure(write(v)))) + 12 : ctx.metrics.fontSize + 8) : undefined;
  const frame = categoryFrame(ctx, names, reach, { horizontal: props.horizontal, domain: props.yDomain, format: share ? percent : props.formatValue, valueRoom, at: { x, slots }, xLabel: props.xLabel, yLabel: props.yLabel });
  const { plot } = frame;
  const flat = props.horizontal || ctx.frame?.turned;
  const gap = Math.min(frame.step * 0.25, 14);
  const band = Math.max(1, frame.step - gap);
  const each = stacked ? band : band / sets.length;
  const zero = frame.scale(Math.max(frame.domain[0], Math.min(frame.domain[1], 0)));
  const place = (along: number, across: number): [number, number] => (props.horizontal ? [across, along] : [along, across]);

  const notes = annotate(props.annotations, {
    plot,
    ctx,
    sideways: props.horizontal,
    x: (v) => {
      const i = slotOf.get(x.at(v) ?? NaN);
      return i === undefined ? null : [frame.start(i), frame.start(i) + frame.step];
    },
    y: frame.scale,
  });
  const marks: Mark[] = [...frame.marks, ...notes.under];
  const labels: Label[] = [...frame.labels];
  const hits: Hit[] = [];
  // Something may run through the values, so they get a patch to sit on.
  const crossed = Boolean(lines.length || props.annotations?.length) || undefined;

  slots.forEach((slot, i) => {
    let up = 0;
    let down = 0;
    const overlaid: Readout[] = lines.flatMap((l) => (l.values[i] === null ? [] : [{ label: l.key, value: format(l.values[i]!), color: l.color }]));
    sets.forEach((set, s) => {
      const entry = cell[s].get(slot);
      if (!entry) return;
      const v = drawnValue(entry, i);
      const from = stacked ? (v >= 0 ? up : down) : 0;
      const to = from + v;
      if (stacked) {
        if (v >= 0) up = to;
        else down = to;
      }
      const a = stacked ? frame.scale(from) : zero;
      const b = frame.scale(to);
      const offset = frame.start(i) + gap / 2 + (stacked ? 0 : each * s);
      const thickness = Math.max(1, each - (stacked || sets.length === 1 ? 0 : 1));
      const lo = Math.min(a, b);
      const length = Math.max(0, Math.abs(b - a) - (stacked && from ? 1 : 0));
      const rect: [number, number, number, number] = props.horizontal ? [lo, offset, length, thickness] : [offset, lo, thickness, length];
      const middle = offset + thickness / 2;
      marks.push({ type: 'rect', x: rect[0], y: rect[1], w: rect[2], h: rect[3], radius: stacked ? 0 : ctx.metrics.radius, fill: seriesColor(s), series: s, pattern: 'auto', from: props.horizontal ? 'left' : 'bottom', key: `${set.name}|${names[i]}`, value: frame.domain[1] ? Math.max(0, v / frame.domain[1]) : 0 });
      const spread = entry.low !== null || entry.high !== null;
      if (spread) {
        const [e0, e1] = [frame.scale(entry.low ?? entry.v), frame.scale(entry.high ?? entry.v)];
        const cap = Math.min(6, thickness / 4);
        const stroke = { type: 'line' as const, width: 1.5, stroke: 'ink', series: s };
        marks.push({ ...stroke, points: [...place(middle, e0), ...place(middle, e1)] });
        for (const e of [e0, e1]) marks.push({ ...stroke, points: [...place(middle - cap, e), ...place(middle + cap, e)] });
      }
      const range = spread ? ` (${entry.low === null ? '?' : format(entry.low)} to ${entry.high === null ? '?' : format(entry.high)})` : '';
      const [hx, hy] = place(middle, b);
      hits.push({
        x: hx,
        y: hy,
        box: rect,
        title: names[i],
        at: slot,
        amount: entry.v, rows: [{ label: set.name || 'Value', value: share ? `${format(entry.v)} (${percent(v)})` : format(entry.v) + range, color: seriesColor(s) }, ...overlaid],
        datum: entry.data.length === 1 ? entry.data[0] : entry.data,
      });
      if (props.values && !stacked) {
        const text = format(entry.v);
        const tip = frame.scale(entry.v >= 0 ? Math.max(entry.v, entry.high ?? entry.v) : Math.min(entry.v, entry.low ?? entry.v));
        if (props.horizontal) labels.push({ x: tip + (entry.v >= 0 ? 4 : -4), y: middle, text, anchor: entry.v >= 0 ? 'start' : 'end', baseline: 'middle', kind: 'value', inverted: crossed });
        else if ((ctx.frame?.turned ? ctx.metrics.fontSize : ctx.metrics.measure(text)) <= each + gap) labels.push({ x: middle, y: tip + (entry.v >= 0 ? -3 : 3), text, anchor: 'middle', baseline: entry.v >= 0 ? 'bottom' : 'top', kind: 'value', inverted: crossed });
      }
      if (props.values && share && ctx.metrics.measure(percent(v)) + 4 <= (flat ? length : thickness) && (flat ? thickness : length) > ctx.metrics.fontSize + 4) {
        labels.push({ x: rect[0] + rect[2] / 2, y: rect[1] + rect[3] / 2, text: percent(v), anchor: 'middle', baseline: 'middle', kind: 'value', inverted: true });
      }
    });
    if (props.values && stacked && !share) {
      const end = frame.scale(up);
      const text = format(up + down);
      if (props.horizontal) labels.push({ x: end + 4, y: frame.start(i) + frame.step / 2, text, anchor: 'start', baseline: 'middle', kind: 'value' });
      else if ((ctx.frame?.turned ? ctx.metrics.fontSize : ctx.metrics.measure(text)) <= frame.step) labels.push({ x: frame.start(i) + frame.step / 2, y: end - 3, text, anchor: 'middle', baseline: 'bottom', kind: 'value' });
    }
  });

  lines.forEach((l, k) => {
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 4) marks.push({ type: 'line', points: run, width: ctx.metrics.lineWidth, stroke: l.color, series: sets.length + k, key: `line ${l.key}` });
      run = [];
    };
    l.values.forEach((v, i) => {
      if (v === null) return flush();
      run.push(...place(frame.start(i) + frame.step / 2, frame.scale(v)));
    });
    flush();
    if (slots.length <= 60) {
      l.values.forEach((v, i) => {
        if (v === null) return;
        const [px, py] = place(frame.start(i) + frame.step / 2, frame.scale(v));
        marks.push({ type: 'point', x: px, y: py, r: ctx.metrics.pointSize, fill: l.color, stroke: 'surface', series: sets.length + k, key: `line ${l.key}|${names[i]}` });
      });
    }
  });

  if (props.target !== undefined) {
    const t = frame.scale(props.target);
    const [x0, y0] = place(props.horizontal ? plot.top : plot.left, t);
    const [x1, y1] = place(props.horizontal ? plot.bottom : plot.right, t);
    if (x0 >= plot.left - 1 && x0 <= plot.right + 1 && y0 >= plot.top - 1 && y0 <= plot.bottom + 1) {
      marks.push({ type: 'line', points: [x0, y0, x1, y1], width: 1.5, stroke: 'ink', dash: [6, 4], chrome: true });
    }
  }
  marks.push(...notes.over);
  labels.push(...notes.labels);

  const valueName = props.yLabel ?? (typeof props.y === 'string' ? props.y : 'Value');
  const legend: LegendItem[] | undefined = lines.length
    ? [...sets.map((s, i): LegendItem => ({ label: s.name || valueName, color: seriesColor(i), symbol: 'square', pattern: 'auto' })), ...lines.map((l): LegendItem => ({ label: l.key, color: l.color, symbol: 'line', pattern: 'none' }))]
    : seriesLegend(sets.map((s) => s.name));
  const read = (entry: Cell, i: number) =>
    share ? `${format(entry.v)} (${percent(drawnValue(entry, i))})` : entry.low !== null || entry.high !== null ? `${format(entry.v)} (${entry.low === null ? '?' : format(entry.low)} to ${entry.high === null ? '?' : format(entry.high)})` : format(entry.v);

  return trim(
    {
      marks,
      labels,
      hits,
      legend,
      table: {
        columns: [props.xLabel ?? (typeof props.x === 'string' ? props.x : 'x'), ...sets.map((s) => s.name || 'Value'), ...lines.map((l) => l.key)],
        rows: slots.map((p, i) => [names[i], ...cell.map((m) => (m.has(p) ? read(m.get(p)!, i) : '—')), ...lines.map((l) => (l.values[i] === null ? '—' : format(l.values[i]!)))]),
      },
      summary: describe(props.label, slots.length, 'bar group', sets.length > 1 ? ` of ${sets.length} series` : '') + notes.summary,
      stepY: sets.length,
      stepX: 1,
      xs: x,
      domain: { y: frame.domain },
      warnings: [...warnings, ...notes.warnings],
    },
    plot,
    props.yDomain !== undefined,
  );
}

/* ---- lollipop ---- */

export interface LollipopProps<T = any> extends CommonProps, AxisLabelProps {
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
  const frame = categoryFrame(ctx, rows.map((r) => r.name), extent(rows.map((r) => r.v))!, { horizontal: props.horizontal, domain: props.yDomain, format: props.formatValue, xLabel: props.xLabel, yLabel: props.yLabel });
  const marks: Mark[] = [...frame.marks];
  const zero = frame.scale(Math.max(frame.domain[0], Math.min(frame.domain[1], 0)));
  const hits: Hit[] = rows.map((r, i) => {
    const along = frame.start(i) + frame.step / 2;
    const end = frame.scale(r.v);
    const [px, py] = props.horizontal ? [end, along] : [along, end];
    marks.push({ type: 'line', points: props.horizontal ? [zero, along, end, along] : [along, zero, along, end], width: 2, stroke: seriesColor(0), key: r.name });
    marks.push({ type: 'point', x: px, y: py, r: ctx.metrics.pointSize * 1.5, fill: seriesColor(0), key: r.name });
    return { x: px, y: py, radius: ctx.metrics.pointSize * 1.5, title: r.name, amount: r.v, rows: [{ label: 'Value', value: format(r.v) }], datum: r.datum };
  });
  const scene: Scene = {
    marks,
    labels: frame.labels,
    hits,
    table: { columns: [props.xLabel ?? 'Name', props.yLabel ?? 'Value'], rows: rows.map((r) => [r.name, format(r.v)]) },
    summary: describe(props.label, rows.length, 'value'),
  };
  return trim(scene, frame.plot, props.yDomain !== undefined, false);
}

/* ---- waterfall ---- */

export interface WaterfallProps<T = any> extends CommonProps, AxisLabelProps {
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
  const frame = categoryFrame(ctx, rows.map((r) => r.name), extent(rows.flatMap((r) => [r.from, r.to]))!, { format: props.formatValue, valueRoom: ctx.metrics.fontSize + 8, xLabel: props.xLabel, yLabel: props.yLabel });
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
    return { x: left + band / 2, y: top, box: [left, top, band, h], title: r.name, amount: r.total ? undefined : r.change, rows: [{ label: r.total ? 'Total' : 'Change', value: text, color }, ...(r.total ? [] : [{ label: 'Running', value: format(r.to) }])], datum: r.datum };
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

export interface HistogramProps<T = any> extends CommonProps, AxisLabelProps, AnnotationProps, FacetProps<T> {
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
  const found = bins(values, props.bins, props.domain ?? ctx.share?.x);
  if (!found.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const frame = valueFrame(ctx, { y: { data: extent([0, ...found.map((b) => b.count), ...annotatedValues(props.annotations)])!, zero: true }, xLabel: props.xLabel, yLabel: props.yLabel });
  const x = linear([found[0].x0, found[found.length - 1].x1], [frame.plot.left, frame.plot.right]);
  const axis = numberAxisX(frame.plot, x, ctx, props.formatValue);
  const notes = annotate(props.annotations, { plot: frame.plot, ctx, x: (v) => (num(v) === null ? null : [x(num(v)!), x(num(v)!)]), y: frame.y });
  const marks: Mark[] = [...frame.marks, ...notes.under];
  const hits: Hit[] = found.map((b) => {
    const left = x(b.x0) + 0.5;
    const w = Math.max(1, x(b.x1) - x(b.x0) - 1);
    const top = frame.y(b.count);
    marks.push({ type: 'rect', x: left, y: top, w, h: frame.plot.bottom - top, fill: seriesColor(0), pattern: 'auto', from: 'bottom', key: String(b.x0) });
    return { x: left + w / 2, y: top, box: [left, top, w, Math.max(4, frame.plot.bottom - top)], title: `${format(b.x0)} to ${format(b.x1)}`, amount: b.count, rows: [{ label: 'Count', value: String(b.count) }], datum: b };
  });
  return {
    marks: [...marks, ...axis.marks, ...notes.over],
    labels: [...frame.labels, ...axis.labels, ...notes.labels],
    hits,
    table: { columns: ['From', 'To', 'Count'], rows: found.map((b) => [format(b.x0), format(b.x1), b.count]) },
    summary: describe(props.label, values.length, 'value', ` in ${found.length} bins`) + notes.summary,
    domain: { x: x.domain, y: frame.domain },
    warnings: notes.warnings,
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
      v === null ? [] : [{ x: bar ? i * step + step / 2 : x(i), y: y(v), radius: 2.5, title: `${i + 1} of ${values.length}`, amount: v, rows: [{ label: 'Value', value: format(v) }], datum: props.data[i] }],
    ),
    table: { columns: ['#', 'Value'], rows: values.map((v, i) => [i + 1, v === null ? '—' : format(v)]) },
    summary: describe(props.label, values.length, 'point', `, between ${format(found[0])} and ${format(found[1])}`),
    crosshair: 'x',
  };
}

export const barDef: ChartDef<BarChartProps> = /* @__PURE__ */ faceted({
  name: 'BarChart',
  build: buildBar,
  defaultHeight: (_width, p) => (p.horizontal ? Math.max(160, new Set((p.data ?? []).map((d: any, i: number) => String(accessor<any>(p.x, 'x')(d, i)))).size * 28 + 30) : 240),
});
export const lollipopDef: ChartDef<LollipopProps> = { name: 'LollipopChart', build: buildLollipop, defaultHeight: (_w, p) => (p.horizontal ? Math.max(160, (p.data?.length ?? 0) * 26 + 30) : 240) };
export const waterfallDef: ChartDef<WaterfallProps> = { name: 'Waterfall', build: buildWaterfall, defaultHeight: 240 };
export const histogramDef: ChartDef<HistogramProps> = /* @__PURE__ */ faceted({ name: 'Histogram', build: buildHistogram, defaultHeight: 220 });
export const sparklineDef: ChartDef<SparklineProps> = { name: 'Sparkline', build: buildSparkline, defaultHeight: 36 };

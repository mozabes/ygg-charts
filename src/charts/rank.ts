/** Bump chart and intervals: where each item stands, and how sure we are. */
import { axisLine, emptyScene, gridLine, plotArea, ticksX, titleLabels, titleRoom } from '../core/frame';
import { accessor, axisFormat, extent, formatCompact, formatNumber, linear, logScale, logTicks, maxOf, niceDomain, niceLogDomain, num, ticks, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, groups, mergedWarning, seriesColor, xValues, type AxisLabelProps } from './shared';

/* ---- bump ---- */

export interface BumpProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  /** What the ranking is by. */
  y?: Accessor<T>;
  /** The items being ranked. Default `"series"`. */
  series?: Accessor<T>;
  /** Which value comes first. Use `low` for times, or when y already is a rank. Default `high`. */
  best?: 'high' | 'low';
  /** Items to pick out. The rest go grey. */
  highlight?: string[];
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

function buildBump(props: BumpProps, ctx: BuildContext): Scene {
  const data = props.data ?? [];
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const x = xValues(data.map(getX), props.formatX);
  const sets = groups(data, accessor(props.series, 'series'));
  const columns = new Map<number, { s: number; v: number; datum: unknown }[]>();
  const repeated: string[] = [];
  for (const set of sets) {
    const seen = new Set<number>();
    set.items.forEach((d, i) => {
      const at = x.at(getX(d, i));
      const v = num(getY(d, i));
      if (at === null || v === null) return;
      if (seen.has(at)) {
        repeated.push(`${set.name}, ${x.format(at)}`);
        return;
      }
      seen.add(at);
      const list = columns.get(at);
      if (list) list.push({ s: set.index, v, datum: d });
      else columns.set(at, [{ s: set.index, v, datum: d }]);
    });
  }
  const xs = [...columns.keys()].sort((a, b) => a - b);
  if (!xs.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const way = props.best === 'low' ? 1 : -1;
  let ties = 0;
  // Every item in a column gets its own place, so lines never sit on each other.
  const places = xs.map((at) => {
    const list = columns.get(at)!.sort((a, b) => way * (a.v - b.v) || a.s - b.s);
    list.forEach((e, i) => i && e.v === list[i - 1].v && ties++);
    return new Map(list.map((e, i) => [e.s, { ...e, place: i + 1 }]));
  });
  const deepest = maxOf(places.map((p) => p.size));
  const ends = [places[0], places[places.length - 1]].map((p) => [...p.values()].map((e) => ({ ...e, text: sets[e.s].name })));
  const side = (list: { text: string }[]) => Math.min(ctx.width * 0.3, maxOf(list.map((e) => ctx.metrics.measure(e.text))) + 34);
  const plot = plotArea(ctx, { left: side(ends[0]), right: xs.length > 1 ? side(ends[1]) : 14, top: 14, bottom: ctx.metrics.fontSize + 18 });
  const px = linear([0, Math.max(1, xs.length - 1)], [plot.left, plot.right]);
  const py = linear([1, Math.max(2, deepest)], [plot.top, plot.bottom]);
  const r = Math.min(9, Math.max(3, (plot.height / Math.max(1, deepest - 1)) * 0.3));
  const picked = props.highlight?.length ? new Set(props.highlight) : null;
  const color = (s: number) => (!picked || picked.has(sets[s].name) ? seriesColor(picked ? props.highlight!.indexOf(sets[s].name) : s) : 'muted');
  const faint = (s: number) => (picked && !picked.has(sets[s].name) ? 0.35 : undefined);
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const widest = maxOf(xs.map((at) => ctx.metrics.measure(x.format(at)))) + 10;
  const every = Math.max(1, Math.ceil(widest / Math.max(1, plot.width / Math.max(1, xs.length - 1))));
  xs.forEach((at, i) => {
    marks.push(gridLine([px(i), plot.top - 8, px(i), plot.bottom + 8]));
    if (i % every === 0) labels.push({ x: px(i), y: plot.bottom + 14, text: x.format(at), anchor: 'middle', baseline: 'top', kind: 'tick' });
  });
  // Picked-out items go on top.
  const order = [...sets].sort((a, b) => Number(picked?.has(a.name) ?? 0) - Number(picked?.has(b.name) ?? 0));
  const points: Mark[] = [];
  for (const set of order) {
    let run: number[] = [];
    const flush = () => {
      if (run.length > 2) marks.push({ type: 'line', points: run, width: ctx.metrics.lineWidth * 1.5, stroke: color(set.index), series: set.index, opacity: faint(set.index), key: `${set.name}${run[0]}` });
      run = [];
    };
    places.forEach((p, i) => {
      const e = p.get(set.index);
      if (!e) return flush();
      run.push(px(i), py(e.place));
      points.push({ type: 'point', x: px(i), y: py(e.place), r, fill: color(set.index), stroke: 'surface', strokeWidth: 1.5, series: set.index, opacity: faint(set.index), key: `${set.name}${i}` });
    });
    flush();
  }
  marks.push(...points);
  for (const e of ends[0]) labels.push({ x: plot.left - r - 6, y: py(e.place), text: `${e.text}  ${e.place}`, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: plot.left - r - 6 });
  if (xs.length > 1) for (const e of ends[1]) labels.push({ x: plot.right + r + 6, y: py(e.place), text: `${e.place}  ${e.text}`, anchor: 'start', baseline: 'middle', kind: 'label', maxWidth: ctx.width - plot.right - r - 6 });
  const hits: Hit[] = places.flatMap((p, i) =>
    [...p.values()].map((e) => ({ x: px(i), y: py(e.place), radius: r, title: `${sets[e.s].name}, ${x.format(xs[i])}`, rows: [{ label: 'Place', value: String(e.place), color: color(e.s) }, { label: typeof props.y === 'string' ? props.y : 'Value', value: format(e.v) }], datum: e.datum })),
  );
  const missing = props.highlight?.filter((h) => !sets.some((s) => s.name === h)) ?? [];
  return {
    marks,
    labels,
    hits,
    stepX: places.every((p) => p.size === deepest) ? deepest : 1,
    table: { columns: ['Name', ...xs.map((at) => x.format(at))], rows: sets.map((s) => [s.name, ...places.map((p) => (p.has(s.index) ? `${p.get(s.index)!.place} (${format(p.get(s.index)!.v)})` : '—'))]) },
    summary: describe(props.label, sets.length, 'item', ` ranked at ${xs.length} point${xs.length === 1 ? '' : 's'}`),
    warnings: [
      ...(repeated.length ? [mergedWarning(repeated, 'only the first of each was used')] : []),
      ...(ties ? [`${ties} tie${ties === 1 ? ' is' : 's are'} broken by the order the items first appear in.`] : []),
      ...(missing.length ? [`\`highlight\` names ${missing.map((m) => `"${m}"`).join(', ')}, which no row has.`] : []),
    ],
  };
}

/* ---- intervals ---- */

export interface IntervalProps<T = any> extends CommonProps, Pick<AxisLabelProps, 'xLabel'> {
  data: T[];
  /** Default `"label"`. */
  name?: Accessor<T>;
  /** The estimate. */
  value?: Accessor<T>;
  /** The low end of the range. Default `"low"`. */
  low?: Accessor<T>;
  /** The high end of the range. Default `"high"`. */
  high?: Accessor<T>;
  /** A line to compare against, such as 0 for a difference or 1 for a ratio. Ranges that cross it are drawn hollow. */
  target?: number;
  /** `log` suits ratios. */
  xScale?: 'linear' | 'log';
  formatValue?: (v: number) => string;
}

function buildInterval(props: IntervalProps, ctx: BuildContext): Scene {
  const name = accessor(props.name, 'label');
  const value = accessor(props.value, 'value');
  const low = accessor(props.low, 'low');
  const high = accessor(props.high, 'high');
  const log = props.xScale === 'log';
  let swapped = 0;
  const all = (props.data ?? []).flatMap((d, i) => {
    const v = num(value(d, i));
    if (v === null) return [];
    const a = num(low(d, i)) ?? v;
    const b = num(high(d, i)) ?? v;
    if (a > b) swapped++;
    return [{ name: String(name(d, i)), v, lo: Math.min(a, b), hi: Math.max(a, b), datum: d as unknown }];
  });
  const rows = log ? all.filter((r) => r.lo > 0 && r.v > 0) : all;
  const outside = rows.filter((r) => r.v < r.lo || r.v > r.hi).length;
  const target = log && !((props.target ?? 1) > 0) ? undefined : props.target;
  const warnings = [
    ...(all.length > rows.length ? [`${all.length - rows.length} row${all.length - rows.length === 1 ? ' reaches' : 's reach'} zero or less, which a log scale can't show, so ${all.length - rows.length === 1 ? 'it is' : 'they are'} left out.`] : []),
    ...(swapped ? [`${swapped} row${swapped === 1 ? ' has' : 's have'} \`low\` above \`high\`; drawn the right way round.`] : []),
    ...(outside ? [`${outside} value${outside === 1 ? ' is' : 's are'} outside ${outside === 1 ? 'its' : 'their'} own range.`] : []),
  ];
  if (!rows.length) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const format = props.formatValue ?? formatNumber;
  const left = Math.min(ctx.width * 0.4, maxOf(rows.map((r) => ctx.metrics.measure(r.name))) + 12);
  const titles = { xLabel: props.xLabel };
  const plot = plotArea(ctx, { left, right: 14, top: 4, bottom: ctx.metrics.fontSize + 12 + titleRoom(ctx, titles).bottom });
  const found = extent([...rows.flatMap((r) => [r.lo, r.hi, r.v]), target ?? null])!;
  const domain = log ? niceLogDomain(found) : niceDomain(found);
  const x = (log ? logScale : linear)(domain, [plot.left + 8, plot.right]);
  const { values, write } = ticksX(x, ctx, props.formatValue, log);
  const marks: Mark[] = [];
  const labels: Label[] = titleLabels(ctx, plot, titles);
  for (const v of values) {
    marks.push(gridLine([x(v), plot.top, x(v), plot.bottom]));
    labels.push({ x: x(v), y: plot.bottom + 7, text: write(v), anchor: 'middle', baseline: 'top', kind: 'tick' });
  }
  marks.push(axisLine([plot.left, plot.bottom, plot.right, plot.bottom]));
  if (target !== undefined) marks.push({ type: 'line', points: [x(target), plot.top, x(target), plot.bottom], width: 1.25, stroke: 'ink', dash: [5, 3] });
  const step = plot.height / rows.length;
  const cap = Math.min(5, step * 0.25);
  const r = Math.min(ctx.metrics.pointSize * 1.3, Math.max(1.5, step * 0.35));
  const every = Math.max(1, Math.ceil((ctx.metrics.fontSize + 2) / step));
  let clear = 0;
  const hits: Hit[] = rows.map((row, i) => {
    const y = plot.top + step * (i + 0.5);
    const crosses = target !== undefined && row.lo <= target && row.hi >= target;
    if (!crosses) clear++;
    if (i % every === 0) labels.push({ x: plot.left - 8, y, text: row.name, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: left - 8 });
    marks.push({ type: 'line', points: [x(row.lo), y, x(row.hi), y], width: 1.75, stroke: seriesColor(0), key: `${i}` });
    for (const end of [row.lo, row.hi]) marks.push({ type: 'line', points: [x(end), y - cap, x(end), y + cap], width: 1.75, stroke: seriesColor(0) });
    if (crosses) marks.push({ type: 'point', x: x(row.v), y, r, fill: 'surface' }, { type: 'point', x: x(row.v), y, r, symbol: 'ring', stroke: seriesColor(0), series: 0, key: `p${i}` });
    else marks.push({ type: 'point', x: x(row.v), y, r, fill: seriesColor(0), series: 0, key: `p${i}` });
    return { x: x(row.v), y, box: [plot.left, y - step / 2, plot.width, step], title: row.name, rows: [{ label: 'Value', value: format(row.v), color: seriesColor(0) }, { label: 'Range', value: `${format(row.lo)} to ${format(row.hi)}` }], datum: row.datum };
  });
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Name', 'Value', 'Low', 'High'], rows: rows.map((row) => [row.name, format(row.v), format(row.lo), format(row.hi)]) },
    summary: describe(props.label, rows.length, 'range', target === undefined ? '' : `, ${clear} of them clear of ${format(target)}`),
    warnings,
  };
}

export const bumpDef: ChartDef<BumpProps> = { name: 'BumpChart', build: buildBump, defaultHeight: 300 };
export const intervalDef: ChartDef<IntervalProps> = { name: 'IntervalPlot', build: buildInterval, defaultHeight: (_w, p) => Math.min(900, Math.max(140, (p.data?.length ?? 0) * 28 + 34)) };

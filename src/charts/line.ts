/** Line, area, stacked area and streamgraph. */
import { emptyScene, valueFrame } from '../core/frame';
import { accessor, extent, formatNumber, num, quantile, sum, unique, type Accessor, maxOf } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Label, type Scene } from '../core/types';
import { thinPolyline } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { annotate, annotatedValues, type AnnotationProps } from './annotate';
import { faceted } from './facet';
import { describe, groups, mergedWarning, percent, seriesColor, seriesLegend, trim, xScale, xValues, type AxisLabelProps, type FacetProps, type XValues, type ZoomProps } from './shared';

export interface SeriesProps<T = any> extends CommonProps, AxisLabelProps, ZoomProps, AnnotationProps, FacetProps<T> {
  data: T[];
  /** Dates (`YYYY-MM-DD`), timestamps (`2025-03-01T09:00`), numbers or categories. Default `"x"`. */
  x?: Accessor<T>;
  /** Default `"y"`. A null or missing value leaves a gap. */
  y?: Accessor<T>;
  /** Splits the data into one series per value. */
  series?: Accessor<T>;
  yDomain?: [number, number];
  /** Break where neighbours are further apart than this, in days for dates. Default: 1.5 times the usual step between dates, and never for timestamps. */
  maxGap?: number;
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

export interface LineChartProps<T = any> extends SeriesProps<T> {
  /** Low edge of a shaded range around each line, such as a confidence interval. */
  low?: Accessor<T>;
  /** High edge of the shaded range. */
  high?: Accessor<T>;
  /** `log` suits values that span several powers of ten. It can't show zero or less. */
  yScale?: 'linear' | 'log';
  /** A dashed reference line at this value. */
  target?: number;
  targetLabel?: string;
  step?: boolean;
  points?: boolean;
  /** Name each series at the end of its line. */
  endLabels?: boolean;
}

export interface AreaChartProps<T = any> extends SeriesProps<T> {
  /** `percent` stacks to 100%. `stream` centres the stack, which makes a streamgraph. In a stack, a null breaks every layer there and a missing row counts as nothing. */
  stack?: 'none' | 'stacked' | 'percent' | 'stream';
}

interface Point {
  at: number;
  v: number | null;
  low: number | null;
  high: number | null;
  datum: unknown;
}

function prepare<T>(props: SeriesProps<T> & { low?: Accessor<T>; high?: Accessor<T> }, ctx: BuildContext) {
  const getX = accessor<T>(props.x, 'x');
  const getY = accessor<T>(props.y, 'y');
  const getLow = props.low === undefined ? null : accessor<T>(props.low, 'low');
  const getHigh = props.high === undefined ? null : accessor<T>(props.high, 'high');
  const data = props.data ?? [];
  const x = xValues(ctx.share?.xs ?? data.map(getX), props.formatX);
  const sets = groups(data, props.series !== undefined ? accessor<T>(props.series, 'series') : null, ctx.share?.series).map((g) => ({
    ...g,
    points: g.items
      .map((d, i): Point | null => {
        const at = x.at(getX(d, i));
        return at === null ? null : { at, v: num(getY(d, i)), low: getLow ? num(getLow(d, i)) : null, high: getHigh ? num(getHigh(d, i)) : null, datum: d };
      })
      .filter((p): p is Point => p !== null)
      .sort((a, b) => a.at - b.at),
  }));
  const positions = unique(sets.flatMap((s) => s.points.map((p) => p.at))).sort((a, b) => a - b);
  return { x, sets, positions };
}

type Sets = ReturnType<typeof prepare>['sets'];

/** The widest step between neighbours that still counts as unbroken. */
function gapLimit(maxGap: number | undefined, x: XValues, positions: number[]): number {
  if (maxGap !== undefined) return maxGap;
  if (x.kind !== 'date' || x.times) return Infinity;
  const steps = positions.slice(1).map((p, i) => p - positions[i]).filter((d) => d > 0).sort((a, b) => a - b);
  return steps.length ? quantile(steps, 0.5) * 1.5 : Infinity;
}

const inRange = (at: number, range: [number, number] | undefined) => !range || (at >= range[0] && at <= range[1]);

/** What every readout of one chart shares. */
interface ReadoutSource {
  sets: Sets;
  byAt: Map<number, Point>[];
  title: (at: number) => string;
  /** One series' value at a position, as text. */
  write: (point: Point, set: number) => string;
}

/**
 * The readout at one x position. Title, rows and datum are built when read, which is only for the hit being
 * shown: a 300k-point series would otherwise format 600k strings nobody sees. A class, because objects
 * with getters of their own are slow to create.
 */
class SeriesHit implements Hit {
  constructor(
    public x: number,
    public y: number,
    public at: number,
    private source: ReadoutSource,
  ) {}
  private present() {
    const { sets, byAt } = this.source;
    return sets.flatMap((s, i) => {
      const point = byAt[i].get(this.at);
      return point && point.v !== null ? [{ s, i, point }] : [];
    });
  }
  get title() {
    return this.source.title(this.at);
  }
  get rows() {
    return this.present().map((e) => ({ label: e.s.name || 'Value', value: this.source.write(e.point, e.i), color: seriesColor(e.s.index) }));
  }
  get amount() {
    return this.present().map((e) => e.point.v!);
  }
  get datum() {
    const list = this.present();
    return list.length === 1 ? list[0].point.datum : list.map((e) => e.point.datum);
  }
}

function readouts(source: ReadoutSource, positions: number[], px: (at: number) => number, py: (setIndex: number, at: number, point: Point) => number): Hit[] {
  const { sets, byAt } = source;
  const hits: Hit[] = [];
  for (const at of positions) {
    for (let i = 0; i < sets.length; i++) {
      const p = byAt[i].get(at);
      if (!p || p.v === null) continue;
      hits.push(new SeriesHit(px(at), py(i, at, p), at, source));
      break;
    }
  }
  return hits;
}

const table = (props: SeriesProps, { sets, byAt, title, write }: ReadoutSource, positions: number[]) =>
  lazyTable([props.xLabel ?? (typeof props.x === 'string' ? props.x : 'x'), ...sets.map((s) => s.name || 'Value')], positions.length, (k) => {
    const at = positions[k];
    return [
      title(at),
      ...byAt.map((m, i) => {
        const p = m.get(at);
        return !p || p.v === null ? '—' : write(p, i);
      }),
    ];
  });

function buildLine(props: LineChartProps, ctx: BuildContext): Scene {
  const { x, sets, positions } = prepare(props, ctx);
  const warnings: string[] = [];
  const log = props.yScale === 'log';
  if (log) {
    let lost = 0;
    for (const s of sets) {
      for (const p of s.points) {
        if (p.v !== null && p.v <= 0) {
          p.v = null;
          lost++;
        }
        if (p.low !== null && p.low <= 0) p.low = null;
      }
    }
    if (lost) warnings.push(`${lost} value${lost === 1 ? ' is' : 's are'} zero or less, which a log scale can't show. ${lost === 1 ? 'It is' : 'They are'} left as a gap.`);
  }
  const seen = (p: Point) => inRange(p.at, ctx.range);
  const marksAt = [props.target ?? null, ...annotatedValues(props.annotations)].filter((v) => !log || (v !== null && v > 0));
  const reach = (test: (p: Point) => boolean) => extent(sets.flatMap((s) => s.points.filter(test).flatMap((p) => (p.v === null ? [] : [p.v, p.low, p.high]))));
  const values = reach(seen) ?? reach(() => true);
  if (!values || !positions.length) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const found = extent([...values, ...marksAt])!;
  const format = props.formatValue ?? formatNumber;
  const names = sets.map((s) => s.name);
  const endRoom = props.endLabels && sets.length > 1 ? maxOf(names.map((n) => ctx.metrics.measure(n))) + 12 : 8;
  const frame = valueFrame(ctx, { y: { data: found, domain: props.yDomain, format: props.formatValue, log }, right: endRoom, xLabel: props.xLabel, yLabel: props.yLabel });
  const axis = xScale(x, positions, frame.plot, ctx);
  const target = props.target !== undefined ? [{ y: props.target, label: props.targetLabel ?? `Target ${format(props.target)}` }] : [];
  const notes = annotate([...target, ...(props.annotations ?? [])], {
    plot: frame.plot,
    ctx,
    x: (v) => {
      const at = x.at(v);
      return at === null ? null : [axis.scale(at), axis.scale(at)];
    },
    y: frame.y,
  });
  const marks: Mark[] = [...frame.marks, ...axis.marks, ...notes.under];
  const labels: Label[] = [...frame.labels, ...axis.labels];

  for (const set of sets) {
    const maxGap = gapLimit(props.maxGap, x, set.points.map((p) => p.at));
    let run: number[] = [];
    let range: { top: number[]; bottom: number[] } = { top: [], bottom: [] };
    let part = 0;
    let shaded = 0;
    let previous: Point | null = null;
    const flushRange = () => {
      if (range.top.length >= 4) marks.push({ type: 'band', ...range, fill: seriesColor(set.index), opacity: 0.2, series: set.index, key: `${set.name}-range-${shaded++}` });
      range = { top: [], bottom: [] };
    };
    const flush = () => {
      flushRange();
      if (run.length >= 4) {
        // Half-pixel columns: the same picture on screens up to 2x, at a fraction of the points.
        marks.push({ type: 'line', points: thinPolyline(run, 0.5), width: ctx.metrics.lineWidth, stroke: seriesColor(set.index), series: set.index, key: `${set.name}-${part}`, dash: set.index % 8 >= 4 ? [7, 3] : undefined });
      } else if (run.length === 2 && !props.points) {
        marks.push({ type: 'point', x: run[0], y: run[1], r: ctx.metrics.lineWidth * 1.2, fill: seriesColor(set.index), series: set.index });
      }
      run = [];
      part++;
    };
    for (const p of set.points) {
      if (p.v === null) {
        flush();
        previous = null;
        continue;
      }
      if (previous && p.at - previous.at > maxGap) flush();
      const px = axis.scale(p.at);
      const py = frame.y(p.v);
      if (props.step && run.length) run.push(px, run[run.length - 1]);
      run.push(px, py);
      if (p.low !== null && p.high !== null) {
        const n = range.top.length;
        if (props.step && n) {
          range.top.push(px, range.top[n - 1]);
          range.bottom.push(px, range.bottom[n - 1]);
        }
        range.top.push(px, frame.y(p.high));
        range.bottom.push(px, frame.y(p.low));
      } else flushRange();
      previous = p;
    }
    flush();
    if (props.points) {
      for (const p of set.points) {
        if (p.v === null) continue;
        marks.push({ type: 'point', x: axis.scale(p.at), y: frame.y(p.v), r: ctx.metrics.pointSize, fill: seriesColor(set.index), stroke: 'surface', series: set.index, key: `${set.name}@${p.at}` });
      }
    }
    const last = [...set.points].reverse().find((p) => p.v !== null && seen(p));
    if (props.endLabels && sets.length > 1 && last) {
      labels.push({ x: frame.plot.right + 6, y: Math.min(frame.plot.bottom, Math.max(frame.plot.top, frame.y(last.v!))), text: set.name, anchor: 'start', baseline: 'middle', kind: 'label' });
    }
  }
  marks.push(...notes.over);
  labels.push(...notes.labels);

  const repeated: string[] = [];
  // The first value at each position, which is the one the readout points at.
  const byAt = sets.map((s) => {
    const m = new Map<number, Point>();
    for (const p of s.points) {
      if (m.has(p.at)) repeated.push(x.format(p.at));
      else m.set(p.at, p);
    }
    return m;
  });
  if (repeated.length) warnings.push(mergedWarning(repeated, 'all are drawn at the same x, and the readout shows only the first'));
  const source: ReadoutSource = {
    sets,
    byAt,
    title: x.format,
    write: (p) => `${format(p.v!)}${p.low !== null && p.high !== null ? ` (${format(p.low)} to ${format(p.high)})` : ''}`,
  };
  return trim(
    {
      marks,
      labels,
      hits: readouts(source, positions, axis.scale, (_i, _at, p) => frame.y(p.v!)),
      legend: seriesLegend(names, 'line'),
      table: table(props, source, positions),
      summary: describe(props.label, positions.length, 'point', `, from ${format(values[0])} to ${format(values[1])}`) + notes.summary,
      crosshair: 'x',
      xs: x,
      domain: { x: axis.domain, y: frame.domain },
      xAxis: axis.axis,
      warnings: [...warnings, ...notes.warnings],
    },
    frame.plot,
    props.yDomain !== undefined || ctx.range !== undefined,
  );
}

function buildArea(props: AreaChartProps, ctx: BuildContext): Scene {
  const { x, sets, positions } = prepare(props, ctx);
  const stack = props.stack ?? 'none';
  const stacked = stack !== 'none';
  const format = props.formatValue ?? formatNumber;
  if (!positions.length || !sets.some((s) => s.points.some((p) => p.v !== null))) return emptyScene(`${props.label}. No data.`);
  const warnings: string[] = [];
  const repeated: string[] = [];
  const byAt = sets.map((s) => {
    const m = new Map<number, Point>();
    for (const p of s.points) {
      const old = m.get(p.at);
      if (!old) m.set(p.at, p);
      else {
        m.set(p.at, { ...old, v: old.v === null && p.v === null ? null : (old.v ?? 0) + (p.v ?? 0) });
        repeated.push(x.format(p.at));
      }
    }
    return m;
  });
  if (repeated.length) warnings.push(mergedWarning(repeated));
  if (stacked && sets.some((s) => s.points.some((p) => p.v !== null && p.v < 0))) warnings.push('Negative values in a stacked area overlap the layers below them. A grouped or stacked BarChart shows them properly.');

  // Where nothing can be drawn: a series' own nulls, or in a stack any null, since the total is unknown there.
  const broken = positions.map((at) => byAt.some((m) => m.has(at) && m.get(at)!.v === null));
  const missing = (i: number, k: number) => (stacked ? broken[k] : (byAt[i].get(positions[k])?.v ?? null) === null);

  // Lower and upper value of every series at every x.
  const totals = positions.map((at) => sum(byAt.map((m) => Math.abs(m.get(at)?.v ?? 0))));
  const base = totals.map((t) => (stack === 'stream' ? -t / 2 : 0));
  const running = base.slice();
  const layers = sets.map((_, i) =>
    positions.map((at, k) => {
      const v = byAt[i].get(at)?.v ?? 0;
      if (!stacked) return [0, v] as const;
      const low = running[k];
      running[k] += stack === 'percent' ? (totals[k] ? v / totals[k] : 0) : v;
      return [low, running[k]] as const;
    }),
  );
  const reach = (test: (at: number) => boolean) => extent(layers.flatMap((l, i) => l.flatMap(([a, b], k) => (missing(i, k) || !test(positions[k]) ? [] : [a, b]))));
  const values = reach((at) => inRange(at, ctx.range)) ?? reach(() => true);
  if (!values) return emptyScene(`${props.label}. No data.`, undefined, ['Every x has a null in some series, so no stack can be drawn. Use 0 where nothing was counted.']);
  const found = extent([...values, ...(stack === 'stream' ? [] : annotatedValues(props.annotations))])!;
  const frame = valueFrame(ctx, {
    y: { data: found, domain: props.yDomain, zero: stack !== 'stream', format: stack === 'percent' ? percent : props.formatValue },
    xLabel: props.xLabel,
    yLabel: stack === 'stream' ? undefined : props.yLabel,
  });
  const axis = xScale(x, positions, frame.plot, ctx);
  const notes = annotate(props.annotations, {
    plot: frame.plot,
    ctx,
    x: (v) => {
      const at = x.at(v);
      return at === null ? null : [axis.scale(at), axis.scale(at)];
    },
    y: frame.y,
  });
  const marks: Mark[] = [...(stack === 'stream' ? [] : frame.marks), ...axis.marks, ...notes.under];
  const labels: Label[] = stack === 'stream' ? [...frame.labels.filter((l) => l.kind !== 'tick'), ...axis.labels] : [...frame.labels, ...axis.labels];

  const shared = gapLimit(props.maxGap, x, positions);
  sets.forEach((set, i) => {
    const maxGap = stacked ? shared : gapLimit(props.maxGap, x, set.points.map((p) => p.at));
    let top: number[] = [];
    let bottom: number[] = [];
    let part = 0;
    let previous: number | null = null;
    const flush = () => {
      const key = part ? `${set.name}/${part}` : set.name;
      if (top.length >= 4) {
        marks.push({ type: 'band', top, bottom, fill: seriesColor(i), opacity: !stacked && sets.length > 1 ? 0.35 : !stacked ? 0.28 : 0.92, series: i, pattern: stacked ? 'auto' : 'none', key });
        marks.push({ type: 'line', points: top, width: stacked ? 1 : ctx.metrics.lineWidth, stroke: stacked ? 'surface' : seriesColor(i), series: i, key });
      } else if (top.length) {
        // One reading between two gaps: a stem, so it isn't lost.
        marks.push({ type: 'line', points: [top[0], top[1], bottom[0], bottom[1]], width: ctx.metrics.lineWidth, stroke: seriesColor(i), series: i, key });
      }
      if (top.length) part++;
      top = [];
      bottom = [];
    };
    positions.forEach((at, k) => {
      if (missing(i, k)) {
        // A series with no row here simply has no reading; a null says the reading is missing.
        if (stacked || byAt[i].has(at)) {
          flush();
          previous = null;
        }
        return;
      }
      if (previous !== null && at - previous > maxGap) flush();
      top.push(axis.scale(at), frame.y(layers[i][k][1]));
      bottom.push(axis.scale(at), frame.y(layers[i][k][0]));
      previous = at;
    });
    flush();
  });
  marks.push(...notes.over);
  labels.push(...notes.labels);

  const indexOf = new Map(positions.map((at, k) => [at, k]));
  const source: ReadoutSource = {
    sets,
    byAt,
    title: x.format,
    write: (p) => {
      const total = totals[indexOf.get(p.at)!];
      return stack === 'percent' ? `${format(p.v!)} (${percent(total ? p.v! / total : 0)})` : format(p.v!);
    },
  };
  return trim(
    {
      marks,
      labels,
      hits: readouts(source, positions, axis.scale, (i, at) => frame.y(layers[i][indexOf.get(at)!][1])),
      legend: seriesLegend(sets.map((s) => s.name)),
      table: table(props, source, positions),
      summary: describe(props.label, positions.length, 'point', sets.length > 1 ? ` across ${sets.length} series` : '') + notes.summary,
      crosshair: 'x',
      xs: x,
      domain: { x: axis.domain, y: frame.domain },
      xAxis: axis.axis,
      warnings: [...warnings, ...notes.warnings],
    },
    frame.plot,
    props.yDomain !== undefined || ctx.range !== undefined,
  );
}

export const lineDef: ChartDef<LineChartProps> = /* @__PURE__ */ faceted({ name: 'LineChart', build: buildLine, defaultHeight: 240 });
export const areaDef: ChartDef<AreaChartProps> = /* @__PURE__ */ faceted({ name: 'AreaChart', build: buildArea, defaultHeight: 240 });
export const streamDef: ChartDef<SeriesProps> = /* @__PURE__ */ faceted<SeriesProps>({
  name: 'Streamgraph',
  build: (props, ctx) => buildArea({ ...props, stack: 'stream' }, ctx),
  defaultHeight: 240,
});

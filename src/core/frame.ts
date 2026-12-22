/** Axes, grid and plot area for charts with x and y. */
import type { Mark } from '../marks/types';
import { axisFormat, formatCompact, linear, logScale, logTicks, niceDomain, niceLogDomain, ticks, type Linear, maxOf } from './math';
import type { BuildContext, Label, Scene, TableData } from './types';

export interface Plot {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export function plotArea(ctx: BuildContext, pad: { left?: number; right?: number; top?: number; bottom?: number } = {}): Plot {
  const left = pad.left ?? 8;
  const top = pad.top ?? 8;
  const right = Math.max(left + 1, ctx.width - (pad.right ?? 8));
  const bottom = Math.max(top + 1, ctx.height - (pad.bottom ?? 8));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

export const gridLine = (points: number[]): Mark => ({ type: 'line', points, width: 1, stroke: 'grid', chrome: true });
export const axisLine = (points: number[]): Mark => ({ type: 'line', points, width: 1, stroke: 'muted', chrome: true });

/* ---- axis titles ---- */

export interface AxisTitles {
  xLabel?: string;
  yLabel?: string;
}

/** Room the titles need: the x title under the tick labels, the y title above the plot where it reads level. */
export const titleRoom = (ctx: BuildContext, titles: AxisTitles) => ({
  top: titles.yLabel ? ctx.metrics.fontSize + 10 : 0,
  bottom: titles.xLabel ? ctx.metrics.fontSize + 8 : 0,
});

export function titleLabels(ctx: BuildContext, plot: Plot, titles: AxisTitles): Label[] {
  const out: Label[] = [];
  if (titles.yLabel) out.push({ x: 0, y: 0, text: titles.yLabel, anchor: 'start', baseline: 'top', kind: 'axis', maxWidth: ctx.width });
  if (titles.xLabel) out.push({ x: (plot.left + plot.right) / 2, y: ctx.height, text: titles.xLabel, anchor: 'middle', baseline: 'bottom', kind: 'axis', maxWidth: plot.width });
  return out;
}

/* ---- value axis ---- */

export interface ValueAxisOptions {
  domain?: [number, number];
  /** Data extent used when no domain is given. */
  data: [number, number];
  zero?: boolean;
  /** Writes every tick. Default: whatever tells the ticks apart. */
  format?: (v: number) => string;
  log?: boolean;
}

export function valueDomain({ domain, data, zero, log }: ValueAxisOptions): [number, number] {
  if (log) return domain && domain[0] > 0 ? domain : niceLogDomain(domain ? [Math.min(data[0], domain[1]), domain[1]] : data);
  if (domain) return domain;
  const lo = zero ? Math.min(0, data[0]) : data[0];
  const hi = zero ? Math.max(0, data[1]) : data[1];
  return niceDomain([lo, hi]);
}

export interface XYOptions extends AxisTitles {
  y: ValueAxisOptions;
  /** Room to leave below for x labels. */
  bottom?: number;
  right?: number;
  top?: number;
}

/** Left value axis with horizontal grid lines. */
export function valueFrame(ctx: BuildContext, options: XYOptions) {
  if (ctx.frame) {
    const { plot, y: domain } = ctx.frame;
    const { log } = options.y;
    const y = (log ? logScale : linear)(domain, [plot.bottom, plot.top]);
    return { plot, y, domain, marks: [] as Mark[], labels: [] as Label[], values: [] as number[], zeroY: log ? plot.bottom : y(Math.max(domain[0], Math.min(domain[1], 0))) };
  }
  const { log } = options.y;
  const domain = valueDomain({ ...options.y, domain: options.y.domain ?? ctx.share?.y });
  const room = titleRoom(ctx, options);
  const count = Math.max(2, Math.floor((ctx.height - room.top - room.bottom) / 48));
  const values = log ? logTicks(domain, count) : ticks(domain, count);
  const format = options.y.format ?? (log ? formatCompact : axisFormat(values));
  const left = Math.ceil(Math.max(maxOf(values.map((v) => ctx.metrics.measure(format(v)))), 0)) + 10;
  const plot = plotArea(ctx, { left, bottom: (options.bottom ?? ctx.metrics.fontSize + 12) + room.bottom, right: options.right, top: (options.top ?? 8) + room.top });
  const y = (log ? logScale : linear)(domain, [plot.bottom, plot.top]);
  const marks: Mark[] = [];
  const labels: Label[] = [];
  for (const v of values) {
    marks.push(gridLine([plot.left, y(v), plot.right, y(v)]));
    labels.push({ x: plot.left - 6, y: y(v), text: format(v), anchor: 'end', baseline: 'middle', kind: 'tick' });
  }
  const zeroY = log ? plot.bottom : y(Math.max(domain[0], Math.min(domain[1], 0)));
  marks.push(axisLine([plot.left, zeroY, plot.right, zeroY]));
  labels.push(...titleLabels(ctx, plot, options));
  return { plot, y, domain, marks, labels, values, zeroY };
}

/**
 * Round numbers along a horizontal scale, as many as fit without their text touching, and how to write them.
 * `format` is the caller's own, if any; otherwise the ticks get just enough digits to tell them apart.
 */
export function ticksX(x: Linear, ctx: BuildContext, format?: (v: number) => string, log = false) {
  const width = Math.abs(x(x.domain[1]) - x(x.domain[0]));
  for (let count = Math.max(2, Math.floor(width / 72)); ; count--) {
    const values = (log ? logTicks : ticks)(x.domain, count);
    const write = format ?? (log ? formatCompact : axisFormat(values));
    const widest = Math.max(0, maxOf(values.map((v) => ctx.metrics.measure(write(v))))) + 8;
    const closest = Math.min(Infinity, ...values.slice(1).map((v, i) => Math.abs(x(v) - x(values[i]))));
    // The caller's format may round two ticks to the same text.
    const distinct = new Set(values.map(write)).size === values.length;
    // A label at the edge is moved inside the chart (`keepInside`), towards its neighbour.
    const place = (v: number) => {
      const half = ctx.metrics.measure(write(v)) / 2;
      return { from: Math.min(x(v) - half, ctx.width - 2 * half), to: Math.max(x(v) + half, 2 * half) };
    };
    const clear = (v: number, next: number) => place(v).to + 4 <= place(next).from;
    if (widest <= closest && distinct && values.every((v, i) => !i || clear(values[i - 1], v))) return { values, write };
    // Round steps only come so far apart; past that, leave some out.
    if (count <= 1) {
      const kept: number[] = [];
      for (const v of values) if (!kept.length || (write(v) !== write(kept[0]) && clear(kept[kept.length - 1], v))) kept.push(v);
      return { values: kept, write };
    }
  }
}

/** Names along an axis: which to show, and how wide each may be before it is shortened. */
export function spacedNames(names: string[], step: number, ctx: BuildContext) {
  const widest = Math.max(0, maxOf(names.map((n) => ctx.metrics.measure(n))));
  // A long name is cut to a readable length rather than pushing out every other name.
  const every = Math.max(1, Math.ceil((Math.min(widest, 96) + 8) / Math.max(step, 1)));
  return { every, maxWidth: every * step - 6 };
}

/** Move labels that would run off the edge back inside, and shorten those wider than the whole chart. */
export function keepInside(labels: Label[], ctx: BuildContext): Label[] {
  return labels.map((l) => {
    if (l.rotate) return l;
    const wide = ctx.metrics.measure(l.text) * (l.kind === 'title' ? 2 : 1);
    const w = Math.min(wide, l.maxWidth ?? Infinity, ctx.width);
    const before = l.anchor === 'end' ? w : l.anchor === 'middle' ? w / 2 : 0;
    const x = Math.max(before, Math.min(ctx.width - w + before, l.x));
    // One already shortened gives up what is past the edge; moving it would push it into its neighbour.
    if (x !== l.x && l.maxWidth !== undefined && wide > l.maxWidth && w - Math.abs(x - l.x) > 24) {
      const kept = w - Math.abs(x - l.x);
      const from = x > l.x ? 0 : ctx.width - kept;
      return { ...l, x: from + (before / w) * kept, maxWidth: kept };
    }
    const maxWidth = wide > ctx.width ? Math.min(l.maxWidth ?? Infinity, ctx.width) : l.maxWidth;
    return x === l.x && maxWidth === l.maxWidth ? l : { ...l, x, maxWidth };
  });
}

/** Labels under the plot for numeric x, with tick marks. */
export function numberAxisX(plot: Plot, x: Linear, ctx: BuildContext, format?: (v: number) => string, log = false) {
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const { values, write } = ticksX(x, ctx, format, log);
  for (const v of values) {
    marks.push(axisLine([x(v), plot.bottom, x(v), plot.bottom + 4]));
    labels.push({ x: x(v), y: plot.bottom + 7, text: write(v), anchor: 'middle', baseline: 'top', kind: 'tick' });
  }
  marks.push(axisLine([plot.left, plot.bottom, plot.right, plot.bottom]));
  return { marks, labels };
}

/** Evenly spaced bands; labels are thinned so they never run into each other. */
export function bandAxisX(plot: Plot, names: string[], ctx: BuildContext) {
  const step = plot.width / Math.max(1, names.length);
  const { every, maxWidth } = spacedNames(names, step, ctx);
  const labels: Label[] = names.flatMap((text, i) =>
    i % every === 0
      ? [{ x: plot.left + step * (i + 0.5), y: plot.bottom + 7, text, anchor: 'middle' as const, baseline: 'top' as const, kind: 'tick' as const, maxWidth }]
      : [],
  );
  return { step, center: (i: number) => plot.left + step * (i + 0.5), labels };
}

export function emptyScene(summary: string, table: TableData = { columns: [], rows: [] }, warnings?: string[]): Scene {
  return { marks: [], labels: [], hits: [], table, summary, empty: true, warnings };
}

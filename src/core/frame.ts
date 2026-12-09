/** Axes, grid and plot area for charts with x and y. */
import type { Mark } from '../marks/types';
import { formatNumber, linear, niceDomain, ticks, type Linear, maxOf } from './math';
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

export interface ValueAxisOptions {
  domain?: [number, number];
  /** Data extent used when no domain is given. */
  data: [number, number];
  zero?: boolean;
  format?: (v: number) => string;
}

export function valueDomain({ domain, data, zero }: ValueAxisOptions): [number, number] {
  if (domain) return domain;
  const lo = zero ? Math.min(0, data[0]) : data[0];
  const hi = zero ? Math.max(0, data[1]) : data[1];
  return niceDomain([lo, hi]);
}

export interface XYOptions {
  y: ValueAxisOptions;
  /** Room to leave below for x labels. */
  bottom?: number;
  right?: number;
  top?: number;
}

/** Left value axis with horizontal grid lines. */
export function valueFrame(ctx: BuildContext, options: XYOptions) {
  const domain = valueDomain(options.y);
  const format = options.y.format ?? formatNumber;
  const count = Math.max(2, Math.floor(ctx.height / 48));
  const values = ticks(domain, count);
  const left = Math.ceil(Math.max(maxOf(values.map((v) => ctx.metrics.measure(format(v)))), 0)) + 10;
  const plot = plotArea(ctx, { left, bottom: options.bottom ?? ctx.metrics.fontSize + 12, right: options.right, top: options.top });
  const y = linear(domain, [plot.bottom, plot.top]);
  const marks: Mark[] = [];
  const labels: Label[] = [];
  for (const v of values) {
    marks.push(gridLine([plot.left, y(v), plot.right, y(v)]));
    labels.push({ x: plot.left - 6, y: y(v), text: format(v), anchor: 'end', baseline: 'middle', kind: 'tick' });
  }
  const zeroY = y(Math.max(domain[0], Math.min(domain[1], 0)));
  marks.push(axisLine([plot.left, zeroY, plot.right, zeroY]));
  return { plot, y, domain, marks, labels, format, zeroY };
}

/** Labels under the plot for numeric x, with tick marks. */
export function numberAxisX(plot: Plot, x: Linear, ctx: BuildContext, format = formatNumber) {
  const marks: Mark[] = [];
  const labels: Label[] = [];
  for (const v of ticks(x.domain, Math.max(2, Math.floor(plot.width / 72)))) {
    marks.push(axisLine([x(v), plot.bottom, x(v), plot.bottom + 4]));
    labels.push({ x: x(v), y: plot.bottom + 7, text: format(v), anchor: 'middle', baseline: 'top', kind: 'tick' });
  }
  marks.push(axisLine([plot.left, plot.bottom, plot.right, plot.bottom]));
  return { marks, labels };
}

/** Evenly spaced bands; labels are thinned so they never run into each other. */
export function bandAxisX(plot: Plot, names: string[], ctx: BuildContext) {
  const step = plot.width / Math.max(1, names.length);
  const widest = Math.max(maxOf(names.map((n) => ctx.metrics.measure(n))), 0) + 8;
  const every = Math.max(1, Math.ceil(widest / Math.max(step, 1)));
  const labels: Label[] = names.flatMap((text, i) =>
    i % every === 0
      ? [{ x: plot.left + step * (i + 0.5), y: plot.bottom + 7, text, anchor: 'middle' as const, baseline: 'top' as const, kind: 'tick' as const }]
      : [],
  );
  return { step, center: (i: number) => plot.left + step * (i + 0.5), labels };
}

export function emptyScene(summary: string, table: TableData = { columns: [], rows: [] }): Scene {
  return { marks: [], labels: [], hits: [], table, summary, empty: true };
}

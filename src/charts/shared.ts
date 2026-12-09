import { dateString, dateTicks, dayNumber, extent, formatDate, formatNumber, isDate, linear, num, ticks, unique, maxOf } from '../core/math';
import { axisLine, type Plot } from '../core/frame';
import type { BuildContext, Label, LegendItem } from '../core/types';
import type { Mark } from '../marks/types';

export type XKind = 'date' | 'number' | 'category';

export interface XValues {
  kind: XKind;
  /** Position along x of each raw value: a day number, the number itself, or the category index. */
  at(value: unknown): number | null;
  format(position: number): string;
  names: string[];
}

export function xValues(raw: unknown[], format?: (v: unknown) => string): XValues {
  const present = raw.filter((v) => v !== null && v !== undefined);
  if (present.length && present.every(isDate)) {
    const days = (present as string[]).map(dayNumber);
    const years = new Set((present as string[]).map((d) => d.slice(0, 4))).size > 1;
    return {
      kind: 'date',
      at: (v) => (isDate(v) ? dayNumber(v) : null),
      format: (p) => (format ? format(dateString(p)) : formatDate(dateString(p), years)),
      names: unique(days).map((d) => dateString(d)),
    };
  }
  if (present.length && present.every((v) => typeof v === 'number')) {
    return { kind: 'number', at: num, format: (p) => (format ? format(p) : formatNumber(p)), names: [] };
  }
  const names = unique(present.map(String));
  const index = new Map(names.map((n, i) => [n, i]));
  return {
    kind: 'category',
    at: (v) => index.get(String(v)) ?? null,
    format: (p) => (format ? format(names[p]) : (names[p] ?? '')),
    names,
  };
}

/** A horizontal position scale over x values, with its axis. */
export function xScale(x: XValues, positions: number[], plot: Plot, ctx: BuildContext, domain?: [number, number]) {
  const marks: Mark[] = [axisLine([plot.left, plot.bottom, plot.right, plot.bottom])];
  const labels: Label[] = [];
  const found = domain ?? extent(positions) ?? [0, 1];
  const inset = x.kind === 'category' ? plot.width / Math.max(2, x.names.length * 2) : 4;
  const scale = linear(found, [plot.left + inset, plot.right - inset]);
  let wanted: { at: number; label: string }[];
  const room = Math.max(2, Math.floor(plot.width / 72));
  if (x.kind === 'date') wanted = dateTicks(found, room).map((t) => ({ at: t.day, label: t.label }));
  else if (x.kind === 'number') wanted = ticks(found, room).map((v) => ({ at: v, label: x.format(v) }));
  else {
    const widest = Math.max(maxOf(x.names.map((_, i) => ctx.metrics.measure(x.format(i)))), 0) + 10;
    const step = (plot.right - plot.left) / Math.max(1, x.names.length);
    const every = Math.max(1, Math.ceil(widest / step));
    wanted = x.names.map((_, i) => ({ at: i, label: x.format(i) })).filter((_, i) => i % every === 0);
  }
  for (const t of wanted) {
    const px = scale(t.at);
    const half = ctx.metrics.measure(t.label) / 2;
    marks.push(axisLine([px, plot.bottom, px, plot.bottom + 4]));
    const anchor = px - half < 0 ? 'start' : px + half > ctx.width ? 'end' : 'middle';
    labels.push({ x: px, y: plot.bottom + 7, text: t.label, anchor, baseline: 'top', kind: 'tick' });
  }
  return { scale, marks, labels };
}

export interface Group<T> {
  name: string;
  items: T[];
  index: number;
}

export function groups<T>(data: T[], by: ((d: T, i: number) => unknown) | null): Group<T>[] {
  if (!by) return data.length ? [{ name: '', items: data, index: 0 }] : [];
  const map = new Map<string, T[]>();
  data.forEach((d, i) => {
    const key = String(by(d, i));
    let list = map.get(key);
    if (!list) map.set(key, (list = []));
    list.push(d);
  });
  return [...map].map(([name, items], index) => ({ name, items, index }));
}

export const seriesColor = (i: number) => `series-${i}`;

export function seriesLegend(names: string[], symbol: LegendItem['symbol'] = 'square'): LegendItem[] | undefined {
  if (names.length < 2) return undefined;
  return names.map((label, i) => ({ label, color: seriesColor(i), symbol, pattern: symbol === 'square' ? 'auto' : 'none' }));
}

export const describe = (label: string, count: number, thing: string, extra = '') =>
  `${label}. ${count} ${thing}${count === 1 ? '' : 's'}${extra}.`;

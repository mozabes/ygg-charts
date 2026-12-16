import { axisFormat, dateString, dateTicks, extent, formatCompact, formatDate, formatNumber, formatTime, hasOffset, linear, logScale, logTicks, looksLikeTime, num, parseTime, ticks, timeString, unique, maxOf, minOf, type Accessor } from '../core/math';
import { axisLine, spacedNames, ticksX, type Plot } from '../core/frame';
import type { BuildContext, Label, LegendItem, Scene, XAxis } from '../core/types';
import { clipHits, clipLabels, clipMarks } from '../marks/clip';
import type { Mark } from '../marks/types';

export type XKind = 'date' | 'number' | 'category';

/** Props of charts whose axes can be named. */
export interface AxisLabelProps {
  /** Title of the x values' axis, with its unit. */
  xLabel?: string;
  /** Title of the y values' axis, with its unit. */
  yLabel?: string;
}

/** Props of charts that can let a reader pick a stretch of x. */
export interface ZoomProps {
  /** Scroll the wheel or pinch to zoom at the pointer, drag across the plot to pick a stretch, or press + and −. Scroll sideways (or Shift and the wheel) to move along. Double-click, 0 or the button resets it. */
  zoom?: boolean;
  /** The stretch of x now shown, as the data writes it, or null for all of it. */
  onRangeChange?(range: [string | number, string | number] | null): void;
}

/** Props of charts that can be drawn once per group, on shared scales. */
export interface FacetProps<T = any> {
  /** Small multiples: one panel per value, all on the same scales. */
  facet?: Accessor<T>;
  /** Panels per row. Default: as many as fit. */
  columns?: number;
}

export interface XValues {
  kind: XKind;
  /** Some values have a time of day. */
  times: boolean;
  /** Position along x of each raw value: a day number, the number itself, or the category index. */
  at(value: unknown): number | null;
  format(position: number): string;
  raw(position: number): string | number;
  names: string[];
}

export function xValues(raw: unknown[], format?: (v: unknown) => string): XValues {
  const present = raw.filter((v) => v !== null && v !== undefined);
  if (present.length && present.every(looksLikeTime)) {
    const days = present.map(parseTime).filter((d): d is number => d !== null);
    if (days.length) {
      const times = days.some((d) => !Number.isInteger(d));
      const zone = times && present.some(hasOffset) ? ' UTC' : '';
      const [lo, hi] = extent(days)!;
      const years = dateString(lo).slice(0, 4) !== dateString(hi).slice(0, 4);
      return {
        kind: 'date',
        times,
        at: parseTime,
        format: (p) => (format ? format(timeString(p)) : times ? `${formatTime(p, years)}${zone}` : formatDate(dateString(p), years)),
        raw: (p) => (times ? timeString(p) : dateString(Math.round(p))),
        names: unique(days).map(timeString),
      };
    }
  }
  if (present.length && present.every((v) => typeof v === 'number')) {
    return { kind: 'number', times: false, at: num, format: (p) => (format ? format(p) : formatNumber(p)), raw: (p) => p, names: [] };
  }
  const names = unique(present.map(String));
  const index = new Map(names.map((n, i) => [n, i]));
  return {
    kind: 'category',
    times: false,
    at: (v) => index.get(String(v)) ?? null,
    format: (p) => (format ? format(names[p]) : (names[p] ?? '')),
    raw: (p) => names[Math.round(p)] ?? '',
    names,
  };
}

/** A horizontal position scale over x values, with its axis. */
export function xScale(x: XValues, positions: number[], plot: Plot, ctx: BuildContext, domain?: [number, number], log = false) {
  const marks: Mark[] = [axisLine([plot.left, plot.bottom, plot.right, plot.bottom])];
  const labels: Label[] = [];
  const found = ctx.frame?.x ?? ctx.range ?? domain ?? ctx.share?.x ?? extent(positions) ?? [0, 1];
  const inset = x.kind === 'category' ? plot.width / Math.max(2, x.names.length * 2) : 4;
  const scale = (log ? logScale : linear)(found, [plot.left + inset, plot.right - inset]);
  const axis: XAxis | undefined = x.kind === 'category' ? undefined : { left: plot.left + inset, right: plot.right - inset, invert: scale.invert, raw: x.raw };
  if (ctx.frame) return { scale, marks: [] as Mark[], labels, domain: found, axis };
  let widest: number | undefined;
  let wanted: { at: number; label: string }[];
  const room = Math.max(2, Math.floor(plot.width / 72));
  if (x.kind === 'date') wanted = dateTicks(found, room, x.times).map((t) => ({ at: t.day, label: t.label }));
  else if (x.kind === 'number') {
    const own = x.format(found[1]) !== formatNumber(found[1]);
    const { values, write } = ticksX(scale, ctx, own ? x.format : undefined, log);
    wanted = values.map((v) => ({ at: v, label: write(v) }));
  } else {
    const names = x.names.map((_, i) => x.format(i));
    const { every, maxWidth } = spacedNames(names, plot.width / Math.max(1, names.length), ctx);
    widest = maxWidth;
    wanted = x.names.map((_, i) => ({ at: i, label: x.format(i) })).filter((_, i) => i % every === 0);
  }
  for (const t of wanted) {
    const px = scale(t.at);
    marks.push(axisLine([px, plot.bottom, px, plot.bottom + 4]));
    labels.push({ x: px, y: plot.bottom + 7, text: t.label, anchor: 'middle', baseline: 'top', kind: 'tick', maxWidth: widest });
  }
  return { scale, marks, labels, domain: found, axis };
}

/** How much of x one bar stands for: a category, or the smallest step between dates or numbers. */
export function slotSize(x: XValues, positions: number[]): number {
  if (x.kind === 'category') return 1;
  const sorted = unique(positions).sort((a, b) => a - b);
  const steps = sorted.slice(1).map((p, i) => p - sorted[i]);
  return steps.length ? minOf(steps) : 1;
}

/** Cut a scene to its plot, when its axes show less than the data. */
export function trim(scene: Scene, plot: Plot, when: boolean, hold = true): Scene {
  if (!when) return scene;
  return { ...scene, marks: clipMarks(scene.marks, plot), hits: clipHits(scene.hits, plot, hold), labels: clipLabels(scene.labels, plot) };
}

/** "2 rows share x "A"; their values were added together." */
export const mergedWarning = (names: string[], what = 'the values were added together') => {
  const some = unique(names);
  return `${names.length} more row${names.length === 1 ? '' : 's'} repeat${names.length === 1 ? 's' : ''} ${some.slice(0, 3).map((n) => `"${n}"`).join(', ')}${some.length > 3 ? ` and ${some.length - 3} others` : ''}; ${what}. Combine the rows yourself if that is not what you want.`;
};

export interface Group<T> {
  name: string;
  items: T[];
  index: number;
}

/** Rows split by series. `names` fixes the order and keeps empty series, so colours agree between panels. */
export function groups<T>(data: T[], by: ((d: T, i: number) => unknown) | null, names?: string[]): Group<T>[] {
  if (!by) return data.length ? [{ name: '', items: data, index: 0 }] : [];
  const map = new Map<string, T[]>(names?.map((n) => [n, []]));
  data.forEach((d, i) => {
    const key = String(by(d, i));
    let list = map.get(key);
    if (!list) map.set(key, (list = []));
    list.push(d);
  });
  return [...map].map(([name, items], index) => ({ name, items, index }));
}

/** A name just outside a circle, kept to the room there is between the circle and the edge of the chart. */
export function rimLabel(cx: number, cy: number, radius: number, angle: number, text: string, ctx: BuildContext): Label {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const x = cx + radius * c;
  const anchor = Math.abs(c) < 0.12 ? 'middle' : c > 0 ? 'start' : 'end';
  return {
    x,
    y: cy + radius * s,
    text,
    anchor,
    baseline: s < -0.8 ? 'bottom' : s > 0.8 ? 'top' : 'middle',
    kind: 'label',
    maxWidth: Math.max(12, anchor === 'middle' ? ctx.width : anchor === 'start' ? ctx.width - x : x),
  };
}

/** Room beside a circle for its names: enough for short ones, and never so much that the circle vanishes. */
export const rimRoom = (names: string[], ctx: BuildContext) => Math.min(ctx.width * 0.22, Math.max(0, maxOf(names.map((n) => ctx.metrics.measure(n)))));

export const seriesColor = (i: number) => `series-${i}`;

export function seriesLegend(names: string[], symbol: LegendItem['symbol'] = 'square'): LegendItem[] | undefined {
  if (names.length < 2) return undefined;
  return names.map((label, i) => ({ label, color: seriesColor(i), symbol, pattern: symbol === 'square' ? 'auto' : 'none' }));
}

export const describe = (label: string, count: number, thing: string, extra = '') =>
  `${label}. ${count} ${thing}${count === 1 ? '' : 's'}${extra}.`;

/** A share from 0 to 1. One that isn't nothing never reads as 0%. */
export const percent = (v: number) => {
  const p = Math.abs(v) * 100;
  return `${v < 0 ? '−' : ''}${p > 0 && p < 1 ? Number(p.toPrecision(1)) : Math.round(p)}%`;
};

/** Donut/pie, rose, progress rings, gauge and radar. */
import { emptyScene } from '../core/frame';
import { accessor, axisFormat, clamp, formatNumber, niceDomain, num, sum, ticks, unique, type Accessor, maxOf } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import { arcBand, arcPoints, bandOutline } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { describe, groups, rimLabel, rimRoom, seriesColor, seriesLegend } from './shared';

const TAU = Math.PI * 2;
const TOP = -Math.PI / 2;
const square = (width: number) => Math.min(width, 280);

export interface PartsProps<T = any> extends CommonProps {
  data: T[];
  /** Default `"label"`. */
  name?: Accessor<T>;
  /** Default `"value"`. */
  value?: Accessor<T>;
  formatValue?: (v: number) => string;
}

function parts(props: PartsProps) {
  const name = accessor(props.name, 'label');
  const value = accessor(props.value, 'value');
  return (props.data ?? []).map((d, i) => ({ name: String(name(d, i)), v: Math.max(0, num(value(d, i)) ?? 0), datum: d as unknown }));
}

export interface DonutProps<T = any> extends PartsProps<T> {
  /** Hole size from 0 (a pie) to 0.9. */
  hole?: number;
  /** Large text in the hole, and a line under it. */
  center?: string;
  centerNote?: string;
}

/** Shares of a whole can't be negative. */
const negatives = (props: PartsProps) => {
  const value = accessor(props.value, 'value');
  const n = (props.data ?? []).filter((d, i) => (num(value(d, i)) ?? 0) < 0).length;
  return n ? [`${n} negative value${n === 1 ? ' is' : 's are'} drawn as nothing: a part of a whole can't be negative. Use a BarChart.`] : undefined;
};

function buildDonut(props: DonutProps, ctx: BuildContext): Scene {
  const rows = parts(props);
  const total = sum(rows.map((r) => r.v));
  if (!total) return emptyScene(`${props.label}. No data.`, undefined, negatives(props));
  const format = props.formatValue ?? formatNumber;
  const percent = (v: number) => `${Math.round((v / total) * 100)}%`;
  const cx = ctx.width / 2;
  const cy = ctx.height / 2;
  const outer = Math.max(4, Math.min(cx, cy) - 4);
  const inner = outer * clamp(props.hole ?? 0.62, 0, 0.9);
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  let angle = TOP;
  rows.forEach((r, i) => {
    if (!r.v) return;
    const sweep = (r.v / total) * TAU;
    const { top, bottom } = arcBand(cx, cy, inner, outer, angle, angle + sweep);
    marks.push({ type: 'band', top, bottom, fill: seriesColor(i), series: i, pattern: 'auto', value: r.v / total, key: r.name });
    // A surface-coloured edge keeps neighbouring slices apart.
    marks.push({ type: 'line', points: [cx + inner * Math.cos(angle), cy + inner * Math.sin(angle), cx + outer * Math.cos(angle), cy + outer * Math.sin(angle)], width: 2, stroke: 'surface' });
    const mid = angle + sweep / 2;
    const at = (inner + outer) / 2;
    const text = percent(r.v);
    if (sweep * at > ctx.metrics.measure(text) + 8 && outer - inner > ctx.metrics.fontSize + 4) {
      labels.push({ x: cx + at * Math.cos(mid), y: cy + at * Math.sin(mid), text, anchor: 'middle', baseline: 'middle', kind: 'value', inverted: true });
    }
    hits.push({ x: cx + at * Math.cos(mid), y: cy + at * Math.sin(mid), polygon: bandOutline(top, bottom), radius: 8, title: r.name, amount: r.v, rows: [{ label: percent(r.v), value: format(r.v), color: seriesColor(i) }], datum: r.datum });
    angle += sweep;
  });
  if (inner > 24) {
    if (props.center) labels.push({ x: cx, y: cy, text: props.center, anchor: 'middle', baseline: props.centerNote ? 'bottom' : 'middle', kind: 'title' });
    if (props.centerNote) labels.push({ x: cx, y: cy + 4, text: props.centerNote, anchor: 'middle', baseline: 'top' });
  }
  return {
    marks,
    labels,
    hits,
    legend: seriesLegend(rows.map((r) => r.name)),
    table: { columns: ['Part', 'Value', 'Share'], rows: rows.map((r) => [r.name, format(r.v), percent(r.v)]) },
    summary: describe(props.label, rows.length, 'part', `, total ${format(total)}`),
    warnings: negatives(props),
  };
}

function buildRose(props: PartsProps, ctx: BuildContext): Scene {
  const rows = parts(props);
  const max = Math.max(maxOf(rows.map((r) => r.v)), 0);
  if (!max) return emptyScene(`${props.label}. No data.`, undefined, negatives(props));
  const format = props.formatValue ?? formatNumber;
  const cx = ctx.width / 2;
  const cy = ctx.height / 2;
  const radius = Math.max(8, Math.min(cx - rimRoom(rows.map((r) => r.name), ctx) - 8, cy - ctx.metrics.fontSize - 10));
  const sweep = TAU / rows.length;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  for (const f of [1 / 3, 2 / 3, 1]) marks.push({ type: 'line', points: arcPoints(cx, cy, radius * f, 0, TAU), width: 1, stroke: 'grid', chrome: true });
  const hits: Hit[] = rows.map((r, i) => {
    // Area, not radius, follows the value.
    const outer = radius * Math.sqrt(r.v / max);
    const a0 = TOP + sweep * i;
    const { top, bottom } = arcBand(cx, cy, 0, outer, a0 + 0.01, a0 + sweep - 0.01);
    marks.push({ type: 'band', top, bottom, fill: seriesColor(0), opacity: 0.85, pattern: 'auto', stroke: 'ink', strokeWidth: 0.75, value: r.v / max, key: r.name });
    const mid = a0 + sweep / 2;
    labels.push(rimLabel(cx, cy, radius + 6, mid, r.name, ctx));
    return { x: cx + (outer / 2) * Math.cos(mid), y: cy + (outer / 2) * Math.sin(mid), polygon: bandOutline(...(Object.values(arcBand(cx, cy, 0, radius, a0, a0 + sweep)) as [number[], number[]])), title: r.name, amount: r.v, rows: [{ label: 'Value', value: format(r.v) }], datum: r.datum };
  });
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Name', 'Value'], rows: rows.map((r) => [r.name, format(r.v)]) },
    summary: describe(props.label, rows.length, 'petal'),
    warnings: negatives(props),
  };
}

export interface RingsProps<T = any> extends CommonProps {
  /** `{ label, value, max? }`, outermost first. */
  data: T[];
  max?: number;
  formatValue?: (v: number) => string;
}

function buildRings(props: RingsProps, ctx: BuildContext): Scene {
  const rows = ((props.data ?? []) as { label: string; value: number; max?: number }[]).filter((r) => num(r.value) !== null);
  const beyond = rows.filter((r) => r.value < 0 || r.value > (r.max ?? props.max ?? 100)).map((r) => `"${r.label}"`);
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const cx = ctx.width / 2;
  const cy = ctx.height / 2;
  const outer = Math.max(8, Math.min(cx, cy) - 3);
  const thickness = Math.min(22, (outer * 0.75) / rows.length);
  const marks: Mark[] = [];
  const hits: Hit[] = rows.map((r, i) => {
    const max = r.max ?? props.max ?? 100;
    const fraction = clamp(max ? r.value / max : 0, 0, 1);
    const o = outer - i * (thickness + 3);
    const inner = Math.max(0, o - thickness);
    marks.push({ type: 'band', ...arcBand(cx, cy, inner, o, TOP, TOP + TAU), fill: seriesColor(i), opacity: 0.18, chrome: true });
    if (fraction > 0) marks.push({ type: 'band', ...arcBand(cx, cy, inner, o, TOP, TOP + TAU * fraction), fill: seriesColor(i), series: i, value: fraction, pattern: 'auto', key: r.label });
    return {
      x: cx,
      y: cy - (inner + o) / 2,
      polygon: bandOutline(...(Object.values(arcBand(cx, cy, inner, o, TOP, TOP + TAU - 0.001)) as [number[], number[]])),
      radius: thickness / 2,
      title: r.label,
      amount: r.value, rows: [{ label: `of ${format(max)}`, value: format(r.value), color: seriesColor(i) }],
      datum: r,
    };
  });
  return {
    marks,
    labels: [],
    hits,
    legend: rows.map((r, i) => ({ label: `${r.label} ${Math.round(clamp(r.value / (r.max ?? props.max ?? 100), 0, 1) * 100)}%`, color: seriesColor(i), pattern: 'auto' })),
    table: { columns: ['Name', 'Value', 'Max'], rows: rows.map((r) => [r.label, format(r.value), format(r.max ?? props.max ?? 100)]) },
    summary: describe(props.label, rows.length, 'ring'),
    warnings: beyond.length ? [`${beyond.slice(0, 3).join(', ')} ${beyond.length === 1 ? 'is' : 'are'} off the scale, so the ring is drawn full or empty. \`max\` sets the scale.`] : undefined,
  };
}

export interface GaugeProps extends CommonProps {
  value: number | null;
  min?: number;
  max?: number;
  target?: number;
  /** Written under the number. */
  unit?: string;
  formatValue?: (v: number) => string;
}

function buildGauge(props: GaugeProps, ctx: BuildContext): Scene {
  const value = num(props.value);
  if (value === null) return emptyScene(`${props.label}. No data.`);
  const min = props.min ?? 0;
  const max = props.max ?? 100;
  const format = props.formatValue ?? formatNumber;
  const start = Math.PI * 0.8;
  const sweep = Math.PI * 1.4;
  const cx = ctx.width / 2;
  const radius = Math.max(8, Math.min(cx - 4, (ctx.height - ctx.metrics.fontSize - 14) / (1 + Math.sin(0.2 * Math.PI))));
  const cy = radius + 4;
  const fraction = (v: number) => clamp((v - min) / (max - min || 1), 0, 1);
  const at = (v: number) => start + sweep * fraction(v);
  const inner = radius * 0.76;
  const marks: Mark[] = [{ type: 'band', ...arcBand(cx, cy, inner, radius, start, start + sweep), fill: 'grid', chrome: true }];
  if (fraction(value) > 0) marks.push({ type: 'band', ...arcBand(cx, cy, inner, radius, start, at(value)), fill: seriesColor(0), pattern: 'auto', value: fraction(value), key: 'value' });
  const ray = (a: number, from: number, to: number) => [cx + from * Math.cos(a), cy + from * Math.sin(a), cx + to * Math.cos(a), cy + to * Math.sin(a)];
  for (let i = 0; i <= 20; i++) {
    const a = start + (sweep * i) / 20;
    marks.push({ type: 'line', points: ray(a, inner - (i % 5 ? 5 : 9), inner - 2), width: 1, stroke: 'muted', chrome: true });
  }
  if (props.target !== undefined) marks.push({ type: 'line', points: ray(at(props.target), inner - 3, radius + 3), width: 3, stroke: 'ink' });
  const labels: Label[] = [
    { x: cx, y: cy, text: format(value), anchor: 'middle', baseline: 'bottom', kind: 'title' },
    { x: cx + radius * Math.cos(start), y: cy + radius * Math.sin(start) + 4, text: format(min), anchor: 'start', baseline: 'top' },
    { x: cx + radius * Math.cos(start + sweep), y: cy + radius * Math.sin(start + sweep) + 4, text: format(max), anchor: 'end', baseline: 'top' },
  ];
  if (props.unit) labels.push({ x: cx, y: cy + 4, text: props.unit, anchor: 'middle', baseline: 'top' });
  return {
    marks,
    labels,
    hits: [{ x: cx + ((inner + radius) / 2) * Math.cos(at(value)), y: cy + ((inner + radius) / 2) * Math.sin(at(value)), title: props.label, rows: [{ label: 'Value', value: format(value) }, ...(props.target === undefined ? [] : [{ label: 'Target', value: format(props.target) }])], datum: value }],
    table: { columns: ['Value', 'Min', 'Max'], rows: [[format(value), format(min), format(max)]] },
    warnings: value < min || value > max ? [`${format(value)} is off the scale of ${format(min)} to ${format(max)}, so the dial is drawn ${value > max ? 'full' : 'empty'}. \`min\` and \`max\` set the scale.`] : undefined,
    summary: `${props.label}: ${format(value)}${props.unit ? ` ${props.unit}` : ''}, on a scale from ${format(min)} to ${format(max)}.`,
  };
}

export interface RadarProps<T = any> extends CommonProps {
  /** One row per axis and series. */
  data: T[];
  /** Default `"axis"`. */
  axis?: Accessor<T>;
  value?: Accessor<T>;
  series?: Accessor<T>;
  max?: number;
  formatValue?: (v: number) => string;
}

function buildRadar(props: RadarProps, ctx: BuildContext): Scene {
  const getAxis = accessor(props.axis, 'axis');
  const getValue = accessor(props.value, 'value');
  const data = props.data ?? [];
  const axes = unique(data.map((d, i) => String(getAxis(d, i))));
  const sets = groups(data, props.series ? accessor(props.series, 'series') : null);
  if (axes.length < 3) return emptyScene(`${props.label}. A radar chart needs at least three axes.`);
  const format = props.formatValue ?? formatNumber;
  const values = sets.map((s) => new Map(s.items.map((d, i) => [String(getAxis(d, i)), num(getValue(d, i))])));
  const repeated = sets.flatMap((s, k) => (values[k].size < s.items.length ? [s.name || 'the data'] : []));
  const max = props.max ?? niceDomain([0, maxOf(values.flatMap((m) => [...m.values()].map((v) => v ?? 0)))])[1];
  const cx = ctx.width / 2;
  const cy = ctx.height / 2;
  const radius = Math.max(8, Math.min(cx - rimRoom(axes, ctx) - 8, cy - ctx.metrics.fontSize - 10));
  const angle = (i: number) => TOP + (TAU * i) / axes.length;
  const top = max > 0 ? max : 1;
  const at = (i: number, v: number) => {
    const r = radius * clamp(v / top, 0, 1);
    return [cx + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))];
  };
  const outside = values.reduce((n, m) => n + [...m.values()].filter((v) => v !== null && (v > top || v < 0)).length, 0);
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const rungs = ticks([0, max], 4).slice(1);
  const write = props.formatValue ?? axisFormat(rungs);
  // A small radar has room for only some of the numbers.
  const every = Math.ceil((ctx.metrics.fontSize + 2) / (radius / Math.max(1, rungs.length)));
  for (const [k, v] of rungs.entries()) {
    marks.push({ type: 'line', points: [...axes.flatMap((_, i) => at(i, v)), ...at(0, v)], width: 1, stroke: 'grid', chrome: true });
    if ((rungs.length - 1 - k) % every === 0) labels.push({ x: cx + 3, y: at(0, v)[1], text: write(v), anchor: 'start', baseline: 'middle' });
  }
  axes.forEach((name, i) => {
    marks.push({ type: 'line', points: [cx, cy, ...at(i, max)], width: 1, stroke: 'grid', chrome: true });
    labels.push(rimLabel(cx, cy, radius + 8, angle(i), name, ctx));
  });
  sets.forEach((set, s) => {
    const outline = axes.flatMap((name, i) => at(i, values[s].get(name) ?? 0));
    marks.push({ type: 'polygon', points: outline, fill: seriesColor(s), opacity: 0.18, series: s, key: set.name });
    marks.push({ type: 'line', points: [...outline, outline[0], outline[1]], width: ctx.metrics.lineWidth, stroke: seriesColor(s), series: s, dash: s % 2 ? [6, 3] : undefined, key: set.name });
    axes.forEach((_, i) => marks.push({ type: 'point', x: outline[i * 2], y: outline[i * 2 + 1], r: 3, fill: seriesColor(s), series: s }));
  });
  return {
    marks,
    labels,
    hits: axes.map((name, i) => {
      const [x, y] = at(i, values[0].get(name) ?? 0);
      return { x, y, title: name, amount: sets.map((_, s) => values[s].get(name) ?? NaN), rows: sets.map((set, s) => ({ label: set.name || 'Value', value: values[s].get(name) == null ? '—' : format(values[s].get(name)!), color: seriesColor(s) })) };
    }),
    legend: seriesLegend(sets.map((s) => s.name), 'line'),
    table: { columns: ['Axis', ...sets.map((s) => s.name || 'Value')], rows: axes.map((a) => [a, ...values.map((m) => (m.get(a) == null ? '—' : format(m.get(a)!)))]) },
    summary: describe(props.label, sets.length, 'shape', ` over ${axes.length} axes`),
    warnings: [
      ...(repeated.length ? [`${repeated.slice(0, 3).join(', ')} ${repeated.length === 1 ? 'has' : 'have'} more than one row for the same axis; only the last is drawn.`] : []),
      ...(outside ? [`${outside} value${outside === 1 ? ' is' : 's are'} off the scale of 0 to ${format(top)} and drawn at its edge.`] : []),
    ],
  };
}

export const donutDef: ChartDef<DonutProps> = { name: 'DonutChart', build: buildDonut, defaultHeight: square };
export const roseDef: ChartDef<PartsProps> = { name: 'RoseChart', build: buildRose, defaultHeight: (w) => Math.min(w, 320) };
export const ringsDef: ChartDef<RingsProps> = { name: 'ProgressRings', build: buildRings, defaultHeight: (w) => Math.min(w, 220) };
export const gaugeDef: ChartDef<GaugeProps> = { name: 'Gauge', build: buildGauge, defaultHeight: (w) => Math.min(Math.round(w * 0.78), 200) };
export const radarDef: ChartDef<RadarProps> = { name: 'RadarChart', build: buildRadar, defaultHeight: (w) => Math.min(w, 320) };

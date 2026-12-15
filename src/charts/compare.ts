/** Dumbbell, slope and bullet. */
import { axisLine, emptyScene, gridLine, plotArea, ticksX, titleLabels, titleRoom } from '../core/frame';
import { accessor, axisFormat, extent, formatNumber, linear, niceDomain, num, ticks, type Accessor, maxOf } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, seriesColor } from './shared';

export interface PairProps<T = any> extends CommonProps {
  data: T[];
  /** Default `"label"`. */
  name?: Accessor<T>;
  /** Default `"start"`. */
  start?: Accessor<T>;
  /** Default `"end"`. */
  end?: Accessor<T>;
  startLabel?: string;
  endLabel?: string;
  formatValue?: (v: number) => string;
}

export interface DumbbellProps<T = any> extends PairProps<T> {
  /** Title of the value axis, with its unit. */
  xLabel?: string;
}

function pairs(props: PairProps) {
  const name = accessor(props.name, 'label');
  const start = accessor(props.start, 'start');
  const end = accessor(props.end, 'end');
  return (props.data ?? []).flatMap((d, i) => {
    const a = num(start(d, i));
    const b = num(end(d, i));
    return a === null || b === null ? [] : [{ name: String(name(d, i)), a, b, datum: d as unknown }];
  });
}

const pairTable = (rows: ReturnType<typeof pairs>, props: PairProps, format: (v: number) => string) => ({
  columns: ['Name', props.startLabel ?? 'Start', props.endLabel ?? 'End'],
  rows: rows.map((r) => [r.name, format(r.a), format(r.b)]),
});

const pairReadout = (r: ReturnType<typeof pairs>[number], props: PairProps, format: (v: number) => string) => [
  { label: props.startLabel ?? 'Start', value: format(r.a), color: seriesColor(1) },
  { label: props.endLabel ?? 'End', value: format(r.b), color: seriesColor(0) },
];

function buildDumbbell(props: DumbbellProps, ctx: BuildContext): Scene {
  const rows = pairs(props);
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const left = Math.min(ctx.width * 0.4, maxOf(rows.map((r) => ctx.metrics.measure(r.name))) + 12);
  const titles = { xLabel: props.xLabel };
  const plot = plotArea(ctx, { left, bottom: ctx.metrics.fontSize + 12 + titleRoom(ctx, titles).bottom, right: 14 });
  const x = linear(niceDomain(extent(rows.flatMap((r) => [r.a, r.b]))!), [plot.left + 6, plot.right]);
  const step = plot.height / rows.length;
  const marks: Mark[] = [];
  const labels: Label[] = titleLabels(ctx, plot, titles);
  const { values, write } = ticksX(x, ctx, props.formatValue);
  for (const v of values) {
    marks.push(gridLine([x(v), plot.top, x(v), plot.bottom]));
    labels.push({ x: x(v), y: plot.bottom + 7, text: write(v), anchor: 'middle', baseline: 'top' });
  }
  const r = ctx.metrics.pointSize * 1.4;
  const hits: Hit[] = rows.map((row, i) => {
    const y = plot.top + step * (i + 0.5);
    labels.push({ x: plot.left - 8, y, text: row.name, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: left - 8 });
    marks.push({ type: 'line', points: [x(row.a), y, x(row.b), y], width: 3, stroke: 'muted', opacity: 0.55, key: row.name });
    marks.push({ type: 'point', x: x(row.a), y, r, symbol: 'ring', stroke: seriesColor(1), series: 1, key: `${row.name}a` });
    marks.push({ type: 'point', x: x(row.b), y, r, fill: seriesColor(0), key: `${row.name}b` });
    return { x: x(row.b), y, box: [plot.left, y - step / 2, plot.width, step], title: row.name, rows: pairReadout(row, props, format), datum: row.datum };
  });
  return {
    marks,
    labels,
    hits,
    legend: [
      { label: props.startLabel ?? 'Start', color: seriesColor(1), symbol: 'ring' },
      { label: props.endLabel ?? 'End', color: seriesColor(0), symbol: 'circle' },
    ],
    table: pairTable(rows, props, format),
    summary: describe(props.label, rows.length, 'pair'),
  };
}

/** Nudge labels apart vertically so none overlap. */
function spread(ys: number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let i = 0; i < order.length; i++) order[i].y = Math.max(order[i].y, i ? order[i - 1].y + gap : lo);
  for (let i = order.length - 1; i >= 0; i--) order[i].y = Math.min(order[i].y, i < order.length - 1 ? order[i + 1].y - gap : hi);
  const out = new Array<number>(ys.length);
  for (const o of order) out[o.i] = o.y;
  return out;
}

function buildSlope(props: PairProps, ctx: BuildContext): Scene {
  const rows = pairs(props);
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const texts = rows.map((r) => ({ a: `${r.name} ${format(r.a)}`, b: `${format(r.b)} ${r.name}` }));
  const side = Math.min(ctx.width * 0.32, maxOf(texts.map((t) => ctx.metrics.measure(t.a))) + 14);
  const plot = plotArea(ctx, { left: side, right: side, top: ctx.metrics.fontSize + 14, bottom: 8 });
  const found = extent(rows.flatMap((r) => [r.a, r.b]))!;
  const y = linear(found, [plot.bottom, plot.top]);
  const gap = ctx.metrics.fontSize + 3;
  const leftY = spread(rows.map((r) => y(r.a)), gap, plot.top, plot.bottom);
  const rightY = spread(rows.map((r) => y(r.b)), gap, plot.top, plot.bottom);
  const marks: Mark[] = [axisLine([plot.left, plot.top, plot.left, plot.bottom]), axisLine([plot.right, plot.top, plot.right, plot.bottom])];
  const labels: Label[] = [
    { x: plot.left, y: 2, text: props.startLabel ?? 'Start', anchor: 'middle', baseline: 'top', kind: 'label' },
    { x: plot.right, y: 2, text: props.endLabel ?? 'End', anchor: 'middle', baseline: 'top', kind: 'label' },
  ];
  const hits: Hit[] = rows.map((r, i) => {
    const color = r.b > r.a ? 'positive' : r.b < r.a ? 'negative' : 'muted';
    marks.push({ type: 'line', points: [plot.left, y(r.a), plot.right, y(r.b)], width: ctx.metrics.lineWidth, stroke: color, dash: r.b < r.a ? [7, 3] : undefined, key: r.name });
    for (const [px, v] of [[plot.left, r.a], [plot.right, r.b]]) marks.push({ type: 'point', x: px, y: y(v), r: 3.5, fill: color, key: `${r.name}${px}` });
    labels.push({ x: plot.left - 8, y: leftY[i], text: texts[i].a, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: side - 8 });
    labels.push({ x: plot.right + 8, y: rightY[i], text: texts[i].b, anchor: 'start', baseline: 'middle', kind: 'label', maxWidth: side - 8 });
    return { x: (plot.left + plot.right) / 2, y: (y(r.a) + y(r.b)) / 2, polygon: [plot.left, y(r.a) - 5, plot.right, y(r.b) - 5, plot.right, y(r.b) + 5, plot.left, y(r.a) + 5], title: r.name, rows: pairReadout(r, props, format), datum: r.datum };
  });
  return { marks, labels, hits, table: pairTable(rows, props, format), summary: describe(props.label, rows.length, 'line') };
}

export interface BulletProps<T = any> extends CommonProps {
  /** `{ label, value, target?, ranges?: number[], max? }` */
  data: T[];
  formatValue?: (v: number) => string;
}

interface BulletRow {
  label: string;
  value: number;
  target?: number;
  ranges?: number[];
  max?: number;
}

function buildBullet(props: BulletProps, ctx: BuildContext): Scene {
  const rows = ((props.data ?? []) as BulletRow[]).filter((r) => num(r.value) !== null).map((r) => ({ ...r, label: String(r.label) }));
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const left = Math.min(ctx.width * 0.35, maxOf(rows.map((r) => ctx.metrics.measure(r.label))) + 12);
  const step = ctx.height / rows.length;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = rows.map((r, i) => {
    const max = r.max ?? Math.max(r.value, r.target ?? 0, ...(r.ranges ?? []));
    const x = linear([0, max || 1], [left, ctx.width - 8]);
    const top = step * i + 4;
    const h = Math.max(10, step - ctx.metrics.fontSize - 14);
    labels.push({ x: left - 8, y: top + h / 2, text: r.label, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: left - 8 });
    const edges = [...(r.ranges ?? []).filter((v) => v < max).sort((a, b) => a - b), max];
    let from = 0;
    edges.forEach((edge, k) => {
      marks.push({ type: 'rect', x: x(from), y: top, w: Math.max(0, x(edge) - x(from) - 1), h, fill: 'muted', opacity: 0.34 - (k * 0.22) / Math.max(1, edges.length - 1), chrome: true });
      from = edge;
    });
    marks.push({ type: 'rect', x: x(0), y: top + h * 0.3, w: x(Math.max(0, r.value)) - x(0), h: h * 0.4, fill: seriesColor(0), from: 'left', key: r.label });
    if (r.target !== undefined) marks.push({ type: 'line', points: [x(r.target), top + h * 0.1, x(r.target), top + h * 0.9], width: 3, stroke: 'ink' });
    const { values, write } = ticksX(x, ctx, props.formatValue);
    for (const v of values) {
      labels.push({ x: x(v), y: top + h + 3, text: write(v), anchor: v === 0 ? 'start' : 'middle', baseline: 'top' });
    }
    return {
      x: x(r.value),
      y: top + h / 2,
      box: [left, top, ctx.width - 8 - left, h],
      title: r.label,
      rows: [{ label: 'Value', value: format(r.value), color: seriesColor(0) }, ...(r.target === undefined ? [] : [{ label: 'Target', value: format(r.target) }])],
      datum: r,
    };
  });
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Measure', 'Value', 'Target'], rows: rows.map((r) => [r.label, format(r.value), r.target === undefined ? '—' : format(r.target)]) },
    summary: describe(props.label, rows.length, 'measure'),
  };
}

export const dumbbellDef: ChartDef<DumbbellProps> = { name: 'DumbbellChart', build: buildDumbbell, defaultHeight: (_w, p) => Math.max(140, (p.data?.length ?? 0) * 28 + 30) };
export const slopeDef: ChartDef<PairProps> = { name: 'SlopeChart', build: buildSlope, defaultHeight: 300 };
export const bulletDef: ChartDef<BulletProps> = { name: 'BulletChart', build: buildBullet, defaultHeight: (_w, p) => Math.max(1, p.data?.length ?? 0) * 48 };

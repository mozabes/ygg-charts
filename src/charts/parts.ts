/** Funnel, Marimekko, waffle and diverging bars: parts of a whole, told four ways. */
import { axisLine, emptyScene, gridLine, plotArea, ticksX, titleLabels, titleRoom } from '../core/frame';
import { accessor, formatNumber, linear, maxOf, num, sum, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Color, Mark } from '../marks/types';
import { describe, mergedWarning, percent, seriesColor, seriesLegend, type AxisLabelProps } from './shared';

const negative = (n: number, what: string) => (n ? [`${n} negative value${n === 1 ? ' is' : 's are'} left out: ${what}`] : []);

/* ---- funnel ---- */

export interface FunnelProps<T = any> extends CommonProps {
  /** One row per stage, first stage first. */
  data: T[];
  /** Default `"label"`. */
  name?: Accessor<T>;
  value?: Accessor<T>;
  formatValue?: (v: number) => string;
}

function named(props: { data: unknown[]; name?: Accessor<any>; value?: Accessor<any> }) {
  const getName = accessor<any>(props.name, 'label');
  const getValue = accessor<any>(props.value, 'value');
  return (props.data ?? []).flatMap((d, i) => {
    const v = num(getValue(d, i));
    return v === null ? [] : [{ name: String(getName(d, i)), v, datum: d }];
  });
}

function buildFunnel(props: FunnelProps, ctx: BuildContext): Scene {
  const all = named(props);
  const rows = all.filter((r) => r.v >= 0);
  const top = maxOf(rows.map((r) => r.v));
  if (!rows.length || !(top > 0)) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const first = rows[0].v;
  const left = Math.min(ctx.width * 0.35, maxOf(rows.map((r) => ctx.metrics.measure(r.name))) + 12);
  const middle = (left + ctx.width - 8) / 2;
  const widest = Math.max(1, ctx.width - 8 - left);
  const step = ctx.height / rows.length;
  // The gap between bars holds the slope to the next one.
  const gap = Math.min(22, step * 0.35);
  const h = Math.max(1, step - gap);
  const half = (v: number) => Math.max(0.5, (v / top) * (widest / 2));
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits = rows.map((r, i): Hit => {
    const y = i * step + gap / 2;
    const w = half(r.v);
    marks.push({ type: 'rect', x: middle - w, y, w: w * 2, h, radius: ctx.metrics.radius / 2, fill: seriesColor(0), series: 0, value: r.v / top, key: r.name });
    const next = rows[i + 1];
    if (next) {
      const n = half(next.v);
      marks.push({ type: 'polygon', points: [middle - w, y + h, middle + w, y + h, middle + n, y + step, middle - n, y + step], fill: seriesColor(0), opacity: 0.22, chrome: true });
    }
    labels.push({ x: left - 8, y: y + h / 2, text: r.name, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: left - 8 });
    labels.push({ x: middle, y: y + h / 2, text: i && first ? `${format(r.v)} (${percent(r.v / first)})` : format(r.v), anchor: 'middle', baseline: 'middle', kind: 'value', inverted: true });
    const before = rows[i - 1]?.v;
    return {
      x: middle + w,
      y: y + h / 2,
      box: [left, y, widest, h],
      title: r.name,
      amount: r.v,
      rows: [
        { label: 'Count', value: format(r.v), color: seriesColor(0) },
        ...(i && first ? [{ label: `Of ${rows[0].name}`, value: percent(r.v / first) }] : []),
        ...(i > 1 && before ? [{ label: `Of ${rows[i - 1].name}`, value: percent(r.v / before) }] : []),
      ],
      datum: r.datum,
    };
  });
  const grows = rows.findIndex((r, i) => i > 0 && r.v > rows[i - 1].v);
  return {
    marks,
    labels,
    hits,
    table: {
      columns: ['Stage', 'Count', 'Of first', 'Of previous'],
      rows: rows.map((r, i) => [r.name, format(r.v), first ? percent(r.v / first) : '—', i && rows[i - 1].v ? percent(r.v / rows[i - 1].v) : '—']),
    },
    summary: describe(props.label, rows.length, 'stage', first ? `, ${percent(rows[rows.length - 1].v / first)} of ${rows[0].name} reach ${rows[rows.length - 1].name}` : ''),
    warnings: [
      ...negative(all.length - rows.length, 'a funnel counts what is left at each stage.'),
      ...(grows > 0 ? [`"${rows[grows].name}" is larger than the stage before it. A funnel reads as a loss at every step; a BarChart suits stages that can grow.`] : []),
    ],
  };
}

/* ---- rows by category and series ---- */

interface Cell {
  v: number;
  data: unknown[];
}

/** Sums of y for each x and series, in the order they first appear. */
function crossTab(props: { data: unknown[]; x?: Accessor<any>; y?: Accessor<any>; series?: Accessor<any> }, what: string) {
  const getX = accessor<any>(props.x, 'x');
  const getY = accessor<any>(props.y, 'y');
  const getSeries = accessor<any>(props.series, 'series');
  const names: string[] = [];
  const table = new Map<string, Map<string, Cell>>();
  const series = new Set<string>();
  const repeated: string[] = [];
  let lost = 0;
  (props.data ?? []).forEach((d, i) => {
    const v = num(getY(d, i));
    if (v === null) return;
    if (v < 0) {
      lost++;
      return;
    }
    const x = String(getX(d, i));
    const s = String(getSeries(d, i));
    let row = table.get(x);
    if (!row) {
      table.set(x, (row = new Map()));
      names.push(x);
    }
    series.add(s);
    const cell = row.get(s);
    if (cell) {
      repeated.push(`${x}, ${s}`);
      cell.v += v;
      cell.data.push(d);
    } else row.set(s, { v, data: [d] });
  });
  const rows = names.map((name) => ({ name, cells: table.get(name)!, total: sum([...table.get(name)!.values()].map((c) => c.v)) }));
  return { rows, series: [...series], warnings: [...(repeated.length ? [mergedWarning(repeated)] : []), ...negative(lost, what)] };
}

const one = (cell: Cell) => (cell.data.length === 1 ? cell.data[0] : cell.data);

/* ---- marimekko ---- */

export interface MarimekkoProps<T = any> extends CommonProps, AxisLabelProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  /** The parts of each column. Default `"series"`. */
  series?: Accessor<T>;
  /** Write each part's share inside it. */
  values?: boolean;
  formatValue?: (v: number) => string;
}

function buildMarimekko(props: MarimekkoProps, ctx: BuildContext): Scene {
  const { rows: all, series, warnings } = crossTab(props, "an area can't be negative.");
  const rows = all.filter((r) => r.total > 0);
  if (!rows.length) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const format = props.formatValue ?? formatNumber;
  const total = sum(rows.map((r) => r.total));
  const titles = { xLabel: props.xLabel, yLabel: props.yLabel };
  const room = titleRoom(ctx, titles);
  const plot = plotArea(ctx, { left: ctx.metrics.measure('100%') + 10, right: 2, top: 8 + room.top, bottom: ctx.metrics.fontSize * 2 + 16 + room.bottom });
  const marks: Mark[] = [];
  const labels: Label[] = titleLabels(ctx, plot, titles);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) labels.push({ x: plot.left - 6, y: plot.bottom - t * plot.height, text: percent(t), anchor: 'end', baseline: 'middle', kind: 'tick' });
  const hits: Hit[] = [];
  let x = plot.left;
  for (const row of rows) {
    const w = (row.total / total) * plot.width;
    let y = plot.bottom;
    series.forEach((name, s) => {
      const cell = row.cells.get(name);
      if (!cell?.v) return;
      const h = (cell.v / row.total) * plot.height;
      y -= h;
      const box: [number, number, number, number] = [x + 1, y + 1, Math.max(0.5, w - 2), Math.max(0.5, h - 2)];
      marks.push({ type: 'rect', x: box[0], y: box[1], w: box[2], h: box[3], fill: seriesColor(s), series: s, pattern: 'auto', value: cell.v / row.total, key: `${row.name}/${name}` });
      const share = percent(cell.v / row.total);
      if (props.values && box[2] > ctx.metrics.measure(share) + 10 && box[3] > ctx.metrics.fontSize + 8) labels.push({ x: x + w / 2, y: y + h / 2, text: share, anchor: 'middle', baseline: 'middle', kind: 'value', inverted: true });
      hits.push({
        x: x + w / 2,
        y: y + h / 2,
        box,
        title: `${row.name}, ${name}`,
        amount: cell.v, rows: [{ label: 'Value', value: format(cell.v), color: seriesColor(s) }, { label: `Of ${row.name}`, value: share }, { label: 'Of everything', value: percent(cell.v / total) }],
        datum: one(cell),
      });
    });
    // A column too narrow for its name is named in the readout and the table.
    if (w > Math.min(ctx.metrics.measure(row.name), 40) + 4) {
      labels.push({ x: x + w / 2, y: plot.bottom + 7, text: row.name, anchor: 'middle', baseline: 'top', kind: 'label', maxWidth: w - 4 });
      if (w > 34) labels.push({ x: x + w / 2, y: plot.bottom + 10 + ctx.metrics.fontSize, text: percent(row.total / total), anchor: 'middle', baseline: 'top', kind: 'tick' });
    }
    x += w;
  }
  marks.push(axisLine([plot.left, plot.bottom, plot.right, plot.bottom]));
  return {
    marks,
    labels,
    hits,
    legend: seriesLegend(series),
    table: { columns: [props.xLabel ?? 'Name', ...series, 'Total'], rows: rows.map((r) => [r.name, ...series.map((s) => (r.cells.has(s) ? format(r.cells.get(s)!.v) : '—')), format(r.total)]) },
    summary: describe(props.label, rows.length, 'column', `, as wide as their share of ${format(total)}`),
    warnings,
  };
}

/* ---- waffle ---- */

export interface WaffleProps<T = any> extends CommonProps {
  data: T[];
  /** Default `"label"`. */
  name?: Accessor<T>;
  value?: Accessor<T>;
  formatValue?: (v: number) => string;
}

function buildWaffle(props: WaffleProps, ctx: BuildContext): Scene {
  const all = named(props);
  const rows = all.filter((r) => r.v >= 0);
  const total = sum(rows.map((r) => r.v));
  if (!(total > 0)) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  // Whole squares that add up to 100: round down, then give what is left to the largest remainders.
  const exact = rows.map((r) => (r.v / total) * 100);
  const counts = exact.map(Math.floor);
  const order = exact.map((v, i) => ({ i, rest: v - counts[i] })).sort((a, b) => b.rest - a.rest);
  for (let k = 0, spare = 100 - sum(counts); k < spare; k++) counts[order[k % order.length].i]++;
  const size = Math.max(1, Math.min(ctx.width, ctx.height) / 10);
  const left = (ctx.width - size * 10) / 2;
  const top = (ctx.height - size * 10) / 2;
  const marks: Mark[] = [];
  const hits: Hit[] = [];
  let at = 0;
  rows.forEach((r, i) => {
    const from = at;
    for (let k = 0; k < counts[i]; k++, at++) {
      marks.push({ type: 'rect', x: left + (at % 10) * size + 1.5, y: top + Math.floor(at / 10) * size + 1.5, w: size - 3, h: size - 3, radius: ctx.metrics.radius / 2, fill: seriesColor(i), series: i, pattern: 'auto', key: `${at}` });
    }
    if (!counts[i]) return;
    const last = at - 1;
    const [c0, r0, c1, r1] = [from % 10, Math.floor(from / 10), last % 10, Math.floor(last / 10)];
    const outline = r0 === r1 ? [c0, r0, c1 + 1, r0, c1 + 1, r0 + 1, c0, r0 + 1] : [c0, r0, 10, r0, 10, r1, c1 + 1, r1, c1 + 1, r1 + 1, 0, r1 + 1, 0, r0 + 1, c0, r0 + 1];
    const middle = Math.floor((from + last) / 2);
    hits.push({
      x: left + ((middle % 10) + 0.5) * size,
      y: top + (Math.floor(middle / 10) + 0.5) * size,
      polygon: outline.map((v, k) => (k % 2 ? top : left) + v * size),
      title: r.name,
      amount: r.v, rows: [{ label: percent(r.v / total), value: format(r.v), color: seriesColor(i) }],
      datum: r.datum,
    });
  });
  const none = rows.filter((r, i) => r.v > 0 && !counts[i]).map((r) => `"${r.name}"`);
  return {
    marks,
    labels: [],
    hits,
    legend: rows.map((r, i) => ({ label: `${r.name} ${percent(r.v / total)}`, color: seriesColor(i), pattern: 'auto' })),
    table: { columns: ['Part', 'Value', 'Share'], rows: rows.map((r) => [r.name, format(r.v), percent(r.v / total)]) },
    summary: describe(props.label, rows.length, 'part', `, one square for each percent of ${format(total)}`),
    warnings: [...negative(all.length - rows.length, "a part of a whole can't be negative."), ...(none.length ? [`${none.slice(0, 3).join(', ')} ${none.length === 1 ? 'is' : 'are'} too small for a square of 1%.`] : [])],
  };
}

/* ---- diverging bars ---- */

export interface DivergingBarProps<T = any> extends CommonProps, AxisLabelProps {
  data: T[];
  /** The rows. Default `"x"`. */
  x?: Accessor<T>;
  /** Amounts, all positive: the side comes from the series. */
  y?: Accessor<T>;
  series?: Accessor<T>;
  /** Series that go to the left of the middle. The rest go right. */
  left: string[];
  /** A series split across the middle, such as "No opinion". */
  middle?: string;
  /** `percent` draws each row as shares of its own total. */
  mode?: 'value' | 'percent';
  /** Write each part's value inside it. */
  values?: boolean;
  formatValue?: (v: number) => string;
}

function buildDiverging(props: DivergingBarProps, ctx: BuildContext): Scene {
  const { rows: all, series, warnings } = crossTab(props, '`left` says which series go left, so give plain amounts.');
  const rows = all.filter((r) => r.total > 0);
  const wanted = props.left ?? [];
  if (!rows.length) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const unknown = [...wanted, ...(props.middle === undefined ? [] : [props.middle])].filter((s) => !series.includes(s));
  if (unknown.length) warnings.push(`No row has the series ${unknown.map((s) => `"${s}"`).join(', ')}. Series: ${series.join(', ')}.`);
  const centre = series.includes(props.middle ?? '') ? props.middle! : null;
  const lefts = series.filter((s) => wanted.includes(s) && s !== centre);
  const rights = series.filter((s) => !wanted.includes(s) && s !== centre);
  const share = props.mode === 'percent';
  const format = props.formatValue ?? formatNumber;
  const write = (v: number, row: (typeof rows)[number]) => (share ? percent(v / row.total) : format(v));
  // Two sides are two series. More than that is a scale from one end to the other.
  const steps = lefts.length > 1 || rights.length > 1 || centre !== null;
  const paint = (name: string): { fill: Color; series?: number; pattern?: 'auto' } => {
    if (name === centre) return { fill: 'div:0.5' };
    const at = lefts.indexOf(name);
    const right = rights.indexOf(name);
    if (!steps) return { fill: seriesColor(at >= 0 ? 0 : 1), series: at >= 0 ? 0 : 1, pattern: 'auto' };
    return { fill: at >= 0 ? `div:${(at / lefts.length) * 0.4}` : `div:${1 - ((rights.length - 1 - right) / rights.length) * 0.4}` };
  };
  const sizeOf = (row: (typeof rows)[number], name: string) => (row.cells.get(name)?.v ?? 0) / (share ? row.total : 1);
  const reach = maxOf(rows.map((r) => {
    const half = centre ? sizeOf(r, centre) / 2 : 0;
    return Math.max(sum(lefts.map((s) => sizeOf(r, s))), sum(rights.map((s) => sizeOf(r, s)))) + half;
  }));
  const names = Math.min(ctx.width * 0.35, maxOf(rows.map((r) => ctx.metrics.measure(r.name))) + 12);
  const titles = { xLabel: props.yLabel, yLabel: props.xLabel };
  const room = titleRoom(ctx, titles);
  const plot = plotArea(ctx, { left: names, right: 14, top: 4 + room.top, bottom: ctx.metrics.fontSize + 12 + room.bottom });
  const scale = linear([-reach, reach], [plot.left, plot.right]);
  const { values, write: tick } = ticksX(scale, ctx, share ? percent : props.formatValue);
  const marks: Mark[] = [];
  const labels: Label[] = titleLabels(ctx, plot, titles);
  for (const v of values) {
    marks.push(gridLine([scale(v), plot.top, scale(v), plot.bottom]));
    labels.push({ x: scale(v), y: plot.bottom + 7, text: tick(Math.abs(v)), anchor: 'middle', baseline: 'top', kind: 'tick' });
  }
  const step = plot.height / rows.length;
  const h = Math.max(1, Math.min(34, step * 0.72));
  const hits: Hit[] = [];
  rows.forEach((row, i) => {
    const y = plot.top + step * (i + 0.5);
    labels.push({ x: plot.left - 8, y, text: row.name, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: names - 8 });
    const half = centre ? sizeOf(row, centre) / 2 : 0;
    let at = -half - sum(lefts.map((s) => sizeOf(row, s)));
    for (const name of [...lefts, ...(centre ? [centre] : []), ...rights]) {
      const size = sizeOf(row, name);
      const cell = row.cells.get(name);
      if (!size || !cell) continue;
      const x0 = scale(at);
      const w = scale(at + size) - x0;
      at += size;
      const look = paint(name);
      marks.push({ type: 'rect', x: x0 + 0.5, y: y - h / 2, w: Math.max(0.5, w - 1), h, ...look, value: size / (reach || 1), key: `${row.name}/${name}` });
      const text = write(cell.v, row);
      if (props.values && w > ctx.metrics.measure(text) + 8) labels.push({ x: x0 + w / 2, y, text, anchor: 'middle', baseline: 'middle', kind: 'value', inverted: true });
      hits.push({ x: x0 + w / 2, y, box: [x0, y - h / 2, w, h], title: `${row.name}, ${name}`, amount: share ? undefined : cell.v, rows: [{ label: share ? 'Share' : 'Value', value: text, color: look.fill }, ...(share ? [{ label: 'Value', value: format(cell.v) }] : [])], datum: one(cell) });
    }
  });
  marks.push(axisLine([scale(0), plot.top, scale(0), plot.bottom]));
  const order = [...lefts, ...(centre ? [centre] : []), ...rights];
  return {
    marks,
    labels,
    hits,
    legend: order.map((label) => ({ label, color: paint(label).fill, pattern: paint(label).pattern ?? 'none' })),
    table: { columns: [props.xLabel ?? 'Name', ...order], rows: rows.map((r) => [r.name, ...order.map((s) => (r.cells.has(s) ? write(r.cells.get(s)!.v, r) : '—'))]) },
    summary: describe(props.label, rows.length, 'row', `, with ${lefts.join(', ') || 'nothing'} to the left and ${rights.join(', ') || 'nothing'} to the right`),
    warnings,
  };
}

export const funnelDef: ChartDef<FunnelProps> = { name: 'FunnelChart', build: buildFunnel, defaultHeight: (_w, p) => Math.max(1, p.data?.length ?? 0) * 56 };
export const marimekkoDef: ChartDef<MarimekkoProps> = { name: 'MarimekkoChart', build: buildMarimekko, defaultHeight: 300 };
export const waffleDef: ChartDef<WaffleProps> = { name: 'WaffleChart', build: buildWaffle, defaultHeight: (w) => Math.min(w, 260) };
export const divergingDef: ChartDef<DivergingBarProps> = {
  name: 'DivergingBar',
  build: buildDiverging,
  defaultHeight: (_w, p) => Math.max(140, new Set((p.data ?? []).map(accessor<any>(p.x as string, 'x'))).size * 34 + 34),
};

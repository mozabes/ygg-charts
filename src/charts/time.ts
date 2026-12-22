/** Calendar heatmap, matrix heatmap, timeline and candlestick. */
import { emptyScene, gridLine, plotArea, spacedNames, titleLabels, titleRoom, valueFrame } from '../core/frame';
import { accessor, clamp, dateString, extent, formatDate, formatNumber, MONTHS, num, parseTime, quantile, unique, weekday, WEEKDAYS, type Accessor, maxOf, minOf } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { annotate, annotatedValues, type AnnotationProps } from './annotate';
import { describe, mergedWarning, seriesColor, seriesLegend, trim, xScale, xValues, type AxisLabelProps, type ZoomProps } from './shared';

/* ---- calendar ---- */

export interface CalendarHeatmapProps<T = any> extends CommonProps {
  data: T[];
  /** Default `"date"`. A timestamp counts toward its day. */
  date?: Accessor<T>;
  /** Default `"value"`. Several rows for one day are added together. */
  value?: Accessor<T>;
  /** First and last day shown. Default: a year ending on the latest date in the data. */
  start?: string;
  end?: string;
  /** 0 for Sunday, 1 for Monday. */
  weekStart?: 0 | 1;
  /** Ascending thresholds: a value at or above `levels[i]` gets shade `i + 1`. Default: quartiles. */
  levels?: number[];
  formatValue?: (v: number) => string;
}

/** The whole day a date or timestamp falls on. */
const dayOf = (v: unknown) => {
  const at = parseTime(v);
  return at === null ? null : Math.floor(at);
};

const calendarRange = (props: CalendarHeatmapProps) => {
  const get = accessor(props.date, 'date');
  const days = (props.data ?? []).map((d, i) => dayOf(get(d, i))).filter((d): d is number => d !== null);
  const end = props.end ? dayOf(props.end) : days.length ? maxOf(days) : null;
  const start = props.start ? dayOf(props.start) : end === null ? null : end - 364;
  return start === null || end === null || end < start ? null : { start, end };
};

const calendarCell = (width: number, props: CalendarHeatmapProps) => {
  const span = calendarRange(props);
  if (!span) return { cell: 14, left: 28, weeks: 53, offset: 0 };
  const offset = (weekday(span.start) - (props.weekStart ?? 1) + 7) % 7;
  const weeks = Math.ceil((span.end - span.start + 1 + offset) / 7);
  const left = width < 420 ? 14 : 28;
  return { cell: clamp((width - left) / weeks, 3, 18), left, weeks, offset };
};

function buildCalendar(props: CalendarHeatmapProps, ctx: BuildContext): Scene {
  const span = calendarRange(props);
  if (!span) return emptyScene(`${props.label}. No data.`);
  const getDate = accessor(props.date, 'date');
  const getValue = accessor(props.value, 'value');
  const totals = new Map<number, number>();
  (props.data ?? []).forEach((d, i) => {
    const day = dayOf(getDate(d, i));
    const v = num(getValue(d, i));
    if (day === null || v === null) return;
    totals.set(day, (totals.get(day) ?? 0) + v);
  });
  const shown = [...totals].filter(([d, v]) => d >= span.start && d <= span.end && v > 0).map(([, v]) => v).sort((a, b) => a - b);
  // Quartiles, so one unusual day can't wash out every other.
  const levels = props.levels ?? unique([0.25, 0.5, 0.75].map((q) => quantile(shown, q)).filter(Number.isFinite));
  const thresholds = props.levels ? levels : unique([Number.MIN_VALUE, ...levels]);
  const format = props.formatValue ?? formatNumber;
  const { cell, left, offset } = calendarCell(ctx.width, props);
  const head = ctx.metrics.fontSize + 8;
  // Centred when given more height than the seven rows need.
  const spare = Math.max(0, (ctx.height - head - cell * 7) / 2);
  const top = head + spare;
  const gap = cell > 7 ? 2 : 1;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const weekStart = props.weekStart ?? 1;
  if (cell >= 9) {
    for (const row of [0, 2, 4, 6]) {
      const name = WEEKDAYS[(row + weekStart) % 7];
      labels.push({ x: left - 5, y: top + row * cell + (cell - gap) / 2, text: left < 20 ? name[0] : name, anchor: 'end', baseline: 'middle' });
    }
  }
  let labelled = -Infinity;
  const rows: (string | number)[][] = [];
  for (let day = span.start; day <= span.end; day++) {
    const index = day - span.start + offset;
    const week = Math.floor(index / 7);
    const x = left + week * cell;
    const y = top + (index % 7) * cell;
    const date = dateString(day);
    const value = totals.get(day);
    let level = 0;
    if (value !== undefined) thresholds.forEach((t, i) => { if (value >= t) level = i + 1; });
    const t = thresholds.length ? level / thresholds.length : 0;
    marks.push({ type: 'rect', x, y, w: cell - gap, h: cell - gap, radius: Math.min(ctx.metrics.radius, (cell - gap) / 4), fill: level ? `ramp:${0.15 + t * 0.85}` : 'grid', value: t, key: date });
    hits.push({ at: day, x: x + cell / 2, y: y + cell / 2, box: [x, y, cell - gap, cell - gap], title: `${WEEKDAYS[weekday(day)]} ${formatDate(date, true)}`, amount: value, rows: [{ label: 'Value', value: value === undefined ? 'none' : format(value) }], datum: { date, value: value ?? null } });
    if (value !== undefined) rows.push([date, format(value)]);
    if (date.endsWith('-01') || day === span.start) {
      const text = MONTHS[+date.slice(5, 7) - 1];
      // A month is labelled over the first full week it owns.
      const at = x + (index % 7 && day !== span.start ? cell : 0);
      if (at >= labelled && at + ctx.metrics.measure(text) <= ctx.width && (day !== span.start || +date.slice(8) <= 20)) {
        labels.push({ x: at, y: 2 + spare, text, anchor: 'start', baseline: 'top' });
        labelled = at + ctx.metrics.measure(text) + 2;
      }
    }
  }
  const total = shown.reduce((a, b) => a + b, 0);
  // Hits run day by day: up and down move one day, left and right one week.
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Date', 'Value'], rows },
    summary: describe(props.label, shown.length, 'active day', `, ${formatDate(dateString(span.start), true)} to ${formatDate(dateString(span.end), true)}, total ${format(total)}`),
    xs: { kind: 'date', times: false, raw: dateString },
    stepX: 7,
    stepY: 1,
  };
}

/* ---- matrix ---- */

export interface MatrixProps<T = any> extends CommonProps, AxisLabelProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  /** Default `"value"`. Rows for the same cell are added together. */
  value?: Accessor<T>;
  /** Two hues around a midpoint, for values with a direction. */
  diverging?: boolean;
  midpoint?: number;
  values?: boolean;
  domain?: [number, number];
  formatValue?: (v: number) => string;
}

function buildMatrix(props: MatrixProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const getValue = accessor(props.value, 'value');
  const data = props.data ?? [];
  const xs = unique(data.map((d, i) => String(getX(d, i))));
  const ys = unique(data.map((d, i) => String(getY(d, i))));
  const cells = new Map<string, { v: number; datum: unknown }>();
  const repeated: string[] = [];
  data.forEach((d, i) => {
    const v = num(getValue(d, i));
    if (v === null) return;
    const key = `${getX(d, i)}\u0000${getY(d, i)}`;
    const old = cells.get(key);
    if (old) repeated.push(key.replace('\u0000', ', '));
    cells.set(key, old ? { v: old.v + v, datum: [old.datum, d].flat() } : { v, datum: d });
  });
  const found = extent([...cells.values()].map((c) => c.v));
  if (!found) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const left = Math.min(ctx.width * 0.35, maxOf(ys.map((n) => ctx.metrics.measure(n))) + 10);
  const room = titleRoom(ctx, props);
  const plot = plotArea(ctx, { left, bottom: ctx.metrics.fontSize + 10 + room.bottom, right: 2, top: 2 + room.top });
  const w = plot.width / xs.length;
  const h = plot.height / ys.length;
  const mid = props.midpoint ?? 0;
  const [lo, hi] = props.domain ?? found;
  const reach = Math.max(Math.abs(hi - mid), Math.abs(lo - mid)) || 1;
  const marks: Mark[] = [];
  const labels: Label[] = titleLabels(ctx, plot, props);
  const hits: Hit[] = [];
  const { every, maxWidth } = spacedNames(xs, w, ctx);
  xs.forEach((name, i) => {
    if (i % every === 0) labels.push({ x: plot.left + w * (i + 0.5), y: plot.bottom + 5, text: name, anchor: 'middle', baseline: 'top', maxWidth });
  });
  ys.forEach((yName, j) => {
    labels.push({ x: plot.left - 6, y: plot.top + h * (j + 0.5), text: yName, anchor: 'end', baseline: 'middle', maxWidth: left - 6 });
    xs.forEach((xName, i) => {
      const cell = cells.get(`${xName}\u0000${yName}`);
      const x = plot.left + w * i;
      const y = plot.top + h * j;
      const t = cell === undefined ? 0 : props.diverging ? clamp(0.5 + (cell.v - mid) / (2 * reach), 0, 1) : hi === lo ? 1 : clamp((cell.v - lo) / (hi - lo), 0, 1);
      marks.push({ type: 'rect', x, y, w: Math.max(1, w - 2), h: Math.max(1, h - 2), radius: ctx.metrics.radius / 2, fill: cell === undefined ? 'grid' : props.diverging ? `div:${t}` : `ramp:${0.08 + t * 0.92}`, value: t, key: `${xName}|${yName}` });
      if (props.values && cell && ctx.metrics.measure(format(cell.v)) + 8 < w && h > ctx.metrics.fontSize + 4) {
        labels.push({ x: x + w / 2 - 1, y: y + h / 2 - 1, text: format(cell.v), anchor: 'middle', baseline: 'middle', kind: 'value', inverted: true });
      }
      hits.push({ x: x + w / 2, y: y + h / 2, box: [x, y, w - 2, h - 2], title: `${xName}, ${yName}`, amount: cell?.v, rows: [{ label: 'Value', value: cell ? format(cell.v) : 'none' }], datum: cell?.datum });
    });
  });
  return {
    marks,
    labels,
    hits,
    table: { columns: ['', ...xs], rows: ys.map((y) => [y, ...xs.map((x) => (cells.has(`${x}\u0000${y}`) ? format(cells.get(`${x}\u0000${y}`)!.v) : '—'))]) },
    summary: describe(props.label, cells.size, 'cell', `, from ${format(found[0])} to ${format(found[1])}`),
    stepY: xs.length,
    warnings: repeated.length ? [mergedWarning(repeated)] : undefined,
  };
}

/* ---- timeline ---- */

export interface TimelineProps<T = any> extends CommonProps, Pick<AxisLabelProps, 'xLabel'> {
  /** One bar per row of data. */
  data: T[];
  /** Row name. Rows with the same name share a lane. Default `"label"`. */
  name?: Accessor<T>;
  start?: Accessor<T>;
  end?: Accessor<T>;
  series?: Accessor<T>;
  /** A vertical line, such as today. */
  marker?: string | number;
  formatX?: (v: unknown) => string;
}

function buildTimeline(props: TimelineProps, ctx: BuildContext): Scene {
  const getName = accessor(props.name, 'label');
  const getStart = accessor(props.start, 'start');
  const getEnd = accessor(props.end, 'end');
  const getSeries = props.series !== undefined ? accessor(props.series, 'series') : null;
  const data = props.data ?? [];
  const x = xValues([...data.map((d, i) => getStart(d, i)), ...data.map((d, i) => getEnd(d, i))], props.formatX);
  const backwards: string[] = [];
  const rows = data.flatMap((d, i) => {
    const a = x.at(getStart(d, i));
    const b = x.at(getEnd(d, i));
    if (a !== null && b !== null && b < a) backwards.push(String(getName(d, i)));
    return a === null || b === null ? [] : [{ name: String(getName(d, i)), a: Math.min(a, b), b: Math.max(a, b), series: getSeries ? String(getSeries(d, i)) : '', datum: d as unknown }];
  });
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const lanes = unique(rows.map((r) => r.name));
  const laneOf = new Map(lanes.map((n, i) => [n, i]));
  const series = unique(rows.map((r) => r.series));
  const seriesOf = new Map(series.map((n, i) => [n, i]));
  const left = Math.min(ctx.width * 0.35, maxOf(lanes.map((n) => ctx.metrics.measure(n))) + 12);
  const plot = plotArea(ctx, { left, bottom: ctx.metrics.fontSize + 12 + titleRoom(ctx, props).bottom });
  const marker = props.marker === undefined ? null : x.at(props.marker);
  const positions = rows.flatMap((r) => [r.a, r.b]).concat(marker === null ? [] : [marker]);
  const axis = xScale(x, positions, plot, ctx);
  const step = plot.height / lanes.length;
  const marks: Mark[] = [...axis.marks];
  const labels: Label[] = [...axis.labels, ...titleLabels(ctx, plot, { xLabel: props.xLabel })];
  lanes.forEach((name, i) => {
    labels.push({ x: plot.left - 8, y: plot.top + step * (i + 0.5), text: name, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: left - 8 });
    marks.push(gridLine([plot.left, plot.top + step * (i + 1), plot.right, plot.top + step * (i + 1)]));
  });
  const hits: Hit[] = rows.map((r) => {
    const y = plot.top + step * laneOf.get(r.name)! + step * 0.2;
    const h = step * 0.6;
    const left2 = axis.scale(r.a);
    const w = Math.max(2, axis.scale(r.b) - left2);
    const s = seriesOf.get(r.series)!;
    marks.push({ type: 'rect', x: left2, y, w, h, radius: ctx.metrics.radius, fill: seriesColor(s), series: s, pattern: 'auto', from: 'left', key: `${r.name}|${r.a}` });
    return { x: left2 + w / 2, y: y + h / 2, box: [left2, y, w, h], title: r.name, rows: [{ label: 'From', value: x.format(r.a), color: seriesColor(s) }, { label: 'To', value: x.format(r.b) }, ...(r.series ? [{ label: 'Kind', value: r.series }] : [])], datum: r.datum };
  });
  if (marker !== null) marks.push({ type: 'line', points: [axis.scale(marker), plot.top, axis.scale(marker), plot.bottom], width: 1.5, stroke: 'ink', dash: [4, 3], chrome: true });
  return {
    marks,
    labels,
    hits,
    legend: seriesLegend(series),
    table: { columns: ['Name', 'From', 'To'], rows: rows.map((r) => [r.name, x.format(r.a), x.format(r.b)]) },
    summary: describe(props.label, rows.length, 'span', ` over ${lanes.length} rows`),
    warnings: backwards.length ? [`${backwards.length} span${backwards.length === 1 ? ' ends' : 's end'} before ${backwards.length === 1 ? 'it starts' : 'they start'} (${backwards.slice(0, 3).map((n) => `"${n}"`).join(', ')}). Drawn from the earlier date to the later.`] : undefined,
  };
}

/* ---- candlestick ---- */

export interface CandlestickProps<T = any> extends CommonProps, AxisLabelProps, ZoomProps, AnnotationProps {
  /** `{ date, open, high, low, close }` */
  data: T[];
  /** Default `"date"`. */
  x?: Accessor<T>;
  /** `log` makes equal percentage moves equal in height. */
  yScale?: 'linear' | 'log';
  yDomain?: [number, number];
  formatValue?: (v: number) => string;
}

function buildCandlestick(props: CandlestickProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'date');
  const data = props.data ?? [];
  const x = xValues(ctx.share?.xs ?? data.map(getX));
  const rows = data
    .flatMap((d: any, i) => {
      const at = x.at(getX(d, i));
      const o = num(d.open);
      const h = num(d.high);
      const l = num(d.low);
      const c = num(d.close);
      return at === null || o === null || h === null || l === null || c === null ? [] : [{ at, o, h, l, c, datum: d as unknown }];
    })
    .sort((a, b) => a.at - b.at);
  if (!rows.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const found = extent(rows.flatMap((r) => [r.h, r.l]))!;
  const log = props.yScale === 'log' && found[0] > 0;
  const shown = ctx.range ? rows.filter((r) => r.at >= ctx.range![0] && r.at <= ctx.range![1]) : rows;
  const reach = extent([...(shown.length ? shown : rows).flatMap((r) => [r.h, r.l]), ...annotatedValues(props.annotations).filter((v) => !log || v > 0)])!;
  const frame = valueFrame(ctx, { y: { data: reach, domain: props.yDomain, format: props.formatValue, log }, xLabel: props.xLabel, yLabel: props.yLabel });
  const first = rows[0].at;
  const last = rows[rows.length - 1].at;
  const spacing = Math.min(minOf(rows.slice(1).map((r, i) => r.at - rows[i].at).filter((d) => d > 0)), Math.max(1, last - first));
  const axis = xScale(x, rows.map((r) => r.at), frame.plot, ctx, [first - spacing / 2, last + spacing / 2]);
  const w = Math.max(1, Math.min(18, Math.abs(axis.scale(first + spacing) - axis.scale(first)) * 0.65));
  const notes = annotate(props.annotations, {
    plot: frame.plot,
    ctx,
    x: (v) => {
      const at = x.at(v);
      return at === null ? null : [axis.scale(at), axis.scale(at)];
    },
    y: frame.y,
  });
  const marks: Mark[] = [...frame.marks, ...axis.marks, ...notes.under];
  const hits: Hit[] = rows.map((r) => {
    const cx = axis.scale(r.at);
    const up = r.c >= r.o;
    const color = up ? 'positive' : 'negative';
    const top = frame.y(Math.max(r.o, r.c));
    marks.push({ type: 'line', points: [cx, frame.y(r.h), cx, frame.y(r.l)], width: 1, stroke: color, key: `${r.at}w` });
    // Rising candles are hollow, so direction never rests on colour alone.
    marks.push({ type: 'rect', x: cx - w / 2, y: top, w, h: Math.max(1, frame.y(Math.min(r.o, r.c)) - top), fill: up ? 'surface' : color, stroke: color, strokeWidth: 1.25, key: `${r.at}` });
    return { x: cx, y: top, at: r.at, title: x.format(r.at), amount: r.c, rows: [{ label: 'Open', value: format(r.o) }, { label: 'High', value: format(r.h) }, { label: 'Low', value: format(r.l) }, { label: 'Close', value: format(r.c), color }], datum: r.datum };
  });
  marks.push(...notes.over);
  return trim(
    {
      marks,
      labels: [...frame.labels, ...axis.labels, ...notes.labels],
      hits,
      table: { columns: ['Date', 'Open', 'High', 'Low', 'Close'], rows: rows.map((r) => [x.format(r.at), format(r.o), format(r.h), format(r.l), format(r.c)]) },
      summary: describe(props.label, rows.length, 'period', `, between ${format(found[0])} and ${format(found[1])}`) + notes.summary,
      crosshair: 'x',
      domain: { x: axis.domain, y: frame.domain },
      xs: x,
      xAxis: axis.axis,
      warnings: [...(props.yScale === 'log' && !log ? ['Prices of zero or less can\'t be shown on a log scale, so this one is linear.'] : []), ...notes.warnings],
    },
    frame.plot,
    props.yDomain !== undefined || ctx.range !== undefined,
  );
}

export const calendarDef: ChartDef<CalendarHeatmapProps> = {
  name: 'CalendarHeatmap',
  build: buildCalendar,
  defaultHeight: (width, props) => Math.ceil(calendarCell(width, props).cell * 7 + 20),
};
export const matrixDef: ChartDef<MatrixProps> = {
  name: 'MatrixHeatmap',
  build: buildMatrix,
  defaultHeight: (_w, p) => Math.max(160, new Set((p.data ?? []).map((d: any, i: number) => String(accessor<any>(p.y, 'y')(d, i)))).size * 32 + 24),
};
export const timelineDef: ChartDef<TimelineProps> = {
  name: 'Timeline',
  build: buildTimeline,
  defaultHeight: (_w, p) => Math.max(140, new Set((p.data ?? []).map((d: any, i: number) => String(accessor<any>(p.name, 'label')(d, i)))).size * 32 + 30),
};
export const candlestickDef: ChartDef<CandlestickProps> = { name: 'Candlestick', build: buildCandlestick, defaultHeight: 280 };

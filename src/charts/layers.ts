/** Several charts drawn on top of each other, on one x axis and one or two value axes. */
import { axisLine, emptyScene, gridLine, plotArea, ticksX, titleLabels, titleRoom, valueDomain, valueFrame, type Plot } from '../core/frame';
import { accessor, axisFormat, extent, formatCompact, formatNumber, linear, logScale, logTicks, niceDomain, niceLogDomain, numberFormat, ticks, unique, type Linear, maxOf, type Accessor, type NumberFormat } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Label, type LegendItem, type Readout, type Scene } from '../core/types';
import type { Color, Mark } from '../marks/types';
import { annotate, annotatedValues, type AnnotationProps } from './annotate';
import { barDef, type BarChartProps } from './bar';
import { faceted, type Split } from './facet';
import { areaDef, lineDef, type AreaChartProps, type LineChartProps } from './line';
import { scatterDef, type ScatterProps } from './points';
import { percent, seriesColor, slotSize, trim, xScale, xValues, type AxisLabelProps, type FacetProps, type ZoomProps } from './shared';
import { candlestickDef, type CandlestickProps } from './time';

const CHARTS = { BarChart: barDef, LineChart: lineDef, AreaChart: areaDef, ScatterChart: scatterDef, Candlestick: candlestickDef };
/** Charts that can be a layer. */
export type LayerKind = keyof typeof CHARTS;
export const LAYER_KINDS = Object.keys(CHARTS) as LayerKind[];

/** What belongs to the whole chart, so a layer can't have its own. */
const WHOLE = ['annotations', 'columns', 'endLabels', 'facet', 'formatX', 'horizontal', 'lines', 'onRangeChange', 'xDomain', 'xLabel', 'xScale', 'yDomain', 'yLabel', 'yScale', 'zoom'] as const;

interface LayerCommon<T> {
  /** Named in the legend, the readout and the table. Default: the key that `y` reads. */
  label?: string;
  /** This layer's own rows. Default: the chart's `data`. */
  data?: T[];
  /** Which value axis it is measured on. Default `left`. */
  axis?: 'left' | 'right';
  /** Which palette colour it starts at, from 0. Default: the next one free. */
  color?: number;
  format?: NumberFormat;
}
type As<N extends LayerKind, P, T> = { chart: N } & LayerCommon<T> & Omit<P, keyof CommonProps | 'data' | (typeof WHOLE)[number]>;

/** One chart among the layers: `chart` says which, and the rest are that chart's own props. */
export type Layer<T = any> =
  | As<'BarChart', BarChartProps<T>, T>
  | As<'LineChart', LineChartProps<T>, T>
  | As<'AreaChart', AreaChartProps<T>, T>
  | As<'ScatterChart', ScatterProps<T>, T>
  | As<'Candlestick', CandlestickProps<T>, T>;

export interface LayerChartProps<T = any> extends CommonProps, AxisLabelProps, ZoomProps, AnnotationProps, FacetProps<T> {
  /** Drawn in order, the last on top. Each is `{ chart, y, label, axis, ... }`, where `chart` is BarChart, LineChart, AreaChart, ScatterChart or Candlestick and the rest are its own props. */
  layers: Layer[];
  /** Rows for every layer that has none of its own. */
  data?: T[];
  /** Reads x for every layer that doesn't say. Dates are placed by time, so layers may have different steps. */
  x?: Accessor<T>;
  /** Title of the right axis, with its unit. */
  rightLabel?: string;
  yDomain?: [number, number];
  /** `log` suits values that span several powers of ten. Not for bars and areas, which are read from zero. */
  yScale?: 'linear' | 'log';
  /** The same, for the right axis. */
  rightScale?: 'linear' | 'log';
  /** Lay x down the side. The right axis then runs along the top, and `zoom` does nothing. */
  horizontal?: boolean;
  /** Fixed [low, high] for the right axis. Default: fitted to its layers, with ticks on the same grid lines as the left. */
  rightDomain?: [number, number];
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

interface Used {
  layer: Record<string, any>;
  kind: LayerKind;
  name: string;
  right: boolean;
  log: boolean;
  data: unknown[];
  getX: (d: any, i: number) => unknown;
  /** How its axis writes ticks, if it has a say. */
  write?: (v: number) => string;
  props: CommonProps;
  /** Its series in every panel of small multiples, so colours agree between them. */
  series?: string[];
}

/**
 * Ticks for the right axis on the left one's grid lines, at round steps. Zero sits level on both sides when
 * both can show it, so bars on one axis and a line on the other don't disagree about what is nothing.
 */
export function alignTicks(left: number[], [lo, hi]: [number, number], [a, b]: [number, number]) {
  const step = left[1] - left[0];
  const below = (left[0] - lo) / step;
  const total = (hi - lo) / step;
  const zero = left.findIndex((v) => Math.abs(v) < step * 1e-9);
  const level = zero >= 0 && a <= 0 && b >= 0 && (a === 0 || zero + below > 1e-9) && (b === 0 || zero + below < total - 1e-9);
  for (let power = Math.floor(Math.log10((b - a) / total || 1)); ; power++) {
    for (const m of [1, 2, 2.5, 5]) {
      const size = m * 10 ** power;
      const first = level ? -zero * size : Math.floor(a / size + below + 1e-9) * size;
      const domain: [number, number] = [first - below * size, first + (total - below) * size];
      if (domain[0] <= a + size * 1e-6 && domain[1] >= b - size * 1e-6) return { domain, values: left.map((_, i) => Number((first + i * size).toPrecision(12))) };
    }
  }
}

const shift = (color: Color | undefined, by: number) => (color?.startsWith('series-') ? seriesColor(Number(color.slice(7)) + by) : color);

/** How many palette colours a scene uses. */
function colours(scene: Scene): number {
  let most = -1;
  const see = (c: Color | undefined) => {
    if (c?.startsWith('series-')) most = Math.max(most, Number(c.slice(7)));
  };
  for (const item of scene.legend ?? []) see(item.color);
  for (const m of scene.marks) {
    see(m.fill);
    see(m.stroke);
  }
  return most + 1;
}

interface Part {
  used: Used;
  scene: Scene;
  offset: number;
  byAt: Map<number, Hit[]>;
  /** What the legend, the readout and the table call one of its series. */
  title(series: string): string;
}

/** The readout at one x, over all layers. Written when read, as a line's own is. */
class LayersHit implements Hit {
  constructor(
    public x: number,
    public y: number,
    public at: number,
    private parts: Part[],
    private write: (at: number) => string,
  ) {}
  get title() {
    return this.write(this.at);
  }
  get rows(): Readout[] {
    return this.parts.flatMap((part) => {
      const all = read(part, this.at);
      const rows = all.slice(0, 6).map(({ label, value, color }) => ({ label, value, color }));
      return all.length > 6 ? [...rows, { label: part.used.name, value: `${all.length - 6} more` }] : rows;
    });
  }
  get datum() {
    const list = this.parts.flatMap((p) => (p.byAt.get(this.at) ?? []).flatMap((h) => h.datum as unknown));
    return list.length === 1 ? list[0] : list;
  }
}

/** One layer's values at an x: the column each belongs to, and how it is written. */
function read(part: Part, at: number): (Readout & { column: string })[] {
  return (part.byAt.get(at) ?? []).flatMap((hit) => {
    const color = (c: Color | undefined) => shift(c, part.offset);
    if (part.used.kind !== 'ScatterChart') return hit.rows.map((r) => ({ ...r, column: part.title(r.label), label: part.title(r.label), color: color(r.color) }));
    const [, y, size] = hit.rows;
    const column = part.title(y.label);
    const own = part.used.layer.name !== undefined;
    return [{ column, label: own ? hit.title : column, value: size ? `${y.value}, ${size.label} ${size.value}` : y.value, color: color(y.color) }];
  });
}

const SYMBOL: Record<LayerKind, LegendItem['symbol']> = { BarChart: 'square', LineChart: 'line', AreaChart: 'square', ScatterChart: 'circle', Candlestick: 'square' };
const WORD: Record<LayerKind, string> = { BarChart: 'bars', LineChart: 'line', AreaChart: 'area', ScatterChart: 'points', Candlestick: 'candles' };
/** Read from zero, rather than by their shape. */
const isSolid = (u: { kind: LayerKind }) => u.kind === 'BarChart' || u.kind === 'AreaChart';
const isPercent = (u: Used) => u.layer.mode === 'percent' || u.layer.stack === 'percent';

function prepare(props: LayerChartProps, warnings: string[]): Used[] {
  const list = (Array.isArray(props.layers) ? props.layers : []) as Record<string, any>[];
  const onlyRight = list.length > 0 && list.every((l) => l?.axis === 'right');
  const found = list.flatMap((layer, i): Used[] => {
    const kind = layer?.chart as LayerKind;
    if (!Object.hasOwn(CHARTS, kind)) {
      warnings.push(`layers[${i}]: ${JSON.stringify(layer?.chart)} can't be a layer, so it isn't drawn. Use ${LAYER_KINDS.join(', ')}.`);
      return [];
    }
    const name = String(layer.label ?? (typeof layer.y === 'string' ? layer.y : kind === 'Candlestick' ? 'Price' : `Layer ${i + 1}`));
    const own: Record<string, any> = { ...layer };
    const refused = WHOLE.filter((key) => own[key] !== undefined);
    for (const key of refused) delete own[key];
    if (refused.length) warnings.push(`layers[${i}] ("${name}"): ${refused.map((k) => `\`${k}\``).join(', ')} ${refused.length === 1 ? 'is' : 'are'} ignored in a layer.${refused.includes('lines') ? ' Add a LineChart layer instead.' : ''}${refused.includes('yScale') ? ' Set `yScale` or `rightScale` on the LayerChart.' : ''}`);
    if (own.stack === 'stream') {
      own.stack = 'stacked';
      warnings.push(`layers[${i}] ("${name}"): a stream has no value axis, so it is drawn as a plain stack.`);
    }
    const right = layer.axis === 'right' && !onlyRight;
    const data = Array.isArray(layer.data) ? layer.data : (props.data ?? []);
    const x = layer.x ?? props.x;
    const write = layer.formatValue ?? (layer.format !== undefined ? numberFormat(layer.format) : right ? undefined : props.formatValue);
    const log = (right || onlyRight ? props.rightScale : props.yScale) === 'log';
    const series = own.seriesNames;
    delete own.seriesNames;
    return [{ layer, kind, name, right, log, series, data, write, getX: accessor<any>(x, kind === 'Candlestick' ? 'date' : 'x'), props: { ...own, label: name, data, x, formatX: props.formatX, formatValue: write, format: undefined } as CommonProps }];
  });
  for (const right of [false, true]) {
    const side = found.filter((u) => u.right === right && u.log);
    const low = (u: Used) => u.kind === 'Candlestick' && u.data.some((d: any) => Number(d?.low) <= 0);
    const stuck = side.filter((u) => isSolid(u) || low(u));
    if (stuck.length) warnings.push(`A log scale has no zero, and ${stuck.map((u) => `"${u.name}"`).join(', ')} ${stuck.length === 1 ? 'needs' : 'need'} one, so that axis is linear.`);
    for (const u of side) {
      u.log = !stuck.length;
      if (u.log && u.kind !== 'AreaChart' && u.kind !== 'BarChart') u.props = { ...u.props, yScale: 'log' } as CommonProps;
    }
  }
  return found;
}

/** The plot, its value axes and where x runs, for one way up. Layers are always built upright, in `plot`. */
interface Stage {
  plot: Plot;
  /** Where an x falls is not known yet; the value axes are. */
  domain: [number, number];
  right: [number, number] | null;
  marks: Mark[];
  labels: Label[];
  /** A left value's place on the page. */
  y: Linear;
  /** The plot as the page shows it: the same, unless the chart lies on its side. */
  page: Plot;
}

interface AxisPlan {
  left: { domain: [number, number]; log: boolean; write?: (v: number) => string };
  right: { data: [number, number]; log: boolean; write?: (v: number) => string; fixed: boolean } | null;
  values: boolean;
}

function upright(props: LayerChartProps, ctx: BuildContext, plan: AxisPlan): Stage {
  const { left, right } = plan;
  const size = ctx.metrics.fontSize;
  // Room above for values written over bars, and for the right title when there is no left one to make it.
  const aloft = (plan.values ? size + 8 : 8) + (props.rightLabel && right && !props.yLabel ? size + 10 : 0);
  const value = (room: number) => valueFrame({ ...ctx, share: undefined }, { y: { data: left.domain, domain: left.domain, format: left.write, log: left.log }, right: room, top: aloft, xLabel: props.xLabel, yLabel: props.yLabel });
  let frame = value(8);
  const labels: Label[] = [];
  const marks: Mark[] = [];
  let domain: [number, number] | null = null;
  if (right) {
    const plain = !right.fixed && !right.log && !left.log && frame.values.length > 1;
    const found = plain ? alignTicks(frame.values, frame.domain, right.data) : null;
    domain = found?.domain ?? right.data;
    // A fixed range or a log scale has round numbers of its own, which rarely fall on the grid lines.
    const values = found?.values ?? (right.log ? logTicks : ticks)(right.data, Math.max(2, frame.values.length));
    const write = right.write ?? (right.log ? formatCompact : axisFormat(values));
    frame = value(Math.ceil(maxOf(values.map((v) => ctx.metrics.measure(write(v))))) + 12);
    const { plot } = frame;
    const y = (right.log ? logScale : linear)(domain, [plot.bottom, plot.top]);
    for (const v of values) {
      if (!found) marks.push(axisLine([plot.right, y(v), plot.right + 4, y(v)]));
      labels.push({ x: plot.right + 6, y: y(v), text: write(v), anchor: 'start', baseline: 'middle', kind: 'tick' });
    }
    marks.push(axisLine([plot.right, plot.top, plot.right, plot.bottom]));
  }
  return { plot: frame.plot, page: frame.plot, domain: frame.domain, right: domain, y: frame.y, marks: [...frame.marks, ...marks], labels: [...frame.labels, ...labels] };
}

/** On its side: x runs down the page, values to the right, and the second axis along the top. */
function sideways(props: LayerChartProps, ctx: BuildContext, plan: AxisPlan, xLabels: (plot: Plot) => Label[]): Stage {
  const { left, right } = plan;
  const size = ctx.metrics.fontSize;
  const titles = { xLabel: props.yLabel, yLabel: props.xLabel };
  const top = 8 + (right ? size + 6 : 0) + (titles.yLabel || (right && props.rightLabel) ? size + 10 : 0);
  const bottom = ctx.height - size - 12 - titleRoom(ctx, titles).bottom;
  const along = Math.max(1, bottom - top);
  const names = xLabels({ left: top, right: top + along, width: along, top: 0, bottom: 1, height: 1 });
  const beside = Math.min(ctx.width * 0.4, Math.max(0, maxOf(names.map((l) => ctx.metrics.measure(l.text)))) + 10);
  const ahead = plan.values ? ctx.metrics.measure((left.write ?? formatNumber)(left.domain[1])) + 12 : 14;
  const page = plotArea(ctx, { left: beside, right: ahead, top, bottom: ctx.height - top - along });
  const y = (left.log ? logScale : linear)(left.domain, [page.left, page.right]);
  const marks: Mark[] = [];
  const labels: Label[] = names.map((l) => ({ x: page.left - 6, y: l.x, text: l.text, anchor: 'end', baseline: 'middle', kind: 'tick', maxWidth: beside - 6 }));
  const { values, write } = ticksX(y, ctx, left.write, left.log);
  for (const v of values) {
    marks.push(gridLine([y(v), page.top, y(v), page.bottom]));
    labels.push({ x: y(v), y: page.bottom + 7, text: write(v), anchor: 'middle', baseline: 'top', kind: 'tick' });
  }
  const zero = left.log ? page.left : y(Math.max(left.domain[0], Math.min(left.domain[1], 0)));
  marks.push(axisLine([zero, page.top, zero, page.bottom]));
  let domain: [number, number] | null = null;
  if (right) {
    const found = !right.fixed && !right.log && !left.log && values.length > 1 ? alignTicks(values, left.domain, right.data) : null;
    domain = found?.domain ?? right.data;
    const over = (right.log ? logScale : linear)(domain, [page.left, page.right]);
    const own = found ? { values: found.values, write: right.write ?? axisFormat(found.values) } : ticksX(over, ctx, right.write, right.log);
    const widest = maxOf(own.values.map((v) => ctx.metrics.measure(own.write(v)))) + 8;
    const apart = own.values.length > 1 ? Math.abs(over(own.values[1]) - over(own.values[0])) : Infinity;
    const every = Math.max(1, Math.ceil(widest / apart));
    own.values.forEach((v, i) => {
      if (!found) marks.push(axisLine([over(v), page.top - 4, over(v), page.top]));
      if (i % every === 0) labels.push({ x: over(v), y: page.top - 5, text: own.write(v), anchor: 'middle', baseline: 'bottom', kind: 'tick' });
    });
    marks.push(axisLine([page.left, page.top, page.right, page.top]));
  }
  labels.push(...titleLabels(ctx, page, titles));
  // Upright, as the layers see it: x from the top of the page down, values from the page's left edge up.
  const plot: Plot = { left: page.top, right: page.bottom, width: page.height, top: 0, bottom: page.width, height: page.width };
  return { plot, page, domain: left.domain, right: domain, y, marks, labels };
}

/** A quarter turn, from the upright plot to the page. */
function turnMark(m: Mark, page: Plot): Mark {
  const over = (y: number) => page.right - y;
  const points = (list: number[]) => list.map((_, i) => (i % 2 ? list[i - 1] : over(list[i + 1])));
  switch (m.type) {
    case 'rect':
      return { ...m, x: over(m.y + m.h), y: m.x, w: m.h, h: m.w, from: m.from === 'bottom' ? 'left' : m.from };
    case 'point':
      return { ...m, x: over(m.y), y: m.x };
    case 'band':
      return { ...m, top: points(m.top), bottom: points(m.bottom) };
    default:
      return { ...m, points: points(m.points) };
  }
}
/** Text stays level; what sat above a bar now follows its end. */
const turnLabel = (l: Label, page: Plot): Label => ({ ...l, x: page.right - l.y, y: l.x, anchor: l.baseline === 'bottom' ? 'start' : l.baseline === 'top' ? 'end' : 'middle', baseline: 'middle', maxWidth: undefined });

function buildLayers(props: LayerChartProps, ctx: BuildContext): Scene {
  const warnings: string[] = [];
  const all = prepare(props, warnings);
  const xs = ctx.share?.xs ?? all.flatMap((u) => u.data.map(u.getX));
  const x = xValues(xs, props.formatX);
  const turned = Boolean(props.horizontal);
  const range = turned ? undefined : ctx.range;
  if (x.kind === 'category' && all.some((u) => u.data.length && xValues(u.data.map(u.getX)).kind !== 'category')) {
    warnings.push('Some layers have dates or numbers as x and others have names, so every x is drawn as a category, evenly spaced.');
  }
  const build = (u: Used, frame?: BuildContext['frame']) => (CHARTS[u.kind] as unknown as ChartDef<CommonProps>).build(u.props, { ...ctx, range, share: { xs, series: u.series }, frame });

  // Once to learn each layer's reach, then once more on the axes they share.
  const alone = all.map((u) => build(u));
  const panel = ctx.share !== undefined;
  const drawn = all.filter((u, i) => {
    if (alone[i].empty && !panel) warnings.push(`"${u.name}" has nothing to draw.`);
    return !alone[i].empty;
  });
  if (!drawn.length) return emptyScene(`${props.label}. No data.`, undefined, unique([...warnings, ...alone.flatMap((s) => s.warnings ?? [])]));
  const side = (right: boolean) => drawn.filter((u) => u.right === right);
  const reach = (right: boolean) => extent(all.flatMap((u, i) => (u.right === right && !alone[i].empty ? (alone[i].domain?.y ?? []) : [])));
  // With nothing on the left, the right one's layers take its place. In a panel the axes are the same in all.
  const alongside = side(false).length > 0 || ctx.share?.right !== undefined;
  const rights = alongside ? side(true) : [];
  const lefts = alongside ? side(false) : drawn;
  const log = lefts.some((u) => u.log);
  const measured = ctx.share?.y ?? reach(false) ?? reach(true)!;
  const noted = extent([...measured, ...annotatedValues(props.annotations).filter((v) => !log || v > 0)])!;
  const roomy = noted[0] < measured[0] || noted[1] > measured[1] ? (log ? niceLogDomain : niceDomain)(noted) : measured;
  const domainY = valueDomain({ domain: props.yDomain ?? roomy, data: roomy, log });
  const writer = (list: Used[]) => (list.length && list.every(isPercent) ? percent : list.find((u) => u.write && !isPercent(u))?.write);
  for (const list of [lefts, rights]) {
    if (list.some(isPercent) && !list.every(isPercent)) warnings.push(`${list.filter(isPercent).map((u) => `"${u.name}"`).join(', ')} is a share of 100% and is on the same axis as plain values. Put it on the other axis.`);
  }
  const second = ctx.share?.right ?? (rights.length ? reach(true)! : null);
  const rightLog = rights.some((u) => u.log);
  const plan: AxisPlan = {
    left: { domain: domainY, log, write: writer(lefts) ?? props.formatValue },
    right: second && { data: valueDomain({ domain: props.rightDomain ?? second, data: second, log: rightLog }), log: rightLog, write: writer(rights.length ? rights : all.filter((u) => u.right)), fixed: props.rightDomain !== undefined },
    values: all.some((u) => Boolean(u.layer.values)),
  };

  const positions = unique(xs.map(x.at).filter((p): p is number => p !== null)).sort((a, b) => a - b);
  let domain: [number, number] = x.kind === 'category' ? [0, x.names.length - 1] : [positions[0], positions[positions.length - 1]];
  if (x.kind !== 'category') {
    // Bars and candles reach half a step past their own x.
    const ends = drawn.filter((u) => u.kind === 'BarChart' || u.kind === 'Candlestick').flatMap((u) => {
      const own = u.data.map((d, i) => x.at(u.getX(d, i))).filter((p): p is number => p !== null);
      const [lo, hi] = extent(own)!;
      const half = slotSize(x, own) / 2;
      return [lo - half, hi + half];
    });
    if (ends.length) domain = extent([...domain, ...ends])!;
    else if (x.kind === 'number' && drawn.some((u) => u.kind === 'ScatterChart')) domain = niceDomain(domain);
    domain = range ?? ctx.share?.x ?? domain;
  }
  const bare = { ...ctx, range: undefined, share: undefined };
  const down = (plot: Plot): Label[] => {
    if (x.kind !== 'category') return xScale(x, positions, plot, bare, domain).labels;
    const step = plot.width / Math.max(1, x.names.length);
    const every = Math.max(1, Math.ceil((ctx.metrics.fontSize + 5) / step));
    return x.names.flatMap((_, i) => (i % every ? [] : [{ x: plot.left + step * (i + 0.5), y: 0, text: x.format(i) }]));
  };
  const stage = turned ? sideways(props, ctx, plan, down) : upright(props, ctx, plan);
  const { plot, page } = stage;
  if (stage.right && !log && !rightLog && rights.some(isSolid) && lefts.some(isSolid)) {
    const zero = ([lo, hi]: [number, number]) => (0 - lo) / (hi - lo);
    if (Math.abs(zero(stage.right) - zero(stage.domain)) > 0.005) {
      warnings.push('Zero is at a different height on the two axes, so the bars or areas on them start from different places. Set `yDomain` and `rightDomain`, or use two charts with the same `link`.');
    }
  }
  const axis = xScale(x, positions, plot, bare, domain);
  const notes = annotate(props.annotations, {
    plot: page,
    ctx,
    sideways: turned,
    x: (v) => {
      const at = x.at(v);
      return at === null ? null : [axis.scale(at), axis.scale(at)];
    },
    y: stage.y,
  });

  const cut = range !== undefined || props.yDomain !== undefined || props.rightDomain !== undefined;
  let next = 0;
  const scenes = all.flatMap((used) => {
    const on = rights.includes(used) ? stage.right! : stage.domain;
    const scene = drawn.includes(used) ? trim(build(used, { plot, x: domain, y: on, turned }), plot, cut) : null;
    const offset = used.layer.color ?? next;
    // A layer with nothing in this panel still keeps its colours.
    next = Math.max(next, offset + (scene ? colours(scene) : panel && used.kind !== 'Candlestick' ? (used.series?.length ?? 1) : 0));
    return scene ? [{ used, scene, offset }] : [];
  });
  // A series name on its own is enough, unless two layers have one called the same.
  const names = scenes.map(({ scene }) => (scene.legend ?? []).map((l) => l.label));
  const parts = scenes.map(({ used, scene, offset }, i): Part => {
    const byAt = new Map<number, Hit[]>();
    for (const hit of scene.hits) {
      const list = byAt.get(hit.at!);
      if (list) list.push(hit);
      else byAt.set(hit.at!, [hit]);
    }
    const taken = new Set(names.flatMap((n, k) => (k === i ? [] : n)));
    return { used, scene, offset, byAt, title: (series) => (series === 'Value' ? used.name : taken.has(series) ? `${used.name}, ${series}` : series) };
  });

  const marks: Mark[] = [...stage.marks, ...(turned ? [] : axis.marks), ...notes.under];
  const labels: Label[] = [...stage.labels, ...(turned ? [] : axis.labels)];
  if (props.rightLabel && stage.right) {
    const half = ctx.width / 2 - 6;
    for (const l of labels) if (l.kind === 'axis' && l.y === 0) l.maxWidth = half;
    labels.push({ x: ctx.width, y: 0, text: props.rightLabel, anchor: 'end', baseline: 'top', kind: 'axis', maxWidth: half });
  }
  const legend: LegendItem[] = [];
  parts.forEach(({ used, scene, offset, title: call }, i) => {
    for (const m of scene.marks) {
      const own = { ...m, fill: shift(m.fill, offset), stroke: shift(m.stroke, offset), series: m.series === undefined ? undefined : m.series + offset, key: m.key === undefined ? undefined : `${i}:${m.key}` } as Mark;
      marks.push(turned ? turnMark(own, page) : own);
    }
    labels.push(...(turned ? scene.labels.map((l) => turnLabel(l, page)) : scene.labels));
    const where = rights.includes(used) ? (turned ? ' (top axis)' : ' (right axis)') : '';
    if (scene.legend) legend.push(...scene.legend.map((l) => ({ ...l, label: call(l.label) + where, color: shift(l.color, offset)! })));
    else legend.push({ label: used.name + where, color: used.kind === 'Candlestick' ? 'ink' : seriesColor(offset), symbol: SYMBOL[used.kind], pattern: used.kind === 'BarChart' ? 'auto' : 'none' });
  });
  marks.push(...notes.over);
  labels.push(...notes.labels);

  const ats = unique(parts.flatMap((p) => [...p.byAt.keys()])).sort((a, b) => a - b);
  const hits = ats.map((at) => {
    const along = Math.max(plot.left, Math.min(plot.right, axis.scale(at)));
    const across = parts.reduce((y, p) => p.byAt.get(at)?.[0].y ?? y, plot.top);
    return turned ? new LayersHit(page.right - across, along, at, parts, x.format) : new LayersHit(along, across, at, parts, x.format);
  });
  const columns = parts.map(({ used, scene, title: call }) => (used.kind === 'Candlestick' ? ['Open', 'High', 'Low', 'Close'] : (scene.legend?.map((l) => call(l.label)) ?? [used.name])));
  const bars = drawn.filter((u) => u.kind === 'BarChart');
  if (bars.length > 1) warnings.push(`The bars of ${bars.map((b) => `"${b.name}"`).join(' and ')} stand on the same spot and cover each other. Use one BarChart layer with \`series\`.`);
  return {
    marks,
    labels,
    hits,
    legend,
    table: lazyTable([props.xLabel ?? (typeof props.x === 'string' ? props.x : 'x'), ...columns.flat()], ats.length, (k) => [
      x.format(ats[k]),
      ...parts.flatMap((part, i) => {
        const found = read(part, ats[k]);
        return columns[i].map((c) => found.filter((f) => f.column === c).map((f) => f.value).join('; ') || '—');
      }),
    ]),
    summary: `${props.label}. ${parts.map(({ used: u, scene }) => `${scene.legend?.map((l) => l.label).join(' and ') ?? u.name} as ${WORD[u.kind]}${rights.includes(u) ? (turned ? ' on the top axis' : ' on the right axis') : ''}`).join(', ')}, at ${ats.length} x value${ats.length === 1 ? '' : 's'}.${notes.summary}`,
    crosshair: turned ? 'y' : 'x',
    domain: { x: x.kind === 'category' ? undefined : axis.domain, y: stage.domain, right: stage.right ?? undefined },
    xs: x,
    xAxis: turned ? undefined : axis.axis,
    warnings: unique([...warnings, ...parts.flatMap((p) => (p.scene.warnings ?? []).map((w) => `"${p.used.name}": ${w}`)), ...notes.warnings]),
  };
}

const rowsOf = (props: LayerChartProps, layer: any): any[] => (Array.isArray(layer?.data) ? layer.data : (props.data ?? []));

/** Splits every layer. One whose rows don't have the key, such as an average of all, is drawn in each panel. */
const split: Split<LayerChartProps> = {
  names: (props) => {
    const by = accessor<any>(props.facet, 'facet');
    const keys = (props.layers ?? []).flatMap((l) => {
      const found = rowsOf(props, l).map(by);
      return found.some((k) => k !== undefined) ? found.map(String) : [];
    });
    return unique(keys);
  },
  xs: (props) => prepare(props, []).flatMap((u) => u.data.map(u.getX)),
  pick: (props, name) => {
    const by = accessor<any>(props.facet, 'facet');
    const layers = props.layers.map((l: any) => {
      const rows = rowsOf(props, l);
      const has = rows.some((d, i) => by(d, i) !== undefined);
      const series = l.series === undefined ? undefined : unique(rows.map(accessor<any>(l.series, 'series')).map(String));
      return { ...l, seriesNames: series, data: has ? rows.filter((d, i) => String(by(d, i)) === name) : rows };
    });
    return { ...props, layers };
  },
};

export const layerDef: ChartDef<LayerChartProps> = /* @__PURE__ */ faceted(
  {
    name: 'LayerChart',
    build: buildLayers,
    defaultHeight: (_width, props) => {
      if (!props.horizontal) return 260;
      const x = xValues(split.xs(props));
      return x.kind === 'category' ? Math.max(160, x.names.length * 30 + 60) : 260;
    },
  },
  split,
);

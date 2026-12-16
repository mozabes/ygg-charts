/** Several charts drawn on top of each other, on one x axis and one or two value axes. */
import { axisLine, emptyScene, valueFrame } from '../core/frame';
import { accessor, axisFormat, extent, linear, niceDomain, numberFormat, ticks, unique, maxOf, type Accessor, type NumberFormat } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Label, type LegendItem, type Readout, type Scene } from '../core/types';
import type { Color, Mark } from '../marks/types';
import { annotate, annotatedValues, type AnnotationProps } from './annotate';
import { barDef, type BarChartProps } from './bar';
import { areaDef, lineDef, type AreaChartProps, type LineChartProps } from './line';
import { scatterDef, type ScatterProps } from './points';
import { percent, seriesColor, slotSize, trim, xScale, xValues, type AxisLabelProps, type ZoomProps } from './shared';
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

export interface LayerChartProps<T = any> extends CommonProps, AxisLabelProps, ZoomProps, AnnotationProps {
  /** Drawn in order, the last on top. Each is `{ chart, y, label, axis, ... }`, where `chart` is BarChart, LineChart, AreaChart, ScatterChart or Candlestick and the rest are its own props. */
  layers: Layer[];
  /** Rows for every layer that has none of its own. */
  data?: T[];
  /** Reads x for every layer that doesn't say. Dates are placed by time, so layers may have different steps. */
  x?: Accessor<T>;
  /** Title of the right axis, with its unit. */
  rightLabel?: string;
  yDomain?: [number, number];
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
  data: unknown[];
  getX: (d: any, i: number) => unknown;
  /** How its axis writes ticks, if it has a say. */
  write?: (v: number) => string;
  props: CommonProps;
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
const isPercent = (u: Used) => u.layer.mode === 'percent' || u.layer.stack === 'percent';

function prepare(props: LayerChartProps, warnings: string[]): Used[] {
  const list = (Array.isArray(props.layers) ? props.layers : []) as Record<string, any>[];
  const onlyRight = list.length > 0 && list.every((l) => l?.axis === 'right');
  return list.flatMap((layer, i): Used[] => {
    const kind = layer?.chart as LayerKind;
    if (!Object.hasOwn(CHARTS, kind)) {
      warnings.push(`layers[${i}]: ${JSON.stringify(layer?.chart)} can't be a layer, so it isn't drawn. Use ${LAYER_KINDS.join(', ')}.`);
      return [];
    }
    const name = String(layer.label ?? (typeof layer.y === 'string' ? layer.y : kind === 'Candlestick' ? 'Price' : `Layer ${i + 1}`));
    const own: Record<string, any> = { ...layer };
    const refused = WHOLE.filter((key) => own[key] !== undefined);
    for (const key of refused) delete own[key];
    if (refused.length) warnings.push(`layers[${i}] ("${name}"): ${refused.map((k) => `\`${k}\``).join(', ')} ${refused.length === 1 ? 'is' : 'are'} ignored in a layer.${refused.includes('lines') ? ' Add a LineChart layer instead.' : ''}`);
    if (own.stack === 'stream') {
      own.stack = 'stacked';
      warnings.push(`layers[${i}] ("${name}"): a stream has no value axis, so it is drawn as a plain stack.`);
    }
    const right = layer.axis === 'right' && !onlyRight;
    const data = Array.isArray(layer.data) ? layer.data : (props.data ?? []);
    const x = layer.x ?? props.x;
    const write = layer.formatValue ?? (layer.format !== undefined ? numberFormat(layer.format) : right ? undefined : props.formatValue);
    return [{ layer, kind, name, right, data, write, getX: accessor<any>(x, kind === 'Candlestick' ? 'date' : 'x'), props: { ...own, label: name, data, x, formatX: props.formatX, formatValue: write, format: undefined } as CommonProps }];
  });
}

function buildLayers(props: LayerChartProps, ctx: BuildContext): Scene {
  const warnings: string[] = [];
  const all = prepare(props, warnings);
  const xs = all.flatMap((u) => u.data.map(u.getX));
  const x = xValues(xs, props.formatX);
  if (x.kind === 'category' && all.some((u) => u.data.length && xValues(u.data.map(u.getX)).kind !== 'category')) {
    warnings.push('Some layers have dates or numbers as x and others have names, so every x is drawn as a category, evenly spaced.');
  }
  const build = (u: Used, more: Partial<BuildContext>) => (CHARTS[u.kind] as unknown as ChartDef<CommonProps>).build(u.props, { ...ctx, share: { xs }, ...more });

  // Once to learn each layer's reach, then once more on the axes they share.
  const alone = all.map((u) => build(u, {}));
  const drawn = all.filter((u, i) => {
    if (alone[i].empty) warnings.push(`"${u.name}" has nothing to draw.`);
    return !alone[i].empty;
  });
  if (!drawn.length) return emptyScene(`${props.label}. No data.`, undefined, unique([...warnings, ...alone.flatMap((s) => s.warnings ?? [])]));
  const side = (right: boolean) => drawn.filter((u) => u.right === right);
  const reach = (right: boolean) => extent(all.flatMap((u, i) => (u.right === right && !alone[i].empty ? (alone[i].domain?.y ?? []) : [])));
  // The right axis has no say where there is nothing on the left.
  const rights = side(false).length ? side(true) : [];
  const measured = reach(false) ?? reach(true)!;
  const noted = extent([...measured, ...annotatedValues(props.annotations)])!;
  const leftDomain = props.yDomain ?? (noted[0] < measured[0] || noted[1] > measured[1] ? niceDomain(noted) : measured);
  const writer = (list: Used[]) => (list.length && list.every(isPercent) ? percent : list.find((u) => u.write && !isPercent(u))?.write);
  for (const list of [side(false), rights]) {
    if (list.some(isPercent) && !list.every(isPercent)) warnings.push(`${list.filter(isPercent).map((u) => `"${u.name}"`).join(', ')} is a share of 100% and is on the same axis as plain values. Put it on the other axis.`);
  }

  // Room above for values written over bars, and for the right title when there is no left one to make it.
  const aloft = (all.some((u) => u.layer.values) ? ctx.metrics.fontSize + 8 : 8) + (props.rightLabel && rights.length && !props.yLabel ? ctx.metrics.fontSize + 10 : 0);
  const value = (room: number) =>
    valueFrame(ctx, { y: { data: leftDomain, domain: leftDomain, format: writer(side(false)) ?? props.formatValue }, right: room, top: aloft, xLabel: props.xLabel, yLabel: props.yLabel });
  let frame = value(8);
  let rightDomain: [number, number] | null = null;
  const rightLabels: Label[] = [];
  const rightMarks: Mark[] = [];
  if (rights.length) {
    const data = props.rightDomain ?? reach(true)!;
    const found = props.rightDomain || frame.values.length < 2 ? null : alignTicks(frame.values, frame.domain, data);
    rightDomain = found?.domain ?? data;
    // A fixed range has round numbers of its own, which rarely fall on the grid lines.
    const values = found?.values ?? ticks(data, Math.max(2, frame.values.length));
    const write = writer(rights) ?? axisFormat(values);
    frame = value(Math.ceil(maxOf(values.map((v) => ctx.metrics.measure(write(v))))) + 12);
    const { plot } = frame;
    const y = linear(rightDomain, [plot.bottom, plot.top]);
    for (const v of values) {
      if (!found) rightMarks.push(axisLine([plot.right, y(v), plot.right + 4, y(v)]));
      rightLabels.push({ x: plot.right + 6, y: y(v), text: write(v), anchor: 'start', baseline: 'middle', kind: 'tick' });
    }
    rightMarks.push(axisLine([plot.right, plot.top, plot.right, plot.bottom]));
    // Bars and areas are read from zero, so two sets of them need one zero. A line is read by its shape.
    const solid = (u: Used) => u.kind === 'BarChart' || u.kind === 'AreaChart';
    if (Math.abs(y(0) - frame.y(0)) > 1 && rights.some(solid) && side(false).some(solid)) {
      warnings.push('Zero is at a different height on the two axes, so the bars or areas on them start from different places. Set `yDomain` and `rightDomain`, or use two charts with the same `link`.');
    }
  }
  const { plot } = frame;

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
    domain = ctx.range ?? domain;
  }
  const axis = xScale(x, positions, plot, ctx, domain);
  const notes = annotate(props.annotations, {
    plot,
    ctx,
    x: (v) => {
      const at = x.at(v);
      return at === null ? null : [axis.scale(at), axis.scale(at)];
    },
    y: frame.y,
  });

  const cut = ctx.range !== undefined || props.yDomain !== undefined || props.rightDomain !== undefined;
  let next = 0;
  const scenes = drawn.map((used) => {
    const scene = trim(build(used, { frame: { plot, x: domain, y: rights.includes(used) ? rightDomain! : frame.domain } }), plot, cut);
    const offset = used.layer.color ?? next;
    next = Math.max(next, offset + colours(scene));
    return { used, scene, offset };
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

  const marks: Mark[] = [...frame.marks, ...rightMarks, ...axis.marks, ...notes.under];
  const labels: Label[] = [...frame.labels, ...rightLabels, ...axis.labels];
  if (props.rightLabel && rights.length) {
    const half = ctx.width / 2 - 6;
    for (const l of labels) if (l.kind === 'axis' && l.y === 0) l.maxWidth = half;
    labels.push({ x: ctx.width, y: 0, text: props.rightLabel, anchor: 'end', baseline: 'top', kind: 'axis', maxWidth: half });
  }
  const legend: LegendItem[] = [];
  parts.forEach(({ used, scene, offset, title: call }, i) => {
    for (const m of scene.marks) {
      marks.push({ ...m, fill: shift(m.fill, offset), stroke: shift(m.stroke, offset), series: m.series === undefined ? undefined : m.series + offset, key: m.key === undefined ? undefined : `${i}:${m.key}` } as Mark);
    }
    labels.push(...scene.labels);
    const where = rights.includes(used) ? ' (right axis)' : '';
    if (scene.legend) legend.push(...scene.legend.map((l) => ({ ...l, label: call(l.label) + where, color: shift(l.color, offset)! })));
    else legend.push({ label: used.name + where, color: used.kind === 'Candlestick' ? 'ink' : seriesColor(offset), symbol: SYMBOL[used.kind], pattern: used.kind === 'BarChart' ? 'auto' : 'none' });
  });
  marks.push(...notes.over);
  labels.push(...notes.labels);

  const ats = unique(parts.flatMap((p) => [...p.byAt.keys()])).sort((a, b) => a - b);
  const hits = ats.map((at) => new LayersHit(Math.max(plot.left, Math.min(plot.right, axis.scale(at))), parts.reduce((y, p) => p.byAt.get(at)?.[0].y ?? y, plot.top), at, parts, x.format));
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
    summary: `${props.label}. ${parts.map(({ used: u, scene }) => `${scene.legend?.map((l) => l.label).join(' and ') ?? u.name} as ${WORD[u.kind]}${rights.includes(u) ? ' on the right axis' : ''}`).join(', ')}, at ${ats.length} x value${ats.length === 1 ? '' : 's'}.${notes.summary}`,
    crosshair: 'x',
    domain: { x: axis.domain, y: frame.domain },
    xs: x,
    xAxis: axis.axis,
    warnings: unique([...warnings, ...parts.flatMap((p) => (p.scene.warnings ?? []).map((w) => `"${p.used.name}": ${w}`)), ...notes.warnings]),
  };
}

export const layerDef: ChartDef<LayerChartProps> = { name: 'LayerChart', build: buildLayers, defaultHeight: 260 };

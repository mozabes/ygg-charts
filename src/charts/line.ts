/** Line, area, stacked area and streamgraph. */
import { emptyScene, valueFrame } from '../core/frame';
import { accessor, extent, formatNumber, num, quantile, sum, unique, type Accessor, maxOf } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Label, type Scene } from '../core/types';
import { thinPolyline } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { describe, groups, seriesColor, seriesLegend, xScale, xValues } from './shared';

export interface SeriesProps<T = any> extends CommonProps {
  data: T[];
  /** Dates (`YYYY-MM-DD`), numbers or categories. Default `"x"`. */
  x?: Accessor<T>;
  /** Default `"y"`. A null or missing value leaves a gap. */
  y?: Accessor<T>;
  /** Splits the data into one series per value. */
  series?: Accessor<T>;
  yDomain?: [number, number];
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

export interface LineChartProps<T = any> extends SeriesProps<T> {
  /** A dashed reference line at this value. */
  target?: number;
  targetLabel?: string;
  step?: boolean;
  points?: boolean;
  /** Break the line where neighbours are further apart than this (days for dates). */
  maxGap?: number;
  /** Name each series at the end of its line. */
  endLabels?: boolean;
}

export interface AreaChartProps<T = any> extends SeriesProps<T> {
  /** `stream` centres the stack, which makes a streamgraph. */
  stack?: 'none' | 'stacked' | 'stream';
}

interface Point {
  at: number;
  v: number | null;
  datum: unknown;
}

function prepare<T>(props: SeriesProps<T>) {
  const getX = accessor<T>(props.x, 'x');
  const getY = accessor<T>(props.y, 'y');
  const data = props.data ?? [];
  const x = xValues(data.map(getX), props.formatX);
  const sets = groups(data, props.series ? accessor<T>(props.series, 'series') : null).map((g) => ({
    ...g,
    points: g.items
      .map((d, i): Point | null => {
        const at = x.at(getX(d, i));
        return at === null ? null : { at, v: num(getY(d, i)), datum: d };
      })
      .filter((p): p is Point => p !== null)
      .sort((a, b) => a.at - b.at),
  }));
  const positions = unique(sets.flatMap((s) => s.points.map((p) => p.at))).sort((a, b) => a - b);
  return { x, sets, positions };
}

type Sets = ReturnType<typeof prepare>['sets'];

/** What every readout of one chart shares. */
interface ReadoutSource {
  sets: Sets;
  byAt: Map<number, Point>[];
  title: (at: number) => string;
  format: (v: number) => string;
}

/**
 * The readout at one x position. Title, rows and datum are built when read, which is only for the hit being
 * shown: a 300k-point series would otherwise format 600k strings nobody sees. A class, because objects
 * with getters of their own are slow to create.
 */
class SeriesHit implements Hit {
  constructor(
    public x: number,
    public y: number,
    private at: number,
    private source: ReadoutSource,
  ) {}
  private present() {
    const { sets, byAt } = this.source;
    return sets.flatMap((s, i) => {
      const point = byAt[i].get(this.at);
      return point && point.v !== null ? [{ s, point }] : [];
    });
  }
  get title() {
    return this.source.title(this.at);
  }
  get rows() {
    return this.present().map((e) => ({ label: e.s.name || 'Value', value: this.source.format(e.point.v!), color: seriesColor(e.s.index) }));
  }
  get datum() {
    const list = this.present();
    return list.length === 1 ? list[0].point.datum : list.map((e) => e.point.datum);
  }
}

function readouts(
  sets: Sets,
  positions: number[],
  px: (at: number) => number,
  py: (setIndex: number, at: number) => number | null,
  title: (at: number) => string,
  format: (v: number) => string,
): Hit[] {
  const byAt = sets.map((s) => {
    const m = new Map<number, Point>();
    for (const p of s.points) m.set(p.at, p);
    return m;
  });
  const source: ReadoutSource = { sets, byAt, title, format };
  const hits: Hit[] = [];
  for (const at of positions) {
    let first = -1;
    for (let i = 0; i < sets.length; i++) {
      const p = byAt[i].get(at);
      if (p && p.v !== null) {
        first = i;
        break;
      }
    }
    if (first >= 0) hits.push(new SeriesHit(px(at), py(first, at) ?? 0, at, source));
  }
  return hits;
}

function table(props: SeriesProps, sets: ReturnType<typeof prepare>['sets'], positions: number[], title: (at: number) => string, format: (v: number) => string) {
  const byAt = sets.map((s) => new Map(s.points.map((p) => [p.at, p.v])));
  return lazyTable([typeof props.x === 'string' ? props.x : 'x', ...sets.map((s) => s.name || 'Value')], positions.length, (k) => {
    const at = positions[k];
    return [title(at), ...byAt.map((m) => (m.get(at) == null ? '—' : format(m.get(at)!)))];
  });
}

function buildLine(props: LineChartProps, ctx: BuildContext): Scene {
  const { x, sets, positions } = prepare(props);
  const values = sets.flatMap((s) => s.points.map((p) => p.v));
  const found = extent([...values, props.target ?? null]);
  if (!found || !positions.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const names = sets.map((s) => s.name);
  const endRoom = props.endLabels && sets.length > 1 ? maxOf(names.map((n) => ctx.metrics.measure(n))) + 12 : 8;
  const frame = valueFrame(ctx, { y: { data: found, domain: props.yDomain, format }, right: endRoom });
  const axis = xScale(x, positions, frame.plot, ctx);
  const marks: Mark[] = [...frame.marks, ...axis.marks];
  const labels: Label[] = [...frame.labels, ...axis.labels];

  if (props.target !== undefined) {
    const y = frame.y(props.target);
    marks.push({ type: 'line', points: [frame.plot.left, y, frame.plot.right, y], width: 1.5, stroke: 'ink', dash: [6, 4], chrome: true });
    labels.push({ x: frame.plot.right, y: y - 3, text: props.targetLabel ?? `Target ${format(props.target)}`, anchor: 'end', baseline: 'bottom', kind: 'note' });
  }

  for (const set of sets) {
    const steps = set.points.slice(1).map((p, i) => p.at - set.points[i].at);
    const maxGap = props.maxGap ?? (x.kind === 'date' && steps.length ? quantile([...steps].sort((a, b) => a - b), 0.5) * 1.5 : Infinity);
    let run: number[] = [];
    let part = 0;
    let previous: Point | null = null;
    const flush = () => {
      if (run.length >= 4) {
        // Half-pixel columns: the same picture on screens up to 2x, at a fraction of the points.
        marks.push({ type: 'line', points: thinPolyline(run, 0.5), width: ctx.metrics.lineWidth, stroke: seriesColor(set.index), series: set.index, key: `${set.name}-${part}`, dash: set.index % 8 >= 4 ? [7, 3] : undefined });
      } else if (run.length === 2 && !props.points) {
        marks.push({ type: 'point', x: run[0], y: run[1], r: ctx.metrics.lineWidth * 1.2, fill: seriesColor(set.index), series: set.index });
      }
      run = [];
      part++;
    };
    for (const p of set.points) {
      if (p.v === null) {
        flush();
        previous = null;
        continue;
      }
      if (previous && p.at - previous.at > maxGap) flush();
      const px = axis.scale(p.at);
      const py = frame.y(p.v);
      if (props.step && run.length) run.push(px, run[run.length - 1]);
      run.push(px, py);
      previous = p;
    }
    flush();
    if (props.points) {
      for (const p of set.points) {
        if (p.v === null) continue;
        marks.push({ type: 'point', x: axis.scale(p.at), y: frame.y(p.v), r: ctx.metrics.pointSize, fill: seriesColor(set.index), stroke: 'surface', series: set.index, key: `${set.name}@${p.at}` });
      }
    }
    const last = [...set.points].reverse().find((p) => p.v !== null);
    if (props.endLabels && sets.length > 1 && last) {
      labels.push({ x: frame.plot.right + 6, y: frame.y(last.v!), text: set.name, anchor: 'start', baseline: 'middle', kind: 'label' });
    }
  }

  const title = (at: number) => x.format(at);
  // First value at each position, looked up once per readout: a scan per position is quadratic.
  const valueAt = sets.map((s) => {
    const m = new Map<number, number | null>();
    for (const p of s.points) if (!m.has(p.at)) m.set(p.at, p.v);
    return m;
  });
  return {
    marks,
    labels,
    hits: readouts(sets, positions, axis.scale, (i, at) => {
      const v = valueAt[i].get(at);
      return v == null ? null : frame.y(v);
    }, title, format),
    legend: seriesLegend(names, 'line'),
    table: table(props, sets, positions, title, format),
    summary: describe(props.label, positions.length, 'point', `, from ${format(found[0])} to ${format(found[1])}`),
    crosshair: 'x',
  };
}

function buildArea(props: AreaChartProps, ctx: BuildContext): Scene {
  const { x, sets, positions } = prepare(props);
  const stack = props.stack ?? 'none';
  const format = props.formatValue ?? formatNumber;
  if (!positions.length || !sets.some((s) => s.points.some((p) => p.v !== null))) return emptyScene(`${props.label}. No data.`);
  const byAt = sets.map((s) => new Map(s.points.map((p) => [p.at, p.v ?? 0])));

  // Lower and upper value of every series at every x.
  const base = positions.map((at) => (stack === 'stream' ? -sum(byAt.map((m) => m.get(at) ?? 0)) / 2 : 0));
  const running = base.slice();
  const layers = sets.map((_, i) =>
    positions.map((at, k) => {
      const v = byAt[i].get(at) ?? 0;
      if (stack === 'none') return [0, v] as const;
      const low = running[k];
      running[k] += v;
      return [low, running[k]] as const;
    }),
  );
  const found = extent(layers.flatMap((l) => l.flatMap(([a, b]) => [a, b])))!;
  const frame = valueFrame(ctx, { y: { data: found, domain: props.yDomain, zero: stack !== 'stream', format } });
  const axis = xScale(x, positions, frame.plot, ctx);
  const marks: Mark[] = stack === 'stream' ? [...axis.marks] : [...frame.marks, ...axis.marks];
  const labels: Label[] = stack === 'stream' ? [...axis.labels] : [...frame.labels, ...axis.labels];

  sets.forEach((set, i) => {
    const top: number[] = [];
    const bottom: number[] = [];
    positions.forEach((at, k) => {
      top.push(axis.scale(at), frame.y(layers[i][k][1]));
      bottom.push(axis.scale(at), frame.y(layers[i][k][0]));
    });
    marks.push({ type: 'band', top, bottom, fill: seriesColor(i), opacity: stack === 'none' && sets.length > 1 ? 0.35 : stack === 'none' ? 0.28 : 0.92, series: i, pattern: stack === 'none' ? 'none' : 'auto', key: set.name });
    marks.push({ type: 'line', points: top, width: stack === 'none' ? ctx.metrics.lineWidth : 1, stroke: stack === 'none' ? seriesColor(i) : 'surface', series: i, key: set.name });
  });

  const title = (at: number) => x.format(at);
  const indexOf = new Map(positions.map((at, k) => [at, k]));
  return {
    marks,
    labels,
    hits: readouts(sets, positions, axis.scale, (i, at) => frame.y(layers[i][indexOf.get(at)!][1]), title, format),
    legend: seriesLegend(sets.map((s) => s.name)),
    table: table(props, sets, positions, title, format),
    summary: describe(props.label, positions.length, 'point', sets.length > 1 ? ` across ${sets.length} series` : ''),
    crosshair: 'x',
  };
}

export const lineDef: ChartDef<LineChartProps> = { name: 'LineChart', build: buildLine, defaultHeight: 240 };
export const areaDef: ChartDef<AreaChartProps> = { name: 'AreaChart', build: buildArea, defaultHeight: 240 };
export const streamDef: ChartDef<AreaChartProps> = {
  name: 'Streamgraph',
  build: (props, ctx) => buildArea({ ...props, stack: 'stream' }, ctx),
  defaultHeight: 240,
};

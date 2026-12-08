/** Scatter/bubble, hexbin, contour and parallel coordinates. */
import { axisLine, emptyScene, plotArea, valueFrame } from '../core/frame';
import { accessor, extent, formatNumber, linear, niceDomain, num, range, sum, ticks, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark, PointSymbol } from '../marks/types';
import { describe, groups, seriesColor, seriesLegend, xScale, xValues } from './shared';

const SYMBOLS: PointSymbol[] = ['circle', 'ring', 'diamond', 'triangle', 'square', 'cross', 'circle', 'ring'];

export interface ScatterProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  series?: Accessor<T>;
  /** Makes it a bubble chart: point area follows this value. */
  size?: Accessor<T>;
  name?: Accessor<T>;
  maxRadius?: number;
  xDomain?: [number, number];
  yDomain?: [number, number];
  /** Least-squares line through all points. */
  trend?: boolean;
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

function buildScatter(props: ScatterProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const data = props.data ?? [];
  const x = xValues(data.map(getX), props.formatX);
  const getSize = props.size !== undefined ? accessor(props.size, 'size') : null;
  const getName = props.name !== undefined ? accessor(props.name, 'name') : null;
  const sets = groups(data, props.series ? accessor(props.series, 'series') : null);
  const points = sets.flatMap((s) =>
    s.items.flatMap((d, i) => {
      const at = x.at(getX(d, i));
      const v = num(getY(d, i));
      return at === null || v === null ? [] : [{ at, v, size: getSize ? (num(getSize(d, i)) ?? 0) : 0, set: s, datum: d, name: getName ? String(getName(d, i)) : '' }];
    }),
  );
  if (!points.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const yExtent = extent(points.map((p) => p.v))!;
  const frame = valueFrame(ctx, { y: { data: yExtent, domain: props.yDomain, format } });
  const xExtent = extent(points.map((p) => p.at))!;
  const domain = props.xDomain ?? (x.kind === 'number' ? niceDomain(xExtent) : xExtent);
  const axis = xScale(x, points.map((p) => p.at), frame.plot, ctx, domain);
  const marks: Mark[] = [...frame.marks, ...axis.marks];
  const maxSize = getSize ? Math.max(...points.map((p) => p.size), 1e-9) : 1;
  const maxRadius = props.maxRadius ?? 18;
  const dense = points.length > 400;
  const base = dense ? Math.max(1.5, ctx.metrics.pointSize * 0.6) : ctx.metrics.pointSize;
  // Big bubbles go first so small ones stay visible on top.
  const ordered = getSize ? [...points].sort((a, b) => b.size - a.size) : points;
  const hits: Hit[] = ordered.map((p, i) => {
    const px = axis.scale(p.at);
    const py = frame.y(p.v);
    const r = getSize ? Math.max(2, Math.sqrt(Math.max(0, p.size) / maxSize) * maxRadius) : base;
    const s = p.set.index;
    marks.push({ type: 'point', x: px, y: py, r, fill: seriesColor(s), stroke: getSize ? 'surface' : undefined, opacity: getSize ? 0.75 : dense ? 0.65 : 0.9, symbol: getSize ? 'circle' : SYMBOLS[s % 8], series: s, value: yExtent[1] === yExtent[0] ? 1 : (p.v - yExtent[0]) / (yExtent[1] - yExtent[0]), key: p.name || String(i) });
    return {
      x: px,
      y: py,
      radius: r,
      title: p.name || p.set.name || x.format(p.at),
      rows: [
        { label: typeof props.x === 'string' ? props.x : 'x', value: x.format(p.at) },
        { label: typeof props.y === 'string' ? props.y : 'y', value: format(p.v) },
        ...(getSize ? [{ label: typeof props.size === 'string' ? props.size : 'size', value: formatNumber(p.size) }] : []),
      ],
      datum: p.datum,
    };
  });
  if (props.trend && points.length > 1) {
    const n = points.length;
    const mx = sum(points.map((p) => p.at)) / n;
    const my = sum(points.map((p) => p.v)) / n;
    const sxx = sum(points.map((p) => (p.at - mx) ** 2));
    if (sxx > 0) {
      const slope = sum(points.map((p) => (p.at - mx) * (p.v - my))) / sxx;
      const line = xExtent.map((a) => [axis.scale(a), frame.y(my + slope * (a - mx))]);
      marks.push({ type: 'line', points: line.flat(), width: 1.5, stroke: 'ink', dash: [8, 4], chrome: true });
    }
  }
  const names = sets.map((s) => s.name);
  // Keyboard moves left to right through the data.
  hits.sort((a, b) => a.x - b.x || a.y - b.y);
  return {
    marks,
    labels: [...frame.labels, ...axis.labels],
    hits,
    legend: names.length > 1 ? names.map((label, i) => ({ label, color: seriesColor(i), symbol: getSize ? 'circle' : SYMBOLS[i % 8] })) : undefined,
    table: {
      columns: ['Series', 'x', 'y', ...(getSize ? ['size'] : [])],
      rows: points.map((p) => [p.name || p.set.name || '—', x.format(p.at), format(p.v), ...(getSize ? [formatNumber(p.size)] : [])]),
    },
    summary: describe(props.label, points.length, 'point'),
  };
}

/* ---- shared two-number data ---- */

export interface PlaneProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  xDomain?: [number, number];
  yDomain?: [number, number];
  formatValue?: (v: number) => string;
}

function plane(props: PlaneProps, ctx: BuildContext) {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const points = (props.data ?? []).flatMap((d, i) => {
    const x = num(getX(d, i));
    const y = num(getY(d, i));
    return x === null || y === null ? [] : [{ x, y }];
  });
  if (!points.length) return null;
  const format = props.formatValue ?? formatNumber;
  const xd = props.xDomain ?? niceDomain(extent(points.map((p) => p.x))!);
  const yd = props.yDomain ?? niceDomain(extent(points.map((p) => p.y))!);
  const frame = valueFrame(ctx, { y: { data: yd, domain: yd, format } });
  const x = linear(xd, [frame.plot.left, frame.plot.right]);
  const axis = xScale({ kind: 'number', at: num, format, names: [] }, [], frame.plot, ctx, xd);
  return { points, format, frame, x, xd, yd, axis };
}

/* ---- hexbin ---- */

export interface HexbinProps<T = any> extends PlaneProps<T> {
  /** Hexagon radius in pixels. */
  radius?: number;
}

function buildHexbin(props: HexbinProps, ctx: BuildContext): Scene {
  const p = plane(props, ctx);
  if (!p) return emptyScene(`${props.label}. No data.`);
  const { frame, x, format } = p;
  const r = props.radius ?? 11;
  const dx = r * Math.sqrt(3);
  const dy = r * 1.5;
  const cells = new Map<string, { cx: number; cy: number; count: number }>();
  for (const point of p.points) {
    const px = x(point.x) - frame.plot.left;
    const py = frame.y(point.y) - frame.plot.top;
    // The nearest of the two interleaved lattices.
    let best: [number, number, number] | null = null;
    const row = Math.round(py / dy);
    for (let j = row - 1; j <= row + 1; j++) {
      const shift = j & 1 ? dx / 2 : 0;
      const i = Math.round((px - shift) / dx);
      const d = Math.hypot(px - (i * dx + shift), py - j * dy);
      if (!best || d < best[2]) best = [i, j, d];
    }
    const [i, j] = best!;
    const key = `${i},${j}`;
    const cell = cells.get(key);
    if (cell) cell.count++;
    else cells.set(key, { cx: frame.plot.left + i * dx + (j & 1 ? dx / 2 : 0), cy: frame.plot.top + j * dy, count: 1 });
  }
  const list = [...cells.values()].sort((a, b) => a.cx - b.cx || a.cy - b.cy);
  const max = Math.max(...list.map((c) => c.count));
  const marks: Mark[] = [...frame.marks, ...p.axis.marks];
  const hits: Hit[] = list.map((c) => {
    const outline = range(6).flatMap((k) => {
      const a = (Math.PI / 3) * k - Math.PI / 2;
      return [c.cx + (r - 0.5) * Math.cos(a), c.cy + (r - 0.5) * Math.sin(a)];
    });
    const t = c.count / max;
    marks.push({ type: 'polygon', points: outline, fill: `ramp:${0.12 + t * 0.88}`, value: t, key: `${c.cx},${c.cy}` });
    return { x: c.cx, y: c.cy, polygon: outline, radius: r, title: `x ${format(x.invert(c.cx))}, y ${format(frame.y.invert(c.cy))}`, rows: [{ label: 'Points', value: String(c.count) }], datum: c };
  });
  return {
    marks,
    labels: [...frame.labels, ...p.axis.labels],
    hits,
    table: { columns: ['x', 'y', 'Points'], rows: list.map((c) => [format(x.invert(c.cx)), format(frame.y.invert(c.cy)), c.count]) },
    summary: describe(props.label, p.points.length, 'point', ` in ${list.length} hexagons`),
  };
}

/* ---- contour ---- */

export interface ContourProps<T = any> extends PlaneProps<T> {
  levels?: number;
  /** Draw the points over the contours. */
  points?: boolean;
}

function buildContour(props: ContourProps, ctx: BuildContext): Scene {
  const p = plane(props, ctx);
  if (!p) return emptyScene(`${props.label}. No data.`);
  const { frame, x, format } = p;
  const { plot } = frame;
  const cols = Math.min(72, Math.max(12, Math.round(plot.width / 8)));
  const rows = Math.min(48, Math.max(8, Math.round(plot.height / 8)));
  const grid = range(rows + 1).map(() => new Array<number>(cols + 1).fill(0));
  const screen = p.points.map((q) => [((x(q.x) - plot.left) / plot.width) * cols, ((frame.y(q.y) - plot.top) / plot.height) * rows]);
  const h = Math.max(1.5, (cols / 6) * Math.pow(p.points.length, -1 / 6));
  const reach = Math.ceil(h * 3);
  for (const [gx, gy] of screen) {
    for (let j = Math.max(0, Math.floor(gy - reach)); j <= Math.min(rows, gy + reach); j++) {
      for (let i = Math.max(0, Math.floor(gx - reach)); i <= Math.min(cols, gx + reach); i++) {
        grid[j][i] += Math.exp(-((i - gx) ** 2 + (j - gy) ** 2) / (2 * h * h));
      }
    }
  }
  const max = Math.max(...grid.map((r) => Math.max(...r)));
  const count = props.levels ?? 6;
  const marks: Mark[] = [...frame.marks];
  const lines: Mark[] = [];
  const cw = plot.width / cols;
  const rh = plot.height / rows;
  for (let level = 1; level <= count; level++) {
    const threshold = (max * level) / (count + 1);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const corners = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ].map(([a, b]) => ({ x: plot.left + a * cw, y: plot.top + b * rh, v: grid[b][a] }));
        // Clip the cell to the part above the threshold; its cut edge is the contour.
        const polygon: number[] = [];
        const cut: number[] = [];
        corners.forEach((a, k) => {
          const b = corners[(k + 1) % 4];
          if (a.v >= threshold) polygon.push(a.x, a.y);
          if (a.v >= threshold !== b.v >= threshold) {
            const t = (threshold - a.v) / (b.v - a.v);
            const ix = a.x + (b.x - a.x) * t;
            const iy = a.y + (b.y - a.y) * t;
            polygon.push(ix, iy);
            cut.push(ix, iy);
          }
        });
        if (polygon.length >= 6) marks.push({ type: 'polygon', points: polygon, fill: `ramp:${level / count}`, opacity: 0.3, value: level / count });
        for (let k = 0; k + 3 < cut.length; k += 4) lines.push({ type: 'line', points: cut.slice(k, k + 4), width: 1, stroke: `ramp:${0.4 + (0.6 * level) / count}` });
      }
    }
  }
  marks.push(...lines, ...p.axis.marks);
  if (props.points) for (const q of p.points) marks.push({ type: 'point', x: x(q.x), y: frame.y(q.y), r: 1.5, fill: 'ink', opacity: 0.55 });
  const sorted = [...p.points].sort((a, b) => a.x - b.x);
  return {
    marks,
    labels: [...frame.labels, ...p.axis.labels],
    hits: sorted.map((q) => ({ x: x(q.x), y: frame.y(q.y), title: 'Point', rows: [{ label: 'x', value: format(q.x) }, { label: 'y', value: format(q.y) }], datum: q })),
    table: { columns: ['x', 'y'], rows: sorted.map((q) => [format(q.x), format(q.y)]) },
    summary: describe(props.label, p.points.length, 'point', `, drawn as ${count} density contours`),
  };
}

/* ---- parallel coordinates ---- */

export interface ParallelProps<T = any> extends CommonProps {
  data: T[];
  /** Keys of the numeric columns, one axis each. */
  dimensions: string[];
  series?: Accessor<T>;
  name?: Accessor<T>;
  formatValue?: (v: number) => string;
}

function buildParallel(props: ParallelProps, ctx: BuildContext): Scene {
  const dims = props.dimensions ?? [];
  const data = (props.data ?? []) as Record<string, unknown>[];
  if (!data.length || dims.length < 2) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const plot = plotArea(ctx, { top: 22, bottom: 8, left: 36, right: 24 });
  const xs = linear([0, dims.length - 1], [plot.left, plot.right]);
  const scales = dims.map((key) => linear(niceDomain(extent(data.map((d) => num(d[key]))) ?? [0, 1]), [plot.bottom, plot.top]));
  const sets = groups(data, props.series ? accessor<Record<string, unknown>>(props.series as string, 'series') : null);
  const getName = accessor<Record<string, unknown>>(props.name as string | undefined, 'name');
  const marks: Mark[] = [];
  const labels: Label[] = [];
  dims.forEach((key, i) => {
    const px = xs(i);
    marks.push(axisLine([px, plot.top, px, plot.bottom]));
    labels.push({ x: px, y: 2, text: key, anchor: 'middle', baseline: 'top', kind: 'label' });
    for (const v of ticks(scales[i].domain, 4)) {
      marks.push(axisLine([px - 3, scales[i](v), px, scales[i](v)]));
      labels.push({ x: px - 5, y: scales[i](v), text: format(v), anchor: 'end', baseline: 'middle' });
    }
  });
  const hits: Hit[] = [];
  const opacity = data.length > 60 ? 0.4 : 0.8;
  for (const set of sets) {
    set.items.forEach((d, i) => {
      const line = dims.flatMap((key, k) => {
        const v = num(d[key]);
        return v === null ? [] : [xs(k), scales[k](v)];
      });
      const name = String(getName(d, i) ?? `${set.name || 'Row'} ${i + 1}`);
      marks.push({ type: 'line', points: line, width: 1.25, stroke: seriesColor(set.index), series: set.index, opacity, key: name });
      for (let k = 0; k < line.length; k += 2) {
        hits.push({ x: line[k], y: line[k + 1], title: name, rows: dims.map((key) => ({ label: key, value: num(d[key]) === null ? '—' : format(num(d[key])!) })), datum: d });
      }
    });
  }
  return {
    marks,
    labels,
    hits,
    legend: seriesLegend(sets.map((s) => s.name), 'line'),
    table: { columns: ['Series', ...dims], rows: sets.flatMap((s) => s.items.map((d) => [s.name || '—', ...dims.map((k) => (num(d[k]) === null ? '—' : format(num(d[k])!)))])) },
    summary: describe(props.label, data.length, 'row', ` across ${dims.length} measures`),
    stepX: dims.length,
  };
}

export const scatterDef: ChartDef<ScatterProps> = { name: 'ScatterChart', build: buildScatter, defaultHeight: 300 };
export const hexbinDef: ChartDef<HexbinProps> = { name: 'Hexbin', build: buildHexbin, defaultHeight: 300 };
export const contourDef: ChartDef<ContourProps> = { name: 'ContourPlot', build: buildContour, defaultHeight: 300 };
export const parallelDef: ChartDef<ParallelProps> = { name: 'ParallelCoordinates', build: buildParallel, defaultHeight: 300 };

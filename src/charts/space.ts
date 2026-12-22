/** 3D surface and point cloud, projected to flat marks and drawn back to front. */
import { emptyScene } from '../core/frame';
import { accessor, axisFormat, extent, formatNumber, maxOf, niceDomain, num, sum, ticks, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, groups, seriesColor, seriesLegend } from './shared';

type Point3 = [number, number, number];

/** How far the eye is from the middle of the -1..1 cube. */
const EYE = 4.5;

/** Rotate a point in the -1..1 cube and project it. Returns screen x, y and depth (larger is nearer). */
function camera(ctx: BuildContext) {
  const { yaw, pitch } = ctx.view;
  const [sy, cy] = [Math.sin(yaw), Math.cos(yaw)];
  const [sp, cp] = [Math.sin(pitch), Math.cos(pitch)];
  const flat = (x: number, y: number, z: number, s: number, c: number): Point3 => {
    // y is up; z comes toward the viewer.
    const rx = x * c + z * s;
    const rz = -x * s + z * c;
    const ry = y * cp - rz * sp;
    const depth = y * sp + rz * cp;
    const perspective = EYE / (EYE - depth);
    return [rx * perspective, -ry * perspective, depth];
  };
  // Fit the whole cube at any turn, so nothing is clipped and dragging doesn't change the size.
  let [wide, low, high] = [0, 0, 0];
  for (let turn = 0; turn < 24; turn++) {
    const a = (turn / 24) * Math.PI * 2;
    for (let corner = 0; corner < 8; corner++) {
      const [px, py] = flat(corner & 1 ? 1 : -1, corner & 2 ? 1 : -1, corner & 4 ? 1 : -1, Math.sin(a), Math.cos(a));
      wide = Math.max(wide, Math.abs(px));
      low = Math.max(low, py);
      high = Math.min(high, py);
    }
  }
  // Room around the cube for the axis names and numbers.
  const scale = Math.max(1, Math.min((ctx.width - 72) / (wide * 2), (ctx.height - 60) / (low - high || 1)));
  const middle = ctx.height / 2 - ((low + high) / 2) * scale - 6;
  return {
    /** Where the viewer stands, in the cube's own coordinates. */
    eye: [-EYE * cp * sy, EYE * sp, EYE * cp * cy] as Point3,
    project: (x: number, y: number, z: number): Point3 => {
      const [px, py, depth] = flat(x, y, z, sy, cy);
      return [ctx.width / 2 + px * scale, middle + py * scale, depth];
    },
  };
}

const unit = (v: number, [lo, hi]: [number, number]) => (hi === lo ? 0 : ((v - lo) / (hi - lo)) * 2 - 1);

interface Axis {
  name: string;
  /** Numbers to write along it: where each sits from -1 to 1, and its text. None for an axis without a scale. */
  ticks: { at: number; text: string }[];
}

const axisTicks = (domain: [number, number], count: number, place: (v: number) => number, format?: (v: number) => string) => {
  const values = ticks(domain, count);
  const write = format ?? axisFormat(values);
  return values.map((v) => ({ at: place(v), text: write(v) }));
};

/**
 * The floor and three axes. The axes sit on the edges nearest the viewer, moving to another edge as the
 * chart turns, so the data never hides them. `back` goes under the data and `front` over it.
 */
function box({ eye, project }: ReturnType<typeof camera>, [ax, ay, az]: [Axis, Axis, Axis], ctx: BuildContext) {
  const back: Mark[] = [];
  const front: Mark[] = [];
  const labels: Label[] = [];
  const numbers: Label[] = [];
  const line = (a: Point3, b: Point3, stroke: string) => {
    // All the data is inside the cube. If the eye is outside a face this line lies on, nothing can be in
    // front of the line; if it is inside all of them, nothing can be behind it.
    const over = a.some((v, i) => v === b[i] && Math.abs(v) === 1 && eye[i] * v > 1);
    const [x0, y0] = project(...a);
    const [x1, y1] = project(...b);
    (over ? front : back).push({ type: 'line', points: [x0, y0, x1, y1], width: 1, stroke, chrome: true });
  };
  const nearX = eye[0] >= 0 ? 1 : -1;
  const nearZ = eye[2] >= 0 ? 1 : -1;
  for (let i = 0; i <= 4; i++) {
    const t = i / 2 - 1;
    if (t !== nearX) line([t, -1, -1], [t, -1, 1], 'grid');
    if (t !== nearZ) line([-1, -1, t], [1, -1, t], 'grid');
  }
  // Numbers and a name along a floor edge, pushed straight out from it.
  const floorAxis = (axis: Axis, at: (t: number) => Point3, out: (t: number) => Point3) => {
    line(at(-1), at(1), 'muted');
    const a = project(...at(-1));
    const b = project(...at(1));
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // Square to the edge as drawn, on the side away from the data.
    const middle = project(...at(0));
    const away = project(...out(0));
    let normal = [-(b[1] - a[1]) / (length || 1), (b[0] - a[0]) / (length || 1)];
    if (normal[0] * (away[0] - middle[0]) + normal[1] * (away[1] - middle[1]) < 0) normal = [-normal[0], -normal[1]];
    const push = (t: number, by: number) => {
      const from = project(...at(t));
      return { x: from[0] + normal[0] * by, y: from[1] + normal[1] * by };
    };
    const widest = Math.max(0, maxOf(axis.ticks.map((t) => ctx.metrics.measure(t.text)))) + 8;
    const every = Math.ceil((widest * axis.ticks.length) / Math.max(1, length));
    // Seen end on, the numbers would pile up.
    const shown = Math.abs(b[0] - a[0]) > 60 ? axis.ticks.filter((_, i) => i % every === 0) : [];
    for (const t of shown) numbers.push({ ...push(t.at, 13), text: t.text, anchor: 'middle', baseline: 'middle', kind: 'tick' });
    // Beside a steep edge the name starts or ends at it, so a long one doesn't lie across the line.
    const anchor = normal[0] < -0.6 ? 'end' : normal[0] > 0.6 ? 'start' : 'middle';
    const name = push(0, shown.length ? 31 : anchor === 'middle' ? 18 : 10);
    const w = ctx.metrics.measure(axis.name);
    const before = anchor === 'end' ? w : anchor === 'start' ? 0 : w / 2;
    labels.push({ x: Math.max(before, Math.min(ctx.width - w + before, name.x)), y: name.y, text: axis.name, anchor, baseline: 'middle', kind: 'label' });
  };
  floorAxis(ax, (t) => [t, -1, nearZ], (t) => [t, -1, nearZ * 1.2]);
  floorAxis(az, (t) => [nearX, -1, t], (t) => [nearX * 1.2, -1, t]);
  // The upright axis takes the leftmost corner on the viewer's side, where nothing can be in front of it.
  const all: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const facing = all.filter(([a, b]) => eye[0] * a > 1 || eye[2] * b > 1);
  const corners = facing.length ? facing : all;
  const [cx, cz] = corners.reduce((best, c) => (project(c[0], 0, c[1])[0] < project(best[0], 0, best[1])[0] ? c : best));
  line([cx, -1, cz], [cx, 1, cz], 'muted');
  for (const t of ay.ticks) {
    const [x, y] = project(cx, t.at, cz);
    numbers.unshift({ x: x - 6, y, text: t.text, anchor: 'end', baseline: 'middle', kind: 'tick' });
  }
  const [x, y] = project(cx, 1, cz);
  labels.push({ x, y: y - 8, text: ay.name, anchor: 'middle', baseline: 'bottom', kind: 'label' });
  // Three axes meet in one corner; a number that would land on another label is left out.
  const extentOf = (l: Label) => {
    const w = ctx.metrics.measure(l.text) + 4;
    const left = l.x - (l.anchor === 'end' ? w : l.anchor === 'start' ? 0 : w / 2);
    return [left, l.y - ctx.metrics.fontSize / 2 - 1, left + w, l.y + ctx.metrics.fontSize / 2 + 1];
  };
  const taken = labels.map(extentOf);
  for (const l of numbers) {
    const e = extentOf(l);
    if (taken.some((t) => e[0] < t[2] && e[2] > t[0] && e[1] < t[3] && e[3] > t[1])) continue;
    taken.push(e);
    labels.push(l);
  }
  return { back, front, labels };
}

export interface SurfaceProps extends CommonProps {
  /** `data[row][column]` is the height there. `null` leaves a hole. */
  data: (number | null)[][];
  /** What each column stands for, in order, such as longitudes. Puts a scale on the x axis. */
  xValues?: number[];
  /** What each row stands for, in order. Puts a scale on the z axis. */
  zValues?: number[];
  xLabel?: string;
  yLabel?: string;
  zLabel?: string;
  formatValue?: (v: number) => string;
}

/** Positions from -1 to 1 for rows or columns, and their scale when they have values. */
function lanes(count: number, values: number[] | undefined) {
  const known = values && values.length >= count && values.slice(0, count).every((v, i) => Number.isFinite(v) && (!i || v > values[i - 1])) ? values.slice(0, count) : null;
  const domain: [number, number] = known ? [known[0], known[count - 1]] : [0, count - 1];
  return {
    at: (i: number) => unit(known ? known[i] : i, domain),
    ticks: known ? axisTicks(domain, 4, (v) => unit(v, domain)) : [],
    write: (i: number) => (known ? formatNumber(known[i]) : String(i + 1)),
    known: Boolean(known),
  };
}

function buildSurface(props: SurfaceProps, ctx: BuildContext): Scene {
  const grid = props.data ?? [];
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const range = extent(grid.flat());
  if (rows < 2 || cols < 2 || !range) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const view = camera(ctx);
  const { eye, project } = view;
  const xs = lanes(cols, props.xValues);
  const zs = lanes(rows, props.zValues);
  const warnings = [
    ...(props.xValues && !xs.known ? [`\`xValues\` needs ${cols} numbers that only go up, one per column, so it is ignored.`] : []),
    ...(props.zValues && !zs.known ? [`\`zValues\` needs ${rows} numbers that only go up, one per row, so it is ignored.`] : []),
  ];
  const lift = (v: number) => unit(v, range) * 0.75;
  const names = { x: props.xLabel ?? 'x', y: props.yLabel ?? 'value', z: props.zLabel ?? 'z' };
  const floor = box(view, [{ name: names.x, ticks: xs.ticks }, { name: names.y, ticks: axisTicks(range, 4, lift, props.formatValue) }, { name: names.z, ticks: zs.ticks }], ctx);
  const corner = (r: number, c: number, v: number) => project(xs.at(c), lift(v), zs.at(r));
  const faces: { away: number; mark: Mark; hit: Hit }[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const heights = [grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]];
      if (!heights.every((v): v is number => num(v) !== null)) continue;
      const corners = [corner(r, c, heights[0]), corner(r, c + 1, heights[1]), corner(r + 1, c + 1, heights[2]), corner(r + 1, c, heights[3])];
      const mean = sum(heights) / 4;
      const t = range[1] === range[0] ? 1 : (mean - range[0]) / (range[1] - range[0]);
      const points = corners.flatMap(([x, y]) => [x, y]);
      // A cell can only hide one that is farther from the eye both ways along the grid, so this order is
      // right at every angle. Sorting by average depth is not, where the surface is steep.
      const away = Math.abs((xs.at(c) + xs.at(c + 1)) / 2 - eye[0]) + Math.abs((zs.at(r) + zs.at(r + 1)) / 2 - eye[2]);
      faces.push({
        away,
        mark: { type: 'polygon', points, fill: `ramp:${t}`, stroke: 'surface', strokeWidth: 0.6, value: t, key: `${r},${c}` },
        hit: {
          x: (corners[0][0] + corners[2][0]) / 2,
          y: (corners[0][1] + corners[2][1]) / 2,
          polygon: points,
          depth: -away,
          title: xs.known || zs.known ? `${names.x} ${xs.write(c)}, ${names.z} ${zs.write(r)}` : `Row ${r + 1}, column ${c + 1}`,
          amount: mean, rows: [{ label: props.yLabel ?? 'Value', value: format(mean) }],
          datum: { row: r, column: c, value: mean },
        },
      });
    }
  }
  if (!faces.length) return emptyScene(`${props.label}. No data.`);
  const hits = faces.map((f) => f.hit);
  faces.sort((a, b) => b.away - a.away);
  return {
    marks: [...floor.back, ...faces.map((f) => f.mark), ...floor.front],
    labels: floor.labels,
    hits,
    stepY: faces.length === (rows - 1) * (cols - 1) ? cols - 1 : 1,
    table: { columns: [zs.known ? names.z : 'Row', ...grid[0].map((_, i) => xs.write(i))], rows: grid.map((row, i) => [zs.write(i), ...row.map((v) => (num(v) === null ? '—' : format(v!)))]) },
    summary: describe(props.label, rows * cols, 'height', ` from ${format(range[0])} to ${format(range[1])}. Drag, or hold Shift with the arrow keys, to turn it`),
    warnings,
  };
}

export interface PointCloudProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  z?: Accessor<T>;
  series?: Accessor<T>;
  xLabel?: string;
  yLabel?: string;
  zLabel?: string;
  formatValue?: (v: number) => string;
}

function buildCloud(props: PointCloudProps, ctx: BuildContext): Scene {
  const gx = accessor(props.x, 'x');
  const gy = accessor(props.y, 'y');
  const gz = accessor(props.z, 'z');
  const sets = groups(props.data ?? [], props.series ? accessor(props.series, 'series') : null);
  const points = sets.flatMap((s) =>
    s.items.flatMap((d, i) => {
      const x = num(gx(d, i));
      const y = num(gy(d, i));
      const z = num(gz(d, i));
      return x === null || y === null || z === null ? [] : [{ x, y, z, s: s.index, name: s.name, datum: d as unknown }];
    }),
  );
  if (!points.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const ex = niceDomain(extent(points.map((p) => p.x))!);
  const ey = niceDomain(extent(points.map((p) => p.y))!);
  const ez = niceDomain(extent(points.map((p) => p.z))!);
  const view = camera(ctx);
  const name = (label: string | undefined, key: unknown, fallback: string) => label ?? (typeof key === 'string' ? key : fallback);
  const names: [string, string, string] = [name(props.xLabel, props.x, 'x'), name(props.yLabel, props.y, 'y'), name(props.zLabel, props.z, 'z')];
  const axis = (i: number, domain: [number, number]): Axis => ({ name: names[i], ticks: axisTicks(domain, 4, (v) => unit(v, domain), props.formatValue) });
  const floor = box(view, [axis(0, ex), axis(1, ey), axis(2, ez)], ctx);
  const placed = points.map((p) => ({ p, at: view.project(unit(p.x, ex), unit(p.y, ey), unit(p.z, ez)) }));
  const ordered = [...placed].sort((a, b) => a.at[2] - b.at[2]);
  const r = points.length > 500 ? 2 : ctx.metrics.pointSize;
  const marks: Mark[] = ordered.map(({ p, at }) => ({
    type: 'point',
    x: at[0],
    y: at[1],
    r: r * (1 + at[2] * 0.25),
    fill: seriesColor(p.s),
    opacity: 0.55 + (at[2] + 1.7) * 0.13,
    series: p.s,
    value: unit(p.y, ey) / 2 + 0.5,
  }));
  return {
    marks: [...floor.back, ...marks, ...floor.front],
    labels: floor.labels,
    hits: placed.map(({ p, at }) => ({ x: at[0], y: at[1], radius: r, title: p.name || 'Point', rows: [{ label: names[0], value: format(p.x) }, { label: names[1], value: format(p.y) }, { label: names[2], value: format(p.z) }], datum: p.datum })),
    legend: seriesLegend(sets.map((s) => s.name), 'circle'),
    table: { columns: ['Series', ...names], rows: points.map((p) => [p.name || '—', format(p.x), format(p.y), format(p.z)]) },
    summary: describe(props.label, points.length, 'point', ' in three dimensions. Drag, or hold Shift with the arrow keys, to turn it'),
  };
}

export const surfaceDef: ChartDef<SurfaceProps> = { name: 'SurfacePlot', build: buildSurface, defaultHeight: 360, rotatable: true };
export const cloudDef: ChartDef<PointCloudProps> = { name: 'PointCloud', build: buildCloud, defaultHeight: 360, rotatable: true };

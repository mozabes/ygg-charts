/** 3D surface and point cloud, projected to flat marks and drawn back to front. */
import { emptyScene } from '../core/frame';
import { accessor, extent, formatNumber, num, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, groups, seriesColor, seriesLegend } from './shared';

/** Rotate a point in the -1..1 cube and project it. Returns screen x, y and depth (larger is nearer). */
function camera(ctx: BuildContext) {
  const { yaw, pitch } = ctx.view;
  const [sy, cy] = [Math.sin(yaw), Math.cos(yaw)];
  const [sp, cp] = [Math.sin(pitch), Math.cos(pitch)];
  const flat = (x: number, y: number, z: number, s: number, c: number): [number, number, number] => {
    // y is up; z comes toward the viewer.
    const rx = x * c + z * s;
    const rz = -x * s + z * c;
    const ry = y * cp - rz * sp;
    const depth = y * sp + rz * cp;
    const perspective = 4.5 / (4.5 - depth);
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
  // Room around the cube for the axis names.
  const scale = Math.max(1, Math.min((ctx.width - 40) / (wide * 2), (ctx.height - 32) / (low - high || 1)));
  const middle = ctx.height / 2 - ((low + high) / 2) * scale;
  return (x: number, y: number, z: number): [number, number, number] => {
    const [px, py, depth] = flat(x, y, z, sy, cy);
    return [ctx.width / 2 + px * scale, middle + py * scale, depth];
  };
}

const unit = (v: number, [lo, hi]: [number, number]) => (hi === lo ? 0 : ((v - lo) / (hi - lo)) * 2 - 1);

/** The floor and the three axis edges. */
function box(project: ReturnType<typeof camera>, names: [string, string, string]) {
  const marks: Mark[] = [];
  const line = (a: [number, number, number], b: [number, number, number], stroke = 'grid') => {
    const [x0, y0] = project(...a);
    const [x1, y1] = project(...b);
    marks.push({ type: 'line', points: [x0, y0, x1, y1], width: 1, stroke, chrome: true });
  };
  for (let i = 0; i <= 4; i++) {
    const t = i / 2 - 1;
    line([t, -1, -1], [t, -1, 1]);
    line([-1, -1, t], [1, -1, t]);
  }
  line([-1, -1, 1], [1, -1, 1], 'muted');
  line([1, -1, 1], [1, -1, -1], 'muted');
  line([-1, -1, 1], [-1, 1, 1], 'muted');
  const labels: Label[] = ([[[0, -1, 1.22], names[0]], [[1.22, -1, 0], names[2]], [[-1, 1.14, 1], names[1]]] as const).map(([p, text]) => {
    const [x, y] = project(p[0], p[1], p[2]);
    return { x, y, text, anchor: 'middle', baseline: 'middle', kind: 'label' };
  });
  return { marks, labels };
}

export interface SurfaceProps extends CommonProps {
  /** `data[row][column]` is the height there. */
  data: number[][];
  xLabel?: string;
  yLabel?: string;
  zLabel?: string;
  formatValue?: (v: number) => string;
}

function buildSurface(props: SurfaceProps, ctx: BuildContext): Scene {
  const grid = props.data ?? [];
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const range = extent(grid.flat());
  if (rows < 2 || cols < 2 || !range) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const project = camera(ctx);
  const floor = box(project, [props.xLabel ?? 'x', props.yLabel ?? 'value', props.zLabel ?? 'z']);
  const at = (r: number, c: number) => project((c / (cols - 1)) * 2 - 1, unit(grid[r][c] ?? range[0], range) * 0.75, (r / (rows - 1)) * 2 - 1);
  const faces: { depth: number; mark: Mark; hit: Hit }[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const corners = [at(r, c), at(r, c + 1), at(r + 1, c + 1), at(r + 1, c)];
      const mean = (grid[r][c] + grid[r][c + 1] + grid[r + 1][c + 1] + grid[r + 1][c]) / 4;
      const t = range[1] === range[0] ? 1 : (mean - range[0]) / (range[1] - range[0]);
      const points = corners.flatMap(([x, y]) => [x, y]);
      const cx = (corners[0][0] + corners[2][0]) / 2;
      const cy = (corners[0][1] + corners[2][1]) / 2;
      faces.push({
        depth: (corners[0][2] + corners[1][2] + corners[2][2] + corners[3][2]) / 4,
        mark: { type: 'polygon', points, fill: `ramp:${t}`, stroke: 'surface', strokeWidth: 0.6, value: t, key: `${r},${c}` },
        hit: { x: cx, y: cy, polygon: points, title: `Row ${r + 1}, column ${c + 1}`, rows: [{ label: props.yLabel ?? 'Value', value: format(mean) }], datum: { row: r, column: c, value: mean } },
      });
    }
  }
  faces.sort((a, b) => a.depth - b.depth);
  return {
    marks: [...floor.marks, ...faces.map((f) => f.mark)],
    labels: floor.labels,
    hits: faces.map((f) => f.hit),
    table: { columns: ['Row', ...grid[0].map((_, i) => String(i + 1))], rows: grid.map((row, i) => [i + 1, ...row.map(format)]) },
    summary: describe(props.label, rows * cols, 'height', ` from ${format(range[0])} to ${format(range[1])}. Drag, or hold Shift with the arrow keys, to turn it`),
  };
}

export interface PointCloudProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  z?: Accessor<T>;
  series?: Accessor<T>;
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
  const ex = extent(points.map((p) => p.x))!;
  const ey = extent(points.map((p) => p.y))!;
  const ez = extent(points.map((p) => p.z))!;
  const project = camera(ctx);
  const names: [string, string, string] = [typeof props.x === 'string' ? props.x : 'x', typeof props.y === 'string' ? props.y : 'y', typeof props.z === 'string' ? props.z : 'z'];
  const floor = box(project, names);
  const placed = points.map((p) => ({ p, at: project(unit(p.x, ex), unit(p.y, ey), unit(p.z, ez)) })).sort((a, b) => a.at[2] - b.at[2]);
  const r = points.length > 500 ? 2 : ctx.metrics.pointSize;
  const marks: Mark[] = placed.map(({ p, at }) => ({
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
    marks: [...floor.marks, ...marks],
    labels: floor.labels,
    hits: placed.map(({ p, at }) => ({ x: at[0], y: at[1], radius: r, title: p.name || 'Point', rows: [{ label: names[0], value: format(p.x) }, { label: names[1], value: format(p.y) }, { label: names[2], value: format(p.z) }], datum: p.datum })),
    legend: seriesLegend(sets.map((s) => s.name), 'circle'),
    table: { columns: ['Series', ...names], rows: points.map((p) => [p.name || '—', format(p.x), format(p.y), format(p.z)]) },
    summary: describe(props.label, points.length, 'point', ' in three dimensions. Drag, or hold Shift with the arrow keys, to turn it'),
  };
}

export const surfaceDef: ChartDef<SurfaceProps> = { name: 'SurfacePlot', build: buildSurface, defaultHeight: 360, rotatable: true };
export const cloudDef: ChartDef<PointCloudProps> = { name: 'PointCloud', build: buildCloud, defaultHeight: 360, rotatable: true };

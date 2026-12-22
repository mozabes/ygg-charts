/** Direction and strength at many places: wind, currents, slopes. */
import { emptyScene, numberAxisX, valueFrame } from '../core/frame';
import { accessor, extent, formatNumber, linear, maxOf, minOf, niceDomain, num, type Accessor } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, type AxisLabelProps } from './shared';

export interface VectorFieldProps<T = any> extends CommonProps, AxisLabelProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  /** Reads how far each arrow goes to the right. Default `"u"`; negative goes left. */
  u?: Accessor<T>;
  /** Reads how far each arrow goes up. Default `"v"`; negative goes down. */
  v?: Accessor<T>;
  /** What an arrow's length is, such as "Wind (m/s)". Default "Strength". */
  valueLabel?: string;
  formatValue?: (v: number) => string;
}

const WAYS = ['right', 'up and right', 'up', 'up and left', 'left', 'down and left', 'down', 'down and right'];
const way = (u: number, v: number) => WAYS[(Math.round(Math.atan2(v, u) / (Math.PI / 4)) + 8) % 8];

function buildField(props: VectorFieldProps, ctx: BuildContext): Scene {
  const read = (['x', 'y', 'u', 'v'] as const).map((key) => accessor<any>(props[key], key));
  const list = (props.data ?? []).flatMap((d, i) => {
    const [x, y, u, v] = read.map((get) => num(get(d, i)));
    return x === null || y === null || u === null || v === null ? [] : [{ x, y, u, v, size: Math.hypot(u, v), datum: d }];
  });
  if (!list.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const what = props.valueLabel ?? 'Strength';
  const frame = valueFrame(ctx, { y: { data: extent(list.map((p) => p.y))! }, xLabel: props.xLabel, yLabel: props.yLabel });
  const { plot } = frame;
  const x = linear(niceDomain(extent(list.map((p) => p.x))!), [plot.left + 4, plot.right - 4]);
  const axis = numberAxisX(plot, x, ctx);
  const [least, most] = [minOf(list.map((p) => p.size)), maxOf(list.map((p) => p.size))];
  // The longest arrow about fills its share of the plot, so neighbours seldom touch.
  const longest = Math.max(5, Math.min(48, Math.sqrt((plot.width * plot.height) / list.length) * 0.95));
  const marks: Mark[] = [...frame.marks, ...axis.marks];
  const hits: Hit[] = list.map((p, i) => {
    const t = most ? p.size / most : 0;
    const [cx, cy] = [x(p.x), frame.y(p.y)];
    const fill = `ramp:${0.25 + 0.75 * t}`;
    const length = longest * t;
    if (length < 1.5) marks.push({ type: 'point', x: cx, y: cy, r: 1.25, fill, value: t, key: String(i) });
    else {
      const [dx, dy] = [p.u / p.size, -p.v / p.size];
      const head = Math.min(7, Math.max(2, length * 0.4));
      const [tx, ty] = [cx + (dx * length) / 2, cy + (dy * length) / 2];
      const [bx, by] = [tx - dx * head, ty - dy * head];
      marks.push({ type: 'line', points: [cx - (dx * length) / 2, cy - (dy * length) / 2, bx, by], width: Math.max(1, Math.min(2, longest / 16)), stroke: fill, value: t, key: `${i}` });
      marks.push({ type: 'polygon', points: [tx, ty, bx - dy * head * 0.5, by + dx * head * 0.5, bx + dy * head * 0.5, by - dx * head * 0.5], fill, value: t, key: `${i}/head` });
    }
    return { x: cx, y: cy, radius: Math.max(4, length / 2), title: `x ${formatNumber(p.x)}, y ${formatNumber(p.y)}`, amount: p.size, rows: [{ label: what, value: format(p.size), color: fill }, { label: 'Pointing', value: p.size ? way(p.u, p.v) : 'nowhere' }], datum: p.datum };
  });
  const [su, sv] = list.reduce(([u, v], p) => [u + p.u, v + p.v], [0, 0]);
  const steady = Math.hypot(su, sv) / (list.reduce((n, p) => n + p.size, 0) || 1);
  return {
    marks,
    labels: [...frame.labels, ...axis.labels],
    hits,
    table: lazyTable([props.xLabel ?? 'x', props.yLabel ?? 'y', what, 'Pointing'], list.length, (i) => [formatNumber(list[i].x), formatNumber(list[i].y), format(list[i].size), list[i].size ? way(list[i].u, list[i].v) : 'nowhere']),
    summary: describe(props.label, list.length, 'arrow', `, ${what.toLowerCase()} from ${format(least)} to ${format(most)}${steady > 0.5 ? `, mostly pointing ${way(su, sv)}` : ''}`),
  };
}

export const fieldDef: ChartDef<VectorFieldProps> = { name: 'VectorField', build: buildField, defaultHeight: 320 };

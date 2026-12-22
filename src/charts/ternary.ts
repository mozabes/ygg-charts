/** Three shares that add up to a whole, as a place in a triangle. */
import { emptyScene, gridLine } from '../core/frame';
import { accessor, formatNumber, maxOf, num, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { SYMBOLS } from './points';
import { describe, groups, percent, seriesColor, seriesLegend } from './shared';

export interface TernaryProps<T = any> extends CommonProps {
  /** The three numbers of a row can be in any unit; only their shares are drawn. */
  data: T[];
  /** Reads the part whose corner is at the top. Default `"a"`. */
  a?: Accessor<T>;
  /** Reads the part whose corner is bottom left. Default `"b"`. */
  b?: Accessor<T>;
  /** Reads the part whose corner is bottom right. Default `"c"`. */
  c?: Accessor<T>;
  series?: Accessor<T>;
  name?: Accessor<T>;
  /** What the three parts are called. Default: the keys they are read from. */
  corners?: string[];
  formatValue?: (v: number) => string;
}

function buildTernary(props: TernaryProps, ctx: BuildContext): Scene {
  const parts = (['a', 'b', 'c'] as const).map((key, i) => ({
    read: accessor<any>(props[key], key),
    name: props.corners?.[i] ?? (typeof props[key] === 'string' ? (props[key] as string) : key),
  }));
  const names = parts.map((p) => p.name);
  const getName = accessor<any>(props.name, 'name');
  const format = props.formatValue ?? formatNumber;
  let left = 0;
  const sets = groups(props.data ?? [], props.series === undefined ? null : accessor<any>(props.series, 'series')).map((s) => ({
    ...s,
    points: s.items.flatMap((d, i) => {
      const raw = parts.map((p) => num(p.read(d, i)));
      const total = raw.reduce<number>((t, v) => t + (v ?? 0), 0);
      if (raw.some((v) => v === null || v < 0) || !(total > 0)) {
        left++;
        return [];
      }
      return [{ raw: raw as number[], share: raw.map((v) => v! / total), datum: d, name: getName(d, i) }];
    }),
  }));
  const warnings = left ? [`${left} row${left === 1 ? ' is' : 's are'} left out: all three parts must be numbers of zero or more, and not all zero.`] : undefined;
  const count = sets.reduce((n, s) => n + s.points.length, 0);
  if (!count) return emptyScene(`${props.label}. No data.`, undefined, warnings);

  const line = ctx.metrics.fontSize;
  const side = Math.max(20, Math.min(ctx.width - 2 * (ctx.metrics.measure('80%') + 14), (ctx.height - line * 3 - 26) / (Math.sqrt(3) / 2)));
  const tall = side * (Math.sqrt(3) / 2);
  const x0 = (ctx.width - side) / 2;
  const base = line + 10 + tall;
  const at = ([a, , c]: number[]): [number, number] => [x0 + side * (c + a / 2), base - a * tall];
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const width = maxOf([0.2, 0.4, 0.6, 0.8].map((v) => ctx.metrics.measure(percent(v))));
  for (const t of [0.2, 0.4, 0.6, 0.8]) {
    // Each part's lines run parallel to the side across from its corner, and start at the side where it is written.
    const ends = [
      [[t, 1 - t, 0], [t, 0, 1 - t]],
      [[0, t, 1 - t], [1 - t, t, 0]],
      [[1 - t, 0, t], [0, 1 - t, t]],
    ];
    ends.forEach(([from, to], i) => {
      const [x, y] = at(from);
      marks.push(gridLine([x, y, ...at(to)]));
      if (side > width * 7) labels.push(i === 0 ? { x: x - 6, y, text: percent(t), anchor: 'end', baseline: 'middle' } : i === 1 ? { x, y: y + 5, text: percent(t), anchor: 'middle', baseline: 'top' } : { x: x + 6, y, text: percent(t), anchor: 'start', baseline: 'middle' });
    });
  }
  const corners = [at([1, 0, 0]), at([0, 1, 0]), at([0, 0, 1])];
  marks.push({ type: 'line', points: [...corners.flat(), ...corners[0]], width: 1, stroke: 'muted', chrome: true });
  labels.push({ x: corners[0][0], y: corners[0][1] - 4, text: names[0], anchor: 'middle', baseline: 'bottom', kind: 'label' });
  labels.push({ x: corners[1][0], y: base + line + 10, text: names[1], anchor: 'middle', baseline: 'top', kind: 'label', maxWidth: side / 2 });
  labels.push({ x: corners[2][0], y: base + line + 10, text: names[2], anchor: 'middle', baseline: 'top', kind: 'label', maxWidth: side / 2 });

  const hits: Hit[] = [];
  const r = ctx.metrics.pointSize * (count > 300 ? 0.75 : 1);
  for (const s of sets) {
    s.points.forEach((p, i) => {
      const [x, y] = at(p.share);
      const name = p.name === undefined || p.name === null ? '' : String(p.name);
      marks.push({ type: 'point', x, y, r, fill: seriesColor(s.index), opacity: 0.85, symbol: SYMBOLS[s.index % 8], series: s.index, key: `${s.name}/${name || i}` });
      hits.push({ x, y, radius: r, title: name || s.name || 'Point', rows: names.map((n, k) => ({ label: n, value: `${percent(p.share[k])} (${format(p.raw[k])})`, color: k ? undefined : seriesColor(s.index) })), datum: p.datum });
    });
  }
  return {
    marks,
    labels,
    hits,
    legend: seriesLegend(sets.map((s) => s.name), 'circle')?.map((l, i) => ({ ...l, symbol: SYMBOLS[i % 8] })),
    table: { columns: ['Name', ...names], rows: sets.flatMap((s) => s.points.map((p) => [String(p.name ?? (s.name || '—')), ...p.share.map(percent)])) },
    summary: describe(props.label, count, 'point', `, each split between ${names[0]}, ${names[1]} and ${names[2]}`),
    warnings,
  };
}

export const ternaryDef: ChartDef<TernaryProps> = { name: 'TernaryPlot', build: buildTernary, defaultHeight: (w) => Math.min(w, 400) };

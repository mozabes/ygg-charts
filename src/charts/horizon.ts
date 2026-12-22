/** Many series in little height: each is folded into bands that lie on top of each other. */
import { emptyScene, plotArea } from '../core/frame';
import { accessor, formatNumber, maxOf, niceStep, num, unique, type Accessor } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Label, type LegendItem, type Scene } from '../core/types';
import { thinPolyline } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { describe, groups, xScale, xValues } from './shared';

export interface HorizonProps<T = any> extends CommonProps {
  data: T[];
  x?: Accessor<T>;
  y?: Accessor<T>;
  /** One strip per value. */
  series?: Accessor<T>;
  /** About how many bands each strip is folded into. Default 3. More bands show finer changes, and take more reading. */
  bands?: number;
  midpoint?: number;
  formatValue?: (v: number) => string;
  formatX?: (v: unknown) => string;
}

/** A line as [x, value] pairs, with a point added wherever it crosses a multiple of `step`, so each band's edge is exact. */
function crossings(line: number[], step: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < line.length; i += 2) {
    const [x, v] = [line[i], line[i + 1]];
    if (i) {
      const [px, pv] = [line[i - 2], line[i - 1]];
      const between: number[] = [];
      for (let k = Math.floor(Math.min(v, pv) / step) + 1; k * step < Math.max(v, pv); k++) between.push(k * step);
      if (v < pv) between.reverse();
      for (const at of between) out.push(px + ((at - pv) / (v - pv)) * (x - px), at);
    }
    out.push(x, v);
  }
  return out;
}

function buildHorizon(props: HorizonProps, ctx: BuildContext): Scene {
  const getX = accessor(props.x, 'x');
  const getY = accessor(props.y, 'y');
  const data = props.data ?? [];
  const x = xValues(data.map(getX), props.formatX);
  const middle = props.midpoint ?? 0;
  const sets = groups(data, props.series === undefined ? null : accessor(props.series, 'series')).map((g) => ({
    name: g.name,
    points: g.items
      .flatMap((d, i) => {
        const at = x.at(getX(d, i));
        return at === null ? [] : [{ at, v: num(getY(d, i)), datum: d }];
      })
      .sort((a, b) => a.at - b.at),
  }));
  const known = sets.flatMap((s) => s.points.filter((p) => p.v !== null));
  if (!known.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const reach = maxOf(known.map((p) => Math.abs(p.v! - middle))) || 1;
  const step = niceStep(reach, Math.max(1, Math.round(props.bands ?? 3)));
  const count = Math.max(1, Math.ceil(reach / step - 1e-9));
  const [above, below] = [known.some((p) => p.v! > middle), known.some((p) => p.v! < middle)];
  const color = (band: number, up: boolean) => (above && below ? `div:${0.5 + ((up ? 1 : -1) * 0.5 * (band + 1)) / count}` : `ramp:${0.15 + (0.85 * (band + 1)) / count}`);

  const names = sets.map((s) => s.name);
  const left = names.some(Boolean) ? Math.min(ctx.width * 0.3, maxOf(names.map((n) => ctx.metrics.measure(n))) + 10) : 4;
  const plot = plotArea(ctx, { left, right: 4, top: 2, bottom: ctx.metrics.fontSize + 12 });
  const positions = unique(sets.flatMap((s) => s.points.map((p) => p.at))).sort((a, b) => a - b);
  const axis = xScale(x, positions, plot, ctx);
  const height = plot.height / sets.length;
  const marks: Mark[] = [];
  const labels: Label[] = [...axis.labels];
  const hits: Hit[] = [];
  sets.forEach((set, s) => {
    const top = plot.top + height * s;
    const bottom = top + height - 2;
    const inner = bottom - top;
    if (set.name) labels.push({ x: left - 8, y: (top + bottom) / 2, text: set.name, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: left - 8 });
    // A missing value breaks the strip.
    const runs: number[][] = [[]];
    for (const p of set.points) {
      if (p.v === null) runs.push([]);
      else runs[runs.length - 1].push(axis.scale(p.at), p.v - middle);
    }
    runs.filter((r) => r.length >= 4).forEach((run, r) => {
      const line = crossings(thinPolyline(run, 0.5), step);
      for (const up of [true, false]) {
        for (let band = 0; band < count; band++) {
          const edge: number[] = [];
          let any = false;
          for (let i = 0; i < line.length; i += 2) {
            const over = Math.min(1, Math.max(0, ((up ? line[i + 1] : -line[i + 1]) - band * step) / step));
            if (over > 0) any = true;
            edge.push(line[i], bottom - over * inner);
          }
          if (any) marks.push({ type: 'band', top: edge, bottom: edge.map((v, i) => (i % 2 ? bottom : v)), fill: color(band, up), series: s, value: (band + 1) / count, key: `${set.name}/${r}/${up ? '' : '-'}${band}` });
        }
      }
    });
    marks.push({ type: 'line', points: [plot.left, bottom + 0.5, plot.right, bottom + 0.5], width: 1, stroke: 'grid', chrome: true });
    const present = set.points.filter((p) => p.v !== null);
    present.forEach((p, i) => {
      const px = axis.scale(p.at);
      const from = i ? (axis.scale(present[i - 1].at) + px) / 2 : px - 2;
      const to = i < present.length - 1 ? (axis.scale(present[i + 1].at) + px) / 2 : px + 2;
      const when = x.format(p.at);
      hits.push({ x: px, y: (top + bottom) / 2, at: p.at, box: [from, top, Math.max(1, to - from), inner], title: set.name ? `${set.name}, ${when}` : when, amount: p.v!, rows: [{ label: 'Value', value: format(p.v!) }], datum: p.datum });
    });
  });
  const legend: LegendItem[] = [];
  const key = (band: number, up: boolean) => {
    const [a, b] = [middle + (up ? 1 : -1) * band * step, middle + (up ? 1 : -1) * (band + 1) * step];
    legend.push({ label: `${format(Math.min(a, b))} to ${format(Math.max(a, b))}`, color: color(band, up), symbol: 'square', pattern: 'none' });
  };
  if (below) for (let band = count - 1; band >= 0; band--) key(band, false);
  if (above || !below) for (let band = 0; band < count; band++) key(band, true);
  const full = sets.every((s) => s.points.filter((p) => p.v !== null).length === positions.length);
  const rows = sets.flatMap((s) => s.points.map((p) => ({ name: s.name, ...p })));
  const [low, high] = known.reduce(([lo, hi], p) => [Math.min(lo, p.v!), Math.max(hi, p.v!)], [Infinity, -Infinity]);
  return {
    marks: [...marks, ...axis.marks],
    labels,
    hits,
    legend,
    table: lazyTable(['Series', typeof props.x === 'string' ? props.x : 'x', 'Value'], rows.length, (i) => [rows[i].name || '—', x.format(rows[i].at), rows[i].v === null ? '—' : format(rows[i].v!)]),
    summary: describe(props.label, sets.length, 'strip', ` over ${positions.length} positions, from ${format(low)} to ${format(high)}`),
    stepY: sets.length > 1 && full ? positions.length : undefined,
  };
}

export const horizonDef: ChartDef<HorizonProps> = {
  name: 'HorizonChart',
  build: buildHorizon,
  defaultHeight: (_w, p) => Math.max(90, groups(Array.isArray(p.data) ? p.data : [], p.series === undefined ? null : accessor<any>(p.series, 'series')).length * 42 + 24),
};

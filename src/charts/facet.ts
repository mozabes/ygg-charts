/** Small multiples: one chart per group, drawn as panels of one scene on shared scales. */
import { keepInside } from '../core/frame';
import { accessor, extent, unique } from '../core/math';
import { lazyTable, type BuildContext, type ChartDef, type CommonProps, type Hit, type Label, type Panel, type Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { groups, type FacetProps } from './shared';

const GAP = 18;
const PANEL = 190;

type Faceted = CommonProps & FacetProps & { data?: any[]; x?: any; series?: any };

/** How to split a chart into panels. The default splits `data`. */
export interface Split<P> {
  /** The panels' names, in order. */
  names(props: P): string[];
  /** Every x in all panels. */
  xs(props: P): unknown[];
  /** The props of one panel. */
  pick(props: P, name: string): P;
}

const byData: Split<any> = {
  names: (props) => groups(props.data ?? [], accessor<any>(props.facet, 'facet')).map((g) => g.name),
  xs: (props) => (props.data ?? []).map(accessor<any>(props.x, 'x')),
  pick: (props, name) => {
    const by = accessor<any>(props.facet, 'facet');
    return { ...props, data: props.data.filter((d: any, i: number) => String(by(d, i)) === name) };
  },
};

const layout = (width: number, count: number, columns?: number) => {
  const across = Math.min(count, Math.max(1, Math.floor(columns ?? width / 180)));
  return { across, down: Math.ceil(count / across) };
};

const shiftPoints = (points: number[], dx: number, dy: number) => points.map((v, i) => v + (i % 2 ? dy : dx));

function shiftMark(m: Mark, dx: number, dy: number, key: string): Mark {
  const named = { key: m.key === undefined ? undefined : `${key}/${m.key}` };
  switch (m.type) {
    case 'rect':
    case 'point':
      return { ...m, ...named, x: m.x + dx, y: m.y + dy };
    case 'band':
      return { ...m, ...named, top: shiftPoints(m.top, dx, dy), bottom: shiftPoints(m.bottom, dx, dy) };
    default:
      return { ...m, ...named, points: shiftPoints(m.points, dx, dy) };
  }
}

/** In place: a hit may be an object that writes its text only when read. */
function shiftHit(hit: Hit, dx: number, dy: number): Hit {
  hit.x += dx;
  hit.y += dy;
  if (hit.box) hit.box = [hit.box[0] + dx, hit.box[1] + dy, hit.box[2], hit.box[3]];
  if (hit.polygon) hit.polygon = shiftPoints(hit.polygon, dx, dy);
  return hit;
}

function buildPanels<P extends Faceted>(build: ChartDef<P>['build'], props: P, ctx: BuildContext, split: Split<P>): Scene {
  const { facet, columns } = props;
  const whole = { facet: undefined, columns: undefined };
  const data = props.data ?? [];
  const sets = split.names(props).map((name) => ({ name, props: { ...split.pick(props, name), ...whole } }));
  if (!sets.length) return build({ ...props, ...whole }, ctx);

  const getSeries = props.series === undefined ? null : accessor<any>(props.series, 'series');
  const { across, down } = layout(ctx.width, sets.length, columns);
  const head = ctx.metrics.fontSize + 10;
  const width = (ctx.width - GAP * (across - 1)) / across;
  const height = Math.max(40, (ctx.height - GAP * (down - 1)) / down - head);
  const share = { xs: split.xs(props), series: getSeries ? unique(data.map((d, i) => String(getSeries(d, i)))) : undefined };
  const panel = (own: P, more: Partial<BuildContext['share']>) => build(own, { ...ctx, width, height, range: undefined, share: { ...share, ...more } });

  // Once to learn each panel's ranges, once more on what they have in common.
  const alone = sets.map((s) => panel(s.props, {}));
  const common = (axis: 'x' | 'y' | 'right') => extent(alone.flatMap((s) => s.domain?.[axis] ?? [])) ?? undefined;
  const scenes = sets.map((s) => panel(s.props, { x: common('x'), y: common('y'), right: common('right') }));

  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const panels: Panel[] = [];
  scenes.forEach((scene, i) => {
    const dx = (i % across) * (width + GAP);
    const dy = Math.floor(i / across) * (height + head + GAP) + head;
    for (const m of scene.marks) marks.push(shiftMark(m, dx, dy, sets[i].name));
    labels.push({ x: dx, y: dy - head, text: sets[i].name, anchor: 'start', baseline: 'top', kind: 'label', maxWidth: width });
    for (const l of keepInside(scene.labels, { ...ctx, width, height })) labels.push({ ...l, x: l.x + dx, y: l.y + dy });
    const from = hits.length;
    for (const h of scene.hits) hits.push(shiftHit(h, dx, dy));
    panels.push({ title: sets[i].name, box: [dx, dy, width, height], from, to: hits.length });
  });

  const tables = scenes.map((s) => ({ ...s.table, count: s.table.count ?? s.table.rows.length, read: (k: number) => (s.table.row ? s.table.row(k) : s.table.rows[k]) }));
  const filled = scenes.find((s) => !s.empty) ?? scenes[0];
  return {
    marks,
    labels,
    hits,
    panels,
    // A panel may lack some of the series.
    legend: scenes.reduce((most, s) => ((s.legend?.length ?? 0) > (most?.length ?? 0) ? s.legend : most), filled.legend),
    crosshair: filled.crosshair,
    xs: filled.xs,
    stepX: filled.stepX,
    stepY: filled.stepY,
    table: lazyTable([typeof facet === 'string' ? facet : 'Panel', ...filled.table.columns], tables.reduce((n, t) => n + t.count, 0), (k) => {
      let i = 0;
      while (k >= tables[i].count) k -= tables[i++].count;
      return [sets[i].name, ...tables[i].read(k)];
    }),
    summary: `${props.label}. ${sets.length} panels: ${sets.slice(0, 8).map((s) => s.name).join(', ')}${sets.length > 8 ? ' and more' : ''}.`,
    empty: scenes.every((s) => s.empty),
    warnings: unique(alone.flatMap((s) => s.warnings ?? [])),
  };
}

/** Give a chart the `facet` and `columns` props. */
export function faceted<P extends Faceted>(def: ChartDef<P>, split: Split<P> = byData): ChartDef<P> {
  return {
    ...def,
    build: (props, ctx) => (props.facet === undefined ? def.build(props, ctx) : buildPanels(def.build, props, ctx, split)),
    defaultHeight: (width, props) => {
      const plain = typeof def.defaultHeight === 'function' ? def.defaultHeight(width, props) : def.defaultHeight;
      if (props.facet === undefined) return plain;
      const count = split.names(props).length;
      return count ? layout(width, count, props.columns).down * PANEL : plain;
    },
  };
}

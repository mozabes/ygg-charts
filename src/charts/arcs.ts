/** Links between names on a line, as arcs. */
import { emptyScene, plotArea, spacedNames } from '../core/frame';
import { formatNumber, maxOf, sum, unique } from '../core/math';
import type { BuildContext, ChartDef, Hit, Label, Scene } from '../core/types';
import { bandOutline } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { linkTable, linkWarnings, validLinks, type FlowProps, type Link } from './hierarchy';
import { describe, mergedWarning, seriesColor } from './shared';

export interface ArcDiagramProps extends FlowProps {
  /** The names along the line, in order. Default: the order they first appear. The order is what makes the pattern show. */
  order?: string[];
}

/** Half an ellipse, `t` pixels thick. */
function arch(x0: number, x1: number, y: number, rise: number, t: number) {
  const middle = (x0 + x1) / 2;
  const half = Math.abs(x1 - x0) / 2;
  const steps = Math.max(8, Math.ceil(half / 4));
  const edge = (by: number) => {
    const out: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI + (Math.PI * i) / steps;
      out.push(middle + (half + by) * Math.cos(a), y + Math.max(0, rise + by) * Math.sin(a));
    }
    return out;
  };
  return { top: edge(t / 2), bottom: edge(-Math.min(t / 2, half)) };
}

function buildArcs(props: ArcDiagramProps, ctx: BuildContext): Scene {
  const merged = new Map<string, Link & { datum: Link[] }>();
  const repeated: string[] = [];
  for (const l of validLinks(props.data)) {
    const key = `${l.source}\u0000${l.target}`;
    const old = merged.get(key);
    if (old) {
      old.value += l.value;
      old.datum.push(l);
      repeated.push(`${l.source} to ${l.target}`);
    } else merged.set(key, { ...l, datum: [l] });
  }
  const links = [...merged.values()];
  if (!links.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const linked = new Set(links.flatMap((l) => [l.source, l.target]));
  const names = unique([...(props.order ?? []).filter((n) => linked.has(n)), ...linked]);
  const place = new Map(names.map((n, i) => [n, i]));
  const plot = plotArea(ctx, { left: 12, right: 12, top: 8, bottom: ctx.metrics.fontSize + 22 });
  const step = plot.width / names.length;
  const x = (name: string) => plot.left + step * (place.get(name)! + 0.5);
  const largest = maxOf(links.map((l) => l.value));
  const thick = (v: number) => Math.max(1, (v / largest) * Math.min(12, step * 0.4));
  const farthest = maxOf(links.map((l) => Math.abs(x(l.source) - x(l.target)))) / 2;
  const squash = Math.min(1, (plot.height - 8) / (farthest + 6));
  const marks: Mark[] = [{ type: 'line', points: [plot.left, plot.bottom, plot.right, plot.bottom], width: 1, stroke: 'grid', chrome: true }];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  // Long arcs first, so the short ones lie on top of them and can be pointed at.
  for (const l of [...links].sort((a, b) => Math.abs(x(b.source) - x(b.target)) - Math.abs(x(a.source) - x(a.target)))) {
    const [from, to] = [x(l.source), x(l.target)];
    // The way back runs a little lower, or it would cover the way there.
    const rise = (Math.abs(from - to) / 2) * squash * (from > to ? 0.82 : 1);
    const t = thick(l.value);
    const s = place.get(l.source)!;
    const { top, bottom } = arch(Math.min(from, to), Math.max(from, to), plot.bottom, rise, t);
    marks.push({ type: 'band', top, bottom, fill: seriesColor(s), opacity: 0.55, series: s, value: l.value / largest, key: `${l.source}>${l.target}` });
    const reach = arch(Math.min(from, to), Math.max(from, to), plot.bottom, rise, Math.max(6, t));
    hits.push({ x: (from + to) / 2, y: plot.bottom - rise, polygon: bandOutline(reach.top, reach.bottom), title: `${l.source} to ${l.target}`, amount: l.value, rows: [{ label: 'Value', value: format(l.value), color: seriesColor(s) }], datum: l.datum.length === 1 ? l.datum[0] : l.datum });
  }
  const { every, maxWidth } = spacedNames(names, step, ctx);
  const totals = names.map((n) => sum(links.filter((l) => l.source === n || l.target === n).map((l) => l.value)));
  const most = maxOf(totals);
  names.forEach((name, i) => {
    const r = Math.max(2.5, Math.sqrt(totals[i] / most) * Math.min(9, step * 0.35));
    marks.push({ type: 'point', x: x(name), y: plot.bottom, r, fill: seriesColor(i), stroke: 'surface', series: i, key: name });
    if (i % every === 0) labels.push({ x: x(name), y: plot.bottom + 13, text: name, anchor: 'middle', baseline: 'top', kind: 'label', maxWidth });
    const near = Math.max(r, 7);
    hits.push({ x: x(name), y: plot.bottom, box: [x(name) - near, plot.bottom - near, near * 2, near * 2], title: name, rows: [{ label: 'Total', value: format(totals[i]), color: seriesColor(i) }], datum: name });
  });
  const top = links.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    marks,
    labels,
    hits,
    table: linkTable(links, format),
    summary: describe(props.label, links.length, 'link', ` between ${names.length} names. The largest is ${top.source} to ${top.target}, ${format(top.value)}`),
    warnings: [...linkWarnings(props.data), ...(repeated.length ? [mergedWarning(repeated)] : [])],
  };
}

export const arcDef: ChartDef<ArcDiagramProps> = { name: 'ArcDiagram', build: buildArcs, defaultHeight: (w) => Math.max(170, Math.min(300, w * 0.45)) };

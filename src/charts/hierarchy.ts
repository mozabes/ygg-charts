/** Treemap, sunburst, icicle, tree, Sankey, chord and force graph. */
import { emptyScene } from '../core/frame';
import { formatNumber, num, sum, unique, maxOf, minOf } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import { arcBand, arcPoints, bandOutline, cubic } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { describe, percent, rimLabel, rimRoom, seriesColor } from './shared';

const TAU = Math.PI * 2;

export interface TreeNode {
  label: string;
  /** Leaves carry a value; a parent's value is the sum of its children. */
  value?: number;
  children?: TreeNode[];
}

export interface TreeProps extends CommonProps {
  data: TreeNode[];
  formatValue?: (v: number) => string;
}

export interface Sized {
  node: TreeNode;
  value: number;
  children: Sized[];
  path: string;
}

function size(node: TreeNode, path: string): Sized {
  const here = path ? `${path} / ${node.label}` : node.label;
  const children = (node.children ?? []).map((c) => size(c, here)).filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
  return { node, children, path: here, value: children.length ? sum(children.map((c) => c.value)) : Math.max(0, node.value ?? 0) };
}

export const roots = (props: TreeProps) => (props.data ?? []).map((n) => size(n, '')).filter((n) => n.value > 0).sort((a, b) => b.value - a.value);

/** Areas and angles can't be negative. */
export function treeWarnings(props: TreeProps): string[] | undefined {
  let lost = 0;
  const visit = (n: TreeNode) => {
    if (n.children?.length) n.children.forEach(visit);
    else if (typeof n.value === 'number' && n.value < 0) lost++;
  };
  (props.data ?? []).forEach(visit);
  return lost ? [`${lost} negative value${lost === 1 ? ' is' : 's are'} left out: an area can't be negative.`] : undefined;
}

type Box = [number, number, number, number];

/** Squarified layout: fill rows along the shorter side, keeping rectangles close to square. */
export function squarify(values: number[], [x, y, w, h]: Box): Box[] {
  const total = sum(values);
  const out: Box[] = [];
  if (!total || w <= 0 || h <= 0) return values.map(() => [x, y, 0, 0] as Box);
  const areas = values.map((v) => (v / total) * w * h);
  let i = 0;
  while (i < areas.length) {
    const side = Math.max(1e-6, Math.min(w, h));
    const row = [areas[i++]];
    let [total, low, high] = [row[0], row[0], row[0]];
    const worst = (s: number, lo: number, hi: number) => Math.max((side * side * hi) / (s * s), (s * s) / (side * side * lo));
    while (i < areas.length) {
      const next = areas[i];
      if (worst(total + next, Math.min(low, next), Math.max(high, next)) > worst(total, low, high)) break;
      row.push(next);
      total += next;
      low = Math.min(low, next);
      high = Math.max(high, next);
      i++;
    }
    const thickness = total / side;
    let along = 0;
    for (const area of row) {
      const length = area / thickness;
      out.push(w >= h ? [x, y + along, thickness, length] : [x + along, y, length, thickness]);
      along += length;
    }
    if (w >= h) {
      x += thickness;
      w -= thickness;
    } else {
      y += thickness;
      h -= thickness;
    }
  }
  return out;
}

export const treeRows = (nodes: Sized[], format: (v: number) => string): (string | number)[][] =>
  nodes.flatMap((n) => [[n.path, format(n.value)], ...treeRows(n.children, format)]);

function buildTreemap(props: TreeProps, ctx: BuildContext): Scene {
  const top = roots(props);
  if (!top.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const total = sum(top.map((n) => n.value));
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const leaf = (n: Sized, [x, y, w, h]: Box, series: number) => {
    const bw = Math.max(0.5, w - 2);
    const bh = Math.max(0.5, h - 2);
    marks.push({ type: 'rect', x: x + 1, y: y + 1, w: bw, h: bh, radius: ctx.metrics.radius / 2, fill: seriesColor(series), opacity: 0.9, series, pattern: 'auto', value: n.value / total, key: n.path });
    if (bw > ctx.metrics.measure(n.node.label) + 12 && bh > ctx.metrics.fontSize + 8) {
      labels.push({ x: x + 5, y: y + 5, text: n.node.label, anchor: 'start', baseline: 'top', kind: 'label', inverted: true });
    }
    hits.push({ x: x + w / 2, y: y + h / 2, box: [x + 1, y + 1, bw, bh], title: n.path, amount: n.children.length ? undefined : n.value, rows: [{ label: `${Math.round((n.value / total) * 100)}%`, value: format(n.value), color: seriesColor(series) }], datum: n.node });
  };
  const place = (nodes: Sized[], box: Box, series: number | null) => {
    squarify(nodes.map((n) => n.value), box).forEach((cell, i) => {
      const n = nodes[i];
      const s = series ?? i;
      if (n.children.length && cell[2] > 24 && cell[3] > 24) place(n.children, cell, s);
      else leaf(n, cell, s);
    });
  };
  place(top, [0, 0, ctx.width, ctx.height], null);
  return {
    marks,
    labels,
    hits,
    legend: top.some((n) => n.children.length) ? top.map((n, i) => ({ label: n.node.label, color: seriesColor(i), pattern: 'auto' })) : undefined,
    table: { columns: ['Item', 'Value'], rows: treeRows(top, format) },
    summary: describe(props.label, hits.length, 'rectangle', `, total ${format(total)}`),
    warnings: treeWarnings(props),
  };
}

function buildSunburst(props: TreeProps, ctx: BuildContext): Scene {
  const top = roots(props);
  if (!top.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const total = sum(top.map((n) => n.value));
  const depthOf = (n: Sized): number => 1 + Math.max(0, ...n.children.map(depthOf));
  const depth = maxOf(top.map(depthOf));
  const cx = ctx.width / 2;
  const cy = ctx.height / 2;
  const radius = Math.max(8, Math.min(cx, cy) - 3);
  const hole = radius * 0.2;
  const band = (radius - hole) / depth;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const place = (nodes: Sized[], from: number, sweep: number, sumOfParent: number, level: number, series: number | null) => {
    let angle = from;
    nodes.forEach((n, i) => {
      const part = (n.value / sumOfParent) * sweep;
      const s = series ?? i;
      const inner = hole + band * level;
      const { top: o, bottom } = arcBand(cx, cy, inner, inner + band - 1.5, angle, angle + part);
      marks.push({ type: 'band', top: o, bottom, fill: seriesColor(s), opacity: 1 - level * 0.22, stroke: 'surface', strokeWidth: 1, series: s, value: n.value / total, pattern: level ? 'none' : 'auto', key: n.path });
      const mid = angle + part / 2;
      const r = inner + band / 2;
      if (part * r > ctx.metrics.measure(n.node.label) + 10 && band > ctx.metrics.fontSize + 4) {
        labels.push({ x: cx + r * Math.cos(mid), y: cy + r * Math.sin(mid), text: n.node.label, anchor: 'middle', baseline: 'middle', kind: 'label', inverted: true });
      }
      hits.push({ x: cx + r * Math.cos(mid), y: cy + r * Math.sin(mid), polygon: bandOutline(o, bottom), title: n.path, amount: n.children.length ? undefined : n.value, rows: [{ label: `${Math.round((n.value / total) * 100)}%`, value: format(n.value), color: seriesColor(s) }], datum: n.node });
      place(n.children, angle, part, n.value, level + 1, s);
      angle += part;
    });
  };
  place(top, -Math.PI / 2, TAU, total, 0, null);
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Item', 'Value'], rows: treeRows(top, format) },
    summary: describe(props.label, hits.length, 'segment', ` over ${depth} levels`),
    warnings: treeWarnings(props),
  };
}

function buildIcicle(props: TreeProps, ctx: BuildContext): Scene {
  const top = roots(props);
  if (!top.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const total = sum(top.map((n) => n.value));
  const depthOf = (n: Sized): number => 1 + maxOf([0, ...n.children.map(depthOf)]);
  const depth = maxOf(top.map(depthOf));
  const h = ctx.height / depth;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const place = (nodes: Sized[], from: number, level: number, series: number | null) => {
    let x = from;
    nodes.forEach((n, i) => {
      const w = (n.value / total) * ctx.width;
      const s = series ?? i;
      const box: Box = [x + 0.5, level * h + 0.5, Math.max(0.5, w - 1), Math.max(0.5, h - 1)];
      marks.push({ type: 'rect', x: box[0], y: box[1], w: box[2], h: box[3], radius: Math.min(ctx.metrics.radius / 2, w / 4), fill: seriesColor(s), opacity: Math.max(0.35, 1 - level * 0.16), series: s, pattern: level ? 'none' : 'auto', value: n.value / total, key: n.path });
      if (w > 34 && h > ctx.metrics.fontSize + 4) labels.push({ x: x + 5, y: level * h + h / 2, text: n.node.label, anchor: 'start', baseline: 'middle', kind: 'label', inverted: true, maxWidth: w - 10 });
      hits.push({ x: x + w / 2, y: level * h + h / 2, box, title: n.path, amount: n.children.length ? undefined : n.value, rows: [{ label: percent(n.value / total), value: format(n.value), color: seriesColor(s) }], datum: n.node });
      place(n.children, x, level + 1, s);
      x += w;
    });
  };
  place(top, 0, 0, null);
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Item', 'Value'], rows: treeRows(top, format) },
    summary: describe(props.label, hits.length, 'block', ` over ${depth} levels, total ${format(total)}`),
    warnings: treeWarnings(props),
  };
}

/* ---- tree diagram ---- */

export interface TreeDiagramProps extends CommonProps {
  /** Nested `{ label, children }`. Values aren't needed. */
  data: TreeNode[];
}

const leavesOf = (nodes: TreeNode[]): number => nodes.reduce((n, c) => n + (c.children?.length ? leavesOf(c.children) : 1), 0);

interface Placed {
  node: TreeNode;
  path: string;
  level: number;
  series: number;
  /** Row, counted in leaves from the top. A parent sits midway between its first and last child. */
  at: number;
  parent: Placed | null;
}

function buildTreeDiagram(props: TreeDiagramProps, ctx: BuildContext): Scene {
  const data = props.data ?? [];
  if (!data.length) return emptyScene(`${props.label}. No data.`);
  const placed: Placed[] = [];
  let leaf = 0;
  // With one root, its children are the branches that get a colour each.
  const branching = data.length > 1 ? 0 : 1;
  const visit = (node: TreeNode, level: number, series: number, parent: Placed | null): Placed => {
    const me: Placed = { node, level, series, parent, at: 0, path: parent ? `${parent.path} / ${node.label}` : node.label };
    placed.push(me);
    const children = (node.children ?? []).map((c, i) => visit(c, level + 1, level + 1 === branching ? i : series, me));
    me.at = children.length ? (children[0].at + children[children.length - 1].at) / 2 : leaf++;
    return me;
  };
  data.forEach((n, i) => visit(n, 0, branching ? 0 : i, null));
  const levels = maxOf(placed.map((p) => p.level)) + 1;
  const right = Math.min(ctx.width * 0.4, maxOf(placed.filter((p) => p.level === levels - 1).map((p) => ctx.metrics.measure(p.node.label))) + 16);
  const r = 4;
  const step = ctx.height / Math.max(1, leaf);
  const column = (ctx.width - right - r - 2) / Math.max(1, levels - 1);
  const x = (p: Placed) => r + 2 + p.level * column;
  const y = (p: Placed) => step * (p.at + 0.5);
  const crowded = step < ctx.metrics.fontSize + 1;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  for (const p of placed) {
    if (!p.parent) continue;
    const [x0, y0, x1, y1] = [x(p.parent), y(p.parent), x(p), y(p)];
    marks.push({ type: 'line', points: cubic(x0, y0, (x0 + x1) / 2, y0, (x0 + x1) / 2, y1, x1, y1, 16), width: 1.5, stroke: seriesColor(p.series), series: p.series, opacity: 0.6, key: `l${p.path}` });
  }
  const hits: Hit[] = placed.map((p) => {
    const parent = Boolean(p.node.children?.length);
    marks.push({ type: 'point', x: x(p), y: y(p), r, fill: parent ? seriesColor(p.series) : 'surface', stroke: seriesColor(p.series), strokeWidth: 1.5, series: p.series, key: p.path });
    if (!crowded || parent) {
      labels.push(
        parent
          ? { x: x(p) + (p.level ? 0 : -r), y: y(p) - r - 3, text: p.node.label, anchor: p.level ? 'middle' : 'start', baseline: 'bottom', kind: 'label', inverted: true, maxWidth: column * (p.level ? 0.8 : 0.55) }
          : { x: x(p) + r + 5, y: y(p), text: p.node.label, anchor: 'start', baseline: 'middle', kind: 'label', maxWidth: Math.max(right, column) - r - 5 },
      );
    }
    return {
      x: x(p),
      y: y(p),
      radius: r,
      title: p.path,
      rows: [parent ? { label: 'Below it', value: String(leavesOf(p.node.children!)), color: seriesColor(p.series) } : { label: 'Level', value: String(p.level + 1), color: seriesColor(p.series) }],
      datum: p.node,
    };
  });
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Item', 'Under'], rows: placed.map((p) => [p.node.label, p.parent?.path ?? '—']) },
    summary: describe(props.label, placed.length, 'item', ` over ${levels} level${levels === 1 ? '' : 's'}`),
    warnings: crowded ? [`${leaf} rows don't fit in ${Math.round(ctx.height)} pixels, so the ends of branches are unnamed. Give a larger \`height\`.`] : undefined,
  };
}

/* ---- flows ---- */

export interface Link {
  source: string;
  target: string;
  value: number;
}

export interface FlowProps extends CommonProps {
  data: Link[];
  formatValue?: (v: number) => string;
}

export const validLinks = (data: Link[] | undefined) => (data ?? []).filter((l) => l.value > 0 && l.source !== l.target);
export const linkTable = (links: Link[], format: (v: number) => string) => ({ columns: ['From', 'To', 'Value'], rows: links.map((l) => [l.source, l.target, format(l.value)]) });

/** Links that can't be drawn, by reason. */
export function linkWarnings(data: Link[] | undefined): string[] {
  const all = data ?? [];
  const self = all.filter((l) => l.source === l.target).length;
  const none = all.filter((l) => l.source !== l.target && !(l.value > 0)).length;
  return [
    ...(self ? [`${self} link${self === 1 ? ' goes' : 's go'} from a node to itself and ${self === 1 ? 'is' : 'are'} left out.`] : []),
    ...(none ? [`${none} link${none === 1 ? ' has' : 's have'} no positive value and ${none === 1 ? 'is' : 'are'} left out.`] : []),
  ];
}

function buildSankey(props: FlowProps, ctx: BuildContext): Scene {
  const links = validLinks(props.data);
  if (!links.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const names = unique(links.flatMap((l) => [l.source, l.target]));
  const column = new Map(names.map((n) => [n, 0]));
  // Longest path from a source; the pass limit stops a cycle from looping forever.
  for (let pass = 0; pass < names.length; pass++) {
    let moved = false;
    for (const l of links) {
      const next = column.get(l.source)! + 1;
      if (next > column.get(l.target)! && next < names.length) {
        column.set(l.target, next);
        moved = true;
      }
    }
    if (!moved) break;
  }
  const warnings = linkWarnings(props.data);
  // A flow that doesn't move right is part of a loop.
  const back = links.filter((l) => column.get(l.target)! <= column.get(l.source)!);
  if (back.length) warnings.push(`The flows loop (${back.slice(0, 2).map((l) => `${l.source} to ${l.target}`).join(', ')}), so some run backwards and are hard to read. A Sankey needs flows that only go forward; a ChordDiagram shows loops.`);
  const columns = maxOf(column.values()) + 1;
  const nodes = new Map(
    names.map((name, i) => {
      const out = sum(links.filter((l) => l.source === name).map((l) => l.value));
      const into = sum(links.filter((l) => l.target === name).map((l) => l.value));
      return [name, { name, i, column: column.get(name)!, value: Math.max(out, into), y: 0, h: 0, outAt: 0, inAt: 0 }];
    }),
  );
  const byColumn = Array.from({ length: columns }, (_, c) => [...nodes.values()].filter((n) => n.column === c));
  const pad = Math.min(14, ctx.height / (maxOf(byColumn.map((c) => c.length)) * 3));
  const scale = minOf(byColumn.filter((c) => c.length).map((c) => (ctx.height - pad * (c.length - 1)) / sum(c.map((n) => n.value))));
  const middle = new Map<string, number>();
  byColumn.forEach((list, c) => {
    // Order by where the incoming flows come from, which untangles most crossings.
    if (c) {
      const from = (name: string) => {
        const into = links.filter((l) => l.target === name && middle.has(l.source));
        return into.length ? sum(into.map((l) => middle.get(l.source)! * l.value)) / sum(into.map((l) => l.value)) : Infinity;
      };
      list.sort((a, b) => from(a.name) - from(b.name));
    }
    const used = sum(list.map((n) => n.value * scale)) + pad * (list.length - 1);
    let y = (ctx.height - used) / 2;
    for (const n of list) {
      n.y = y;
      n.h = n.value * scale;
      middle.set(n.name, y + n.h / 2);
      y += n.h + pad;
    }
  });
  const w = 12;
  const x = (c: number) => (columns === 1 ? 0 : (c / (columns - 1)) * (ctx.width - w));
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const ordered = [...links].sort((a, b) => nodes.get(a.source)!.y - nodes.get(b.source)!.y || nodes.get(a.target)!.y - nodes.get(b.target)!.y);
  for (const l of ordered) {
    const a = nodes.get(l.source)!;
    const b = nodes.get(l.target)!;
    const t = l.value * scale;
    const x0 = x(a.column) + w;
    const x1 = x(b.column);
    const y0 = a.y + a.outAt;
    const y1 = b.y + b.inAt;
    a.outAt += t;
    b.inAt += t;
    const bend = (x1 - x0) / 2;
    const top = cubic(x0, y0, x0 + bend, y0, x1 - bend, y1, x1, y1);
    const bottom = cubic(x0, y0 + t, x0 + bend, y0 + t, x1 - bend, y1 + t, x1, y1 + t);
    marks.push({ type: 'band', top, bottom, fill: seriesColor(a.i), opacity: 0.4, series: a.i, key: `${l.source}>${l.target}` });
    hits.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 + t / 2, polygon: bandOutline(top, bottom), title: `${l.source} to ${l.target}`, amount: l.value, rows: [{ label: 'Flow', value: format(l.value), color: seriesColor(a.i) }], datum: l });
  }
  // Between the last two columns, names come from both sides and share the room.
  const room = columns > 1 ? (ctx.width - w) / (columns - 1) - w - 10 : ctx.width - w - 5;
  const longest = (c: number) => Math.max(0, maxOf((byColumn[c] ?? []).map((n) => ctx.metrics.measure(n.name))));
  const tight = columns > 1 && longest(columns - 2) + longest(columns - 1) + 10 > room;
  for (const n of nodes.values()) {
    const left = x(n.column);
    marks.push({ type: 'rect', x: left, y: n.y, w, h: Math.max(1, n.h), fill: seriesColor(n.i), series: n.i, key: n.name });
    const last = n.column === columns - 1;
    labels.push({ x: last ? left - 5 : left + w + 5, y: n.y + n.h / 2, text: n.name, anchor: last ? 'end' : 'start', baseline: 'middle', kind: 'label', inverted: true, maxWidth: Math.max(12, tight && n.column >= columns - 2 ? room / 2 - 5 : room) });
    hits.push({ x: left + w / 2, y: n.y + n.h / 2, box: [left, n.y, w, Math.max(1, n.h)], title: n.name, rows: [{ label: 'Total', value: format(n.value), color: seriesColor(n.i) }], datum: n.name });
  }
  return { marks, labels, hits, table: linkTable(links, format), summary: describe(props.label, links.length, 'flow', ` between ${names.length} points`), warnings };
}

function buildChord(props: FlowProps, ctx: BuildContext): Scene {
  const links = validLinks(props.data);
  if (!links.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const names = unique(links.flatMap((l) => [l.source, l.target]));
  const position = new Map(names.map((n, i) => [n, i]));
  const totals = names.map(() => 0);
  for (const l of links) {
    totals[position.get(l.source)!] += l.value;
    totals[position.get(l.target)!] += l.value;
  }
  const all = sum(totals);
  const gap = 0.04;
  const unit = (TAU - gap * names.length) / all;
  const cx = ctx.width / 2;
  const cy = ctx.height / 2;
  const radius = Math.max(16, Math.min(cx - rimRoom(names, ctx) - 8, cy - ctx.metrics.fontSize - 10));
  const inner = radius - 10;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const cursor: number[] = [];
  let angle = -Math.PI / 2;
  names.forEach((name, i) => {
    cursor[i] = angle;
    const sweep = totals[i] * unit;
    const arc = arcBand(cx, cy, inner, radius, angle, angle + sweep);
    marks.push({ type: 'band', ...arc, fill: seriesColor(i), series: i, pattern: 'auto', key: name });
    const mid = angle + sweep / 2;
    labels.push(rimLabel(cx, cy, radius + 6, mid, name, ctx));
    hits.push({ x: cx + radius * Math.cos(mid), y: cy + radius * Math.sin(mid), polygon: bandOutline(arc.top, arc.bottom), title: name, rows: [{ label: 'Total', value: format(totals[i]), color: seriesColor(i) }], datum: name });
    angle += sweep + gap;
  });
  const point = (a: number) => [cx + inner * Math.cos(a), cy + inner * Math.sin(a)];
  const curve = (from: number, to: number) => {
    const [x0, y0] = point(from);
    const [x1, y1] = point(to);
    return cubic(x0, y0, (x0 + cx * 2) / 3, (y0 + cy * 2) / 3, (x1 + cx * 2) / 3, (y1 + cy * 2) / 3, x1, y1, 20);
  };
  for (const l of links) {
    const a = position.get(l.source)!;
    const b = position.get(l.target)!;
    const sweep = l.value * unit;
    const a0 = cursor[a];
    const b0 = cursor[b];
    cursor[a] += sweep;
    cursor[b] += sweep;
    const ribbon = [...arcPoints(cx, cy, inner, a0, a0 + sweep), ...curve(a0 + sweep, b0), ...arcPoints(cx, cy, inner, b0, b0 + sweep), ...curve(b0 + sweep, a0)];
    // Drop repeated joints, which would confuse the triangulation.
    const outline: number[] = [];
    for (let k = 0; k < ribbon.length; k += 2) {
      const n = outline.length;
      if (!n || Math.hypot(ribbon[k] - outline[n - 2], ribbon[k + 1] - outline[n - 1]) > 0.5) outline.push(ribbon[k], ribbon[k + 1]);
    }
    marks.push({ type: 'polygon', points: outline, fill: seriesColor(a), opacity: 0.4, series: a, key: `${l.source}>${l.target}` });
    const mid = a0 + sweep / 2;
    hits.push({ x: cx + inner * 0.8 * Math.cos(mid), y: cy + inner * 0.8 * Math.sin(mid), polygon: outline, title: `${l.source} to ${l.target}`, amount: l.value, rows: [{ label: 'Flow', value: format(l.value), color: seriesColor(a) }], datum: l });
  }
  return { marks, labels, hits, table: linkTable(links, format), summary: describe(props.label, links.length, 'connection', ` between ${names.length} groups`), warnings: linkWarnings(props.data) };
}

/* ---- force graph ---- */

export interface GraphNode {
  id: string;
  group?: string;
  value?: number;
}

export interface GraphProps extends CommonProps {
  data: Link[];
  /** Optional: adds groups, sizes and unconnected nodes. */
  nodes?: GraphNode[];
  /** Label every node, not only the best connected. */
  allLabels?: boolean;
}

/** A deterministic spring layout in a unit square: the same data always lands the same way. */
export function forceLayout(count: number, edges: [number, number][], iterations = 300): [number, number][] {
  const pos: [number, number][] = Array.from({ length: count }, (_, i) => {
    const a = i * 2.399963;
    const r = Math.sqrt((i + 0.5) / count) * 0.5;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const k = 0.8 / Math.sqrt(count || 1);
  for (let step = 0; step < iterations; step++) {
    const heat = 0.1 * (1 - step / iterations) + 0.002;
    const move: [number, number][] = pos.map(([x, y]) => [-x * k * 0.6, -y * k * 0.6]);
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = pos[i][0] - pos[j][0];
        const dy = pos[i][1] - pos[j][1];
        const d2 = dx * dx + dy * dy || 1e-6;
        const f = (k * k) / d2;
        move[i][0] += dx * f;
        move[i][1] += dy * f;
        move[j][0] -= dx * f;
        move[j][1] -= dy * f;
      }
    }
    for (const [a, b] of edges) {
      const dx = pos[a][0] - pos[b][0];
      const dy = pos[a][1] - pos[b][1];
      const f = Math.hypot(dx, dy) / k;
      move[a][0] -= dx * f;
      move[a][1] -= dy * f;
      move[b][0] += dx * f;
      move[b][1] += dy * f;
    }
    pos.forEach((p, i) => {
      const length = Math.hypot(...move[i]) || 1;
      p[0] += (move[i][0] / length) * Math.min(length, heat);
      p[1] += (move[i][1] / length) * Math.min(length, heat);
    });
  }
  return pos;
}

const layouts = new Map<string, [number, number][]>();

function buildForce(props: GraphProps, ctx: BuildContext): Scene {
  const links = (props.data ?? []).filter((l) => l.source !== l.target);
  const ids = unique([...(props.nodes ?? []).map((n) => n.id), ...links.flatMap((l) => [l.source, l.target])]);
  if (!ids.length) return emptyScene(`${props.label}. No data.`);
  const info = new Map((props.nodes ?? []).map((n) => [n.id, n]));
  const index = new Map(ids.map((id, i) => [id, i]));
  const edges = links.map((l): [number, number] => [index.get(l.source)!, index.get(l.target)!]);
  const key = JSON.stringify([ids.length, edges]);
  let pos = layouts.get(key);
  if (!pos) {
    if (layouts.size > 20) layouts.clear();
    layouts.set(key, (pos = forceLayout(ids.length, edges, ids.length > 300 ? 100 : 300)));
  }
  const xs = pos.map((p) => p[0]);
  const ys = pos.map((p) => p[1]);
  const pad = 24;
  const fit = (v: number, all: number[], size: number) => {
    const lo = minOf(all);
    const hi = maxOf(all);
    return hi === lo ? size / 2 : pad + ((v - lo) / (hi - lo)) * (size - pad * 2);
  };
  const at = pos.map(([x, y]) => [fit(x, xs, ctx.width), fit(y, ys, ctx.height)]);
  const degree = ids.map(() => 0);
  for (const [a, b] of edges) {
    degree[a]++;
    degree[b]++;
  }
  const groupsList = unique(ids.map((id) => info.get(id)?.group ?? ''));
  const groupOf = new Map(groupsList.map((g, i) => [g, i]));
  const marks: Mark[] = links.map((_, i) => ({ type: 'line', points: [...at[edges[i][0]], ...at[edges[i][1]]], width: Math.min(5, 0.75 + Math.sqrt(Math.max(0, num(links[i].value) ?? 1) || 1) * 0.4), stroke: 'muted', opacity: 0.5 }));
  const labels: Label[] = [];
  const wanted: { weight: number; label: Label }[] = [];
  const maxDegree = Math.max(1, maxOf(degree));
  const threshold = props.allLabels || ids.length <= 20 ? 0 : [...degree].sort((a, b) => b - a)[11] ?? 0;
  const hits: Hit[] = ids.map((id, i) => {
    const node = info.get(id);
    const g = groupOf.get(node?.group ?? '')!;
    const r = 3 + Math.sqrt(Math.max(0, node?.value ?? degree[i])) * (node?.value ? 1 : 2);
    marks.push({ type: 'point', x: at[i][0], y: at[i][1], r: Math.min(18, r), fill: seriesColor(g), stroke: 'surface', strokeWidth: 1.5, series: g, value: degree[i] / maxDegree, key: id });
    if (degree[i] >= threshold) wanted.push({ weight: degree[i], label: { x: at[i][0], y: at[i][1] + Math.min(18, r) + 2, text: id, anchor: 'middle', baseline: 'top', kind: 'label', maxWidth: 120 } });
    return { x: at[i][0], y: at[i][1], radius: Math.min(18, r), title: id, amount: degree[i], rows: [{ label: 'Links', value: String(degree[i]) }, ...(node?.group ? [{ label: 'Group', value: node.group, color: seriesColor(g) }] : [])], datum: node ?? { id } };
  });
  // The best connected nodes keep their names where two would overlap; the rest are in the readout.
  const taken: number[][] = [];
  for (const { label } of wanted.sort((a, b) => b.weight - a.weight)) {
    const half = Math.min(120, ctx.metrics.measure(label.text)) / 2 + 2;
    const cx = Math.max(half, Math.min(ctx.width - half, label.x));
    const box = [cx - half, label.y, cx + half, label.y + ctx.metrics.fontSize + 1];
    if (!props.allLabels && taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
    taken.push(box);
    labels.push(label);
  }
  return {
    marks,
    labels,
    hits,
    legend: groupsList.length > 1 ? groupsList.map((label, i) => ({ label: label || 'Other', color: seriesColor(i), symbol: 'circle' })) : undefined,
    table: { columns: ['From', 'To'], rows: links.map((l) => [l.source, l.target]) },
    summary: describe(props.label, ids.length, 'node', ` and ${links.length} links`),
  };
}

export const treemapDef: ChartDef<TreeProps> = { name: 'Treemap', build: buildTreemap, defaultHeight: 300 };
export const sunburstDef: ChartDef<TreeProps> = { name: 'Sunburst', build: buildSunburst, defaultHeight: (w) => Math.min(w, 340) };
export const sankeyDef: ChartDef<FlowProps> = { name: 'Sankey', build: buildSankey, defaultHeight: 320 };
export const chordDef: ChartDef<FlowProps> = { name: 'ChordDiagram', build: buildChord, defaultHeight: (w) => Math.min(w, 360) };
export const forceDef: ChartDef<GraphProps> = { name: 'ForceGraph', build: buildForce, defaultHeight: 340 };
export const icicleDef: ChartDef<TreeProps> = {
  name: 'IcicleChart',
  build: buildIcicle,
  defaultHeight: (_w, p) => {
    const deep = (nodes: TreeNode[]): number => (nodes.length ? 1 + maxOf(nodes.map((n) => deep(n.children ?? []))) : 0);
    return Math.max(120, deep(p.data ?? []) * 46);
  },
};
export const treeDef: ChartDef<TreeDiagramProps> = { name: 'TreeDiagram', build: buildTreeDiagram, defaultHeight: (_w, p) => Math.max(160, leavesOf(p.data ?? []) * 26) };

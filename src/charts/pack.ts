/** Nested parts as circles inside circles. */
import { emptyScene } from '../core/frame';
import { formatNumber, sum } from '../core/math';
import type { BuildContext, ChartDef, Hit, Label, Scene } from '../core/types';
import { arcPoints } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { roots, treeRows, treeWarnings, type Sized, type TreeProps } from './hierarchy';
import { describe, percent, seriesColor, seriesLegend } from './shared';

export interface Circle {
  x: number;
  y: number;
  r: number;
}

interface Link {
  circle: Circle;
  next: Link;
  back: Link;
  /** How far from the middle the spot between this one and the next is. */
  far: number;
}

/** Put `c` against both `a` and `b`. */
function against(b: Circle, a: Circle, c: Circle) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (!d2) {
    c.x = a.x + a.r + c.r;
    c.y = a.y;
    return;
  }
  const a2 = (a.r + c.r) ** 2;
  const b2 = (b.r + c.r) ** 2;
  if (a2 > b2) {
    const x = (d2 + b2 - a2) / (2 * d2);
    const y = Math.sqrt(Math.max(0, b2 / d2 - x * x));
    c.x = b.x - x * dx - y * dy;
    c.y = b.y - x * dy + y * dx;
  } else {
    const x = (d2 + a2 - b2) / (2 * d2);
    const y = Math.sqrt(Math.max(0, a2 / d2 - x * x));
    c.x = a.x + x * dx - y * dy;
    c.y = a.y + x * dy + y * dx;
  }
}

const overlap = (a: Circle, b: Circle) => {
  const reach = a.r + b.r - 1e-6;
  return reach > 0 && reach * reach > (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
};

const distance = ({ circle: a, next: { circle: b } }: Link) => ((a.x * b.r + b.x * a.r) / (a.r + b.r)) ** 2 + ((a.y * b.r + b.y * a.r) / (a.r + b.r)) ** 2;

/** Packs circles around the origin without overlap, moving them in place (Wang and others' front chain, as d3 does it). */
export function packCircles(circles: Circle[]) {
  const [first, second, third] = circles;
  if (!first) return;
  first.x = first.y = 0;
  if (!second) return;
  first.x = -second.r;
  second.x = first.r;
  second.y = 0;
  if (!third) return;
  against(second, first, third);
  const link = (circle: Circle) => ({ circle }) as Link;
  let a = link(first);
  let b = link(second);
  const c = link(third);
  a.next = c.back = b;
  b.next = a.back = c;
  c.next = b.back = a;
  for (const l of [a, b, c]) l.far = distance(l);
  for (let i = 3; i < circles.length; ) {
    against(a.circle, b.circle, circles[i]);
    // Whichever way round the front is shorter, look for something in the way.
    let j = b.next;
    let k = a.back;
    let ahead = b.circle.r;
    let behind = a.circle.r;
    let blocked = false;
    do {
      if (ahead <= behind) {
        if ((blocked = overlap(j.circle, circles[i]))) {
          b = j;
          break;
        }
        ahead += j.circle.r;
        j = j.next;
      } else {
        if ((blocked = overlap(k.circle, circles[i]))) {
          a = k;
          break;
        }
        behind += k.circle.r;
        k = k.back;
      }
    } while (j !== k.next);
    a.next = b;
    b.back = a;
    a.far = distance(a);
    if (blocked) continue;
    const added: Link = link(circles[i++]);
    added.back = a;
    added.next = b;
    a.next = b.back = added;
    a.far = distance(a);
    added.far = distance(added);
    b = added;
    // The next one goes where the front is nearest the middle.
    for (let at = added.next; at !== added; at = at.next) if (at.far < a.far) a = at;
    b = a.next;
  }
}

/** A circle around them all: from their centre of gravity, moved step by step towards the one sticking out farthest. */
export function enclose(circles: Circle[]): Circle {
  if (circles.length === 1) return { ...circles[0] };
  const weight = sum(circles.map((c) => c.r * c.r));
  const at = { x: sum(circles.map((c) => c.x * c.r * c.r)) / weight, y: sum(circles.map((c) => c.y * c.r * c.r)) / weight };
  let best: Circle = { ...at, r: Infinity };
  const passes = circles.length > 2000 ? 20 : 120;
  for (let i = 0, pull = 0.25; i < passes; i++, pull *= 0.95) {
    let far = circles[0];
    let reach = 0;
    for (const c of circles) {
      const d = Math.hypot(c.x - at.x, c.y - at.y) + c.r;
      if (d > reach) [reach, far] = [d, c];
    }
    if (reach < best.r) best = { ...at, r: reach };
    at.x += (far.x - at.x) * pull;
    at.y += (far.y - at.y) * pull;
  }
  return best;
}

interface Placed extends Circle {
  node: Sized;
  children: Placed[];
}

function nest(nodes: Sized[], gap: number): Placed[] {
  const out = nodes.map((node): Placed => {
    const children = nest(node.children, gap);
    if (!children.length) return { node, children, x: 0, y: 0, r: Math.sqrt(node.value) };
    const around = enclose(children);
    // Children sit relative to the middle of their parent.
    for (const c of children) {
      c.x -= around.x;
      c.y -= around.y;
    }
    return { node, children, x: 0, y: 0, r: around.r + gap };
  });
  for (const c of out) c.r += gap;
  packCircles([...out].sort((a, b) => b.r - a.r));
  for (const c of out) c.r -= gap;
  return out;
}

function buildPack(props: TreeProps, ctx: BuildContext): Scene {
  const top = roots(props);
  if (!top.length) return emptyScene(`${props.label}. No data.`);
  const format = props.formatValue ?? formatNumber;
  const total = sum(top.map((n) => n.value));
  const room = Math.min(ctx.width, ctx.height) / 2 - 2;
  // A gap of about a pixel and a half. Packed circles cover some two thirds of the one around them.
  const gap = (Math.sqrt(total / 0.65) / room) * 1.5;
  const placed = nest(top, gap);
  const all = enclose(placed);
  const scale = room / all.r;
  const marks: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  const draw = (list: Placed[], cx: number, cy: number, series: number | null) => {
    list.forEach((c, i) => {
      const s = series ?? i;
      const x = cx + c.x * scale;
      const y = cy + c.y * scale;
      const r = Math.max(0.5, c.r * scale);
      const parent = c.children.length > 0;
      marks.push({ type: 'point', x, y, r, fill: seriesColor(s), opacity: parent ? 0.2 : 0.9, stroke: parent ? seriesColor(s) : undefined, strokeWidth: parent ? 1 : undefined, series: s, value: c.node.value / total, key: c.node.path });
      if (!parent && r * 1.8 > ctx.metrics.measure(c.node.node.label) + 4 && r > ctx.metrics.fontSize) {
        labels.push({ x, y, text: c.node.node.label, anchor: 'middle', baseline: 'middle', kind: 'label', inverted: true });
      }
      hits.push({
        x,
        y,
        radius: r,
        // A handful of pixels across, a square is as easy to point at.
        ...(r < 5 ? { box: [x - r, y - r, r * 2, r * 2] as [number, number, number, number] } : { polygon: arcPoints(x, y, r, 0, Math.PI * 2) }),
        title: c.node.path,
        amount: parent ? undefined : c.node.value,
        rows: [{ label: percent(c.node.value / total), value: format(c.node.value), color: seriesColor(s) }],
        datum: c.node.node,
      });
      draw(c.children, x, y, s);
    });
  };
  draw(placed, ctx.width / 2 - all.x * scale, ctx.height / 2 - all.y * scale, null);
  return {
    marks,
    labels,
    hits,
    legend: seriesLegend(top.map((n) => n.node.label), 'circle'),
    table: { columns: ['Name', 'Value'], rows: treeRows(top, format) },
    summary: describe(props.label, top.length, 'group', `, total ${format(total)}. The largest is ${top[0].node.label}, ${percent(top[0].value / total)}`),
    warnings: treeWarnings(props),
  };
}

export const packDef: ChartDef<TreeProps> = { name: 'CirclePacking', build: buildPack, defaultHeight: (w) => Math.min(w, 380) };

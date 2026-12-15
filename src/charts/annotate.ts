/** Reference lines, shaded ranges and notes, for any chart with x and y. */
import type { Plot } from '../core/frame';
import { extent } from '../core/math';
import type { BuildContext, Label } from '../core/types';
import type { Mark } from '../marks/types';

/**
 * `{ y: 45 }` is a line across, `{ x: '2025-03-01' }` a line down, a pair such as `{ y: [20, 40] }` shades
 * that range, and x with y points at one spot.
 */
export interface Annotation {
  x?: string | number | [string | number, string | number];
  y?: number | [number, number];
  label?: string;
}

export interface AnnotationProps {
  /** Reference lines `{ y: 45, label }`, shaded ranges `{ x: ['2025-03-01', '2025-03-08'] }` and notes `{ x, y, label }`. */
  annotations?: Annotation[];
}

interface Placement {
  plot: Plot;
  ctx: BuildContext;
  /** The pixels an x value covers: one for a point in time, a slot's two edges for a category. Null if it isn't on the axis. */
  x(value: string | number): [number, number] | null;
  y(value: number): number;
  /** The categories run down the side. */
  sideways?: boolean;
}

/** y values the axis has to reach. */
export const annotatedValues = (list: Annotation[] | undefined): number[] => (list ?? []).flatMap((a) => a.y ?? []);

export function annotate(list: Annotation[] | undefined, { plot, ctx, x, y, sideways }: Placement) {
  const under: Mark[] = [];
  const over: Mark[] = [];
  const labels: Label[] = [];
  const words: string[] = [];
  const warnings: string[] = [];
  const size = ctx.metrics.fontSize;
  // Along is the x values' direction, across the y values'.
  const [a0, a1, c0, c1] = sideways ? [plot.top, plot.bottom, plot.left, plot.right] : [plot.left, plot.right, plot.top, plot.bottom];
  const at = (along: number, across: number): [number, number] => (sideways ? [across, along] : [along, across]);
  const within = (v: number, lo: number, hi: number) => v >= lo - 0.5 && v <= hi + 0.5;

  /** Text near a spot, kept on the plot and moved down past any note already there. */
  const note = (px: number, py: number, text: string | undefined) => {
    if (!text) return;
    const w = ctx.metrics.measure(text) + 8;
    const left = Math.max(plot.left, Math.min(plot.right - w, px));
    let top = Math.max(plot.top, py);
    for (let tries = 0; tries < 12; tries++) {
      const hit = labels.find((l) => left < l.x + ctx.metrics.measure(l.text) + 8 && l.x < left + w && Math.abs(l.y - top) < size + 4);
      if (!hit) break;
      top = hit.y + size + 5;
    }
    labels.push({ x: left, y: top, text, anchor: 'start', baseline: 'top', kind: 'note', inverted: true });
  };

  for (const a of list ?? []) {
    const xs = a.x === undefined ? null : Array.isArray(a.x) ? a.x.map(x) : [x(a.x)];
    if (xs?.some((v) => !v)) {
      warnings.push(`The annotation${a.label ? ` "${a.label}"` : ''} at x ${JSON.stringify(a.x)} is not on the x axis, so it isn't drawn.`);
      continue;
    }
    if (!xs && a.y === undefined) {
      warnings.push(`The annotation${a.label ? ` "${a.label}"` : ''} has no x or y, so it isn't drawn.`);
      continue;
    }
    if (a.label) words.push(a.label);
    const span = xs && extent(xs.flatMap((v) => v!));
    const range = Array.isArray(a.y) ? extent(a.y.map(y)) : null;
    if ((Array.isArray(a.x) && span) || range) {
      const [s0, s1] = Array.isArray(a.x) && span ? [Math.max(a0, span[0]), Math.min(a1, span[1])] : [a0, a1];
      const [r0, r1] = range ? [Math.max(c0, range[0]), Math.min(c1, range[1])] : [c0, c1];
      if (s1 <= s0 || r1 <= r0) continue;
      const [px, py] = at(s0, r0);
      const [qx, qy] = at(s1, r1);
      under.push({ type: 'rect', x: px, y: py, w: qx - px, h: qy - py, fill: 'muted', opacity: 0.14, chrome: true });
      note(px + 4, py + 3, a.label);
    } else if (span && typeof a.y === 'number') {
      const [px, py] = at((span[0] + span[1]) / 2, y(a.y));
      if (!within(px, plot.left, plot.right) || !within(py, plot.top, plot.bottom)) continue;
      over.push({ type: 'point', x: px, y: py, r: ctx.metrics.pointSize + 2, symbol: 'ring', stroke: 'ink', chrome: true });
      note(px + 8, py - size - 10, a.label);
    } else {
      const along = span ? (span[0] + span[1]) / 2 : null;
      const across = typeof a.y === 'number' ? y(a.y) : null;
      if (along !== null ? !within(along, a0, a1) : !within(across!, c0, c1)) continue;
      const [px, py] = along !== null ? at(along, c0) : at(a0, across!);
      const [qx, qy] = along !== null ? at(along, c1) : at(a1, across!);
      over.push({ type: 'line', points: [px, py, qx, qy], width: 1.5, stroke: 'ink', dash: [6, 4], chrome: true });
      const upright = px === qx;
      const room = ctx.metrics.measure(a.label ?? '') + 12;
      if (upright) note(px + 4 + room > plot.right ? px - room : px + 4, plot.top + 2, a.label);
      else note(plot.right, py - size - 7, a.label);
    }
  }
  return { under, over, labels, warnings, summary: words.length ? ` Marked: ${words.join('; ')}.` : '' };
}

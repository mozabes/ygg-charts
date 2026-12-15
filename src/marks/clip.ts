/**
 * Cuts marks to the plot, for charts whose axis shows less than their data. It works on the marks, not in a
 * renderer, so WebGPU, Canvas 2D and SVG all draw the same thing.
 */
import type { Hit, Label } from '../core/types';
import type { BandMark, Mark } from './types';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const EDGE = 0.01;

/** The part of a segment inside the bounds (Liang-Barsky), or null. */
function segment(x0: number, y0: number, x1: number, y1: number, b: Bounds): [number, number, number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  for (const [p, q] of [[-dx, x0 - b.left], [dx, b.right - x0], [-dy, y0 - b.top], [dy, b.bottom - y0]]) {
    if (p === 0) {
      if (q < -EDGE) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1];
}

/** A polyline as the runs of it that are inside. */
export function clipLine(points: number[], b: Bounds): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  for (let i = 0; i + 3 < points.length; i += 2) {
    const part = segment(points[i], points[i + 1], points[i + 2], points[i + 3], b);
    if (!part) continue;
    const n = run.length;
    if (n && Math.abs(run[n - 2] - part[0]) < EDGE && Math.abs(run[n - 1] - part[1]) < EDGE) run.push(part[2], part[3]);
    else {
      if (n) runs.push(run);
      run = part;
    }
  }
  if (run.length) runs.push(run);
  return runs;
}

export function clipPolygon(points: number[], b: Bounds): number[] {
  let out = points;
  const sides: [number, number, number][] = [[0, b.left, 1], [0, b.right, -1], [1, b.top, 1], [1, b.bottom, -1]];
  for (const [axis, limit, sign] of sides) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i += 2) {
      const j = (i + 2) % input.length;
      const a = (input[i + axis] - limit) * sign;
      const c = (input[j + axis] - limit) * sign;
      if (a >= 0) out.push(input[i], input[i + 1]);
      if (a >= 0 !== c >= 0) {
        const t = a / (a - c);
        out.push(input[i] + (input[j] - input[i]) * t, input[i + 1] + (input[j + 1] - input[i + 1]) * t);
      }
    }
  }
  return out;
}

const swapped = (points: number[]) => points.map((_, i) => points[i % 2 ? i - 1 : i + 1]);

/** A band whose edges share their x: cut it at the sides, add a point wherever an edge crosses, then hold it in. */
function clipBand(mark: BandMark, b: Bounds): BandMark | null {
  const top: number[] = [];
  const bottom: number[] = [];
  const hold = (y: number) => Math.min(b.bottom, Math.max(b.top, y));
  const push = (x: number, t: number, u: number) => {
    top.push(x, hold(t));
    bottom.push(x, hold(u));
  };
  for (let i = 0; i + 3 < mark.top.length; i += 2) {
    const [x0, x1] = [mark.top[i], mark.top[i + 2]];
    const [t0, t1, u0, u1] = [mark.top[i + 1], mark.top[i + 3], mark.bottom[i + 1], mark.bottom[i + 3]];
    if (Math.max(x0, x1) < b.left || Math.min(x0, x1) > b.right) continue;
    const cuts = [0, 1];
    const cross = (from: number, to: number, limit: number) => {
      const t = (limit - from) / (to - from);
      if (t > 0 && t < 1) cuts.push(t);
    };
    for (const limit of [b.top, b.bottom]) {
      cross(t0, t1, limit);
      cross(u0, u1, limit);
    }
    for (const limit of [b.left, b.right]) cross(x0, x1, limit);
    for (const t of cuts.sort((p, q) => p - q)) {
      const x = x0 + (x1 - x0) * t;
      if (x >= b.left - EDGE && x <= b.right + EDGE) push(x, t0 + (t1 - t0) * t, u0 + (u1 - u0) * t);
    }
  }
  return top.length >= 4 ? { ...mark, top, bottom } : null;
}

/** Grid, axes and other chrome pass through; everything else is cut to the bounds. */
export function clipMarks(marks: Mark[], b: Bounds): Mark[] {
  return marks.flatMap((mark): Mark[] => {
    if (mark.chrome) return [mark];
    switch (mark.type) {
      case 'rect': {
        const x = Math.max(b.left, mark.x);
        const y = Math.max(b.top, mark.y);
        const w = Math.min(b.right, mark.x + mark.w) - x;
        const h = Math.min(b.bottom, mark.y + mark.h) - y;
        return w > EDGE && h > EDGE ? [{ ...mark, x, y, w, h }] : [];
      }
      case 'point':
        return mark.x >= b.left - EDGE && mark.x <= b.right + EDGE && mark.y >= b.top - EDGE && mark.y <= b.bottom + EDGE ? [mark] : [];
      case 'line':
        return clipLine(mark.points, b).map((points, i) => ({ ...mark, points, key: i ? `${mark.key}/${i}` : mark.key }));
      case 'polygon': {
        const points = clipPolygon(mark.points, b);
        return points.length >= 6 ? [{ ...mark, points }] : [];
      }
      case 'band': {
        // A violin's edges share their y instead: turn it on its side, cut it, and turn it back.
        if (mark.top.length >= 4 && mark.top[0] === mark.bottom[0] && mark.top[2] === mark.bottom[2]) {
          const cut = clipBand(mark, b);
          return cut ? [cut] : [];
        }
        const cut = clipBand({ ...mark, top: swapped(mark.top), bottom: swapped(mark.bottom) }, { left: b.top, right: b.bottom, top: b.left, bottom: b.right });
        return cut ? [{ ...cut, top: swapped(cut.top), bottom: swapped(cut.bottom) }] : [];
      }
    }
  });
}

/** Readouts for what is still on the plot. With `hold`, one whose value is off the axis sits at its edge. */
export function clipHits(hits: Hit[], b: Bounds, hold: boolean): Hit[] {
  return hits.filter((hit) => {
    if (hit.box) {
      const [x, y, w, h] = hit.box;
      const left = Math.max(b.left, x);
      const top = Math.max(b.top, y);
      const right = Math.min(b.right, x + w);
      const bottom = Math.min(b.bottom, y + h);
      if (right <= left || bottom <= top) return false;
      hit.box = [left, top, right - left, bottom - top];
    } else if (hit.x < b.left - EDGE || hit.x > b.right + EDGE || (!hold && (hit.y < b.top - EDGE || hit.y > b.bottom + EDGE))) return false;
    hit.x = Math.min(b.right, Math.max(b.left, hit.x));
    hit.y = Math.min(b.bottom, Math.max(b.top, hit.y));
    return true;
  });
}

/** Value labels and names that sit by a mark follow it: gone when the mark is gone sideways, held in otherwise. */
export function clipLabels(labels: Label[], b: Bounds): Label[] {
  return labels
    .filter((l) => l.kind !== 'value' || (l.x >= b.left - 30 && l.x <= b.right + 30))
    .map((l) => (l.kind === 'value' ? { ...l, y: Math.min(b.bottom, Math.max(b.top, l.y)), x: Math.min(b.right, Math.max(b.left, l.x)) } : l));
}

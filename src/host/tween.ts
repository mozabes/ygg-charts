/** Mark-by-mark transition between two frames. */
import type { ResolvedMark } from '../marks/types';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpList = (a: number[], b: number[], t: number) => (a.length === b.length ? b.map((v, i) => lerp(a[i], v, t)) : b);

const identity = (mark: ResolvedMark, index: number) => `${mark.type}:${mark.key ?? index}`;

export function tween(from: ResolvedMark[], to: ResolvedMark[], t: number): ResolvedMark[] {
  const previous = new Map(from.map((m, i) => [identity(m, i), m]));
  return to.map((mark, i) => {
    if (mark.chrome) return mark;
    const old = previous.get(identity(mark, i));
    if (!old) return enter(mark, t);
    switch (mark.type) {
      case 'rect': {
        const o = old as typeof mark;
        return { ...mark, x: lerp(o.x, mark.x, t), y: lerp(o.y, mark.y, t), w: lerp(o.w, mark.w, t), h: lerp(o.h, mark.h, t) };
      }
      case 'point': {
        const o = old as typeof mark;
        return { ...mark, x: lerp(o.x, mark.x, t), y: lerp(o.y, mark.y, t), r: lerp(o.r, mark.r, t) };
      }
      case 'line':
      case 'polygon':
        return { ...mark, points: lerpList((old as typeof mark).points, mark.points, t) };
      case 'band': {
        const o = old as typeof mark;
        return { ...mark, top: lerpList(o.top, mark.top, t), bottom: lerpList(o.bottom, mark.bottom, t) };
      }
    }
  });
}

/** How a mark that wasn't there before arrives. */
function enter(mark: ResolvedMark, t: number): ResolvedMark {
  const opacity = (mark.opacity ?? 1) * t;
  if (mark.type === 'rect' && mark.from === 'bottom') return { ...mark, y: mark.y + mark.h * (1 - t), h: mark.h * t };
  if (mark.type === 'rect' && mark.from === 'left') return { ...mark, w: mark.w * t };
  if (mark.type === 'point') return { ...mark, r: mark.r * t, opacity };
  if (mark.type === 'line') return { ...mark, points: drawn(mark.points, t) };
  return { ...mark, opacity };
}

/** The first fraction `t` of a polyline, so a line draws itself like a pen. */
function drawn(points: number[], t: number): number[] {
  let total = 0;
  for (let i = 0; i + 3 < points.length; i += 2) total += Math.hypot(points[i + 2] - points[i], points[i + 3] - points[i + 1]);
  let left = total * t;
  const out = points.slice(0, 2);
  for (let i = 0; i + 3 < points.length; i += 2) {
    const length = Math.hypot(points[i + 2] - points[i], points[i + 3] - points[i + 1]);
    if (length >= left) {
      const f = length ? left / length : 0;
      out.push(lerp(points[i], points[i + 2], f), lerp(points[i + 1], points[i + 3], f));
      break;
    }
    out.push(points[i + 2], points[i + 3]);
    left -= length;
  }
  return out;
}

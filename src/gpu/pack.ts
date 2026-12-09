/** Turns marks into GPU buffers, keeping their draw order. Pure, so it can be tested without a GPU. */
import { bandOutline, stripTriangles, triangulate } from '../marks/geometry';
import { SYMBOL_IDS, type ResolvedMark, type RGBA } from '../marks/types';

export const SHAPE_FLOATS = 24;
export const VERTEX_FLOATS = 12;

export interface Batch {
  mesh: boolean;
  first: number;
  count: number;
}

export interface Packed {
  shapes: Float32Array<ArrayBuffer>;
  vertices: Float32Array<ArrayBuffer>;
  batches: Batch[];
}

const NONE: RGBA = [0, 0, 0, 0];
const faded = (c: RGBA | undefined, opacity: number): RGBA => (c ? [c[0], c[1], c[2], c[3] * opacity] : NONE);

/** A Float32Array that grows by doubling, so packing never goes through a plain JS array. */
class Floats {
  data: Float32Array<ArrayBuffer>;
  length = 0;
  constructor(capacity: number) {
    this.data = new Float32Array(Math.max(64, capacity));
  }
  reserve(n: number) {
    if (this.length + n <= this.data.length) return;
    let size = this.data.length * 2;
    while (size < this.length + n) size *= 2;
    const next = new Float32Array(size);
    next.set(this.data.subarray(0, this.length));
    this.data = next;
  }
  /** The written part. A view, not a copy: callers upload it and drop it. */
  view(): Float32Array<ArrayBuffer> {
    return this.data.subarray(0, this.length);
  }
}

export function pack(marks: ResolvedMark[]): Packed {
  // Most marks are one instance; lines are one per segment. Start near the likely size.
  const shapes = new Floats(marks.length * SHAPE_FLOATS);
  const vertices = new Floats(0);
  const batches: Batch[] = [];

  const batch = (mesh: boolean, count: number) => {
    const last = batches[batches.length - 1];
    if (last && last.mesh === mesh) last.count += count;
    else {
      const total = mesh ? vertices.length / VERTEX_FLOATS : shapes.length / SHAPE_FLOATS;
      batches.push({ mesh, first: total - count, count });
    }
  };

  // Per-mark values the writers read. Kept outside the loop so no closures are made per mark.
  let series = 0;
  let value = 0;
  let chrome = 0;
  let patternId = 0;

  const shape = (
    cx: number,
    cy: number,
    hw: number,
    hh: number,
    dx: number,
    dy: number,
    fill: RGBA,
    stroke: RGBA,
    kind: number,
    radius: number,
    strokeWidth: number,
    pattern: number,
    dashOffset = 0,
    dash: [number, number] | undefined = undefined,
  ) => {
    shapes.reserve(SHAPE_FLOATS);
    const d = shapes.data;
    let o = shapes.length;
    d[o++] = cx;
    d[o++] = cy;
    d[o++] = hw;
    d[o++] = hh;
    d[o++] = dx;
    d[o++] = dy;
    d[o++] = fill[0];
    d[o++] = fill[1];
    d[o++] = fill[2];
    d[o++] = fill[3];
    d[o++] = stroke[0];
    d[o++] = stroke[1];
    d[o++] = stroke[2];
    d[o++] = stroke[3];
    d[o++] = kind;
    d[o++] = radius;
    d[o++] = strokeWidth;
    d[o++] = pattern;
    d[o++] = series;
    d[o++] = value;
    d[o++] = chrome;
    d[o++] = dashOffset;
    d[o++] = dash ? dash[0] : 0;
    d[o++] = dash ? dash[1] : 0;
    shapes.length = o;
    batch(false, 1);
  };

  const polyline = (points: number[], color: RGBA, width: number, dash?: [number, number]) => {
    let travelled = 0;
    for (let i = 0; i + 3 < points.length; i += 2) {
      const dx = points[i + 2] - points[i];
      const dy = points[i + 3] - points[i + 1];
      const length = Math.hypot(dx, dy);
      if (length < 1e-4) continue;
      shape(points[i] + dx / 2, points[i + 1] + dy / 2, length / 2, width / 2, dx / length, dy / length, color, NONE, 6, 0, 0, 0, travelled, dash);
      travelled += length;
    }
  };

  const mesh = (triangles: number[], color: RGBA) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < triangles.length; i += 2) {
      const x = triangles[i];
      const y = triangles[i + 1];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const sx = x1 - x0 || 1;
    const sy = y1 - y0 || 1;
    const n = triangles.length / 2;
    vertices.reserve(n * VERTEX_FLOATS);
    const d = vertices.data;
    let o = vertices.length;
    for (let i = 0; i < triangles.length; i += 2) {
      const x = triangles[i];
      const y = triangles[i + 1];
      d[o++] = x;
      d[o++] = y;
      d[o++] = color[0];
      d[o++] = color[1];
      d[o++] = color[2];
      d[o++] = color[3];
      d[o++] = series;
      d[o++] = value;
      d[o++] = chrome;
      d[o++] = patternId;
      d[o++] = (x - x0) / sx;
      d[o++] = (y - y0) / sy;
    }
    vertices.length = o;
    if (n) batch(true, n);
  };

  for (const mark of marks) {
    const opacity = mark.opacity ?? 1;
    series = mark.series ?? 0;
    value = mark.value ?? 0;
    chrome = mark.chrome ? 1 : 0;
    patternId = mark.patternId;

    switch (mark.type) {
      case 'rect': {
        if (mark.w <= 0 || mark.h <= 0) break;
        shape(
          mark.x + mark.w / 2,
          mark.y + mark.h / 2,
          mark.w / 2,
          mark.h / 2,
          1,
          0,
          faded(mark.fillRGBA, opacity),
          faded(mark.strokeRGBA, opacity),
          7,
          Math.min(mark.radius ?? 0, mark.w / 2, mark.h / 2),
          mark.strokeRGBA ? (mark.strokeWidth ?? 1) : 0,
          mark.patternId,
        );
        break;
      }
      case 'point': {
        const color = faded(mark.fillRGBA ?? mark.strokeRGBA, opacity);
        const outlined = mark.fillRGBA && mark.strokeRGBA;
        shape(
          mark.x,
          mark.y,
          mark.r,
          mark.r,
          1,
          0,
          color,
          outlined ? faded(mark.strokeRGBA, opacity) : NONE,
          SYMBOL_IDS[mark.symbol ?? 'circle'],
          0,
          outlined ? (mark.strokeWidth ?? 1) : 0,
          0,
        );
        break;
      }
      case 'line':
        if (mark.strokeRGBA) polyline(mark.points, faded(mark.strokeRGBA, opacity), mark.width, mark.dash);
        break;
      case 'polygon':
      case 'band': {
        const outline = mark.type === 'polygon' ? mark.points : bandOutline(mark.top, mark.bottom);
        if (mark.fillRGBA) {
          mesh(mark.type === 'polygon' ? triangulate(mark.points) : stripTriangles(mark.top, mark.bottom), faded(mark.fillRGBA, opacity));
        }
        if (mark.strokeRGBA && outline.length >= 4) {
          polyline([...outline, outline[0], outline[1]], faded(mark.strokeRGBA, opacity), mark.strokeWidth ?? 1);
        }
        break;
      }
    }
  }
  return { shapes: shapes.view(), vertices: vertices.view(), batches };
}

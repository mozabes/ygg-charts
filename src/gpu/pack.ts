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

export function pack(marks: ResolvedMark[]): Packed {
  const shapes: number[] = [];
  const vertices: number[] = [];
  const batches: Batch[] = [];

  const batch = (mesh: boolean, count: number) => {
    const last = batches[batches.length - 1];
    if (last && last.mesh === mesh) last.count += count;
    else {
      const total = mesh ? vertices.length / VERTEX_FLOATS : shapes.length / SHAPE_FLOATS;
      batches.push({ mesh, first: total - count, count });
    }
  };

  for (const mark of marks) {
    const opacity = mark.opacity ?? 1;
    const series = mark.series ?? 0;
    const value = mark.value ?? 0;
    const chrome = mark.chrome ? 1 : 0;

    const shape = (
      box: [number, number, number, number],
      dir: [number, number],
      fill: RGBA,
      stroke: RGBA,
      kind: number,
      radius: number,
      strokeWidth: number,
      pattern: number,
      dashOffset = 0,
      dash: [number, number] = [0, 0],
    ) => {
      shapes.push(...box, ...dir, ...fill, ...stroke, kind, radius, strokeWidth, pattern, series, value, chrome, dashOffset, ...dash);
      batch(false, 1);
    };

    const polyline = (points: number[], color: RGBA, width: number, dash?: [number, number]) => {
      let travelled = 0;
      for (let i = 0; i + 3 < points.length; i += 2) {
        const dx = points[i + 2] - points[i];
        const dy = points[i + 3] - points[i + 1];
        const length = Math.hypot(dx, dy);
        if (length < 1e-4) continue;
        shape(
          [points[i] + dx / 2, points[i + 1] + dy / 2, length / 2, width / 2],
          [dx / length, dy / length],
          color,
          NONE,
          6,
          0,
          0,
          0,
          travelled,
          dash,
        );
        travelled += length;
      }
    };

    const mesh = (triangles: number[], color: RGBA) => {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let i = 0; i < triangles.length; i += 2) {
        x0 = Math.min(x0, triangles[i]);
        x1 = Math.max(x1, triangles[i]);
        y0 = Math.min(y0, triangles[i + 1]);
        y1 = Math.max(y1, triangles[i + 1]);
      }
      for (let i = 0; i < triangles.length; i += 2) {
        const x = triangles[i];
        const y = triangles[i + 1];
        vertices.push(x, y, ...color, series, value, chrome, mark.patternId, (x - x0) / (x1 - x0 || 1), (y - y0) / (y1 - y0 || 1));
      }
      if (triangles.length) batch(true, triangles.length / 2);
    };

    switch (mark.type) {
      case 'rect': {
        if (mark.w <= 0 || mark.h <= 0) break;
        const stroke = faded(mark.strokeRGBA, opacity);
        shape(
          [mark.x + mark.w / 2, mark.y + mark.h / 2, mark.w / 2, mark.h / 2],
          [1, 0],
          faded(mark.fillRGBA, opacity),
          stroke,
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
          [mark.x, mark.y, mark.r, mark.r],
          [1, 0],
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
  return { shapes: new Float32Array(shapes), vertices: new Float32Array(vertices), batches };
}

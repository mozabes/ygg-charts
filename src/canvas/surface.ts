/** Canvas 2D renderer: the fallback where WebGPU is missing. Draws the same marks, without shaders. */
import { bandOutline } from '../marks/geometry';
import type { ResolvedMark, RGBA, Surface } from '../marks/types';

export const cssColor = ([r, g, b, a]: RGBA, opacity = 1) =>
  `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a * opacity})`;

/** Stripe angle in radians and spacing in CSS pixels for each pattern id. */
export const PATTERN_LINES: [number, number][] = [
  [0, 0],
  [-Math.PI / 4, 5],
  [Math.PI / 4, 6],
  [0, 4],
  [Math.PI / 2, 5],
  [-Math.PI / 4, 3.5],
];

export function createCanvasSurface(canvas: HTMLCanvasElement, surfaceColor: () => RGBA): Surface | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const trace = (points: number[], close: boolean) => {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) {
      if (i === 0) ctx.moveTo(points[i], points[i + 1]);
      else ctx.lineTo(points[i], points[i + 1]);
    }
    if (close) ctx.closePath();
  };

  const stripes = (patternId: number, w: number, h: number) => {
    const [angle, gap] = PATTERN_LINES[patternId];
    ctx.save();
    ctx.clip();
    ctx.setTransform(ctx.getTransform().rotate((angle * 180) / Math.PI));
    ctx.strokeStyle = cssColor(surfaceColor(), 0.85);
    ctx.lineWidth = 1.3;
    ctx.setLineDash([]);
    const reach = w + h;
    ctx.beginPath();
    for (let y = -reach; y <= reach; y += gap) {
      ctx.moveTo(-reach, y);
      ctx.lineTo(reach, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  const paint = (mark: ResolvedMark, width: number, height: number) => {
    const opacity = mark.opacity ?? 1;
    if (mark.fillRGBA) {
      ctx.fillStyle = cssColor(mark.fillRGBA, opacity);
      ctx.fill();
      if (mark.patternId) stripes(mark.patternId, width, height);
    }
    if (mark.strokeRGBA && mark.type !== 'line') {
      ctx.strokeStyle = cssColor(mark.strokeRGBA, opacity);
      ctx.lineWidth = mark.strokeWidth ?? 1;
      ctx.setLineDash([]);
      ctx.stroke();
    }
  };

  // The browser can drop a canvas's contents (its GPU process restarted, memory ran out) and hand back a
  // blank one. Nothing else redraws a still chart, so draw the last frame again.
  let last: Parameters<Surface['draw']> | null = null;
  const restored = () => last && surface.draw(...last);
  canvas.addEventListener('contextrestored', restored);

  const surface: Surface = {
    kind: 'canvas',
    draw(marks, width, height, dpr, time) {
      last = [marks, width, height, dpr, time];
      const w = Math.max(1, Math.round(width * dpr));
      const h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const mark of marks) {
        switch (mark.type) {
          case 'rect':
            if (mark.w <= 0 || mark.h <= 0) break;
            ctx.beginPath();
            ctx.roundRect(mark.x, mark.y, mark.w, mark.h, Math.min(mark.radius ?? 0, mark.w / 2, mark.h / 2));
            paint(mark, width, height);
            break;
          case 'polygon':
            trace(mark.points, true);
            paint(mark, width, height);
            break;
          case 'band':
            trace(bandOutline(mark.top, mark.bottom), true);
            paint(mark, width, height);
            break;
          case 'line': {
            if (!mark.strokeRGBA || mark.points.length < 4) break;
            trace(mark.points, false);
            ctx.strokeStyle = cssColor(mark.strokeRGBA, mark.opacity ?? 1);
            ctx.lineWidth = mark.width;
            ctx.lineCap = mark.dash ? 'butt' : 'round';
            ctx.setLineDash(mark.dash ?? []);
            ctx.stroke();
            ctx.setLineDash([]);
            break;
          }
          case 'point': {
            const { x, y, r } = mark;
            const symbol = mark.symbol ?? 'circle';
            const color = mark.fillRGBA ?? mark.strokeRGBA;
            if (!color) break;
            const css = cssColor(color, mark.opacity ?? 1);
            ctx.beginPath();
            if (symbol === 'circle' || symbol === 'ring') ctx.arc(x, y, symbol === 'ring' ? Math.max(0.5, r - 0.75) : r, 0, Math.PI * 2);
            else if (symbol === 'square') ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
            else if (symbol === 'diamond') trace([x, y - r * 1.2, x + r * 1.2, y, x, y + r * 1.2, x - r * 1.2, y], true);
            else if (symbol === 'triangle') trace([x, y - r * 1.15, x + r * 1.1, y + r * 0.8, x - r * 1.1, y + r * 0.8], true);
            else {
              ctx.moveTo(x - r, y);
              ctx.lineTo(x + r, y);
              ctx.moveTo(x, y - r);
              ctx.lineTo(x, y + r);
            }
            if (symbol === 'ring' || symbol === 'cross') {
              ctx.strokeStyle = css;
              ctx.lineWidth = 1.5;
              ctx.stroke();
            } else {
              ctx.fillStyle = css;
              ctx.fill();
              if (mark.fillRGBA && mark.strokeRGBA) {
                ctx.strokeStyle = cssColor(mark.strokeRGBA, mark.opacity ?? 1);
                ctx.lineWidth = mark.strokeWidth ?? 1;
                ctx.stroke();
              }
            }
            break;
          }
        }
      }
    },
    destroy() {
      last = null;
      canvas.removeEventListener('contextrestored', restored);
      canvas.width = canvas.height = 0;
    },
  };
  return surface;
}

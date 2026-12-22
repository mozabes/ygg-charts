/** Owns the canvas: picks WebGPU or Canvas 2D, replaces a surface that is lost, and animates from one set of marks to the next. */
import { createCanvasSurface } from '../canvas/surface';
import { createGpuSurface, gpuDevice } from '../gpu/surface';
import type { ResolvedMark, Surface } from '../marks/types';
import { el, type Parts } from './dom';
import type { ChartState } from './state';
import { tween } from './tween';

const DURATION = 420;

export function createPainter<P>(chart: ChartState<P>, { root, stage, plot }: Parts, reducedMotion: MediaQueryList) {
  let surface: Surface | null = null;
  let surfaceKey = '';
  let surfaceRequest = 0;
  let marks: ResolvedMark[] = [];
  let shown: ResolvedMark[] = [];
  let frame = 0;
  let tweenStart = 0;
  let tweenFrom: ResolvedMark[] | null = null;
  let visible = true;
  let destroyed = false;
  const epoch = performance.now();

  const paint = (now: number) => {
    const { width, height, props } = chart;
    frame = 0;
    if (destroyed || !surface || !width || !height) return;
    let moving = false;
    if (tweenFrom) {
      const t = Math.max(0, Math.min(1, (now - tweenStart) / DURATION));
      shown = t >= 1 ? marks : tween(tweenFrom, marks, 1 - Math.pow(1 - t, 3));
      if (t >= 1) tweenFrom = null;
      else moving = true;
    } else shown = marks;
    surface.draw(shown, width, height, window.devicePixelRatio || 1, (now - epoch) / 1000);
    root.dataset.drawn = String(shown.length);
    const looping = props.shaderAnimated && surface.kind === 'webgpu' && !reducedMotion.matches && visible;
    if (moving || looping) requestPaint();
  };
  const requestPaint = () => {
    if (!frame && !destroyed) frame = requestAnimationFrame(paint);
  };

  const ensureSurface = () => {
    const { props } = chart;
    const wanted = props.renderer ?? 'auto';
    const key = JSON.stringify([wanted, props.shader ?? '', props.effect ?? '']);
    if (key === surfaceKey) return;
    surfaceKey = key;
    const request = ++surfaceRequest;

    const adopt = (next: Surface | null, canvas: HTMLCanvasElement) => {
      if (destroyed || request !== surfaceRequest) {
        next?.destroy();
        return;
      }
      surface?.destroy();
      surface = next;
      stage.replaceChildren(canvas);
      root.dataset.renderer = next?.kind ?? 'none';
      // Let an entrance that was waiting for the surface play from its start.
      if (tweenFrom) tweenStart = performance.now();
      paint(performance.now());
    };
    const useCanvas = () => {
      const canvas = el('canvas');
      adopt(createCanvasSurface(canvas, () => chart.theme.surface), canvas);
    };

    if (wanted === 'canvas') return useCanvas();
    // `data-renderer` keeps naming the surface in place until its replacement is ready.
    gpuDevice().then(async (device) => {
      if (destroyed || request !== surfaceRequest) return;
      if (!device) return useCanvas();
      const canvas = el('canvas');
      try {
        const next = await createGpuSurface(canvas, {
          shader: props.shader,
          effect: props.effect,
          ink: () => chart.theme.ink,
          surface: () => chart.theme.surface,
          onError: (message) => (chart.props.onShaderError ?? ((m) => console.warn(`ygg-charts shader: ${m}`)))(message),
          onLost: () => {
            surfaceKey = '';
            ensureSurface();
          },
        });
        if (next) adopt(next, canvas);
        else useCanvas();
      } catch (e) {
        console.warn('ygg-charts: WebGPU failed, using Canvas 2D.', e);
        useCanvas();
      }
    });
  };

  const onScreen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestPaint();
  });
  onScreen.observe(plot);

  return {
    /** Move to these marks, animating if asked and it is worth it. */
    show(next: ResolvedMark[], animate: boolean) {
      // Comparing a very large frame would cost more than drawing it again.
      const changed = next.length > 8000 || next.length !== marks.length || JSON.stringify(next) !== JSON.stringify(marks);
      if (!changed) return;
      const motion = animate && !reducedMotion.matches && next.length < 4000;
      tweenFrom = motion ? (marks.length ? shown : []) : null;
      tweenStart = performance.now();
      marks = next;
    },
    /** Make sure there is a surface, and draw on it. */
    draw() {
      ensureSurface();
      if (!surface) return;
      // Draw at once when nothing is animating, so the picture never lags the text.
      if (tweenFrom) requestPaint();
      else paint(performance.now());
    },
    /** The theme changed: the next marks are new whatever they say. */
    forget() {
      marks = [];
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      onScreen.disconnect();
      surface?.destroy();
    },
  };
}

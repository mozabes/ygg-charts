/** Showing a stretch of x: by factor, by sliding, or picked outright. */
import type { Scene } from '../core/types';
import type { createCursor } from './cursor';
import type { Parts } from './dom';
import type { ChartState, Range } from './state';

export function createZoom<P>(chart: ChartState<P>, { live }: Parts, cursor: () => Pick<ReturnType<typeof createCursor>, 'stretch' | 'cast'>) {
  /** The stretch picked, in positions. */
  let range: Range | null = null;
  const ends = () => {
    const axis = chart.scene?.xAxis;
    return range && axis ? ([axis.raw(range[0]), axis.raw(range[1])] as [string | number, string | number]) : null;
  };
  /** Say and report the stretch shown, once the wheel or a pinch has come to rest. */
  let settle = 0;
  const settled = (own = true) => {
    clearTimeout(settle);
    settle = 0;
    const shown = ends();
    // Only the chart being read speaks.
    if (own) live.textContent = shown ? `Showing ${shown[0]} to ${shown[1]}` : 'Showing everything';
    chart.props.onRangeChange?.(shown);
  };
  /** Show a stretch of x, or all of it. `moving`: more changes are on their way. `own`: the reader did it here, not on a linked chart. */
  const setRange = (next: Range | null, moving = false, own = true) => {
    range = next;
    if (own) cursor().stretch(next);
    chart.active = -1;
    if (moving) {
      chart.schedule();
      clearTimeout(settle);
      settle = window.setTimeout(() => settled(own), 200);
      return;
    }
    chart.render(false);
    cursor().cast();
    settled();
  };
  /** All of x, while not zoomed. Kept so zooming out knows where to stop. */
  let full: Range | null = null;
  /** The axis as it stands, with any change not drawn yet drawn first: the wheel can turn twice in a frame. */
  const axisNow = () => {
    chart.flush();
    return full ? chart.scene?.xAxis : undefined;
  };
  /** Zoom by a factor about a spot that stays put, in pixels. False when it is already as far in or out as it goes. */
  const zoomAt = (px: number, factor: number, moving = false): boolean => {
    const axis = axisNow();
    if (!axis || !full) return false;
    // Two or three readings across the plot are close enough; further in there would be nothing to see.
    if (factor < 1 && chart.scene!.hits.length <= 3) return false;
    if (factor > 1 && !range) return false;
    const at = Math.max(axis.left, Math.min(axis.right, px));
    // In pixels, so it holds for a logarithmic axis too.
    const next: [number, number] = [Math.max(full[0], axis.invert(at - (at - axis.left) * factor)), Math.min(full[1], axis.invert(at + (axis.right - at) * factor))];
    if (next[0] <= full[0] && next[1] >= full[1]) setRange(null, moving);
    else if (next[1] - next[0] > (full[1] - full[0]) * 1e-5) setRange(next, moving);
    else return false;
    return true;
  };
  const zoomBy = (factor: number) => {
    const axis = chart.scene?.xAxis;
    if (axis) zoomAt(chart.active >= 0 ? chart.scene!.hits[chart.active].x : (axis.left + axis.right) / 2, factor);
  };
  /** Slide the stretch shown by some pixels, stopping at either end. */
  const slide = (px: number): boolean => {
    const axis = axisNow();
    if (!axis || !full || !range) return false;
    const { left, right, invert } = axis;
    const [lo, hi] = full;
    const fits = (by: number) => (by < 0 ? invert(left + by) >= lo : invert(right + by) <= hi);
    let by = px;
    if (!fits(by)) {
      // Find the end. Halving works on any scale.
      let [inside, outside] = [0, by];
      for (let i = 0; i < 24; i++) {
        const middle = (inside + outside) / 2;
        if (fits(middle)) inside = middle;
        else outside = middle;
      }
      by = inside;
    }
    if (Math.abs(by) < 0.01) return false;
    setRange([invert(left + by), invert(right + by)], true);
    return true;
  };

  return {
    /** The stretch to draw, if the chart zooms at all. */
    get range(): Range | undefined {
      return range && chart.props.zoom ? range : undefined;
    },
    /** The chart zooms and this scene has an axis to do it on. */
    get enabled(): boolean {
      return Boolean(chart.props.zoom) && Boolean(chart.scene?.xAxis);
    },
    get zoomed(): boolean {
      return range !== null;
    },
    /** A scene of everything was drawn: remember how far out that is. */
    measured({ xAxis }: Scene) {
      full = xAxis ? [xAxis.invert(xAxis.left), xAxis.invert(xAxis.right)] : null;
    },
    setRange,
    zoomAt,
    zoomBy,
    slide,
    destroy: () => clearTimeout(settle),
  };
}

export type Zoom = ReturnType<typeof createZoom>;

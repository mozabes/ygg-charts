/** Pointer, wheel, touch and keyboard on the plot, turned into pointing, zooming and turning. */
import type { View3d } from '../core/types';
import type { createCursor } from './cursor';
import type { Parts } from './dom';
import { createLocator } from './locate';
import type { ChartState } from './state';
import type { Zoom } from './zoom';

/** `view` is given for a chart that turns. The returned function sets whether the wheel is listened to. */
export function listen<P>(chart: ChartState<P>, { plot, brush, reset }: Parts, cursor: ReturnType<typeof createCursor>, zoom: Zoom, view: View3d | null) {
  const locate = createLocator();
  const select = (index: number) => {
    const hit = chart.scene!.hits[index];
    chart.props.onSelect?.(hit.datum, hit);
  };

  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const position = (event: PointerEvent | MouseEvent) => {
    const rect = plot.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top] as const;
  };

  const onWheel = (event: WheelEvent) => {
    const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? chart.height : 1;
    const [dx, dy] = [event.deltaX * unit, event.deltaY * unit];
    // A trackpad pinch arrives as a wheel with Ctrl held. Left alone, the browser zooms the whole page.
    const pinch = event.ctrlKey || event.metaKey;
    const sideways = !pinch && Math.abs(dx) > Math.abs(dy);
    const speed = pinch && Math.abs(dy) < 50 ? 0.01 : 0.002;
    const used = picking ? true : sideways ? zoom.slide(dx) : dy !== 0 && zoom.zoomAt(position(event)[0], Math.max(0.5, Math.min(2, Math.exp(dy * speed))), true);
    // With nothing to zoom out of, a plain wheel scrolls the page.
    if (used || pinch || zoom.zoomed) event.preventDefault();
  };
  let wheeling = false;
  const listenWheel = (on: boolean) => {
    if (on === wheeling) return;
    wheeling = on;
    if (on) plot.addEventListener('wheel', onWheel, { passive: false });
    else plot.removeEventListener('wheel', onWheel);
  };

  /** Fingers on a chart that zooms. Two of them pinch. */
  const fingers = new Map<number, number>();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { gap: Math.max(20, Math.abs(a - b)), middle: (a + b) / 2 };
  };

  let picking: { from: number; to: number } | null = null;
  let picked = false;
  const along = (event: PointerEvent) => {
    const axis = chart.scene!.xAxis!;
    return Math.max(axis.left, Math.min(axis.right, position(event)[0]));
  };
  const endPick = () => {
    picking = null;
    brush.hidden = true;
  };

  reset.addEventListener('pointerdown', (event) => event.stopPropagation());
  reset.addEventListener('click', (event) => {
    event.stopPropagation();
    zoom.setRange(null);
    plot.focus();
  });
  plot.addEventListener('dblclick', () => zoom.zoomed && zoom.setRange(null));
  const lift = (event: PointerEvent) => fingers.delete(event.pointerId);
  plot.addEventListener('pointerup', lift);
  plot.addEventListener('pointercancel', lift);

  plot.addEventListener('pointerdown', (event) => {
    picked = false;
    if (zoom.enabled && event.pointerType === 'touch') {
      fingers.set(event.pointerId, position(event)[0]);
      if (fingers.size === 2) {
        endPick();
        picked = true;
        cursor.point(-1, false);
        plot.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (zoom.enabled && event.button === 0) {
      const from = along(event);
      picking = { from, to: from };
      plot.setPointerCapture(event.pointerId);
      return;
    }
    if (!view) return;
    drag = { x: event.clientX, y: event.clientY, ...view };
    plot.setPointerCapture(event.pointerId);
  });
  plot.addEventListener('pointerup', () => {
    drag = null;
    const axis = chart.scene?.xAxis;
    if (picking && axis && Math.abs(picking.to - picking.from) >= 8) {
      const ends = [axis.invert(Math.min(picking.from, picking.to)), axis.invert(Math.max(picking.from, picking.to))] as [number, number];
      endPick();
      picked = true;
      zoom.setRange(ends);
    } else endPick();
  });
  plot.addEventListener('pointercancel', () => {
    drag = null;
    endPick();
  });
  plot.addEventListener('pointermove', (event) => {
    if (fingers.size >= 2) {
      if (fingers.size > 2 || !fingers.has(event.pointerId)) return;
      const before = spread();
      fingers.set(event.pointerId, position(event)[0]);
      const now = spread();
      zoom.zoomAt(now.middle, before.gap / now.gap, true);
      zoom.slide(before.middle - now.middle);
      return;
    }
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, position(event)[0]);
    if (drag) {
      // Letting go after a turn is not a click on a mark.
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) picked = true;
      turn(drag.yaw + (event.clientX - drag.x) / 120, drag.pitch + (event.clientY - drag.y) / 160);
      return;
    }
    if (picking) {
      picking.to = along(event);
      if (Math.abs(picking.to - picking.from) >= 8) {
        brush.hidden = false;
        brush.style.left = `${Math.min(picking.from, picking.to)}px`;
        brush.style.width = `${Math.abs(picking.to - picking.from)}px`;
        cursor.point(-1, false);
        return;
      }
      brush.hidden = true;
    }
    cursor.point(locate(chart.scene, ...position(event)), false);
  });
  plot.addEventListener('pointerleave', cursor.away);
  plot.addEventListener('click', (event) => {
    // The end of a drag, which picked a range or turned the view, is not a click on a mark.
    if (picked) {
      picked = false;
      return;
    }
    const index = locate(chart.scene, ...position(event));
    cursor.point(index, false);
    if (index >= 0) select(index);
  });
  plot.addEventListener('blur', cursor.away);
  plot.addEventListener('keydown', (event) => {
    if (event.target !== plot) return;
    if (zoom.enabled && !event.ctrlKey && !event.metaKey && !event.altKey && '+=-0'.includes(event.key)) {
      event.preventDefault();
      if (event.key === '0') {
        if (zoom.zoomed) zoom.setRange(null);
      } else zoom.zoomBy(event.key === '-' ? 2 : 0.5);
      return;
    }
    if (view && event.shiftKey && event.key.startsWith('Arrow')) {
      event.preventDefault();
      const dx = event.key === 'ArrowLeft' ? -0.15 : event.key === 'ArrowRight' ? 0.15 : 0;
      const dy = event.key === 'ArrowUp' ? -0.1 : event.key === 'ArrowDown' ? 0.1 : 0;
      turn(view.yaw + dx, view.pitch + dy);
      return;
    }
    const { scene, active } = chart;
    if (!scene?.hits.length) return;
    const n = scene.hits.length;
    const stepX = scene.stepX ?? 1;
    const stepY = scene.stepY ?? 1;
    let next: number;
    if (event.key === 'ArrowRight') next = active < 0 ? 0 : active + stepX;
    else if (event.key === 'ArrowLeft') next = active < 0 ? n - 1 : active - stepX;
    else if (event.key === 'ArrowDown') next = active < 0 ? 0 : active + stepY;
    else if (event.key === 'ArrowUp') next = active < 0 ? n - 1 : active - stepY;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = n - 1;
    else if (event.key === 'Escape') {
      cursor.point(-1, false);
      return;
    } else if ((event.key === 'Enter' || event.key === ' ') && active >= 0) {
      event.preventDefault();
      select(active);
      return;
    } else return;
    event.preventDefault();
    cursor.point(next < 0 || next >= n ? active : next, true);
  });

  function turn(yaw: number, pitch: number) {
    if (!view) return;
    view.yaw = yaw;
    view.pitch = Math.max(-0.1, Math.min(1.4, pitch));
    chart.render(false);
  }

  return { listenWheel };
}

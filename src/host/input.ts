/** Pointer, wheel, touch and keyboard on the plot, turned into pointing, zooming and turning. */
import type { View3d } from '../core/types';
import type { createCursor } from './cursor';
import type { Parts } from './dom';
import { createLocator } from './locate';
import type { Speech } from './speech';
import type { ChartState } from './state';
import type { Zoom } from './zoom';

/** `view` is given for a chart that turns. The returned function sets whether the wheel is listened to. */
export function listen<P>(chart: ChartState<P>, { plot, brush, reset }: Parts, cursor: ReturnType<typeof createCursor>, zoom: Zoom, speech: Speech, view: View3d | null) {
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
        cursor.point(-1);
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
        cursor.point(-1);
        return;
      }
      brush.hidden = true;
    }
    cursor.point(locate(chart.scene, ...position(event)));
  });
  plot.addEventListener('pointerleave', cursor.away);
  plot.addEventListener('click', (event) => {
    // The end of a drag, which picked a range or turned the view, is not a click on a mark.
    if (picked) {
      picked = false;
      return;
    }
    const index = locate(chart.scene, ...position(event));
    cursor.point(index);
    if (index >= 0) select(index);
  });
  plot.addEventListener('blur', () => {
    cursor.away();
    speech.left();
  });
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
    // With Ctrl, Alt or the system key it is the browser's shortcut, not the chart's.
    if (!scene?.hits.length || event.ctrlKey || event.metaKey || event.altKey) return;
    const n = scene.hits.length;
    const go = (index: number, lead?: string, row?: number) => {
      cursor.point(index);
      speech.read(index, lead, row);
    };
    const step = (by: number) => {
      const next = active + by;
      if (active < 0) go(by > 0 ? 0 : n - 1);
      else if (next < 0) go(active, 'Start');
      else if (next >= n) go(active, 'End');
      else go(next);
    };
    const panel = (by: number) => {
      const { panels = [] } = scene;
      const now = panels.findIndex((p) => active >= p.from && active < p.to);
      // One with nothing in it has nothing to read.
      for (let i = now < 0 ? (by > 0 ? 0 : panels.length - 1) : now + by; panels[i]; i += by) if (panels[i].to > panels[i].from) return go(panels[i].from);
      if (now >= 0) go(active, by > 0 ? 'Last panel' : 'First panel');
    };
    const extreme = (high: boolean) => {
      const found = speech.extreme(high);
      if (found) go(found.index, high ? 'Highest' : 'Lowest', found.row);
      else speech.say('Nothing to rank in this chart.');
    };
    const keys: Record<string, () => void> = {
      ArrowRight: () => step(scene.stepX ?? 1),
      ArrowLeft: () => step(-(scene.stepX ?? 1)),
      ArrowDown: () => step(scene.stepY ?? 1),
      ArrowUp: () => step(-(scene.stepY ?? 1)),
      Home: () => go(0),
      End: () => go(n - 1),
      h: () => extreme(true),
      l: () => extreme(false),
      s: speech.summary,
      '?': speech.help,
    };
    if (scene.panels) Object.assign(keys, { PageDown: () => panel(1), PageUp: () => panel(-1) });
    if (active >= 0) keys.Enter = keys[' '] = () => select(active);
    if (event.key === 'Escape') return cursor.point(-1);
    const act = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!act) return;
    event.preventDefault();
    act();
  });

  function turn(yaw: number, pitch: number) {
    if (!view) return;
    view.yaw = yaw;
    view.pitch = Math.max(-0.1, Math.min(1.4, pitch));
    chart.render(false);
  }

  return { listenWheel };
}

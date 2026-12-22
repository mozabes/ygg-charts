/**
 * Puts a chart on the page with plain DOM: canvas, text, legend, readout, keyboard and table.
 * React, Vue, Solid and Svelte wrappers only need to call `mountChart` and `update`.
 *
 * This file builds the scene and keeps the parts in step. Each part has its own: `painter` the canvas,
 * `around` the text and table, `readout` the tooltip, `speech` what a screen reader hears, `cursor` pointing and links, `zoom`, and `input` the events.
 */
import { buildScene, chartHeight } from '../core/build';
import type { ChartDef, CommonProps, View3d } from '../core/types';
import { createTable, renderLabels, renderLegend } from './around';
import { createCursor } from './cursor';
import { createParts } from './dom';
import { listen } from './input';
import { createPainter } from './painter';
import { createReadout } from './readout';
import type { ChartState } from './state';
import { readTheme } from './theme';
import { createSpeech } from './speech';
import { createZoom } from './zoom';

export interface ChartHandle<P> {
  update(props: P): void;
  /** Re-read the theme's CSS variables (done automatically on class, style and scheme changes). */
  refresh(): void;
  destroy(): void;
}

export function mountChart<P extends CommonProps>(container: HTMLElement, def: ChartDef<P>, initial: P): ChartHandle<P> {
  const parts = createParts(def.name);
  const { root, plot, empty, reset, summary } = parts;
  container.append(root);

  let pending = 0;
  let destroyed = false;
  const view: View3d = { yaw: -0.6, pitch: 0.5 };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');

  const chart: ChartState<P> = {
    props: initial,
    scene: null,
    theme: readTheme(root),
    width: 0,
    height: 0,
    active: -1,
    render,
    schedule() {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        render(false);
      });
    },
    flush() {
      if (!pending) return;
      cancelAnimationFrame(pending);
      pending = 0;
      render(false);
    },
  };

  const table = createTable(parts);
  const painter = createPainter(chart, parts, reducedMotion);
  const show = createReadout(chart, parts);
  const speech = createSpeech(chart, parts, Boolean(def.rotatable));
  const zoom = createZoom(chart, speech, () => cursor);
  const cursor = createCursor(chart, show, (range) => {
    if (zoom.enabled) zoom.setRange(range, true, false);
  });
  const { listenWheel } = listen(chart, parts, cursor, zoom, speech, def.rotatable ? view : null);

  function render(animate = true) {
    if (destroyed) return;
    const { props, theme } = chart;
    plot.setAttribute('aria-label', props.label);
    // A finger moving up or down scrolls the page, also past a chart that turns or zooms.
    plot.style.touchAction = 'pan-y';
    const width = (chart.width = plot.clientWidth);
    if (!width) return;
    const height = (chart.height = chartHeight(def, props, width));
    plot.style.height = `${height}px`;

    const { range } = zoom;
    const scene = (chart.scene = buildScene(def, props, { width, height, metrics: theme.metrics, view, range }));
    if (!range) zoom.measured(scene);
    reset.hidden = !range;
    plot.toggleAttribute('data-zoom', zoom.enabled);
    listenWheel(zoom.enabled);

    empty.hidden = !scene.empty;
    empty.textContent = props.emptyText ?? 'No data';
    summary.textContent = scene.summary;
    speech.refresh(scene);
    renderLabels(parts, scene);
    renderLegend(parts, scene, theme, props.legend);
    table.render(scene, props.label, props.table);
    painter.show(theme.resolve(scene.marks), animate && (props.animate ?? true));

    cursor.relink();
    if (!cursor.refollow()) show(chart.active < scene.hits.length ? chart.active : -1);
    painter.draw();
  }

  const refresh = (theme = readTheme(root)) => {
    chart.theme = theme;
    table.reset();
    painter.forget();
    render(false);
  };

  const resize = new ResizeObserver(() => {
    if (plot.clientWidth !== chart.width) chart.schedule();
  });
  resize.observe(plot);

  // Class and style changes above the chart are frequent (scroll locks, hover states, head tags
  // added by routers or dev servers) and almost never touch the theme. Re-read it once per frame
  // and rebuild only when a colour or size the chart uses actually changed.
  let themeCheck = 0;
  const themeChange = new MutationObserver((records) => {
    if (themeCheck || !records.some((r) => !root.contains(r.target))) return;
    themeCheck = requestAnimationFrame(() => {
      themeCheck = 0;
      if (destroyed) return;
      const next = readTheme(root);
      if (next.signature !== chart.theme.signature) refresh(next);
    });
  });
  for (let node: HTMLElement | null = container; node; node = node.parentElement) {
    themeChange.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  }
  themeChange.observe(document.head, { childList: true });
  const onScheme = () => refresh();
  scheme.addEventListener('change', onScheme);

  render();

  return {
    update(next) {
      // A re-render with the very same values has nothing to rebuild. As in React, change data
      // by passing a new array rather than editing the old one.
      const { props } = chart;
      const keys = Object.keys(next) as (keyof P)[];
      const same = keys.length === Object.keys(props).length && keys.every((k) => Object.is(next[k], props[k]));
      chart.props = next;
      if (!same) render();
    },
    refresh: () => refresh(),
    destroy() {
      destroyed = true;
      cursor.destroy();
      cancelAnimationFrame(pending);
      cancelAnimationFrame(themeCheck);
      zoom.destroy();
      listenWheel(false);
      resize.disconnect();
      themeChange.disconnect();
      scheme.removeEventListener('change', onScheme);
      painter.destroy();
      root.remove();
    },
  };
}

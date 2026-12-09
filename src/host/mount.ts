/**
 * Puts a chart on the page with plain DOM: canvas, text, legend, readout, keyboard and table.
 * React, Vue, Solid and Svelte wrappers only need to call `mountChart` and `update`.
 */
import { createCanvasSurface } from '../canvas/surface';
import type { ChartDef, CommonProps, Hit, Scene, View3d } from '../core/types';
import { createGpuSurface, gpuDevice } from '../gpu/surface';
import { pointInPolygon } from '../marks/geometry';
import type { ResolvedMark, Surface } from '../marks/types';
import { readTheme, type Theme } from './theme';
import { tween } from './tween';

export interface ChartHandle<P> {
  update(props: P): void;
  /** Re-read the theme's CSS variables (done automatically on class, style and scheme changes). */
  refresh(): void;
  destroy(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

let uid = 0;
const DURATION = 420;

export function mountChart<P extends CommonProps>(container: HTMLElement, def: ChartDef<P>, initial: P): ChartHandle<P> {
  let props = initial;
  const id = `yggc-${++uid}`;

  const root = el('div', 'yggc');
  root.dataset.chart = def.name;
  const legend = el('ul', 'yggc-legend');
  const plot = el('div', 'yggc-plot');
  plot.tabIndex = 0;
  plot.setAttribute('role', 'group');
  plot.setAttribute('aria-roledescription', 'chart');
  plot.setAttribute('aria-describedby', `${id}-summary`);
  const stage = el('div', 'yggc-stage');
  stage.setAttribute('aria-hidden', 'true');
  const text = el('div', 'yggc-labels');
  text.setAttribute('aria-hidden', 'true');
  const guideX = el('div', 'yggc-guide yggc-guide-x');
  const guideY = el('div', 'yggc-guide yggc-guide-y');
  const ring = el('div', 'yggc-focus');
  const tip = el('div', 'yggc-tip');
  tip.setAttribute('aria-hidden', 'true');
  const empty = el('div', 'yggc-empty');
  const live = el('div', 'yggc-sr');
  live.setAttribute('aria-live', 'polite');
  const summary = el('p', 'yggc-sr');
  summary.id = `${id}-summary`;
  const tableHost = el('div', 'yggc-table');
  plot.append(stage, text, guideX, guideY, ring, tip, empty);
  root.append(legend, plot, summary, live, tableHost);
  container.append(root);

  let theme: Theme = readTheme(root);
  let surface: Surface | null = null;
  let surfaceKey = '';
  let surfaceRequest = 0;
  let scene: Scene | null = null;
  let marks: ResolvedMark[] = [];
  let shown: ResolvedMark[] = [];
  let active = -1;
  let width = 0;
  let height = 0;
  let frame = 0;
  let pending = 0;
  let tweenStart = 0;
  let tweenFrom: ResolvedMark[] | null = null;
  let tableSignature = '';
  let visible = true;
  let destroyed = false;
  const view: View3d = { yaw: -0.6, pitch: 0.5 };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');
  const epoch = performance.now();

  /* ---- drawing ---- */

  const paint = (now: number) => {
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
      adopt(createCanvasSurface(canvas, () => theme.surface), canvas);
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
          ink: () => theme.ink,
          surface: () => theme.surface,
          onError: (message) => (props.onShaderError ?? ((m) => console.warn(`ygg-charts shader: ${m}`)))(message),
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

  /* ---- DOM around the canvas ---- */

  const renderLabels = (next: Scene) => {
    text.replaceChildren(
      ...next.labels.map((label) => {
        const node = el('span', `yggc-label yggc-label-${label.kind ?? 'tick'}`, label.text);
        const x = label.anchor === 'end' ? '-100%' : label.anchor === 'middle' ? '-50%' : '0';
        const y = label.baseline === 'bottom' ? '-100%' : label.baseline === 'top' ? '0' : '-50%';
        node.style.left = `${label.x}px`;
        node.style.top = `${label.y}px`;
        node.style.transform = label.rotate ? `translate(${x}, ${y}) rotate(${label.rotate}deg)` : `translate(${x}, ${y})`;
        if (label.inverted) node.dataset.inverted = '';
        if (label.maxWidth !== undefined) node.style.maxWidth = `${label.maxWidth}px`;
        return node;
      }),
    );
  };

  const renderLegend = (next: Scene) => {
    const items = (props.legend ?? true) ? (next.legend ?? []) : [];
    legend.hidden = !items.length;
    legend.replaceChildren(
      ...items.map((item) => {
        const li = el('li');
        const key = el('span', 'yggc-key');
        key.dataset.symbol = item.symbol ?? 'square';
        key.dataset.pattern = item.pattern === 'auto' ? theme.patternFor(Number(item.color.slice(7)) || 0) : (item.pattern ?? 'none');
        key.style.setProperty('--key', theme.css(item.color));
        li.append(key, item.label);
        return li;
      }),
    );
  };

  const renderTable = (next: Scene) => {
    const mode = props.table ?? 'hidden';
    const signature = JSON.stringify([mode, props.label, next.table.columns, next.table.rows.length, next.table.rows.slice(0, 500)]);
    if (signature === tableSignature) return;
    tableSignature = signature;
    const table = el('table');
    table.append(el('caption', undefined, props.label));
    const head = table.createTHead().insertRow();
    for (const column of next.table.columns) {
      const th = el('th', undefined, column);
      th.scope = 'col';
      head.append(th);
    }
    const body = table.createTBody();
    // A very large table would stall the page; say so instead of silently cutting it.
    const limit = 500;
    for (const row of next.table.rows.slice(0, limit)) {
      const tr = body.insertRow();
      for (const value of row) tr.insertCell().textContent = String(value);
    }
    if (next.table.rows.length > limit) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = next.table.columns.length;
      cell.textContent = `${next.table.rows.length - limit} more rows not listed.`;
    }
    tableHost.className = mode === 'hidden' ? 'yggc-table yggc-sr' : 'yggc-table';
    if (mode === 'details') {
      const details = el('details');
      details.append(el('summary', undefined, 'Data table'), table);
      tableHost.replaceChildren(details);
    } else tableHost.replaceChildren(table);
  };

  /* ---- readout ---- */

  const show = (index: number, announce: boolean) => {
    active = scene && index >= 0 && index < scene.hits.length ? index : -1;
    const hit: Hit | undefined = active >= 0 ? scene!.hits[active] : undefined;
    for (const node of [guideX, guideY, ring, tip]) node.hidden = !hit;
    if (!hit || !scene) return;
    guideX.hidden = !scene.crosshair;
    guideX.style.left = `${hit.x}px`;
    guideY.hidden = scene.crosshair !== 'xy';
    guideY.style.top = `${hit.y}px`;

    const box = hit.box && !scene.crosshair;
    const size = (hit.radius ?? 5) * 2 + 4;
    ring.dataset.shape = box ? 'box' : 'circle';
    ring.style.left = `${box ? hit.box![0] : hit.x - size / 2}px`;
    ring.style.top = `${box ? hit.box![1] : hit.y - size / 2}px`;
    ring.style.width = `${box ? hit.box![2] : size}px`;
    ring.style.height = `${box ? hit.box![3] : size}px`;

    const rows = hit.rows.map((row) => {
      const line = el('div', 'yggc-tip-row');
      if (row.color) {
        const key = el('span', 'yggc-key');
        key.style.setProperty('--key', theme.css(row.color));
        line.append(key);
      }
      line.append(el('span', 'yggc-tip-label', row.label), el('strong', undefined, row.value));
      return line;
    });
    tip.replaceChildren(el('div', 'yggc-tip-title', hit.title), ...rows);
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = hit.x + 12 + w > width ? hit.x - 12 - w : hit.x + 12;
    tip.style.left = `${Math.max(0, Math.min(width - w, left))}px`;
    tip.style.top = `${Math.max(0, Math.min(height - h, hit.y - h / 2))}px`;
    if (announce) live.textContent = [hit.title, ...hit.rows.map((r) => `${r.label} ${r.value}`)].join(', ');
  };

  const locate = (x: number, y: number): number => {
    if (!scene) return -1;
    const { hits, crosshair } = scene;
    if (crosshair !== 'x') {
      // Later marks are drawn on top, so they win.
      for (let i = hits.length - 1; i >= 0; i--) {
        const hit = hits[i];
        if (hit.polygon) {
          if (pointInPolygon(x, y, hit.polygon)) return i;
        } else if (hit.box) {
          const [bx, by, bw, bh] = hit.box;
          if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) return i;
        }
      }
    }
    let best = -1;
    let distance = crosshair === 'x' ? Infinity : 28;
    hits.forEach((hit, i) => {
      if (crosshair !== 'x' && (hit.polygon || hit.box)) return;
      const d = crosshair === 'x' ? Math.abs(hit.x - x) : Math.hypot(hit.x - x, hit.y - y);
      if (d < distance) {
        distance = d;
        best = i;
      }
    });
    return best;
  };

  /* ---- events ---- */

  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const position = (event: PointerEvent | MouseEvent) => {
    const rect = plot.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top] as const;
  };

  plot.addEventListener('pointerdown', (event) => {
    if (!def.rotatable) return;
    drag = { x: event.clientX, y: event.clientY, ...view };
    plot.setPointerCapture(event.pointerId);
  });
  plot.addEventListener('pointerup', () => (drag = null));
  plot.addEventListener('pointercancel', () => (drag = null));
  plot.addEventListener('pointermove', (event) => {
    if (drag) {
      turn(drag.yaw + (event.clientX - drag.x) / 120, drag.pitch + (event.clientY - drag.y) / 160);
      return;
    }
    show(locate(...position(event)), false);
  });
  plot.addEventListener('pointerleave', () => show(-1, false));
  plot.addEventListener('click', (event) => {
    const index = locate(...position(event));
    show(index, false);
    if (index >= 0) props.onSelect?.(scene!.hits[index].datum, scene!.hits[index]);
  });
  plot.addEventListener('blur', () => show(-1, false));
  plot.addEventListener('keydown', (event) => {
    if (def.rotatable && event.shiftKey && event.key.startsWith('Arrow')) {
      event.preventDefault();
      const dx = event.key === 'ArrowLeft' ? -0.15 : event.key === 'ArrowRight' ? 0.15 : 0;
      const dy = event.key === 'ArrowUp' ? -0.1 : event.key === 'ArrowDown' ? 0.1 : 0;
      turn(view.yaw + dx, view.pitch + dy);
      return;
    }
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
      show(-1, false);
      return;
    } else if ((event.key === 'Enter' || event.key === ' ') && active >= 0) {
      event.preventDefault();
      props.onSelect?.(scene.hits[active].datum, scene.hits[active]);
      return;
    } else return;
    event.preventDefault();
    show(next < 0 || next >= n ? active : next, true);
  });

  function turn(yaw: number, pitch: number) {
    view.yaw = yaw;
    view.pitch = Math.max(-0.1, Math.min(1.4, pitch));
    render(false);
  }

  /* ---- layout ---- */

  function render(animate = true) {
    if (destroyed) return;
    plot.setAttribute('aria-label', props.label);
    plot.style.touchAction = def.rotatable ? 'none' : 'pan-y';
    width = plot.clientWidth;
    if (!width) return;
    const fallback = typeof def.defaultHeight === 'function' ? def.defaultHeight(width, props) : def.defaultHeight;
    height = props.height ?? fallback;
    plot.style.height = `${height}px`;
    const next = def.build(props, { width, height, metrics: theme.metrics, view });
    scene = next;
    empty.hidden = !next.empty;
    empty.textContent = props.emptyText ?? 'No data';
    summary.textContent = next.summary;
    renderLabels(next);
    renderLegend(next);
    renderTable(next);
    const resolved = theme.resolve(next.marks);
    // Comparing a very large frame would cost more than drawing it again.
    const changed = resolved.length > 8000 || resolved.length !== marks.length || JSON.stringify(resolved) !== JSON.stringify(marks);
    if (changed) {
      const motion = animate && (props.animate ?? true) && !reducedMotion.matches && resolved.length < 4000;
      tweenFrom = motion ? (marks.length ? shown : []) : null;
      tweenStart = performance.now();
      marks = resolved;
    }
    if (active >= 0) show(active < next.hits.length ? active : -1, false);
    else show(-1, false);
    ensureSurface();
    if (surface) {
      // Draw at once when nothing is animating, so the picture never lags the text.
      if (tweenFrom) requestPaint();
      else paint(performance.now());
    }
  }

  const schedule = () => {
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      render(false);
    });
  };

  const refresh = () => {
    theme = readTheme(root);
    tableSignature = '';
    marks = [];
    render(false);
  };

  const resize = new ResizeObserver(() => {
    if (plot.clientWidth !== width) schedule();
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
      if (next.signature !== theme.signature) {
        theme = next;
        tableSignature = '';
        marks = [];
        render(false);
      }
    });
  });
  for (let node: HTMLElement | null = container; node; node = node.parentElement) {
    themeChange.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  }
  themeChange.observe(document.head, { childList: true });
  scheme.addEventListener('change', refresh);

  const onScreen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestPaint();
  });
  onScreen.observe(plot);

  render();

  return {
    update(next) {
      // A re-render with the very same values has nothing to rebuild. As in React, change data
      // by passing a new array rather than editing the old one.
      const keys = Object.keys(next) as (keyof P)[];
      const same = keys.length === Object.keys(props).length && keys.every((k) => Object.is(next[k], props[k]));
      props = next;
      if (!same) render();
    },
    refresh,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(pending);
      cancelAnimationFrame(themeCheck);
      resize.disconnect();
      themeChange.disconnect();
      onScreen.disconnect();
      scheme.removeEventListener('change', refresh);
      surface?.destroy();
      root.remove();
    },
  };
}

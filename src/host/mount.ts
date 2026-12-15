/**
 * Puts a chart on the page with plain DOM: canvas, text, legend, readout, keyboard and table.
 * React, Vue, Solid and Svelte wrappers only need to call `mountChart` and `update`.
 */
import { createCanvasSurface } from '../canvas/surface';
import { buildScene, chartHeight } from '../core/build';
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
  const brush = el('div', 'yggc-brush');
  brush.hidden = true;
  const reset = el('button', 'yggc-reset', 'Reset zoom');
  reset.type = 'button';
  reset.hidden = true;
  const empty = el('div', 'yggc-empty');
  const live = el('div', 'yggc-sr');
  live.setAttribute('aria-live', 'polite');
  const summary = el('p', 'yggc-sr');
  summary.id = `${id}-summary`;
  const tableHost = el('div', 'yggc-table');
  plot.append(stage, text, guideX, guideY, brush, ring, tip, empty, reset);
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
  /** The stretch of x picked by zooming, in positions. */
  let range: [number, number] | null = null;
  const zoomable = () => Boolean((props as P & { zoom?: boolean }).zoom) && Boolean(scene?.xAxis);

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
    // Lazy tables (very many points) format only the rows the page shows.
    const limit = 500;
    const count = next.table.count ?? next.table.rows.length;
    const shown = next.table.row ? Array.from({ length: Math.min(limit, count) }, (_, i) => next.table.row!(i)) : next.table.rows.slice(0, limit);
    const signature = JSON.stringify([mode, props.label, next.table.columns, count, shown]);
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
    for (const row of shown) {
      const tr = body.insertRow();
      for (const value of row) tr.insertCell().textContent = String(value);
    }
    if (count > limit) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = next.table.columns.length;
      cell.textContent = `${count - limit} more rows not listed.`;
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
    const panel = scene.panels?.find((p) => active >= p.from && active < p.to);
    const title = panel ? `${panel.title}, ${hit.title}` : hit.title;
    guideX.hidden = !scene.crosshair;
    guideX.style.left = `${hit.x}px`;
    // In small multiples the guide stays in its own panel.
    guideX.style.top = panel ? `${panel.box[1]}px` : '';
    guideX.style.bottom = panel ? `${height - panel.box[1] - panel.box[3]}px` : '';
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
    tip.replaceChildren(el('div', 'yggc-tip-title', title), ...rows);
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = hit.x + 12 + w > width ? hit.x - 12 - w : hit.x + 12;
    tip.style.left = `${Math.max(0, Math.min(width - w, left))}px`;
    tip.style.top = `${Math.max(0, Math.min(height - h, hit.y - h / 2))}px`;
    if (announce) live.textContent = [title, ...hit.rows.map((r) => `${r.label} ${r.value}`)].join(', ');
  };

  // Indexes over the scene's hits, built on the first pointer move after a render: a scan of every hit
  // per move is fine for a bar chart and too slow for 100k points.
  let hitIndex: { scene: Scene; sortedX: boolean; cells: Map<number, number[]>; areas: number[] } | null = null;
  const CELL = 28;
  const cellKey = (cx: number, cy: number) => cx * 65536 + cy;
  const indexFor = (current: Scene) => {
    if (hitIndex?.scene === current) return hitIndex;
    const { hits } = current;
    let sortedX = true;
    for (let i = 1; i < hits.length && sortedX; i++) if (hits[i].x < hits[i - 1].x) sortedX = false;
    const cells = new Map<number, number[]>();
    const areas: number[] = [];
    hits.forEach((hit, i) => {
      if (hit.polygon || hit.box) {
        areas.push(i);
        return;
      }
      const key = cellKey(Math.floor(hit.x / CELL), Math.floor(hit.y / CELL));
      const list = cells.get(key);
      if (list) list.push(i);
      else cells.set(key, [i]);
    });
    if (areas.length && hits[areas[0]].depth !== undefined) areas.sort((a, b) => hits[a].depth! - hits[b].depth!);
    hitIndex = { scene: current, sortedX, cells, areas };
    return hitIndex;
  };

  const locate = (x: number, y: number): number => {
    if (!scene) return -1;
    const { hits, crosshair } = scene;
    const index = indexFor(scene);
    if (crosshair === 'x' && scene.panels) {
      const panel = scene.panels.find(({ box: [px, py, pw, ph] }) => x >= px && x <= px + pw && y >= py && y <= py + ph);
      let best = -1;
      if (panel) for (let i = panel.from; i < panel.to; i++) if (best < 0 || Math.abs(hits[i].x - x) < Math.abs(hits[best].x - x)) best = i;
      return best;
    }
    if (crosshair === 'x') {
      if (!hits.length) return -1;
      if (!index.sortedX) {
        let best = 0;
        for (let i = 1; i < hits.length; i++) if (Math.abs(hits[i].x - x) < Math.abs(hits[best].x - x)) best = i;
        return best;
      }
      // Nearest x by binary search; ties go to the earlier hit, as the scan did.
      let lo = 0;
      let hi = hits.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (hits[mid].x < x) lo = mid + 1;
        else hi = mid;
      }
      return lo > 0 && Math.abs(hits[lo - 1].x - x) <= Math.abs(hits[lo].x - x) ? lo - 1 : lo;
    }
    // Later marks are drawn on top, so they win.
    for (let k = index.areas.length - 1; k >= 0; k--) {
      const hit = hits[index.areas[k]];
      if (hit.polygon) {
        if (pointInPolygon(x, y, hit.polygon)) return index.areas[k];
      } else if (hit.box) {
        const [bx, by, bw, bh] = hit.box;
        if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) return index.areas[k];
      }
    }
    // The nearest point within one cell's reach: only the nine cells around the pointer can hold it.
    let best = -1;
    let distance = CELL;
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const i of index.cells.get(cellKey(cx + dx, cy + dy)) ?? []) {
          const d = Math.hypot(hits[i].x - x, hits[i].y - y);
          if (d < distance || (d === distance && i < best)) {
            distance = d;
            best = i;
          }
        }
      }
    }
    return best;
  };

  /* ---- events ---- */

  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const position = (event: PointerEvent | MouseEvent) => {
    const rect = plot.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top] as const;
  };

  /** Show a stretch of x, or all of it. */
  const setRange = (next: [number, number] | null) => {
    range = next;
    active = -1;
    render(false);
    const axis = scene?.xAxis;
    const ends = next && axis ? ([axis.raw(next[0]), axis.raw(next[1])] as [string | number, string | number]) : null;
    live.textContent = ends ? `Showing ${ends[0]} to ${ends[1]}` : 'Showing everything';
    (props as P & { onRangeChange?(range: [string | number, string | number] | null): void }).onRangeChange?.(ends);
  };
  /** All of x, while not zoomed. Kept so zooming out knows where to stop. */
  let full: [number, number] | null = null;
  const zoomBy = (factor: number) => {
    const axis = scene?.xAxis;
    if (!axis || !full) return;
    const [lo, hi] = range ?? full;
    const middle = active >= 0 ? axis.invert(scene!.hits[active].x) : (lo + hi) / 2;
    const next: [number, number] = [Math.max(full[0], middle - (middle - lo) * factor), Math.min(full[1], middle + (hi - middle) * factor)];
    if (next[0] <= full[0] && next[1] >= full[1]) {
      if (range) setRange(null);
    } else if (next[1] - next[0] > (full[1] - full[0]) * 1e-5) setRange(next);
  };
  let picking: { from: number; to: number } | null = null;
  let picked = false;
  const along = (event: PointerEvent) => {
    const axis = scene!.xAxis!;
    return Math.max(axis.left, Math.min(axis.right, position(event)[0]));
  };
  const endPick = () => {
    picking = null;
    brush.hidden = true;
  };

  reset.addEventListener('pointerdown', (event) => event.stopPropagation());
  reset.addEventListener('click', (event) => {
    event.stopPropagation();
    setRange(null);
    plot.focus();
  });
  plot.addEventListener('dblclick', () => range && setRange(null));

  plot.addEventListener('pointerdown', (event) => {
    picked = false;
    if (zoomable() && event.button === 0) {
      const from = along(event);
      picking = { from, to: from };
      plot.setPointerCapture(event.pointerId);
      return;
    }
    if (!def.rotatable) return;
    drag = { x: event.clientX, y: event.clientY, ...view };
    plot.setPointerCapture(event.pointerId);
  });
  plot.addEventListener('pointerup', () => {
    drag = null;
    const axis = scene?.xAxis;
    if (picking && axis && Math.abs(picking.to - picking.from) >= 8) {
      const ends = [axis.invert(Math.min(picking.from, picking.to)), axis.invert(Math.max(picking.from, picking.to))] as [number, number];
      endPick();
      picked = true;
      setRange(ends);
    } else endPick();
  });
  plot.addEventListener('pointercancel', () => {
    drag = null;
    endPick();
  });
  plot.addEventListener('pointermove', (event) => {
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
        show(-1, false);
        return;
      }
      brush.hidden = true;
    }
    show(locate(...position(event)), false);
  });
  plot.addEventListener('pointerleave', () => show(-1, false));
  plot.addEventListener('click', (event) => {
    // The end of a drag, which picked a range or turned the view, is not a click on a mark.
    if (picked) {
      picked = false;
      return;
    }
    const index = locate(...position(event));
    show(index, false);
    if (index >= 0) props.onSelect?.(scene!.hits[index].datum, scene!.hits[index]);
  });
  plot.addEventListener('blur', () => show(-1, false));
  plot.addEventListener('keydown', (event) => {
    if (event.target !== plot) return;
    if (zoomable() && !event.ctrlKey && !event.metaKey && !event.altKey && '+=-0'.includes(event.key)) {
      event.preventDefault();
      if (event.key === '0') {
        if (range) setRange(null);
      } else zoomBy(event.key === '-' ? 2 : 0.5);
      return;
    }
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
    // A finger moving up or down scrolls the page, also past a chart that turns or zooms.
    plot.style.touchAction = 'pan-y';
    width = plot.clientWidth;
    if (!width) return;
    height = chartHeight(def, props, width);
    plot.style.height = `${height}px`;
    const zoomed = range && (props as P & { zoom?: boolean }).zoom ? range : undefined;
    const next = buildScene(def, props, { width, height, metrics: theme.metrics, view, range: zoomed });
    scene = next;
    if (!zoomed) full = next.xAxis ? [next.xAxis.invert(next.xAxis.left), next.xAxis.invert(next.xAxis.right)] : null;
    reset.hidden = !zoomed;
    plot.toggleAttribute('data-zoom', zoomable());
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

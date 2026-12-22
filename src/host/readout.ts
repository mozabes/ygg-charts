/** The readout: guides, the ring on the mark, the tooltip, and what a screen reader hears. */
import type { Hit } from '../core/types';
import type { ChartState } from './state';
import { el, type Parts } from './dom';

/** Returns a function that shows the readout for one hit (-1 hides it). `instead` replaces what it says. */
export function createReadout<P>(chart: ChartState<P>, { guideX, guideY, ring, tip, live }: Parts) {
  return (index: number, announce: boolean, instead?: Hit) => {
    const { scene, theme, width, height } = chart;
    const active = scene && index >= 0 && index < scene.hits.length ? index : -1;
    chart.active = active;
    const hit: Hit | undefined = active >= 0 ? (instead ?? scene!.hits[active]) : undefined;
    for (const node of [guideX, guideY, ring, tip]) node.hidden = !hit;
    if (!hit || !scene) return;
    const panel = scene.panels?.find((p) => active >= p.from && active < p.to);
    const title = panel ? `${panel.title}, ${hit.title}` : hit.title;
    guideX.hidden = !scene.crosshair || scene.crosshair === 'y';
    guideX.style.left = `${hit.x}px`;
    // In small multiples the guide stays in its own panel.
    guideX.style.top = panel ? `${panel.box[1]}px` : '';
    guideX.style.bottom = panel ? `${height - panel.box[1] - panel.box[3]}px` : '';
    guideY.hidden = !scene.crosshair || scene.crosshair === 'x';
    guideY.style.left = panel ? `${panel.box[0]}px` : '';
    guideY.style.right = panel ? `${width - panel.box[0] - panel.box[2]}px` : '';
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
}

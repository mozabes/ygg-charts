/** Finds the hit under a pointer. No DOM. */
import type { Hit, Scene } from '../core/types';
import { pointInPolygon } from '../marks/geometry';

/** Returns a function giving the index of the hit at a spot in the plot, or -1. */
export function createLocator() {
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

  return (scene: Scene | null, x: number, y: number): number => {
    if (!scene) return -1;
    const { hits, crosshair } = scene;
    const index = indexFor(scene);
    // Along x, or down the page for a chart on its side.
    const off = crosshair === 'y' ? (h: Hit) => Math.abs(h.y - y) : (h: Hit) => Math.abs(h.x - x);
    if ((crosshair === 'x' || crosshair === 'y') && scene.panels) {
      const panel = scene.panels.find(({ box: [px, py, pw, ph] }) => x >= px && x <= px + pw && y >= py && y <= py + ph);
      let best = -1;
      if (panel) for (let i = panel.from; i < panel.to; i++) if (best < 0 || off(hits[i]) < off(hits[best])) best = i;
      return best;
    }
    if (crosshair === 'y') return hits.reduce((best, h, i) => (best < 0 || off(h) < off(hits[best]) ? i : best), -1);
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
}

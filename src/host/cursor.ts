/** Where the reader is pointing, here or on a chart with the same `link`. */
import type { ChartState, Range, Show } from './state';
import { join, stretch, tell, type Cursor, type Linked } from './link';

/** `onReach`: a linked chart now shows this stretch of x. */
export function createCursor<P>(chart: ChartState<P>, show: Show, onReach: (range: Range | null) => void) {
  let linkName: string | undefined;
  let leave: (() => void) | null = null;
  /** The place another chart is pointing at, while this one is following it. */
  let followed: Cursor | null = null;
  /** The last place this chart told the others. */
  let told: string | null = null;

  /** The hit at the place another chart points at: the same category, or the nearest x this chart has. */
  const matching = (cursor: Cursor): number => {
    if (!chart.scene?.xs || chart.scene.xs.kind !== cursor.kind) return -1;
    const { xs, hits } = chart.scene;
    if (cursor.kind === 'category') return hits.findIndex((h) => h.at !== undefined && xs.raw(h.at) === cursor.at);
    // A chart of whole days shows the day a time falls on.
    const wanted = cursor.kind === 'date' && !xs.times ? Math.floor(cursor.at as number) : (cursor.at as number);
    let best = -1;
    let before = false;
    let after = false;
    hits.forEach((h, i) => {
      if (h.at === undefined) return;
      if (h.at <= wanted) before = true;
      if (h.at >= wanted) after = true;
      if (best < 0 || Math.abs(h.at - wanted) < Math.abs(hits[best].at! - wanted)) best = i;
    });
    // Past either end there is nothing to show, rather than the last value again.
    return before && after ? best : -1;
  };

  const linked: Linked = {
    follow(cursor) {
      followed = cursor;
      told = null;
      const index = cursor ? matching(cursor) : -1;
      if (index < 0) return show(-1, false);
      // Grouped bars have a hit each; a follower has no pointer to choose one, so it shows them all.
      const { hits, panels } = chart.scene!;
      const first = hits[index];
      const end = panels?.find((p) => index >= p.from && index < p.to)?.to ?? hits.length;
      const rows = [...first.rows];
      for (let i = index + 1; i < end && hits[i].at === first.at && hits[i].title === first.title; i++) {
        for (const row of hits[i].rows) if (!rows.some((r) => r.label === row.label && r.value === row.value)) rows.push(row);
      }
      show(index, false, rows.length === first.rows.length ? undefined : { x: first.x, y: first.y, radius: first.radius, box: first.box, title: first.title, rows: rows.slice(0, 8) });
    },
    reach(kind, next) {
      if (chart.scene?.xs?.kind === kind) onReach(next);
    },
  };

  /** Tell the linked charts where this one's readout is. */
  const cast = () => {
    if (!linkName) return;
    const { scene, active } = chart;
    const at = active >= 0 ? scene?.hits[active].at : undefined;
    const cursor: Cursor | null = at !== undefined && scene?.xs ? { kind: scene.xs.kind, at: scene.xs.kind === 'category' ? scene.xs.raw(at) : at } : null;
    const key = cursor && `${cursor.kind} ${cursor.at}`;
    if (key === told) return;
    told = key;
    tell(linkName, linked, cursor);
  };

  /** Show a readout because the reader pointed here, not because a linked chart did. */
  const point = (index: number, announce: boolean) => {
    followed = null;
    show(index, announce);
    cast();
  };
  /** The pointer or the focus left. A readout that another chart put here is not ours to end. */
  const away = () => {
    if (!followed) point(-1, false);
  };

  const relink = () => {
    if (linkName === chart.props.link) return;
    if (told && linkName) tell(linkName, linked, null);
    leave?.();
    told = followed = null;
    linkName = chart.props.link;
    leave = linkName ? join(linkName, linked) : null;
  };

  return {
    point,
    away,
    cast,
    relink,
    /** Tell the linked charts which stretch of x this one shows. */
    stretch(range: Range | null) {
      if (linkName && chart.scene?.xs) stretch(linkName, linked, chart.scene.xs.kind, range);
    },
    /** After a redraw: follow the linked chart again. False when not following one. */
    refollow(): boolean {
      if (followed) linked.follow(followed);
      return followed !== null;
    },
    destroy() {
      if (told && linkName) tell(linkName, linked, null);
      leave?.();
    },
  };
}

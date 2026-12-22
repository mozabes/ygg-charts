/** What a screen reader hears: each reading, where it is, the highest and lowest, the summary and the keys. */
import type { Hit, Scene } from '../core/types';
import type { Parts } from './dom';
import type { ChartState } from './state';

const amounts = (hit: Hit): number[] => (hit.amount === undefined ? [] : Array.isArray(hit.amount) ? hit.amount : [hit.amount]);
/** Some charts have nothing to rank: spans of time, a tree, measures in different units. */
const ranked = (scene: Scene) => scene.hits.length > 1 && scene.hits.some((h) => amounts(h).some(Number.isFinite));

export function createSpeech<P>(chart: ChartState<P>, { plot, live, hint }: Parts, turns: boolean) {
  /** The panel last named, so moving inside one doesn't name it every time. */
  let panelSaid = '';

  const say = (text: string) => {
    // The same words twice are not a change, so they would not be spoken again.
    live.textContent = text === live.textContent ? `${text}\u00a0` : text;
  };

  /** Read out one hit. `lead` goes first; `row` picks one of its rows. */
  const read = (index: number, lead = '', row?: number) => {
    const { hits, panels } = chart.scene!;
    const hit = hits[index];
    const panel = panels?.find((p) => index >= p.from && index < p.to);
    const rows = row === undefined ? hit.rows : [hit.rows[row]];
    const [from, to] = panel ? [panel.from, panel.to] : [0, hits.length];
    const name = panel && panel.title !== panelSaid ? [panel.title] : [];
    panelSaid = panel?.title ?? '';
    say(`${lead ? `${lead}. ` : ''}${[...name, hit.title, ...rows.map((r) => `${r.label} ${r.value}`)].join(', ')}. ${index - from + 1} of ${to - from}`);
  };

  return {
    say,
    read,
    /** Where the highest or lowest number is, and which of the hit's rows it is. */
    extreme(high: boolean): { index: number; row?: number } | null {
      let best = high ? -Infinity : Infinity;
      let found: { index: number; row?: number } | null = null;
      chart.scene!.hits.forEach((hit, index) => {
        const list = amounts(hit);
        list.forEach((v, row) => {
          if (Number.isNaN(v) || (high ? v <= best : v >= best)) return;
          best = v;
          found = { index, row: Array.isArray(hit.amount) ? row : undefined };
        });
      });
      return found;
    },
    summary: () => say(chart.scene!.summary),
    help() {
      const { scene, props } = chart;
      const keys = [
        'Left and right arrows: the value before or after',
        scene!.stepY !== undefined && 'Up and down arrows: along the other side',
        'Home and End: the first and last',
        scene!.panels && 'Page Up and Page Down: another panel',
        ranked(scene!) && 'H and L: the highest and lowest',
        'S: the summary',
        props.onSelect && 'Enter: choose this one',
        props.zoom && scene!.xAxis && 'Plus, minus and zero: zoom in, out and all the way out',
        turns && 'Shift with the arrows: turn it',
        'Escape: close the reading',
      ];
      say(`${keys.filter(Boolean).join('. ')}. A data table follows the chart.`);
    },
    /** After a redraw. A screen reader keeps the arrow keys to itself unless the plot is an application. */
    refresh(scene: Scene) {
      const readable = scene.hits.length > 0;
      plot.setAttribute('role', readable ? 'application' : 'group');
      hint.textContent = readable ? 'Read it with the arrow keys. Press question mark for all the keys.' : '';
    },
    /** The reader left: name the panel again next time. */
    left() {
      panelSaid = '';
    },
  };
}

export type Speech = ReturnType<typeof createSpeech>;

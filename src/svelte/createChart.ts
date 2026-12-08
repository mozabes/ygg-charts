/** The whole Svelte layer: an action that mounts a chart in an element. */
import type { ChartDef, CommonProps } from '../core/types';
import { mountChart } from '../host/mount';

/** Matches Svelte's `Action<HTMLElement, P>` without importing Svelte. */
export type ChartAction<P> = (node: HTMLElement, props: P) => { update: (props: P) => void; destroy: () => void };

export function createChart<P extends CommonProps>(def: ChartDef<P>): ChartAction<P> {
  return (node, props) => {
    const handle = mountChart(node, def, props);
    return { update: (next) => handle.update(next), destroy: () => handle.destroy() };
  };
}

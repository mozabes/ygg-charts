/** What the parts of a mounted chart share. `mount.ts` owns it; the others read it and ask for a redraw. */
import type { CommonProps, Hit, Scene } from '../core/types';
import type { Theme } from './theme';

export type Range = [number, number];

export interface ChartState<P> {
  props: P & CommonProps & { zoom?: boolean; onRangeChange?(range: [string | number, string | number] | null): void };
  scene: Scene | null;
  theme: Theme;
  width: number;
  height: number;
  /** The hit whose readout is showing, or -1. */
  active: number;
  /** Build and draw now. */
  render(animate?: boolean): void;
  /** Build and draw on the next frame. */
  schedule(): void;
  /** Do a scheduled render now instead. */
  flush(): void;
}

export type Show = (index: number, announce: boolean, instead?: Hit) => void;

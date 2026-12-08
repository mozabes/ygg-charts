/**
 * The drawing primitives every chart is built from. Both renderers draw exactly these, so a chart
 * written against them works on WebGPU and on Canvas 2D.
 *
 * Coordinates are CSS pixels from the plot's top left. Point lists are flat: [x0, y0, x1, y1, ...].
 */

/**
 * A colour by role (`series-0`, `ink`, `muted`, `grid`, `surface`, `accent`, `positive`,
 * `negative`), a position on a ramp (`ramp:0.5`, `div:0.5`), `none`, or any CSS colour.
 */
export type Color = string;

/** Fill texture. `auto` takes the theme's pattern for the mark's series, if the theme uses them. */
export type Pattern = 'none' | 'auto' | 'diagonal' | 'antidiagonal' | 'horizontal' | 'vertical' | 'dense';

export type PointSymbol = 'circle' | 'ring' | 'square' | 'diamond' | 'triangle' | 'cross';

export interface Paint {
  fill?: Color;
  stroke?: Color;
  strokeWidth?: number;
  opacity?: number;
  pattern?: Pattern;
  /** Series index, passed to shaders and used by `auto` patterns. */
  series?: number;
  /** Data value scaled to 0..1, passed to shaders. */
  value?: number;
  /** Stable identity, so a data change can animate this mark from where it was. */
  key?: string;
  /** Grid lines and axes: user mark shaders leave these alone. */
  chrome?: boolean;
}

export interface RectMark extends Paint {
  type: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  radius?: number;
  /** Where the rect grows from when it first appears. */
  from?: 'left' | 'bottom';
}

export interface PointMark extends Paint {
  type: 'point';
  x: number;
  y: number;
  r: number;
  symbol?: PointSymbol;
}

export interface LineMark extends Paint {
  type: 'line';
  points: number[];
  width: number;
  /** [on, off] in pixels. */
  dash?: [number, number];
}

export interface PolygonMark extends Paint {
  type: 'polygon';
  /** A simple (non self-intersecting) outline. */
  points: number[];
}

export interface BandMark extends Paint {
  type: 'band';
  /** Two edges with the same number of points; the area between them is filled. */
  top: number[];
  bottom: number[];
}

export type Mark = RectMark | PointMark | LineMark | PolygonMark | BandMark;

export type RGBA = [number, number, number, number];

/** A mark whose colours and pattern have been looked up in the theme. */
export type ResolvedMark = Mark & {
  fillRGBA?: RGBA;
  strokeRGBA?: RGBA;
  patternId: number;
};

export const PATTERN_IDS: Record<Exclude<Pattern, 'auto'>, number> = {
  none: 0,
  diagonal: 1,
  antidiagonal: 2,
  horizontal: 3,
  vertical: 4,
  dense: 5,
};

export const SYMBOL_IDS: Record<PointSymbol, number> = {
  circle: 0,
  ring: 1,
  square: 2,
  diamond: 3,
  triangle: 4,
  cross: 5,
};

export interface Surface {
  /** Draw a whole frame. `time` is seconds, for shaders. */
  draw(marks: ResolvedMark[], width: number, height: number, dpr: number, time: number): void;
  destroy(): void;
  readonly kind: 'webgpu' | 'canvas';
}

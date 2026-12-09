import type { Color, Mark, Pattern, PointSymbol } from '../marks/types';

export interface Label {
  x: number;
  y: number;
  text: string;
  /** Which side of `x` the text sits: starts at it, centred on it, or ends at it. */
  anchor?: 'start' | 'middle' | 'end';
  baseline?: 'top' | 'middle' | 'bottom';
  kind?: 'tick' | 'label' | 'value' | 'title' | 'note';
  rotate?: number;
  /** Drawn in the surface colour, for text sitting on a filled mark. */
  inverted?: boolean;
  maxWidth?: number;
}

export interface Readout {
  label: string;
  value: string;
  color?: Color;
}

/** Something a pointer or the keyboard can land on. */
export interface Hit {
  /** Where the readout points. */
  x: number;
  y: number;
  title: string;
  rows: Readout[];
  box?: [number, number, number, number];
  polygon?: number[];
  radius?: number;
  datum?: unknown;
}

export interface LegendItem {
  label: string;
  color: Color;
  pattern?: Pattern;
  symbol?: PointSymbol | 'line';
}

export interface TableData {
  columns: string[];
  rows: (string | number)[][];
  /** Row count, for a table that formats rows only when read (see `lazyTable`). */
  count?: number;
  /** One row, without building the rest. */
  row?(index: number): (string | number)[];
}

/**
 * A table whose rows are formatted on demand. Charts with very many points use it: the page shows the
 * first few hundred rows, and only `checkSpec` or a caller reading `rows` pays for all of them.
 */
export function lazyTable(columns: string[], count: number, row: (index: number) => (string | number)[]): TableData {
  let rows: (string | number)[][] | null = null;
  return {
    columns,
    count,
    row,
    get rows() {
      rows ??= Array.from({ length: count }, (_, i) => row(i));
      return rows;
    },
  };
}

export interface Scene {
  marks: Mark[];
  labels: Label[];
  hits: Hit[];
  legend?: LegendItem[];
  table: TableData;
  /** One sentence saying what the chart shows, used as its description. */
  summary: string;
  empty?: boolean;
  /** `x`: the readout follows the pointer's x only, with a vertical guide. `xy`: both guides. */
  crosshair?: 'x' | 'xy';
  /** How far through `hits` the up and down arrows move (grids). Left/right move by `stepX`. */
  stepX?: number;
  stepY?: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Metrics {
  /** Theme defaults a chart needs for layout. */
  lineWidth: number;
  radius: number;
  pointSize: number;
  fontSize: number;
  measure(text: string): number;
}

export interface View3d {
  yaw: number;
  pitch: number;
}

export interface BuildContext extends Size {
  metrics: Metrics;
  view: View3d;
}

/** A chart: a pure function from props and size to a scene. Framework wrappers need only this. */
export interface ChartDef<P> {
  name: string;
  build(props: P, context: BuildContext): Scene;
  /** Plot height in pixels when the caller gives none. */
  defaultHeight: number | ((width: number, props: P) => number);
  /** Drag and arrow keys turn the view. */
  rotatable?: boolean;
}

export interface CommonProps {
  /** Accessible name. Required: say what the chart shows. */
  label: string;
  /** Plot height in CSS pixels. Width always follows the container. */
  height?: number;
  /** `auto` uses WebGPU when the browser has it, else Canvas 2D. */
  renderer?: 'auto' | 'webgpu' | 'canvas';
  /** Where the data table goes: for screen readers only, behind a disclosure, or always shown. */
  table?: 'hidden' | 'details' | 'visible';
  legend?: boolean;
  animate?: boolean;
  /** Text shown when there is nothing to plot. */
  emptyText?: string;
  /** WGSL defining `fn paint(m: Mark) -> vec4f`. WebGPU only. */
  shader?: string;
  /** WGSL defining `fn effect(uv: vec2f) -> vec4f`, applied to the whole plot. WebGPU only. */
  effect?: string;
  /** Redraw every frame so shaders can use `u.time`. */
  shaderAnimated?: boolean;
  onShaderError?(message: string): void;
  /** A mark was clicked, or Enter pressed on it. */
  onSelect?(datum: unknown, hit: Hit): void;
}

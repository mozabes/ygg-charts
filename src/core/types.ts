import type { NumberFormat } from './math';
import type { Color, Mark, Pattern, PointSymbol } from '../marks/types';

export interface Label {
  x: number;
  y: number;
  text: string;
  /** Which side of `x` the text sits: starts at it, centred on it, or ends at it. */
  anchor?: 'start' | 'middle' | 'end';
  baseline?: 'top' | 'middle' | 'bottom';
  kind?: 'tick' | 'label' | 'value' | 'title' | 'note' | 'axis';
  rotate?: number;
  /** On a patch of the surface colour, for text sitting on marks. */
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
  /** Where areas overlap, the one with the larger depth is on top. Without it, the later one is. */
  depth?: number;
  /** The number this is about, for finding the highest and lowest. One per row where a hit covers several series. */
  amount?: number | number[];
  /** Position along x: a day number, a number or a category's index. Linked charts find each other's place by it. */
  at?: number;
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
  /** `x`: the readout follows the pointer's x only, with a vertical guide. `xy`: both guides. `y`: as `x`, for a chart on its side. */
  crosshair?: 'x' | 'xy' | 'y';
  /** How far through `hits` the up and down arrows move (grids). Left/right move by `stepX`. */
  stepX?: number;
  stepY?: number;
  /** What the chart left out, added together or could not place. `checkSpec` reports these. */
  warnings?: string[];
  /** The value ranges drawn, so small multiples can share them. */
  domain?: { x?: [number, number]; y?: [number, number]; right?: [number, number] };
  /** Present when a stretch of x can be picked: turns plot pixels into x positions. */
  xAxis?: XAxis;
  /** What `at` on the hits means. Present on charts that can share a cursor. */
  xs?: Positions;
  /** Small multiples: each panel's box and its run of `hits`. */
  panels?: Panel[];
}

export interface XAxis {
  left: number;
  right: number;
  invert(px: number): number;
  /** A position as the data wrote it: a date, a timestamp or a number. */
  raw(position: number): string | number;
}

export interface Positions {
  kind: 'date' | 'number' | 'category';
  /** Dates with a time of day. */
  times: boolean;
  raw(position: number): string | number;
}

export interface Panel {
  title: string;
  box: [number, number, number, number];
  from: number;
  to: number;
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
  /** The stretch of x to show, in positions (days for dates). Set by zooming. */
  range?: [number, number];
  /** What the panels of small multiples have in common. */
  share?: Share;
  /** Set when the chart is one layer of several: draw on these axes, and leave drawing them to the layers' chart. */
  frame?: Frame;
}

export interface Frame {
  plot: { left: number; top: number; right: number; bottom: number; width: number; height: number };
  x: [number, number];
  y: [number, number];
  /** The whole will be laid on its side, so a bar's width on the page is its height here. */
  turned?: boolean;
}

export interface Share {
  /** Every x value in all panels, so categories line up. */
  xs: unknown[];
  series?: string[];
  x?: [number, number];
  y?: [number, number];
  /** The second value axis. */
  right?: [number, number];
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
  /** Charts given the same name share a cursor: pointing at an x on one shows the values there on all, and those with `zoom` zoom together. For charts with x along the bottom, and CalendarHeatmap. */
  link?: string;
  animate?: boolean;
  /** How numbers are written: `"percent"`, `"compact"`, `"integer"`, a currency code such as `"USD"`, or `{ decimals, prefix, suffix, ... }`. */
  format?: NumberFormat;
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

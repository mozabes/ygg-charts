/** React components. The charts themselves live in the dependency-free root entry. */
import { lineDef, areaDef, streamDef } from '../charts/line';
import { barDef, lollipopDef, waterfallDef, histogramDef, sparklineDef } from '../charts/bar';
import { scatterDef, hexbinDef, contourDef, parallelDef } from '../charts/points';
import { boxDef, violinDef, beeswarmDef, densityDef } from '../charts/distribution';
import { dumbbellDef, slopeDef, bulletDef } from '../charts/compare';
import { calendarDef, matrixDef, timelineDef, candlestickDef } from '../charts/time';
import { donutDef, roseDef, ringsDef, gaugeDef, radarDef } from '../charts/radial';
import { treemapDef, sunburstDef, sankeyDef, chordDef, forceDef } from '../charts/hierarchy';
import { surfaceDef, cloudDef } from '../charts/space';
import { createChart } from './createChart';

export { createChart, type HostProps } from './createChart';

/** Values over an ordered x: dates, numbers or categories. Gaps stay gaps. */
export const LineChart = createChart(lineDef);
/** Filled series, overlaid or stacked. */
export const AreaChart = createChart(areaDef);
/** A stacked area centred on the middle, for shifting mixes. */
export const Streamgraph = createChart(streamDef);
/** Compare categories: single, grouped or stacked, vertical or horizontal. */
export const BarChart = createChart(barDef);
/** A lighter bar chart: a stem and a dot. */
export const LollipopChart = createChart(lollipopDef);
/** How a total is built up step by step. */
export const Waterfall = createChart(waterfallDef);
/** How often numbers fall in each range. */
export const Histogram = createChart(histogramDef);
/** A tiny trend for a table cell or stat tile. */
export const Sparkline = createChart(sparklineDef);
/** Two numbers per item; add `size` for bubbles. */
export const ScatterChart = createChart(scatterDef);
/** Dense scatter data counted into hexagons. */
export const Hexbin = createChart(hexbinDef);
/** Density of points as contour bands. */
export const ContourPlot = createChart(contourDef);
/** Many measures per item, one axis each. */
export const ParallelCoordinates = createChart(parallelDef);
/** Median, middle half and outliers per group. */
export const BoxPlot = createChart(boxDef);
/** The shape of each group\u2019s distribution. */
export const ViolinPlot = createChart(violinDef);
/** Every value as a dot, without overlap. */
export const Beeswarm = createChart(beeswarmDef);
/** Smoothed distribution curves. */
export const DensityPlot = createChart(densityDef);
/** The gap between two values per row. */
export const DumbbellChart = createChart(dumbbellDef);
/** Change between two moments. */
export const SlopeChart = createChart(slopeDef);
/** A value against a target and bands. */
export const BulletChart = createChart(bulletDef);
/** One cell per day, shaded by value. */
export const CalendarHeatmap = createChart(calendarDef);
/** A value for every pair of two categories. */
export const MatrixHeatmap = createChart(matrixDef);
/** Spans of time in lanes (Gantt). */
export const Timeline = createChart(timelineDef);
/** Open, high, low and close per period. */
export const Candlestick = createChart(candlestickDef);
/** Parts of a whole; `hole={0}` for a pie. */
export const DonutChart = createChart(donutDef);
/** Polar area chart: petals whose area is the value. */
export const RoseChart = createChart(roseDef);
/** Several progress values as concentric rings. */
export const ProgressRings = createChart(ringsDef);
/** One value on a dial. */
export const Gauge = createChart(gaugeDef);
/** Several measures as a shape. */
export const RadarChart = createChart(radarDef);
/** Nested parts as rectangles. */
export const Treemap = createChart(treemapDef);
/** Nested parts as rings. */
export const Sunburst = createChart(sunburstDef);
/** Flows between stages. */
export const Sankey = createChart(sankeyDef);
/** Flows among the same set of groups. */
export const ChordDiagram = createChart(chordDef);
/** A network of nodes and links. */
export const ForceGraph = createChart(forceDef);
/** A 3D surface from a grid of heights. */
export const SurfacePlot = createChart(surfaceDef);
/** A 3D scatter you can turn. */
export const PointCloud = createChart(cloudDef);

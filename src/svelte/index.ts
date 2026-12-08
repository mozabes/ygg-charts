/** Svelte actions: `<div use:barChart={{ label, data }}></div>`. No Svelte import is needed. */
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

export { createChart, type ChartAction } from './createChart';

/** Values over an ordered x: dates, numbers or categories. Gaps stay gaps. */
export const lineChart = createChart(lineDef);
/** Filled series, overlaid or stacked. */
export const areaChart = createChart(areaDef);
/** A stacked area centred on the middle, for shifting mixes. */
export const streamgraph = createChart(streamDef);
/** Compare categories: single, grouped or stacked, vertical or horizontal. */
export const barChart = createChart(barDef);
/** A lighter bar chart: a stem and a dot. */
export const lollipopChart = createChart(lollipopDef);
/** How a total is built up step by step. */
export const waterfall = createChart(waterfallDef);
/** How often numbers fall in each range. */
export const histogram = createChart(histogramDef);
/** A tiny trend for a table cell or stat tile. */
export const sparkline = createChart(sparklineDef);
/** Two numbers per item; add `size` for bubbles. */
export const scatterChart = createChart(scatterDef);
/** Dense scatter data counted into hexagons. */
export const hexbin = createChart(hexbinDef);
/** Density of points as contour bands. */
export const contourPlot = createChart(contourDef);
/** Many measures per item, one axis each. */
export const parallelCoordinates = createChart(parallelDef);
/** Median, middle half and outliers per group. */
export const boxPlot = createChart(boxDef);
/** The shape of each group\u2019s distribution. */
export const violinPlot = createChart(violinDef);
/** Every value as a dot, without overlap. */
export const beeswarm = createChart(beeswarmDef);
/** Smoothed distribution curves. */
export const densityPlot = createChart(densityDef);
/** The gap between two values per row. */
export const dumbbellChart = createChart(dumbbellDef);
/** Change between two moments. */
export const slopeChart = createChart(slopeDef);
/** A value against a target and bands. */
export const bulletChart = createChart(bulletDef);
/** One cell per day, shaded by value. */
export const calendarHeatmap = createChart(calendarDef);
/** A value for every pair of two categories. */
export const matrixHeatmap = createChart(matrixDef);
/** Spans of time in lanes (Gantt). */
export const timeline = createChart(timelineDef);
/** Open, high, low and close per period. */
export const candlestick = createChart(candlestickDef);
/** Parts of a whole; `hole={0}` for a pie. */
export const donutChart = createChart(donutDef);
/** Polar area chart: petals whose area is the value. */
export const roseChart = createChart(roseDef);
/** Several progress values as concentric rings. */
export const progressRings = createChart(ringsDef);
/** One value on a dial. */
export const gauge = createChart(gaugeDef);
/** Several measures as a shape. */
export const radarChart = createChart(radarDef);
/** Nested parts as rectangles. */
export const treemap = createChart(treemapDef);
/** Nested parts as rings. */
export const sunburst = createChart(sunburstDef);
/** Flows between stages. */
export const sankey = createChart(sankeyDef);
/** Flows among the same set of groups. */
export const chordDiagram = createChart(chordDef);
/** A network of nodes and links. */
export const forceGraph = createChart(forceDef);
/** A 3D surface from a grid of heights. */
export const surfacePlot = createChart(surfaceDef);
/** A 3D scatter you can turn. */
export const pointCloud = createChart(cloudDef);

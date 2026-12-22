/** Svelte actions: `<div use:barChart={{ label, data }}></div>`. No Svelte import is needed. */
import { lineDef, areaDef, streamDef } from '../charts/line';
import { barDef, lollipopDef, waterfallDef, histogramDef, sparklineDef } from '../charts/bar';
import { scatterDef, hexbinDef, contourDef, parallelDef } from '../charts/points';
import { boxDef, violinDef, beeswarmDef, densityDef, ridgelineDef, cumulativeDef } from '../charts/distribution';
import { dumbbellDef, slopeDef, bulletDef } from '../charts/compare';
import { calendarDef, matrixDef, timelineDef, candlestickDef } from '../charts/time';
import { donutDef, roseDef, ringsDef, gaugeDef, radarDef } from '../charts/radial';
import { treemapDef, sunburstDef, icicleDef, treeDef, sankeyDef, chordDef, forceDef } from '../charts/hierarchy';
import { surfaceDef, cloudDef } from '../charts/space';
import { funnelDef, marimekkoDef, waffleDef, divergingDef } from '../charts/parts';
import { bumpDef, intervalDef } from '../charts/rank';
import { mapDef } from '../charts/map';
import { layerDef } from '../charts/layers';
import { packDef } from '../charts/pack';
import { arcDef } from '../charts/arcs';
import { horizonDef } from '../charts/horizon';
import { upsetDef } from '../charts/upset';
import { splomDef } from '../charts/splom';
import { ternaryDef } from '../charts/ternary';
import { fieldDef } from '../charts/field';
import { createChart } from './createChart';

export { createChart, type ChartAction } from './createChart';

/** Values over an ordered x: dates, numbers or categories. Gaps stay gaps. */
export const lineChart = /* @__PURE__ */ createChart(lineDef);
/** Filled series, overlaid or stacked. */
export const areaChart = /* @__PURE__ */ createChart(areaDef);
/** A stacked area centred on the middle, for shifting mixes. */
export const streamgraph = /* @__PURE__ */ createChart(streamDef);
/** Compare categories: single, grouped or stacked, vertical or horizontal. */
export const barChart = /* @__PURE__ */ createChart(barDef);
/** A lighter bar chart: a stem and a dot. */
export const lollipopChart = /* @__PURE__ */ createChart(lollipopDef);
/** How a total is built up step by step. */
export const waterfall = /* @__PURE__ */ createChart(waterfallDef);
/** How often numbers fall in each range. */
export const histogram = /* @__PURE__ */ createChart(histogramDef);
/** A tiny trend for a table cell or stat tile. */
export const sparkline = /* @__PURE__ */ createChart(sparklineDef);
/** Two numbers per item; add `size` for bubbles. */
export const scatterChart = /* @__PURE__ */ createChart(scatterDef);
/** Dense scatter data counted into hexagons. */
export const hexbin = /* @__PURE__ */ createChart(hexbinDef);
/** Density of points as contour bands. */
export const contourPlot = /* @__PURE__ */ createChart(contourDef);
/** Many measures per item, one axis each. */
export const parallelCoordinates = /* @__PURE__ */ createChart(parallelDef);
/** Median, middle half and outliers per group. */
export const boxPlot = /* @__PURE__ */ createChart(boxDef);
/** The shape of each group\u2019s distribution. */
export const violinPlot = /* @__PURE__ */ createChart(violinDef);
/** Every value as a dot, without overlap. */
export const beeswarm = /* @__PURE__ */ createChart(beeswarmDef);
/** Smoothed distribution curves. */
export const densityPlot = /* @__PURE__ */ createChart(densityDef);
/** The gap between two values per row. */
export const dumbbellChart = /* @__PURE__ */ createChart(dumbbellDef);
/** Change between two moments. */
export const slopeChart = /* @__PURE__ */ createChart(slopeDef);
/** A value against a target and bands. */
export const bulletChart = /* @__PURE__ */ createChart(bulletDef);
/** One cell per day, shaded by value. */
export const calendarHeatmap = /* @__PURE__ */ createChart(calendarDef);
/** A value for every pair of two categories. */
export const matrixHeatmap = /* @__PURE__ */ createChart(matrixDef);
/** Spans of time in lanes (Gantt). */
export const timeline = /* @__PURE__ */ createChart(timelineDef);
/** Open, high, low and close per period. */
export const candlestick = /* @__PURE__ */ createChart(candlestickDef);
/** Parts of a whole; `hole={0}` for a pie. */
export const donutChart = /* @__PURE__ */ createChart(donutDef);
/** Polar area chart: petals whose area is the value. */
export const roseChart = /* @__PURE__ */ createChart(roseDef);
/** Several progress values as concentric rings. */
export const progressRings = /* @__PURE__ */ createChart(ringsDef);
/** One value on a dial. */
export const gauge = /* @__PURE__ */ createChart(gaugeDef);
/** Several measures as a shape. */
export const radarChart = /* @__PURE__ */ createChart(radarDef);
/** Nested parts as rectangles. */
export const treemap = /* @__PURE__ */ createChart(treemapDef);
/** Nested parts as rings. */
export const sunburst = /* @__PURE__ */ createChart(sunburstDef);
/** Flows between stages. */
export const sankey = /* @__PURE__ */ createChart(sankeyDef);
/** Flows among the same set of groups. */
export const chordDiagram = /* @__PURE__ */ createChart(chordDef);
/** A network of nodes and links. */
export const forceGraph = /* @__PURE__ */ createChart(forceDef);
/** A 3D surface from a grid of heights. */
export const surfacePlot = /* @__PURE__ */ createChart(surfaceDef);
/** A 3D scatter you can turn. */
export const pointCloud = /* @__PURE__ */ createChart(cloudDef);
/** How many are left at each stage. */
export const funnelChart = /* @__PURE__ */ createChart(funnelDef);
/** Shares within columns whose width is their own share. */
export const marimekkoChart = /* @__PURE__ */ createChart(marimekkoDef);
/** A hundred squares, one for each percent. */
export const waffleChart = /* @__PURE__ */ createChart(waffleDef);
/** Bars that grow both ways from the middle: surveys and population pyramids. */
export const divergingBar = /* @__PURE__ */ createChart(divergingDef);
/** How rankings change over time. */
export const bumpChart = /* @__PURE__ */ createChart(bumpDef);
/** An estimate and its range per row. */
export const intervalPlot = /* @__PURE__ */ createChart(intervalDef);
/** Many distributions, one above another. */
export const ridgelinePlot = /* @__PURE__ */ createChart(ridgelineDef);
/** The share of values at or below each point. */
export const cumulativePlot = /* @__PURE__ */ createChart(cumulativeDef);
/** Nested parts as layers of blocks, as in a flame graph. */
export const icicleChart = /* @__PURE__ */ createChart(icicleDef);
/** What sits under what. */
export const treeDiagram = /* @__PURE__ */ createChart(treeDef);
/** Regions shaded by value, from your own GeoJSON. */
export const mapChart = /* @__PURE__ */ createChart(mapDef);

export const layerChart = /* @__PURE__ */ createChart(layerDef);
/** Nested parts as circles inside circles. */
export const circlePacking = /* @__PURE__ */ createChart(packDef);
/** Links between names on a line. */
export const arcDiagram = /* @__PURE__ */ createChart(arcDef);
/** Many series, each folded into a thin strip. */
export const horizonChart = /* @__PURE__ */ createChart(horizonDef);
/** How sets overlap, past what a Venn diagram can show. */
export const upSetPlot = /* @__PURE__ */ createChart(upsetDef);
/** Every pair of several measures as a small scatter. */
export const scatterMatrix = /* @__PURE__ */ createChart(splomDef);
/** Three shares that add up to a whole. */
export const ternaryPlot = /* @__PURE__ */ createChart(ternaryDef);
/** Direction and strength at many places. */
export const vectorField = /* @__PURE__ */ createChart(fieldDef);

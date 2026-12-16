/** Every chart by name, for tools and agents that pick a chart at run time. */
import { lineDef, areaDef, streamDef } from './charts/line';
import { barDef, lollipopDef, waterfallDef, histogramDef, sparklineDef } from './charts/bar';
import { scatterDef, hexbinDef, contourDef, parallelDef } from './charts/points';
import { boxDef, violinDef, beeswarmDef, densityDef, ridgelineDef, cumulativeDef } from './charts/distribution';
import { dumbbellDef, slopeDef, bulletDef } from './charts/compare';
import { calendarDef, matrixDef, timelineDef, candlestickDef } from './charts/time';
import { donutDef, roseDef, ringsDef, gaugeDef, radarDef } from './charts/radial';
import { treemapDef, sunburstDef, icicleDef, treeDef, sankeyDef, chordDef, forceDef } from './charts/hierarchy';
import { surfaceDef, cloudDef } from './charts/space';
import { funnelDef, marimekkoDef, waffleDef, divergingDef } from './charts/parts';
import { bumpDef, intervalDef } from './charts/rank';
import { mapDef } from './charts/map';
import { layerDef } from './charts/layers';

export const charts = {
  LineChart: lineDef,
  AreaChart: areaDef,
  Streamgraph: streamDef,
  BarChart: barDef,
  LollipopChart: lollipopDef,
  Waterfall: waterfallDef,
  Histogram: histogramDef,
  Sparkline: sparklineDef,
  ScatterChart: scatterDef,
  Hexbin: hexbinDef,
  ContourPlot: contourDef,
  ParallelCoordinates: parallelDef,
  BoxPlot: boxDef,
  ViolinPlot: violinDef,
  Beeswarm: beeswarmDef,
  DensityPlot: densityDef,
  DumbbellChart: dumbbellDef,
  SlopeChart: slopeDef,
  BulletChart: bulletDef,
  CalendarHeatmap: calendarDef,
  MatrixHeatmap: matrixDef,
  Timeline: timelineDef,
  Candlestick: candlestickDef,
  DonutChart: donutDef,
  RoseChart: roseDef,
  ProgressRings: ringsDef,
  Gauge: gaugeDef,
  RadarChart: radarDef,
  Treemap: treemapDef,
  Sunburst: sunburstDef,
  Sankey: sankeyDef,
  ChordDiagram: chordDef,
  ForceGraph: forceDef,
  SurfacePlot: surfaceDef,
  PointCloud: cloudDef,
  FunnelChart: funnelDef,
  MarimekkoChart: marimekkoDef,
  WaffleChart: waffleDef,
  DivergingBar: divergingDef,
  BumpChart: bumpDef,
  IntervalPlot: intervalDef,
  RidgelinePlot: ridgelineDef,
  CumulativePlot: cumulativeDef,
  IcicleChart: icicleDef,
  TreeDiagram: treeDef,
  MapChart: mapDef,
  LayerChart: layerDef,
};

export type ChartName = keyof typeof charts;

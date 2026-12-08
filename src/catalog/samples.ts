/**
 * One sample per chart, shared by the tests, Storybook and the docs site. All data is invented and
 * generated from a fixed seed. `code` is the copyable example shown beside the live chart.
 */
import * as core from '../core';
import type { ChartDef } from '../core/types';
import { dateString, dayNumber, range } from '../core/math';

export function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const rnd = random(7);
const normal = (mean = 0, sd = 1) => mean + sd * Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
const round = (v: number, d = 0) => Number(v.toFixed(d));
const START = dayNumber('2025-03-01');
const day = (i: number) => dateString(START + i);

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const crops = ['Barley', 'Oats', 'Rye'];

const daily = range(90).map((i) => ({ date: day(i), minutes: i > 40 && i < 47 ? null : round(38 + 14 * Math.sin(i / 9) + normal(0, 5)) }));
const rain = ['Harbour', 'Uplands'].flatMap((station, s) =>
  range(48).map((i) => ({ date: day(i), station, mm: round(Math.max(1, 22 + 12 * Math.sin(i / 7 + s * 2.4) + normal(0, 3) - s * 5), 1) })),
);
const harvest = months.slice(0, 8).flatMap((month, i) => crops.map((crop, c) => ({ month, crop, tons: round(Math.max(3, 30 + 18 * Math.sin(i / 2 + c * 1.7) + normal(0, 4) - c * 6)) })));
const measurements = ['North', 'East', 'South', 'West'].flatMap((group, g) => range(70).map(() => ({ group, value: round(normal(50 + g * 7 + (g === 2 ? 6 : 0), 8 + g * 1.5), 1) })));
const cloud = ['Granite', 'Basalt', 'Chalk'].flatMap((series, s) =>
  range(130).map(() => {
    const x = normal(20 + s * 16, 7);
    return { series, x: round(x, 1), y: round(x * 0.7 + normal(10 - s * 6, 6), 1), z: round(normal(s * 10, 5), 1) };
  }),
);
const expeditions = [
  { label: 'Survey', start: '2025-03-04', end: '2025-04-18', kind: 'Field' },
  { label: 'Mapping', start: '2025-03-28', end: '2025-06-02', kind: 'Desk' },
  { label: 'Soundings', start: '2025-05-10', end: '2025-07-01', kind: 'Field' },
  { label: 'Engraving', start: '2025-06-12', end: '2025-08-20', kind: 'Desk' },
  { label: 'Printing', start: '2025-08-22', end: '2025-09-15', kind: 'Press' },
];
let price = 100;
const candles = range(48).map((i) => {
  const open = price;
  const close = round(open + normal(0.25, 2.4), 2);
  price = close;
  return { date: day(i), open, close, high: round(Math.max(open, close) + Math.abs(normal(0, 1.4)), 2), low: round(Math.min(open, close) - Math.abs(normal(0, 1.4)), 2) };
});
const year = range(365).flatMap((i) => (rnd() < 0.28 ? [] : [{ date: dateString(dayNumber('2025-01-01') + i), value: round(Math.abs(normal(0, 24)) + 5) }]));
const matrix = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].flatMap((x, i) =>
  ['Morning', 'Midday', 'Evening', 'Night'].map((y, j) => ({ x, y, value: round(Math.max(2, 40 + 30 * Math.sin(i + j * 2) + normal(0, 6))) })),
);
const tree = [
  { label: 'Forest', children: [{ label: 'Pine', value: 420 }, { label: 'Birch', value: 260 }, { label: 'Spruce', value: 180 }, { label: 'Alder', value: 60 }] },
  { label: 'Farmland', children: [{ label: 'Barley', value: 300 }, { label: 'Oats', value: 170 }, { label: 'Fallow', value: 90 }] },
  { label: 'Water', children: [{ label: 'Lakes', value: 210 }, { label: 'Fjords', value: 140 }] },
  { label: 'Town', children: [{ label: 'Homes', value: 90 }, { label: 'Docks', value: 40 }] },
];
const flows = [
  { source: 'Timber', target: 'Sawmill', value: 60 },
  { source: 'Timber', target: 'Fuel', value: 22 },
  { source: 'Grain', target: 'Mill', value: 44 },
  { source: 'Grain', target: 'Feed', value: 18 },
  { source: 'Sawmill', target: 'Shipyard', value: 38 },
  { source: 'Sawmill', target: 'Houses', value: 22 },
  { source: 'Mill', target: 'Bakery', value: 30 },
  { source: 'Mill', target: 'Export', value: 14 },
];
const travel = [
  { source: 'Bergen', target: 'Oslo', value: 34 },
  { source: 'Oslo', target: 'Bergen', value: 22 },
  { source: 'Bergen', target: 'Tromsø', value: 12 },
  { source: 'Oslo', target: 'Trondheim', value: 26 },
  { source: 'Trondheim', target: 'Tromsø', value: 15 },
  { source: 'Tromsø', target: 'Oslo', value: 9 },
  { source: 'Stavanger', target: 'Bergen', value: 20 },
  { source: 'Oslo', target: 'Stavanger', value: 14 },
];
const trail = ['Mill', 'Ford', 'Chapel', 'Quarry', 'Ferry', 'Barn', 'Well', 'Forge', 'Orchard', 'Gate', 'Beacon', 'Weir', 'Croft', 'Kiln'];
const paths = trail.slice(1).map((target, i) => ({ source: trail[Math.floor(i / 2.5)], target, value: 1 + (i % 4) })).concat([
  { source: 'Weir', target: 'Ferry', value: 2 },
  { source: 'Kiln', target: 'Forge', value: 1 },
]);
const surface = range(22).map((r) => range(22).map((c) => round(Math.sin(c / 3.2) * Math.cos(r / 4) * 30 + 40 * Math.exp(-((c - 15) ** 2 + (r - 7) ** 2) / 20), 1)));
const peers = [
  { label: 'Lisbon', start: 62, end: 78 },
  { label: 'Ghent', start: 71, end: 69 },
  { label: 'Porto', start: 48, end: 66 },
  { label: 'Turku', start: 55, end: 58 },
  { label: 'Cork', start: 80, end: 64 },
  { label: 'Split', start: 39, end: 51 },
];

export interface Sample {
  id: string;
  name: string;
  family: 'Trends' | 'Comparison' | 'Distribution' | 'Relationship' | 'Time' | 'Parts' | 'Progress' | 'Flow' | '3D';
  def: ChartDef<any>;
  note: string;
  props: Record<string, any>;
  code: string;
}

const sample = (name: string, family: Sample['family'], def: ChartDef<any>, note: string, props: Record<string, any>, code: string): Sample => ({
  id: name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase(),
  name,
  family,
  def,
  note,
  props,
  code,
});

export const samples: Sample[] = [
  sample('LineChart', 'Trends', core.lineDef, 'Values over dates, numbers or categories. Missing days stay as gaps.', { label: 'Minutes walked per day', data: daily, x: 'date', y: 'minutes', target: 45 }, `<LineChart label="Minutes walked per day" data={days} x="date" y="minutes" target={45} />`),
  sample('AreaChart', 'Trends', core.areaDef, 'Series overlaid or stacked.', { label: 'Harvest by month', data: harvest, x: 'month', y: 'tons', series: 'crop', stack: 'stacked' }, `<AreaChart label="Harvest by month" data={rows} x="month" y="tons" series="crop" stack="stacked" />`),
  sample('Streamgraph', 'Trends', core.streamDef, 'A stack centred on the middle, for shifting mixes.', { label: 'Harvest mix', data: harvest, x: 'month', y: 'tons', series: 'crop' }, `<Streamgraph label="Harvest mix" data={rows} x="month" y="tons" series="crop" />`),
  sample('Sparkline', 'Trends', core.sparklineDef, 'A tiny trend for a tile or table cell.', { label: 'Recent minutes', data: daily.slice(-40).map((d) => d.minutes), variant: 'area' }, `<Sparkline label="Recent minutes" data={[41, 38, 52, null, 47]} variant="area" />`),
  sample('BarChart', 'Comparison', core.barDef, 'Single, grouped or stacked, upright or sideways.', { label: 'Harvest by crop', data: harvest, x: 'month', y: 'tons', series: 'crop', mode: 'stacked' }, `<BarChart label="Harvest by crop" data={rows} x="month" y="tons" series="crop" mode="stacked" />`),
  sample('LollipopChart', 'Comparison', core.lollipopDef, 'A lighter bar chart.', { label: 'Ships built', data: peers.map((p) => ({ x: p.label, y: p.end })), horizontal: true }, `<LollipopChart label="Ships built" data={[{ x: 'Lisbon', y: 78 }]} horizontal />`),
  sample('DumbbellChart', 'Comparison', core.dumbbellDef, 'The gap between two values.', { label: 'Literacy, two surveys', data: peers, startLabel: '1870', endLabel: '1890' }, `<DumbbellChart label="Literacy, two surveys" data={[{ label: 'Lisbon', start: 62, end: 78 }]} />`),
  sample('SlopeChart', 'Comparison', core.slopeDef, 'Change between two moments.', { label: 'Rank movement', data: peers, startLabel: '1870', endLabel: '1890' }, `<SlopeChart label="Rank movement" data={towns} startLabel="1870" endLabel="1890" />`),
  sample('Waterfall', 'Comparison', core.waterfallDef, 'How a total is built step by step.', { label: 'Treasury over a year', data: [{ x: 'Opening', y: 120 }, { x: 'Tolls', y: 64 }, { x: 'Wages', y: -48 }, { x: 'Repairs', y: -31 }, { x: 'Sales', y: 52 }, { x: 'Closing', total: true }] }, `<Waterfall label="Treasury" data={[{ x: 'Opening', y: 120 }, { x: 'Wages', y: -48 }, { x: 'Closing', total: true }]} />`),
  sample('Histogram', 'Distribution', core.histogramDef, 'How often numbers fall in each range.', { label: 'Parcel weights', data: range(500).map(() => round(normal(42, 9), 1)), bins: 20 }, `<Histogram label="Parcel weights" data={weights} bins={20} />`),
  sample('DensityPlot', 'Distribution', core.densityDef, 'Smoothed distribution curves.', { label: 'Readings by quarter', data: measurements.filter((m) => m.group !== 'West') }, `<DensityPlot label="Readings" data={[{ group: 'North', value: 51.2 }]} />`),
  sample('BoxPlot', 'Distribution', core.boxDef, 'Median, middle half and outliers.', { label: 'Readings by quarter', data: measurements }, `<BoxPlot label="Readings by quarter" data={readings} group="group" value="value" />`),
  sample('ViolinPlot', 'Distribution', core.violinDef, 'The shape of each distribution.', { label: 'Readings by quarter', data: measurements }, `<ViolinPlot label="Readings by quarter" data={readings} />`),
  sample('Beeswarm', 'Distribution', core.beeswarmDef, 'Every value as a dot, without overlap.', { label: 'Readings by quarter', data: measurements.filter((_, i) => i % 2 === 0) }, `<Beeswarm label="Readings by quarter" data={readings} />`),
  sample('ScatterChart', 'Relationship', core.scatterDef, 'Two numbers per item, with a symbol per group.', { label: 'Stone density against hardness', data: cloud, series: 'series', trend: true }, `<ScatterChart label="Density against hardness" data={stones} series="series" trend />`),
  sample('Hexbin', 'Relationship', core.hexbinDef, 'Dense points counted into hexagons.', { label: 'Soundings', data: range(2500).map(() => { const x = normal(50, 16); return { x, y: x * 0.6 + normal(20, 11) }; }) }, `<Hexbin label="Soundings" data={points} />`),
  sample('ContourPlot', 'Relationship', core.contourDef, 'Density as contour bands.', { label: 'Where wrecks lie', data: range(300).map((i) => (i % 3 ? { x: normal(40, 10), y: normal(55, 9) } : { x: normal(68, 7), y: normal(30, 8) })), points: true }, `<ContourPlot label="Where wrecks lie" data={points} points />`),
  sample('ParallelCoordinates', 'Relationship', core.parallelDef, 'Many measures per item.', { label: 'Soil samples', data: cloud.filter((_, i) => i % 6 === 0).map((c) => ({ ...c, depth: round(c.x + c.z, 1) })), dimensions: ['x', 'y', 'z', 'depth'], series: 'series' }, `<ParallelCoordinates label="Soil samples" data={soil} dimensions={['x', 'y', 'z']} series="series" />`),
  sample('MatrixHeatmap', 'Relationship', core.matrixDef, 'A value for every pair of categories.', { label: 'Footfall by day and time', data: matrix, values: true }, `<MatrixHeatmap label="Footfall" data={[{ x: 'Mon', y: 'Morning', value: 42 }]} values />`),
  sample('RadarChart', 'Relationship', core.radarDef, 'Several measures as a shape.', { label: 'Two harbours compared', data: ['Depth', 'Shelter', 'Access', 'Capacity', 'Upkeep'].flatMap((axis, i) => [{ axis, series: 'Old quay', value: [8, 6, 7, 4, 5][i] }, { axis, series: 'New quay', value: [6, 8, 5, 9, 7][i] }]), series: 'series', max: 10 }, `<RadarChart label="Two harbours" data={scores} series="series" max={10} />`),
  sample('CalendarHeatmap', 'Time', core.calendarDef, 'One cell per day, shaded by quartile.', { label: 'Pages written per day', data: year }, `<CalendarHeatmap label="Pages written per day" data={days} weekStart={1} onSelect={openDay} />`),
  sample('Timeline', 'Time', core.timelineDef, 'Spans of time in lanes.', { label: 'Atlas production', data: expeditions, series: 'kind', marker: '2025-06-20' }, `<Timeline label="Atlas production" data={[{ label: 'Survey', start: '2025-03-04', end: '2025-04-18' }]} />`),
  sample('Candlestick', 'Time', core.candlestickDef, 'Open, high, low and close.', { label: 'Price of salt', data: candles }, `<Candlestick label="Price of salt" data={[{ date: '2025-03-01', open: 100, high: 103, low: 99, close: 102 }]} />`),
  sample('DonutChart', 'Parts', core.donutDef, 'Parts of a whole. hole={0} makes a pie.', { label: 'Cargo by kind', data: [{ label: 'Timber', value: 38 }, { label: 'Grain', value: 27 }, { label: 'Fish', value: 18 }, { label: 'Iron', value: 11 }, { label: 'Other', value: 6 }], center: '100', centerNote: 'shiploads' }, `<DonutChart label="Cargo by kind" data={[{ label: 'Timber', value: 38 }]} center="100" />`),
  sample('Treemap', 'Parts', core.treemapDef, 'Nested parts as rectangles.', { label: 'Land use', data: tree }, `<Treemap label="Land use" data={[{ label: 'Forest', children: [{ label: 'Pine', value: 420 }] }]} />`),
  sample('Sunburst', 'Parts', core.sunburstDef, 'Nested parts as rings.', { label: 'Land use', data: tree }, `<Sunburst label="Land use" data={tree} />`),
  sample('RoseChart', 'Parts', core.roseDef, 'Petals whose area is the value.', { label: 'Storms by month', data: months.map((label, i) => ({ label, value: round(30 + 26 * Math.cos((i / 12) * Math.PI * 2) + rnd() * 8) })) }, `<RoseChart label="Storms by month" data={[{ label: 'Jan', value: 61 }]} />`),
  sample('Gauge', 'Progress', core.gaugeDef, 'One value on a dial.', { label: 'Reservoir level', value: 68, target: 80, unit: 'percent full' }, `<Gauge label="Reservoir level" value={68} target={80} unit="percent full" />`),
  sample('ProgressRings', 'Progress', core.ringsDef, 'Several goals at once.', { label: 'This week', data: [{ label: 'Walking', value: 82 }, { label: 'Reading', value: 55 }, { label: 'Drawing', value: 34 }] }, `<ProgressRings label="This week" data={[{ label: 'Walking', value: 82, max: 100 }]} />`),
  sample('BulletChart', 'Progress', core.bulletDef, 'A value against a target and bands.', { label: 'Yearly goals', data: [{ label: 'Maps drawn', value: 31, target: 36, ranges: [15, 28], max: 45 }, { label: 'Plates cut', value: 18, target: 16, ranges: [8, 14], max: 24 }, { label: 'Volumes', value: 3, target: 5, ranges: [2, 4], max: 6 }] }, `<BulletChart label="Yearly goals" data={[{ label: 'Maps drawn', value: 31, target: 36, ranges: [15, 28] }]} />`),
  sample('Sankey', 'Flow', core.sankeyDef, 'Flows between stages.', { label: 'Where raw goods go', data: flows }, `<Sankey label="Where raw goods go" data={[{ source: 'Timber', target: 'Sawmill', value: 60 }]} />`),
  sample('ChordDiagram', 'Flow', core.chordDef, 'Flows among one set of groups.', { label: 'Journeys between towns', data: travel }, `<ChordDiagram label="Journeys" data={[{ source: 'Bergen', target: 'Oslo', value: 34 }]} />`),
  sample('ForceGraph', 'Flow', core.forceDef, 'A network that always lays out the same way.', { label: 'Paths between places', data: paths }, `<ForceGraph label="Paths" data={[{ source: 'Mill', target: 'Ford', value: 1 }]} />`),
  sample('SurfacePlot', '3D', core.surfaceDef, 'A grid of heights. Drag to turn it.', { label: 'Sea floor', data: surface, yLabel: 'height' }, `<SurfacePlot label="Sea floor" data={heights} />`),
  sample('PointCloud', '3D', core.cloudDef, 'A 3D scatter. Drag to turn it.', { label: 'Specimens', data: cloud, series: 'series' }, `<PointCloud label="Specimens" data={points} series="series" />`),
];

export const byId = (id: string) => samples.find((s) => s.id === id)!;

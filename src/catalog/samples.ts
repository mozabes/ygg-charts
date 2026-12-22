/**
 * One sample per chart, shared by the tests, Storybook and the docs site. All data is invented and
 * generated from a fixed seed. `code` is the copyable example shown beside the live chart.
 */
import * as core from '../index';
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
const harvest = months.slice(0, 8).flatMap((month, i) => crops.map((crop, c) => ({ month, crop, tons: round(Math.max(3, 30 + 18 * Math.sin(i / 2 + c * 1.7) + normal(0, 4) - c * 6)) })));
const measurements = ['North', 'East', 'South', 'West'].flatMap((group, g) => range(70).map(() => ({ group, value: round(normal(50 + g * 7 + (g === 2 ? 6 : 0), 8 + g * 1.5), 1) })));
const cloud = ['Granite', 'Basalt', 'Chalk'].flatMap((series, s) =>
  range(130).map(() => {
    const x = normal(20 + s * 16, 7);
    return { series, x: round(x, 1), y: round(x * 0.7 + normal(10 - s * 6, 6), 1), z: round(normal(s * 10, 5), 1) };
  }),
);
const climate = range(60).map((i) => ({ date: day(i), rain: round(Math.max(0, 9 * Math.sin(i / 4.3) + 4 * Math.sin(i * 2.9)), 1), temperature: round(6 + i / 7 + 2.5 * Math.sin(i / 5) + Math.sin(i * 1.9), 1) }));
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

const stages = [['Letters sent', 1200], ['Replies', 640], ['Visits', 310], ['Offers', 120], ['Signed', 84]].map(([label, value]) => ({ label, value }));
const answers = ['Very poor', 'Poor', 'Fair', 'Good', 'Very good'];
const survey = ['Ferries', 'Roads', 'Markets', 'Schools', 'Harbour'].flatMap((x, i) => answers.map((series, k) => ({ x, series, y: round(8 + 30 * Math.exp(-((k - 1.2 - i * 0.6) ** 2) / 2.2)) })));
const league = ['Otters', 'Herons', 'Seals', 'Gulls', 'Terns', 'Pikes'].flatMap((series, s) => range(8).map((i) => ({ x: `Week ${i + 1}`, series, y: round(20 + (i + 1) * 6 + 14 * Math.sin(i * 0.8 + s * 1.9) + s, 1) })));
const trials = [
  { label: 'More light', value: 1.42, low: 1.18, high: 1.71 },
  { label: 'Warm soil', value: 1.22, low: 0.97, high: 1.53 },
  { label: 'Seaweed feed', value: 1.31, low: 1.09, high: 1.58 },
  { label: 'Deep sowing', value: 0.84, low: 0.66, high: 1.07 },
  { label: 'Late frost', value: 0.58, low: 0.44, high: 0.77 },
];
const seasons = months.flatMap((group, m) => range(60).map(() => ({ group, value: round(normal(11 - 9 * Math.cos((m / 12) * Math.PI * 2), 2.6 + (m % 3) * 0.5), 1) })));
const waits = ['Old ferry', 'New ferry'].flatMap((group, g) => range(220).map(() => ({ group, value: round(Math.exp(normal(2.7 - g * 0.45, 0.6)), 1) })));
const order = [
  { label: 'Plants', children: [
    { label: 'Mosses' },
    { label: 'Ferns' },
    { label: 'Seed plants', children: [{ label: 'Conifers' }, { label: 'Grasses' }, { label: 'Orchids' }] },
  ] },
];
order[0].children.push({ label: 'Algae', children: [{ label: 'Green' }, { label: 'Red' }] });

/** An invented island of twelve parishes, one with a lake. Neighbours share their borders exactly. */
function island(): core.GeoShapes {
  const names = ['Ashby', 'Brack', 'Coldwater', 'Dunmere', 'Eastfold', 'Fenwick', 'Garrow', 'Hollin', 'Inverley', 'Kestrel', 'Langmoor', 'Mossend'];
  const [cols, rows] = [4, 3];
  type Point = [number, number];
  const wobble = (a: number, b: number) => Math.sin(a * 12.9 + b * 78.2) * 0.5;
  // Grid corners, pulled into an oval and shaken a little.
  const corner = (c: number, r: number): Point => {
    const u = (c / cols) * 2 - 1;
    const v = (r / rows) * 2 - 1;
    return [u * Math.sqrt(1 - (v * v) / 2) * 3.2 + wobble(c, r) * 0.42, v * Math.sqrt(1 - (u * u) / 2) * 1.7 + wobble(r + 9, c) * 0.3];
  };
  const border = (a: Point, b: Point): Point[] =>
    range(8).map((i) => {
      const t = i / 8;
      const bend = Math.sin(t * Math.PI) * (wobble(a[0] + b[0], a[1] + b[1]) * 0.26 + 0.09 * Math.sin(t * 19 + a[0] + b[0]));
      return [a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) * bend, a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) * bend];
    });
  // A border is always drawn the same way round, then turned if needed.
  const side = (a: Point, b: Point): Point[] => (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? border(a, b) : [a, ...border(b, a).slice(1).reverse()]);
  const place = ([x, y]: Point): Point => [round(x - 14, 3), round(y + 47, 3)];
  return {
    type: 'FeatureCollection',
    features: names.map((name, i) => {
      const [c, r] = [i % cols, Math.floor(i / cols)];
      const [a, b, d, e] = [corner(c, r), corner(c + 1, r), corner(c + 1, r + 1), corner(c, r + 1)];
      const ring = [...side(a, b), ...side(b, d), ...side(d, e), ...side(e, a), a].map(place);
      const [mx, my] = [(a[0] + b[0] + d[0] + e[0]) / 4, (a[1] + b[1] + d[1] + e[1]) / 4];
      const lake = range(15).map((k): Point => place([mx + 0.3 * Math.cos((-k / 14) * Math.PI * 2), my + 0.16 * Math.sin((-k / 14) * Math.PI * 2)]));
      return { type: 'Feature', id: name.toLowerCase(), properties: { name }, geometry: { type: 'Polygon', coordinates: name === 'Garrow' ? [ring, lake] : [ring] } };
    }),
  };
}
const parishes = island();

/* These draw from the same seed, so they come after everything that was here before them. */
const basins = ['North bay', 'East bay', 'South bay', 'West bay', 'Harbour', 'Sound'].flatMap((basin, b) =>
  range(120).map((i) => ({ date: day(i), basin, change: round(26 * Math.sin(i / (7 + b * 1.3) + b * 1.4) + 9 * Math.sin(i / 2.7 + b) + normal(0, 3)) })),
);
const clubs = [
  { sets: ['Walks'], value: 64 },
  { sets: ['Swims'], value: 41 },
  { sets: ['Walks', 'Cycles'], value: 38 },
  { sets: ['Cycles'], value: 29 },
  { sets: ['Walks', 'Swims'], value: 24 },
  { sets: ['Walks', 'Swims', 'Cycles'], value: 17 },
  { sets: ['Rows'], value: 12 },
  { sets: ['Swims', 'Rows'], value: 11 },
  { sets: ['Walks', 'Swims', 'Cycles', 'Rows'], value: 5 },
];
const leaves = ['Oak', 'Birch', 'Willow'].flatMap((kind, k) =>
  range(45).map(() => {
    const length = normal(6 + k * 2.2, 1);
    return { kind, length: round(length, 1), width: round(length * (0.62 - k * 0.17) + normal(0, 0.35), 1), stalk: round(1 + k * 0.5 + normal(0, 0.3), 1), veins: round(14 - k * 3 + normal(0, 1.4)) };
  }),
);
const soils = ['Valley', 'Hill', 'Shore'].flatMap((place, p) =>
  range(22).map(() => {
    const [sand, silt, clay] = [[25, 45, 30], [45, 30, 25], [78, 14, 8]][p].map((v) => Math.max(1, v + normal(0, 6)));
    return { place, sand: round(sand, 1), silt: round(silt, 1), clay: round(clay, 1) };
  }),
);
const winds = range(15).flatMap((i) =>
  range(9).map((j) => {
    const [x, y] = [i - 7, j - 4];
    const pull = 9 * Math.exp(-(x * x + y * y) / 26);
    return { east: i * 10, north: j * 10, u: round((-y / 2.4) * pull * 0.5 + 2.5, 1), v: round((x / 2.4) * pull * 0.5 + 0.6, 1) };
  }),
);

export interface Sample {
  id: string;
  name: string;
  family: 'Trends' | 'Comparison' | 'Distribution' | 'Relationship' | 'Time' | 'Parts' | 'Progress' | 'Flow' | 'Place' | '3D';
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
  sample('LineChart', 'Trends', core.lineDef, 'Values over dates, times, numbers or categories, with shaded ranges and log scales. Missing days stay as gaps.', { label: 'Minutes walked per day', data: daily, x: 'date', y: 'minutes', target: 45 }, `<LineChart label="Minutes walked per day" data={days} x="date" y="minutes" target={45} />`),
  sample('AreaChart', 'Trends', core.areaDef, 'Series overlaid, stacked or stacked to 100%.', { label: 'Harvest by month', data: harvest, x: 'month', y: 'tons', series: 'crop', stack: 'stacked' }, `<AreaChart label="Harvest by month" data={rows} x="month" y="tons" series="crop" stack="stacked" />`),
  sample('Streamgraph', 'Trends', core.streamDef, 'A stack centred on the middle, for shifting mixes.', { label: 'Harvest mix', data: harvest, x: 'month', y: 'tons', series: 'crop' }, `<Streamgraph label="Harvest mix" data={rows} x="month" y="tons" series="crop" />`),
  sample('LayerChart', 'Trends', core.layerDef, 'Bars, lines, areas, points or candles on one x axis, with a second value axis if two units need it.', { label: 'Rain and temperature in spring', data: climate, x: 'date', yLabel: 'Rain (mm)', rightLabel: 'Temperature (°C)', layers: [{ chart: 'BarChart', y: 'rain', label: 'Rain' }, { chart: 'LineChart', y: 'temperature', label: 'Temperature', axis: 'right' }] }, `<LayerChart
  label="Rain and temperature in spring"
  data={days}
  x="date"
  zoom
  yLabel="Rain (mm)"
  rightLabel="Temperature (°C)"
  layers={[
    { chart: 'BarChart', y: 'rain', label: 'Rain' },
    { chart: 'LineChart', y: 'temperature', label: 'Temperature', axis: 'right' },
  ]}
/>`),
  sample('Sparkline', 'Trends', core.sparklineDef, 'A tiny trend for a tile or table cell.', { label: 'Recent minutes', data: daily.slice(-40).map((d) => d.minutes), variant: 'area' }, `<Sparkline label="Recent minutes" data={[41, 38, 52, null, 47]} variant="area" />`),
  sample('BarChart', 'Comparison', core.barDef, 'Single, grouped, stacked or 100%, upright or sideways, with lines and error bars.', { label: 'Harvest by crop', data: harvest, x: 'month', y: 'tons', series: 'crop', mode: 'stacked' }, `<BarChart label="Harvest by crop" data={rows} x="month" y="tons" series="crop" mode="stacked" />`),
  sample('LollipopChart', 'Comparison', core.lollipopDef, 'A lighter bar chart.', { label: 'Ships built', data: peers.map((p) => ({ x: p.label, y: p.end })), horizontal: true }, `<LollipopChart label="Ships built" data={[{ x: 'Lisbon', y: 78 }]} horizontal />`),
  sample('DumbbellChart', 'Comparison', core.dumbbellDef, 'The gap between two values.', { label: 'Literacy, two surveys', data: peers, startLabel: '1870', endLabel: '1890' }, `<DumbbellChart label="Literacy, two surveys" data={[{ label: 'Lisbon', start: 62, end: 78 }]} />`),
  sample('SlopeChart', 'Comparison', core.slopeDef, 'Change between two moments.', { label: 'Rank movement', data: peers, startLabel: '1870', endLabel: '1890' }, `<SlopeChart label="Rank movement" data={towns} startLabel="1870" endLabel="1890" />`),
  sample('BumpChart', 'Comparison', core.bumpDef, 'How rankings change. The ranks are worked out for you.', { label: 'League table by week', data: league, highlight: ['Otters', 'Gulls'] }, `<BumpChart label="League table" data={[{ x: 'Week 1', series: 'Otters', y: 31 }]} highlight={['Otters']} />`),
  sample('DivergingBar', 'Comparison', core.divergingDef, 'Bars growing both ways from the middle: survey answers, population pyramids.', { label: 'What islanders think of services', data: survey, left: ['Very poor', 'Poor'], middle: 'Fair', mode: 'percent', values: true }, `<DivergingBar label="Opinions" data={answers} left={['Very poor', 'Poor']} middle="Fair" mode="percent" values />`),
  sample('Waterfall', 'Comparison', core.waterfallDef, 'How a total is built step by step.', { label: 'Treasury over a year', data: [{ x: 'Opening', y: 120 }, { x: 'Tolls', y: 64 }, { x: 'Wages', y: -48 }, { x: 'Repairs', y: -31 }, { x: 'Sales', y: 52 }, { x: 'Closing', total: true }] }, `<Waterfall label="Treasury" data={[{ x: 'Opening', y: 120 }, { x: 'Wages', y: -48 }, { x: 'Closing', total: true }]} />`),
  sample('Histogram', 'Distribution', core.histogramDef, 'How often numbers fall in each range.', { label: 'Parcel weights', data: range(500).map(() => round(normal(42, 9), 1)), bins: 20 }, `<Histogram label="Parcel weights" data={weights} bins={20} />`),
  sample('DensityPlot', 'Distribution', core.densityDef, 'Smoothed distribution curves.', { label: 'Readings by quarter', data: measurements.filter((m) => m.group !== 'West') }, `<DensityPlot label="Readings" data={[{ group: 'North', value: 51.2 }]} />`),
  sample('BoxPlot', 'Distribution', core.boxDef, 'Median, middle half and outliers.', { label: 'Readings by quarter', data: measurements }, `<BoxPlot label="Readings by quarter" data={readings} group="group" value="value" />`),
  sample('ViolinPlot', 'Distribution', core.violinDef, 'The shape of each distribution.', { label: 'Readings by quarter', data: measurements }, `<ViolinPlot label="Readings by quarter" data={readings} />`),
  sample('Beeswarm', 'Distribution', core.beeswarmDef, 'Every value as a dot, without overlap.', { label: 'Readings by quarter', data: measurements.filter((_, i) => i % 2 === 0) }, `<Beeswarm label="Readings by quarter" data={readings} />`),
  sample('RidgelinePlot', 'Distribution', core.ridgelineDef, 'Many distributions, one above another.', { label: 'Temperature by month', data: seasons, format: { suffix: '°' } }, `<RidgelinePlot label="Temperature by month" data={[{ group: 'Jan', value: 2.4 }]} format={{ suffix: '°' }} />`),
  sample('CumulativePlot', 'Distribution', core.cumulativeDef, 'The share of values at or below each point. Reads medians and worst cases exactly, with nothing smoothed.', { label: 'Minutes waited for a ferry', data: waits, xLabel: 'Minutes' }, `<CumulativePlot label="Minutes waited" data={waits} group="group" xLabel="Minutes" />`),
  sample('IntervalPlot', 'Distribution', core.intervalDef, 'An estimate and its range per row. Hollow where the range crosses the line.', { label: 'Effect on yield', data: trials, target: 1, xScale: 'log', xLabel: 'Times the usual yield' }, `<IntervalPlot label="Effect on yield" data={[{ label: 'More light', value: 1.42, low: 1.18, high: 1.71 }]} target={1} xScale="log" />`),
  sample('ScatterChart', 'Relationship', core.scatterDef, 'Two numbers per item, with a symbol per group. Correlations, bubbles and log scales.', { label: 'Stone density against hardness', data: cloud, series: 'series', trend: true, xLabel: 'Density', yLabel: 'Hardness' }, `<ScatterChart label="Density against hardness" data={stones} series="series" xLabel="Density" yLabel="Hardness" trend />`),
  sample('Hexbin', 'Relationship', core.hexbinDef, 'Dense points counted into hexagons.', { label: 'Soundings', data: range(2500).map(() => { const x = normal(50, 16); return { x, y: x * 0.6 + normal(20, 11) }; }) }, `<Hexbin label="Soundings" data={points} />`),
  sample('ContourPlot', 'Relationship', core.contourDef, 'Density as contour bands.', { label: 'Where wrecks lie', data: range(300).map((i) => (i % 3 ? { x: normal(40, 10), y: normal(55, 9) } : { x: normal(68, 7), y: normal(30, 8) })), points: true }, `<ContourPlot label="Where wrecks lie" data={points} points />`),
  sample('ParallelCoordinates', 'Relationship', core.parallelDef, 'Many measures per item.', { label: 'Soil samples', data: cloud.filter((_, i) => i % 6 === 0).map((c) => ({ ...c, depth: round(c.x + c.z, 1) })), dimensions: ['x', 'y', 'z', 'depth'], series: 'series' }, `<ParallelCoordinates label="Soil samples" data={soil} dimensions={['x', 'y', 'z']} series="series" />`),
  sample('MatrixHeatmap', 'Relationship', core.matrixDef, 'A value for every pair of categories.', { label: 'Footfall by day and time', data: matrix, values: true }, `<MatrixHeatmap label="Footfall" data={[{ x: 'Mon', y: 'Morning', value: 42 }]} values />`),
  sample('RadarChart', 'Relationship', core.radarDef, 'Several measures as a shape.', { label: 'Two harbours compared', data: ['Depth', 'Shelter', 'Access', 'Capacity', 'Upkeep'].flatMap((axis, i) => [{ axis, series: 'Old quay', value: [8, 6, 7, 4, 5][i] }, { axis, series: 'New quay', value: [6, 8, 5, 9, 7][i] }]), series: 'series', max: 10 }, `<RadarChart label="Two harbours" data={scores} series="series" max={10} />`),
  sample('CalendarHeatmap', 'Time', core.calendarDef, 'One cell per day, shaded by quartile.', { label: 'Pages written per day', data: year }, `<CalendarHeatmap label="Pages written per day" data={days} weekStart={1} onSelect={openDay} />`),
  sample('Timeline', 'Time', core.timelineDef, 'Spans of time in lanes.', { label: 'Map production', data: expeditions, series: 'kind', marker: '2025-06-20' }, `<Timeline label="Map production" data={[{ label: 'Survey', start: '2025-03-04', end: '2025-04-18' }]} />`),
  sample('Candlestick', 'Time', core.candlestickDef, 'Open, high, low and close.', { label: 'Price of salt', data: candles }, `<Candlestick label="Price of salt" data={[{ date: '2025-03-01', open: 100, high: 103, low: 99, close: 102 }]} />`),
  sample('DonutChart', 'Parts', core.donutDef, 'Parts of a whole. hole={0} makes a pie.', { label: 'Cargo by kind', data: [{ label: 'Timber', value: 38 }, { label: 'Grain', value: 27 }, { label: 'Fish', value: 18 }, { label: 'Iron', value: 11 }, { label: 'Other', value: 6 }], center: '100', centerNote: 'shiploads' }, `<DonutChart label="Cargo by kind" data={[{ label: 'Timber', value: 38 }]} center="100" />`),
  sample('Treemap', 'Parts', core.treemapDef, 'Nested parts as rectangles.', { label: 'Land use', data: tree }, `<Treemap label="Land use" data={[{ label: 'Forest', children: [{ label: 'Pine', value: 420 }] }]} />`),
  sample('Sunburst', 'Parts', core.sunburstDef, 'Nested parts as rings.', { label: 'Land use', data: tree }, `<Sunburst label="Land use" data={tree} />`),
  sample('IcicleChart', 'Parts', core.icicleDef, 'Nested parts as layers. Easier to compare than rings, and the shape of a flame graph.', { label: 'Land use', data: tree }, `<IcicleChart label="Land use" data={tree} />`),
  sample('MarimekkoChart', 'Parts', core.marimekkoDef, 'Shares within columns, each as wide as its own share.', { label: 'Cargo by port and kind', data: [['Bergen', 60, 30, 20], ['Oslo', 24, 40, 12], ['Tromsø', 6, 10, 26], ['Molde', 8, 5, 4]].flatMap(([x, ...v]) => ['Timber', 'Grain', 'Fish'].map((series, i) => ({ x, series, y: v[i] }))), values: true }, `<MarimekkoChart label="Cargo" data={[{ x: 'Bergen', series: 'Timber', y: 60 }]} values />`),
  sample('WaffleChart', 'Parts', core.waffleDef, 'A hundred squares, one for each percent.', { label: 'Where the day goes', data: [{ label: 'Sleep', value: 8 }, { label: 'Work', value: 7.5 }, { label: 'Meals', value: 2 }, { label: 'Walking', value: 1.5 }, { label: 'Reading', value: 5 }] }, `<WaffleChart label="Where the day goes" data={[{ label: 'Sleep', value: 8 }]} />`),
  sample('RoseChart', 'Parts', core.roseDef, 'Petals whose area is the value.', { label: 'Storms by month', data: months.map((label, i) => ({ label, value: round(30 + 26 * Math.cos((i / 12) * Math.PI * 2) + rnd() * 8) })) }, `<RoseChart label="Storms by month" data={[{ label: 'Jan', value: 61 }]} />`),
  sample('Gauge', 'Progress', core.gaugeDef, 'One value on a dial.', { label: 'Reservoir level', value: 68, target: 80, unit: 'percent full' }, `<Gauge label="Reservoir level" value={68} target={80} unit="percent full" />`),
  sample('ProgressRings', 'Progress', core.ringsDef, 'Several goals at once.', { label: 'This week', data: [{ label: 'Walking', value: 82 }, { label: 'Reading', value: 55 }, { label: 'Drawing', value: 34 }] }, `<ProgressRings label="This week" data={[{ label: 'Walking', value: 82, max: 100 }]} />`),
  sample('BulletChart', 'Progress', core.bulletDef, 'A value against a target and bands.', { label: 'Yearly goals', data: [{ label: 'Maps drawn', value: 31, target: 36, ranges: [15, 28], max: 45 }, { label: 'Sheets cut', value: 18, target: 16, ranges: [8, 14], max: 24 }, { label: 'Volumes', value: 3, target: 5, ranges: [2, 4], max: 6 }] }, `<BulletChart label="Yearly goals" data={[{ label: 'Maps drawn', value: 31, target: 36, ranges: [15, 28] }]} />`),
  sample('FunnelChart', 'Progress', core.funnelDef, 'How many are left at each stage.', { label: 'From letter to signature', data: stages }, `<FunnelChart label="From letter to signature" data={[{ label: 'Letters sent', value: 1200 }]} />`),
  sample('Sankey', 'Flow', core.sankeyDef, 'Flows between stages.', { label: 'Where raw goods go', data: flows }, `<Sankey label="Where raw goods go" data={[{ source: 'Timber', target: 'Sawmill', value: 60 }]} />`),
  sample('ChordDiagram', 'Flow', core.chordDef, 'Flows among one set of groups.', { label: 'Journeys between towns', data: travel }, `<ChordDiagram label="Journeys" data={[{ source: 'Bergen', target: 'Oslo', value: 34 }]} />`),
  sample('ForceGraph', 'Flow', core.forceDef, 'A network that always lays out the same way.', { label: 'Paths between places', data: paths }, `<ForceGraph label="Paths" data={[{ source: 'Mill', target: 'Ford', value: 1 }]} />`),
  sample('TreeDiagram', 'Flow', core.treeDef, 'What sits under what: taxonomies, teams, folders.', { label: 'Kinds of plant', data: order }, `<TreeDiagram label="Kinds of plant" data={[{ label: 'Plants', children: [{ label: 'Mosses' }, { label: 'Ferns' }] }]} />`),
  sample('MapChart', 'Place', core.mapDef, 'Regions shaded by value, from your own GeoJSON.', { label: 'Sheep per parish', shapes: parishes, data: parishes.features.slice(0, 11).map((f, i) => ({ id: f.id, value: round(80 + 70 * Math.sin(i * 1.7) + i * 14) })), names: true }, `<MapChart label="Sheep per parish" shapes={geojson} data={[{ id: 'ashby', value: 120 }]} names />`),
  sample('SurfacePlot', '3D', core.surfaceDef, 'A grid of heights. Drag to turn it.', { label: 'Sea floor', data: surface, xValues: range(22).map((i) => i * 5), zValues: range(22).map((i) => i * 5), xLabel: 'East (km)', zLabel: 'North (km)', yLabel: 'Height (m)' }, `<SurfacePlot label="Sea floor" data={heights} xValues={eastings} zValues={northings} />`),
  sample('PointCloud', '3D', core.cloudDef, 'A 3D scatter. Drag to turn it.', { label: 'Specimens', data: cloud, series: 'series' }, `<PointCloud label="Specimens" data={points} series="series" />`),
  sample('CirclePacking', 'Parts', core.packDef, 'Nested parts as circles inside circles. Shows the grouping best; a Treemap compares sizes better.', { label: 'Land use', data: tree }, `<CirclePacking label="Land use" data={[{ label: 'Forest', children: [{ label: 'Pine', value: 420 }, { label: 'Birch', value: 260 }] }]} />`),
  sample('ArcDiagram', 'Flow', core.arcDef, 'Links between names on a line. The order of the names is what shows the pattern.', { label: 'Journeys between towns', data: travel }, `<ArcDiagram label="Journeys" data={[{ source: 'Bergen', target: 'Oslo', value: 34 }]} order={['Bergen', 'Oslo']} />`),
  sample('HorizonChart', 'Trends', core.horizonDef, 'Many series in little height. Each is folded into bands, darker for further from the middle.', { label: 'Sea level against the usual', data: basins, x: 'date', y: 'change', series: 'basin', format: { suffix: ' cm' } }, `<HorizonChart label="Sea level against the usual" data={[{ date: '2025-03-01', basin: 'Sound', change: -4 }]} x="date" y="change" series="basin" />`),
  sample('UpSetPlot', 'Relationship', core.upsetDef, 'How sets overlap, past the three a Venn diagram can show.', { label: 'What members do', data: clubs, value: 'value' }, `<UpSetPlot label="What members do" data={[{ sets: ['Walks'], value: 64 }, { sets: ['Walks', 'Swims'], value: 24 }]} value="value" />`),
  sample('ScatterMatrix', 'Relationship', core.splomDef, 'Every pair of several measures, with how closely each pair goes together.', { label: 'Leaves of three trees', data: leaves, dimensions: ['length', 'width', 'stalk', 'veins'], series: 'kind' }, `<ScatterMatrix label="Leaves of three trees" data={[{ kind: 'Oak', length: 6.1, width: 3.9, stalk: 1.1 }]} dimensions={['length', 'width', 'stalk']} series="kind" />`),
  sample('TernaryPlot', 'Relationship', core.ternaryDef, 'Three shares that add up to a whole, such as sand, silt and clay.', { label: 'What the soil is made of', data: soils, a: 'clay', b: 'sand', c: 'silt', series: 'place' }, `<TernaryPlot label="What the soil is made of" data={[{ place: 'Hill', sand: 45, silt: 30, clay: 25 }]} a="clay" b="sand" c="silt" series="place" />`),
  sample('VectorField', 'Relationship', core.fieldDef, 'Direction and strength at many places: wind, currents, slopes.', { label: 'Wind over the strait', data: winds, x: 'east', y: 'north', xLabel: 'East (km)', yLabel: 'North (km)', valueLabel: 'Wind (m/s)' }, `<VectorField label="Wind over the strait" data={[{ east: 0, north: 10, u: 3.2, v: -1.1 }]} x="east" y="north" valueLabel="Wind (m/s)" />`),
];

export const byId = (id: string) => samples.find((s) => s.id === id)!;

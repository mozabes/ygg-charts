import { describe, expect, it } from 'vitest';
import { samples } from '../src/catalog/samples';
import type { BuildContext, Scene } from '../src/core/types';
import { pack } from '../src/gpu/pack';
import type { Mark, ResolvedMark } from '../src/marks/types';
import * as core from '../src';
import { charts } from '../src/registry';

const context = (width: number, height: number): BuildContext => ({
  width,
  height,
  view: { yaw: -0.6, pitch: 0.5 },
  metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: 11, measure: (t) => t.length * 6 },
});

const coordinates = (m: Mark): number[] =>
  m.type === 'rect' ? [m.x, m.y, m.w, m.h] : m.type === 'point' ? [m.x, m.y, m.r] : m.type === 'band' ? [...m.top, ...m.bottom] : m.points;

const build = (s: (typeof samples)[number], props = s.props, width = 640): Scene => {
  const height = typeof s.def.defaultHeight === 'function' ? s.def.defaultHeight(width, props as never) : s.def.defaultHeight;
  return s.def.build(props as never, context(width, height));
};

const finite = (scene: Scene) => {
  for (const m of scene.marks) expect(coordinates(m).every(Number.isFinite), JSON.stringify(m).slice(0, 200)).toBe(true);
  for (const l of scene.labels) expect(Number.isFinite(l.x) && Number.isFinite(l.y), l.text).toBe(true);
  for (const h of scene.hits) expect(Number.isFinite(h.x) && Number.isFinite(h.y), h.title).toBe(true);
  expect(scene.labels.map((l) => l.text).join()).not.toMatch(/NaN|undefined|Infinity/);
  expect(JSON.stringify(scene.table)).not.toMatch(/NaN|undefined|Infinity/);
  expect(scene.summary).not.toMatch(/NaN|undefined|Infinity/);
};

describe('every chart', () => {
  it('has a sample', () => {
    const defs = Object.keys(core).filter((k) => k.endsWith('Def'));
    expect(samples).toHaveLength(defs.length);
  });

  describe.each(samples)('$name', (s) => {
    it.each([240, 640, 1200])('builds a finite scene %i px wide', (width) => {
      const scene = build(s, s.props, width);
      expect(scene.empty).toBeFalsy();
      expect(scene.marks.length).toBeGreaterThan(0);
      expect(scene.hits.length).toBeGreaterThan(0);
      expect(scene.table.columns.length).toBeGreaterThan(0);
      finite(scene);
    });

    it('packs for the GPU', () => {
      const resolved = build(s).marks.map((m) => ({ ...m, fillRGBA: [1, 0, 0, 1], strokeRGBA: m.stroke ? [0, 0, 0, 1] : undefined, patternId: 0 }) as ResolvedMark);
      const packed = pack(resolved);
      expect(packed.batches.length).toBeGreaterThan(0);
      expect(packed.shapes.every(Number.isFinite) && packed.vertices.every(Number.isFinite)).toBe(true);
    });

    it('copes with no data', () => {
      const props = s.name === 'Gauge' ? { ...s.props, value: null } : { ...s.props, data: [] };
      const scene = build(s, props);
      expect(scene.empty).toBe(true);
      expect(scene.marks).toHaveLength(0);
    });

    it('copes with a single item and a tiny space', () => {
      const props = Array.isArray(s.props.data) ? { ...s.props, data: s.props.data.slice(0, 1) } : s.props;
      finite(build(s, props));
      finite(build(s, s.props, 60));
    });
  });
});

describe('large data', () => {
  // Builders must stay near linear: a scan per point turns 100k points into seconds.
  const n = 100_000;
  const data = Array.from({ length: n }, (_, i) => ({ x: i, y: Math.sin(i / 500) * 50 + (i % 7), s: (i * 7919) % 1000, g: `g${i % 3}` }));
  const days = data.map((d, i) => ({ ...d, label: `n${i}`, date: core.dateString(i), start: i, end: i + 3, open: 5, high: 9, low: 1, close: 6, axis: `a${i % 12}`, z: i % 50, value: d.y + 60 }));
  const cases: [string, Record<string, unknown>][] = [
    ['LineChart', {}],
    ['AreaChart', { series: 'g' }],
    ['AreaChart', { series: 'g', stack: 'percent' }],
    ['BarChart', {}],
    ['LollipopChart', {}],
    ['Waterfall', {}],
    ['ScatterChart', { size: 's' }],
    ['ScatterChart', { facet: 'g' }],
    ['Histogram', { value: 'y' }],
    ['Sparkline', { value: 'y' }],
    ['DensityPlot', { value: 'y' }],
    ['BoxPlot', { value: 'y' }],
    ['ViolinPlot', { value: 'y' }],
    ['Beeswarm', { value: 'y' }],
    ['Hexbin', {}],
    ['ContourPlot', {}],
    ['ParallelCoordinates', { dimensions: ['x', 'y', 's'] }],
    ['MatrixHeatmap', { x: 'g', y: 's' }],
    ['CalendarHeatmap', {}],
    ['Timeline', {}],
    ['Candlestick', {}],
    ['DonutChart', {}],
    ['Treemap', {}],
    ['PointCloud', {}],
    ['MarimekkoChart', { x: 'g', series: 's' }],
    ['DivergingBar', { x: 's', series: 'g', left: ['g0'] }],
    ['WaffleChart', {}],
    ['BumpChart', { x: 's', series: 'g' }],
    ['IntervalPlot', {}],
    ['RidgelinePlot', { group: 'g' }],
    ['CumulativePlot', { group: 'g' }],
    ['IcicleChart', {}],
    ['TreeDiagram', {}],
    ['CirclePacking', {}],
    ['HorizonChart', { series: 'g' }],
    ['ScatterMatrix', { dimensions: ['x', 'y', 'value'] }],
  ];
  it.each(cases)('%s %o builds 100k points without overflowing or stalling', (chart, extra) => {
    const def = charts[chart as keyof typeof charts] as unknown as { build: (p: unknown, c: BuildContext) => Scene };
    const start = performance.now();
    const scene = def.build({ label: 'big', data: days, ...extra }, context(800, 300));
    const elapsed = performance.now() - start;
    expect(scene.marks.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(3000);
  });

  it('thins a long line to what its width can show, and formats readouts only when read', () => {
    const scene = (charts.LineChart as unknown as { build: (p: unknown, c: BuildContext) => Scene }).build({ label: 'big', data }, context(800, 300));
    const drawn = scene.marks.filter((m) => m.type === 'line' && !m.chrome).reduce((total, m) => total + (m as { points: number[] }).points.length / 2, 0);
    expect(drawn).toBeLessThan(8 * 800);
    expect(scene.hits).toHaveLength(n);
    expect(scene.table.count).toBe(n);
    const hit = scene.hits[n / 2];
    expect(hit.title).toBe(core.formatNumber(n / 2));
    expect(hit.rows[0].value).toBe(core.formatNumber(data[n / 2].y));
  });

  it('packs 100k points into typed arrays quickly', () => {
    const marks: ResolvedMark[] = data.map((d) => ({ type: 'point', x: d.x / 100, y: d.y, r: 2, fillRGBA: [1, 0, 0, 1], patternId: 0 }));
    const start = performance.now();
    const packed = pack(marks);
    expect(performance.now() - start).toBeLessThan(500);
    expect(packed.shapes.length).toBe(n * 24);
  });
});

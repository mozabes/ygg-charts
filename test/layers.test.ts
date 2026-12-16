import { describe, expect, it } from 'vitest';
import { charts, checkSpec } from '../src';
import { alignTicks } from '../src/charts/layers';
import { buildScene } from '../src/core/build';
import type { BuildContext, Scene } from '../src/core/types';

const build = (props: Record<string, unknown>, more: Partial<BuildContext> = {}): Scene =>
  buildScene(charts.LayerChart as never, { label: 'L', ...props } as never, {
    width: 600,
    height: 260,
    view: { yaw: 0, pitch: 0 },
    metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: 11, measure: (t) => t.length * 6 },
    ...more,
  });
const bars = (s: Scene) => s.marks.filter((m) => m.type === 'rect' && !m.chrome) as { x: number; y: number; w: number; h: number }[];
const lines = (s: Scene) => s.marks.filter((m) => m.type === 'line' && !m.chrome) as { points: number[]; stroke: string }[];
const months = ['Jan', 'Feb', 'Mar'].map((m, i) => ({ m, rain: [60, 40, 50][i], temp: [2, 8, 14][i] }));
const pair = [{ chart: 'BarChart', y: 'rain' }, { chart: 'LineChart', y: 'temp', axis: 'right' }];

describe('layers', () => {
  it('put a line on the middle of the bars, in the next colour', () => {
    const scene = build({ data: months, x: 'm', layers: pair });
    const [line] = lines(scene);
    bars(scene).forEach((b, i) => expect(line.points[i * 2]).toBeCloseTo(b.x + b.w / 2, 3));
    expect(line.stroke).toBe('series-1');
    expect(scene.legend!.map((l) => l.label)).toEqual(['rain', 'temp (right axis)']);
  });

  it('say everything at one x in one readout, and in the table', () => {
    const scene = build({ data: months, x: 'm', layers: pair });
    expect(scene.hits).toHaveLength(3);
    expect(scene.hits[1].title).toBe('Feb');
    expect(scene.hits[1].rows.map((r) => [r.label, r.value])).toEqual([['rain', '40'], ['temp', '8']]);
    expect(scene.table.columns).toEqual(['m', 'rain', 'temp']);
    expect(scene.table.rows[2]).toEqual(['Mar', '50', '14']);
  });

  it('place different steps by date, with bars as wide as their own step', () => {
    const weekly = ['2025-03-03', '2025-03-10', '2025-03-17'].map((x, i) => ({ x, y: 10 + i }));
    const daily = Array.from({ length: 15 }, (_, i) => ({ x: `2025-03-${String(i + 3).padStart(2, '0')}`, y: i }));
    const scene = build({ layers: [{ chart: 'BarChart', label: 'Week', data: weekly }, { chart: 'LineChart', label: 'Day', data: daily }] });
    const [a, b] = bars(scene);
    const perDay = (b.x - a.x) / 7;
    expect(a.w).toBeGreaterThan(perDay * 4);
    const { points } = lines(scene)[0];
    expect(points[14]).toBeCloseTo(b.x + b.w / 2, 3);
    expect(scene.hits[1].rows.map((r) => r.label)).toEqual(['Day']);
    expect(scene.hits[7].rows.map((r) => r.label)).toEqual(['Week', 'Day']);
  });

  it('keep series names apart when two layers share them', () => {
    const data = months.flatMap(({ m, rain }) => ['North', 'South'].map((s) => ({ x: m, s, y: rain })));
    const scene = build({ data, layers: [{ chart: 'BarChart', series: 's', mode: 'stacked', label: 'Now' }, { chart: 'LineChart', series: 's', label: 'Plan' }] });
    expect(scene.hits[0].rows.map((r) => r.label)).toEqual(['Now, North', 'Now, South', 'Plan, North', 'Plan, South']);
    expect(new Set(scene.hits[0].rows.map((r) => r.color)).size).toBe(4);
  });

  it('show a stretch of x when zoomed', () => {
    const data = Array.from({ length: 50 }, (_, i) => ({ x: i, y: i }));
    const scene = build({ data, layers: [{ chart: 'BarChart', label: 'a' }, { chart: 'LineChart', label: 'b' }] }, { range: [10, 20] });
    expect(scene.hits[0].at).toBe(10);
    expect(scene.hits.at(-1)!.at).toBe(20);
    for (const b of bars(scene)) expect(b.x).toBeGreaterThanOrEqual(0);
  });

  it('report what is wrong with a layer, by its place', () => {
    const check = (props: Record<string, unknown>) => checkSpec({ chart: 'LayerChart', label: 'L', data: months, x: 'm', ...props });
    expect(check({ layers: pair }).ok).toBe(true);
    expect(check({ layers: pair, zoom: true }).warnings.join()).toContain('`zoom` does nothing');
    expect(check({}).errors.join()).toContain('`layers` is required');
    expect(check({ layers: [{ chart: 'Sankey' }] }).errors.join()).toContain('A layer can be BarChart');
    expect(check({ layers: [{ chart: 'BarChart', y: 'snow' }] }).errors.join()).toContain('layers[0]: `y` reads "snow"');
    expect(check({ layers: [{ chart: 'LineChart', y: 'rain', stpe: true }] }).warnings.join()).toContain('Did you mean step');
    expect(check({ layers: [{ chart: 'BarChart', y: 'rain', horizontal: true }] }).warnings.join()).toContain('`horizontal` is ignored');
    expect(check({ layers: [{ chart: 'BarChart', y: 'rain' }, { chart: 'BarChart', y: 'temp' }] }).warnings.join()).toContain('cover each other');
  });
});

describe('the right axis', () => {
  it('has round ticks on the left grid lines, and covers its data', () => {
    for (const [a, b] of [[2, 14], [0, 25], [-3, 900], [1000, 1003], [0.001, 0.004], [-9, -2]] as [number, number][]) {
      const { domain, values } = alignTicks([0, 20, 40, 60], [0, 60], [a, b]);
      expect(values).toHaveLength(4);
      expect(domain[0]).toBeLessThanOrEqual(a + 1e-9);
      expect(domain[1]).toBeGreaterThanOrEqual(b - 1e-9);
      const step = values[1] - values[0];
      expect([1, 2, 2.5, 5]).toContain(Number((step / 10 ** Math.floor(Math.log10(step) + 1e-9)).toPrecision(6)));
    }
  });

  it('keeps zero level when both sides can show it', () => {
    const { domain, values } = alignTicks([-20, 0, 20, 40], [-20, 40], [-3, 5]);
    expect(values[1]).toBe(0);
    expect((0 - domain[0]) / (domain[1] - domain[0])).toBeCloseTo(1 / 3);
  });
});

describe('linked charts', () => {
  const at = (chart: string, props: Record<string, unknown>) => buildScene((charts as never)[chart], { label: 'L', ...props } as never, { width: 600, height: 200, view: { yaw: 0, pitch: 0 }, metrics: { lineWidth: 2, radius: 3, pointSize: 3, fontSize: 11, measure: (t) => t.length * 6 } });

  it('agree on where a date is', () => {
    const data = [{ date: '2025-03-01', y: 1, open: 1, high: 2, low: 1, close: 2, value: 3 }, { date: '2025-03-02', y: 2, open: 1, high: 2, low: 1, close: 2, value: 3 }];
    const places = ['LineChart', 'AreaChart', 'BarChart', 'ScatterChart', 'Candlestick'].map((c) => at(c, { data, x: 'date' }).hits[1].at);
    const calendar = at('CalendarHeatmap', { data, value: 'value' });
    expect(new Set([...places, calendar.hits.find((h) => h.title.includes(' 2 Mar 2025'))!.at]).size).toBe(1);
  });

  it('say so when a chart has no x to share', () => {
    expect(checkSpec({ chart: 'DonutChart', label: 'L', link: 'a', data: [{ label: 'a', value: 1 }] }).warnings.join()).toContain('`link` does nothing');
    expect(checkSpec({ chart: 'BarChart', label: 'L', link: 'a', data: [{ x: 'a', y: 1 }] }).ok).toBe(true);
  });
});

describe('layers on their side', () => {
  const on = { data: months, x: 'm', horizontal: true, layers: pair };

  it('run bars from the left, with the line through their middles', () => {
    const scene = build(on);
    const upright = build({ ...on, horizontal: false });
    const all = bars(scene);
    expect(new Set(all.map((b) => Math.round(b.x))).size).toBe(1);
    expect(all[0].w / all[1].w).toBeCloseTo(60 / 40, 3);
    expect(all[0].w / all[1].w).toBeCloseTo(bars(upright)[0].h / bars(upright)[1].h, 3);
    const [line] = lines(scene);
    all.forEach((b, i) => expect(line.points[i * 2 + 1]).toBeCloseTo(b.y + b.h / 2, 3));
    expect(scene.crosshair).toBe('y');
    expect(scene.hits.map((h) => h.title)).toEqual(['Jan', 'Feb', 'Mar']);
    expect([scene.table.columns, scene.table.rows]).toEqual([upright.table.columns, upright.table.rows]);
    expect(scene.legend![1].label).toBe('temp (top axis)');
  });

  it('read dates from the top down', () => {
    const data = [3, 4, 5].map((d) => ({ x: `2025-03-0${d}`, y: d }));
    const { points } = lines(build({ data, horizontal: true, layers: [{ chart: 'LineChart', y: 'y' }] }))[0];
    expect(points[1]).toBeLessThan(points[3]);
    expect(points[0]).toBeLessThan(points[2]);
  });
});

describe('layers on a log scale', () => {
  const data = [1, 10, 100].map((y, x) => ({ x, y, flat: 5 }));

  it('put equal steps between powers of ten', () => {
    const { points } = lines(build({ data, yScale: 'log', layers: [{ chart: 'LineChart', y: 'y' }, { chart: 'ScatterChart', y: 'flat' }] }))[0];
    expect(points[1] - points[3]).toBeCloseTo(points[3] - points[5], 3);
  });

  it('can be on the right axis alone', () => {
    const scene = build({ data, rightScale: 'log', layers: [{ chart: 'BarChart', y: 'flat' }, { chart: 'LineChart', y: 'y', axis: 'right' }] });
    const { points } = lines(scene)[0];
    expect(points[1] - points[3]).toBeCloseTo(points[3] - points[5], 3);
    expect(scene.warnings ?? []).toEqual([]);
  });

  it('stay linear under bars, and say so', () => {
    const scene = build({ data, yScale: 'log', layers: [{ chart: 'BarChart', y: 'y' }] });
    expect(scene.warnings!.join()).toMatch(/log scale has no zero/);
    const [, b, c] = bars(scene);
    expect(c.h / b.h).toBeCloseTo(10, 1);
  });
});

describe('layers in panels', () => {
  const data = ['North', 'South'].flatMap((place, p) => months.map((d) => ({ ...d, place, rain: d.rain * (p + 1) })));

  it('share both value axes', () => {
    const scene = build({ data, x: 'm', facet: 'place', layers: pair });
    expect(scene.panels).toHaveLength(2);
    const all = bars(scene);
    expect(all).toHaveLength(6);
    expect(all[3].h / all[0].h).toBeCloseTo(2, 3);
    const [a, b] = lines(scene);
    expect([a.points[1], a.points[5]]).toEqual([b.points[1], b.points[5]]);
  });

  it('draw a layer without the key in every panel, in one colour', () => {
    const all = months.map((d) => ({ m: d.m, mean: 70 }));
    const some = data.filter((d) => d.place === 'South' || d.m === 'Jan');
    const scene = build({ data: some, x: 'm', facet: 'place', layers: [{ chart: 'BarChart', y: 'rain' }, { chart: 'LineChart', y: 'mean', data: all }] });
    expect(lines(scene)).toHaveLength(2);
    expect(new Set(lines(scene).map((l) => l.stroke)).size).toBe(1);
  });

  it('lie on their side too, and pass the spec check', () => {
    const report = checkSpec({ chart: 'LayerChart', label: 'L', data, x: 'm', facet: 'place', horizontal: true, layers: pair } as never);
    expect([report.errors, report.warnings]).toEqual([[], []]);
  });
});

import { describe, expect, it } from 'vitest';
import { charts, checkSpec, renderSpec } from '../src';
import { axisFormat, bins, dateTicks, formatNumber, logTicks, niceLogDomain, numberFormat, parseTime, ticks, timeString } from '../src/core/math';
import type { BuildContext, Scene } from '../src/core/types';
import { buildScene } from '../src/core/build';
import { clipLine, clipMarks } from '../src/marks/clip';
import type { Mark } from '../src/marks/types';

const context = (more: Partial<BuildContext> = {}): BuildContext => ({
  width: 600,
  height: 260,
  view: { yaw: 0, pitch: 0 },
  metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: 11, measure: (t) => t.length * 6 },
  ...more,
});
const build = (chart: keyof typeof charts, props: Record<string, unknown>, more?: Partial<BuildContext>): Scene =>
  buildScene(charts[chart] as never, { label: 'L', ...props } as never, context(more));
const data = (scene: Scene, type: Mark['type']) => scene.marks.filter((m) => m.type === type && !m.chrome);
const texts = (scene: Scene, kind?: string) => scene.labels.filter((l) => !kind || l.kind === kind).map((l) => l.text);

describe('numbers', () => {
  it('are never rounded away', () => {
    expect([0.0012, 0.0034, 12345, 1234567, 1870, 100.5, -3.14159, 0].map(formatNumber)).toEqual(['0.0012', '0.0034', '12,345', '1,234,567', '1870', '100.5', '−3.142', '0']);
  });

  it.each([[0, 0.004], [100, 102], [100_000, 100_800], [10, 10.2], [0, 25_000], [-3e6, 3e6], [1_000_000, 1_000_005]])('tell every tick from %d to %d apart', (lo, hi) => {
    const values = ticks([lo, hi]);
    const write = axisFormat(values);
    expect(new Set(values.map(write)).size).toBe(values.length);
  });

  it('follow a format given as data', () => {
    expect(numberFormat('usd')(1234.5)).toBe('$1,234.50');
    expect(numberFormat('USD')(-20000)).toBe('−$20,000');
    expect(numberFormat('percent')(0.425)).toBe('42.5%');
    expect(numberFormat('compact')(12345)).toBe('12.35k');
    expect(numberFormat({ decimals: 1, suffix: ' km' })(3)).toBe('3.0 km');
    expect(() => numberFormat('dollars')).toThrow(/currency code/);
    expect(build('BarChart', { format: 'eur', data: [{ x: 'a', y: 5 }] }).table.rows[0][1]).toBe('€5');
  });
});

describe('times', () => {
  it('reads dates, timestamps and offsets, and refuses days that do not exist', () => {
    expect(timeString(parseTime('2025-03-01T09:00')!)).toBe('2025-03-01T09:00:00');
    expect(timeString(parseTime('2025-03-01T09:00:00-05:00')!)).toBe('2025-03-01T14:00:00');
    expect(parseTime(new Date('2025-03-01T00:00:00Z'))).toBe(parseTime('2025-03-01'));
    for (const bad of ['2025-02-31', '2025-13-01', '2025-03-01T25:00', '3/1/2025', 'March']) expect(parseTime(bad)).toBeNull();
  });

  it('spaces timestamps by how far apart they are', () => {
    const scene = build('LineChart', { data: [{ x: '2025-03-01T09:00:00Z', y: 1 }, { x: '2025-03-01T12:00:00Z', y: 2 }, { x: '2025-03-05T12:00:00Z', y: 3 }] });
    const [a, b, c] = scene.hits.map((h) => h.x);
    expect((c - b) / (b - a)).toBeCloseTo(32, 1);
    expect(scene.hits[0].title).toBe('1 Mar 09:00 UTC');
  });

  it('ticks on the clock within a day, and still on days for dates', () => {
    const day = parseTime('2025-03-01')!;
    expect(dateTicks([day, day + 1], 5, true).map((t) => t.label)).toEqual(['1 Mar', '06:00', '12:00', '18:00', '2 Mar']);
    expect(dateTicks([day, day + 2], 8).map((t) => t.label)).toEqual(['1 Mar', '2 Mar', '3 Mar']);
  });

  it('keeps one bad date from turning the axis into categories', () => {
    expect(build('LineChart', { data: [{ x: '2025-01-01', y: 1 }, { x: '2025-02-31', y: 9 }, { x: '2025-01-02', y: 2 }] }).hits).toHaveLength(2);
  });
});

describe('bars', () => {
  it('add rows that repeat a category, and say so', () => {
    const scene = build('BarChart', { data: [{ x: 'A', y: 10 }, { x: 'A', y: 30 }, { x: 'B', y: 5 }] });
    expect(scene.table.rows[0]).toEqual(['A', '40']);
    expect(scene.hits[0].datum).toHaveLength(2);
    expect(scene.warnings!.join()).toContain('"A"');
  });

  it('stack to 100%', () => {
    const rows = [['a', 'p', 1], ['a', 'q', 3], ['b', 'p', 10], ['b', 'q', 10]].map(([x, s, y]) => ({ x, s, y }));
    const scene = build('BarChart', { mode: 'percent', series: 's', data: rows });
    expect(scene.domain!.y).toEqual([0, 1]);
    expect(scene.table.rows[0]).toEqual(['a', '1 (25%)', '3 (75%)']);
  });

  it('take lines and error bars', () => {
    const scene = build('BarChart', { lines: ['goal'], low: 'lo', high: 'hi', data: [{ x: 'a', y: 5, goal: 40, lo: 3, hi: 8 }, { x: 'b', y: 6, goal: 7, lo: 5, hi: 9 }] });
    expect(scene.domain!.y![1]).toBeGreaterThanOrEqual(40);
    expect(scene.legend!.map((l) => l.label)).toEqual(['Value', 'goal']);
    expect(scene.hits[0].rows.map((r) => r.value)).toEqual(['5 (3 to 8)', '40']);
  });

  it('stay inside a fixed domain', () => {
    const scene = build('BarChart', { yDomain: [50, 100], data: [{ x: 'a', y: 20 }, { x: 'b', y: 200 }] });
    const bars = data(scene, 'rect') as { y: number; h: number }[];
    const ys = scene.marks.filter((m) => m.type === 'line').flatMap((m) => (m as { points: number[] }).points.filter((_, i) => i % 2));
    expect(bars).toHaveLength(1);
    expect(bars[0].y).toBeGreaterThanOrEqual(Math.min(...ys) - 0.1);
    expect(bars[0].y + bars[0].h).toBeLessThanOrEqual(Math.max(...ys) + 0.1);
  });
});

describe('lines and areas', () => {
  it('leave a null as a gap in an area, and break a stack there', () => {
    expect(data(build('AreaChart', { data: [1, 2, null, 4, 5].map((y, x) => ({ x, y })) }), 'band')).toHaveLength(2);
    const rows = [0, 1, 2, 3, 4].flatMap((x) => ['a', 'b'].map((s) => ({ x, s, y: x === 2 && s === 'a' ? null : 3 })));
    expect(data(build('AreaChart', { stack: 'stacked', series: 's', data: rows }), 'band')).toHaveLength(4);
  });

  it('treat a missing row in a stack as nothing, not as a gap', () => {
    const rows = [{ x: 0, s: 'a', y: 1 }, { x: 1, s: 'a', y: 1 }, { x: 0, s: 'b', y: 1 }];
    expect(data(build('AreaChart', { stack: 'stacked', series: 's', data: rows }), 'band')).toHaveLength(2);
  });

  it('do not break where several rows share each date', () => {
    const rows = ['2025-01-01', '2025-01-01', '2025-01-01', '2025-01-02', '2025-01-02', '2025-01-02'].map((x, y) => ({ x, y }));
    expect(data(build('LineChart', { data: rows }), 'line')).toHaveLength(1);
  });

  it('shade a range and reach its edges', () => {
    const scene = build('LineChart', { low: 'lo', high: 'hi', data: [0, 1, 2].map((x) => ({ x, y: 10, lo: 2, hi: 30 })) });
    expect(data(scene, 'band')).toHaveLength(1);
    expect(scene.domain!.y![1]).toBeGreaterThanOrEqual(30);
    expect(scene.hits[0].rows[0].value).toBe('10 (2 to 30)');
  });

  it('space powers of ten evenly on a log scale, and report what it cannot show', () => {
    const scene = build('LineChart', { yScale: 'log', points: true, data: [1, 10, 100, 0].map((y, x) => ({ x, y })) });
    const [a, b, c] = scene.hits.map((h) => h.y);
    expect(a - b).toBeCloseTo(b - c, 6);
    expect(scene.warnings!.join()).toContain('log scale');
    expect(logTicks([1, 1000])).toEqual([1, 10, 100, 1000]);
    expect(niceLogDomain([3, 70])).toEqual([2, 100]);
  });

  it('show a picked stretch of x, refitting y to it', () => {
    const rows = Array.from({ length: 100 }, (_, x) => ({ x, y: x }));
    const scene = build('LineChart', { data: rows }, { range: [10, 20] });
    expect(scene.hits).toHaveLength(11);
    expect(scene.domain!.y).toEqual([10, 20]);
    expect(scene.xAxis!.raw(scene.xAxis!.invert(scene.xAxis!.left))).toBeCloseTo(10);
  });
});

describe('axis titles and annotations', () => {
  it('name the axes, and swap with the bars', () => {
    const rows = [{ x: 'a', y: 1 }];
    const upright = build('BarChart', { xLabel: 'Port', yLabel: 'Ships', data: rows }).labels.filter((l) => l.kind === 'axis');
    const sideways = build('BarChart', { xLabel: 'Port', yLabel: 'Ships', horizontal: true, data: rows }).labels.filter((l) => l.kind === 'axis');
    expect(upright.find((l) => l.y === 0)!.text).toBe('Ships');
    expect(sideways.find((l) => l.y === 0)!.text).toBe('Port');
    expect(build('ScatterChart', { xLabel: 'Mass (kg)', data: [{ x: 1, y: 2 }] }).table.columns).toContain('Mass (kg)');
  });

  it('draw lines, ranges and notes, and report one that is off the axis', () => {
    const scene = build('LineChart', {
      data: [{ x: '2025-01-01', y: 1 }, { x: '2025-01-09', y: 2 }],
      annotations: [{ y: 9, label: 'Goal' }, { x: ['2025-01-02', '2025-01-04'], label: 'Storm' }, { x: '2025-01-05', y: 1.5, label: 'Here' }, { x: 'soon', label: 'Lost' }],
    });
    expect(texts(scene, 'note')).toEqual(['Goal', 'Storm', 'Here']);
    expect(scene.domain!.y![1]).toBeGreaterThanOrEqual(9);
    expect(scene.summary).toContain('Marked: Goal; Storm; Here.');
    expect(scene.warnings!.join()).toContain('Lost');
  });
});

describe('small multiples', () => {
  const rows = ['N', 'S', 'E'].flatMap((f, k) => [0, 1, 2].map((x) => ({ f, x, y: (k + 1) * 10 + x, s: k ? 'q' : 'p' })));
  it('share scales and keep colours and readouts in their own panel', () => {
    const scene = build('LineChart', { facet: 'f', series: 's', data: rows });
    expect(scene.panels!.map((p) => p.title)).toEqual(['N', 'S', 'E']);
    expect(scene.panels!.map((p) => p.to - p.from)).toEqual([3, 3, 3]);
    const [n, s] = scene.panels!;
    // y 12 in the first panel is above y 10, and y 20 in the second is higher still.
    expect(scene.hits[n.from].y - n.box[1]).toBeGreaterThan(scene.hits[s.from].y - s.box[1]);
    expect(new Set(data(scene, 'line').map((m) => m.stroke))).toEqual(new Set(['series-0', 'series-1']));
    expect(scene.table.rows).toHaveLength(9);
    expect(scene.table.rows[3][0]).toBe('S');
  });
  it.each(['LineChart', 'AreaChart', 'Streamgraph', 'BarChart', 'ScatterChart', 'Histogram'] as const)('work for %s', (name) => {
    const scene = build(name, { facet: 'f', value: name === 'Histogram' ? 'y' : undefined, data: rows });
    expect(scene.panels).toHaveLength(3);
    expect(scene.empty).toBe(false);
  });
});

describe('clipping', () => {
  const box = { left: 0, top: 0, right: 10, bottom: 10 };
  it('cuts a line into the parts that are inside', () => {
    expect(clipLine([0, 5, 5, 15, 10, 5], box)).toEqual([[0, 5, 2.5, 10], [7.5, 10, 10, 5]]);
  });
  it('cuts bands exactly at the edge, whichever way they run', () => {
    const [flat] = clipMarks([{ type: 'band', top: [0, -10, 10, 10], bottom: [0, 10, 10, 10] }], box) as { top: number[] }[];
    expect(flat.top).toEqual([0, 0, 5, 0, 10, 10]);
    const [upright] = clipMarks([{ type: 'band', top: [4, -5, 4, 15], bottom: [6, -5, 6, 15] }], box) as { top: number[] }[];
    expect(upright.top).toEqual([4, 0, 4, 10]);
  });
});

describe('checkSpec catches', () => {
  const bar = (more: Record<string, unknown>) => checkSpec({ chart: 'BarChart', label: 'L', data: [{ x: 'A', y: 1 }, { x: 'B', y: 2 }], ...more });
  const line = (xs: unknown[]) => checkSpec({ chart: 'LineChart', label: 'L', data: xs.map((x, y) => ({ x, y })) });
  it('wrong prop values and names', () => {
    expect(bar({}).ok).toBe(true);
    expect(bar({ mode: 'percents' }).errors.join()).toContain('"percent"');
    expect(bar({ horizontal: 'false' }).errors.join()).toContain('without quotes');
    expect(bar({ target: '20' }).errors.join()).toContain('a number');
    expect(bar({ formatValue: '$,.2f' }).errors.join()).toContain('format');
    expect(bar({ horizonal: true }).warnings.join()).toContain('Did you mean horizontal');
  });
  it('keys and values the chart would drop', () => {
    expect(bar({ x: 'month' }).errors.join()).toContain('"month"');
    expect(bar({ data: [{ x: 'A', y: '1,200' }, { x: 'B', y: 3 }] }).warnings.join()).toContain('"1,200"');
    expect(bar({ data: [{ x: 'A', v: 1 }, { x: 'B', y: 3 }] }).warnings.join()).toContain('1 row of 2');
    expect(bar({ data: [{ x: 'A', y: 1 }, { x: 'A', y: 3 }] }).ok).toBe(false);
    expect(bar({ data: { x: 1 } }).errors.join()).toContain('list');
    expect(bar({ data: [4, 5] }).errors.join()).toContain('object');
  });
  it('dates that are not dates', () => {
    expect(line(['2025-01-01', '2025-02-31', '2025-01-03']).warnings.join()).toContain('not a real date');
    expect(line(['3/1/2025', '3/2/2025']).warnings.join()).toContain('YYYY-MM-DD');
    expect(line(['2025-01-01', 'later']).warnings.join()).toContain('mixes');
    expect(line(['2025-01-01T09:00', '2025-01-01T10:00']).ok).toBe(true);
  });
  it('shapes a chart cannot show', () => {
    expect(checkSpec({ chart: 'DonutChart', label: 'L', data: [{ label: 'a', value: 1 }, { label: 'b', value: -2 }] }).warnings.join()).toContain('negative');
    expect(checkSpec({ chart: 'Sankey', label: 'L', data: [{ source: 'a', target: 'b', value: 1 }, { source: 'b', target: 'a', value: 1 }] }).warnings.join()).toContain('loop');
    expect(checkSpec({ chart: 'Timeline', label: 'L', data: [{ label: 'a', start: '2025-01-05', end: '2025-01-01' }] }).warnings.join()).toContain('ends before');
    expect(checkSpec({ chart: 'Treemap', label: 'L', data: [{ name: 'a', value: 1 }] }).errors.join()).toContain('label');
  });
  it.each(Object.keys(charts))('nonsense data for %s without passing it or throwing', (chart) => {
    for (const bad of [5, 'x', {}, [null], [{}], [[]], ...(chart === 'TreeDiagram' ? [] : [[{ label: 'a' }]])]) {
      const report = checkSpec({ chart: chart as never, label: 'L', data: bad });
      expect(report.ok, JSON.stringify(bad)).toBe(false);
      expect([...report.errors].join(), JSON.stringify(bad)).not.toMatch(/Cannot read|is not a function|is not iterable/);
    }
  });
});

describe('renderSpec', () => {
  it('draws with no browser and escapes text', () => {
    const svg = renderSpec({ chart: 'BarChart', label: 'A & <B>', data: [{ x: '<script>', y: 3 }] });
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain('A &amp; &lt;B&gt;');
    expect(svg).not.toContain('<script>');
    expect(svg).not.toMatch(/NaN|undefined/);
  });
});

describe('bins', () => {
  it('come close to the number asked for, at round edges that hold every value', () => {
    for (const [lo, hi] of [[0, 1], [3.2, 71.4], [-50, 900], [1e6, 1e6 + 3], [-0.004, 0.001]]) {
      const values = Array.from({ length: 200 }, (_, i) => lo + ((hi - lo) * i) / 199);
      for (const wanted of [5, 10, 20, 40]) {
        const found = bins(values, wanted);
        expect(found.length / wanted).toBeGreaterThan(0.65);
        expect(found.length / wanted).toBeLessThan(1.5);
        expect(found.reduce((n, b) => n + b.count, 0)).toBe(200);
      }
    }
  });
});

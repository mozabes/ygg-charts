import { describe, expect, it } from 'vitest';
import { charts, checkSpec } from '../src';
import { byId } from '../src/catalog/samples';
import { buildScene } from '../src/core/build';
import type { BuildContext, Scene } from '../src/core/types';
import { cutHoles, pointInPolygon, ringArea, triangulate } from '../src/marks/geometry';
import type { LineMark, Mark, PolygonMark, RectMark } from '../src/marks/types';

const context = (yaw = -0.6, pitch = 0.5): BuildContext => ({ width: 600, height: 360, view: { yaw, pitch }, metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: 11, measure: (t) => t.length * 6 } });
const build = (chart: keyof typeof charts, props: Record<string, unknown>, ctx = context()): Scene => buildScene(charts[chart] as never, { label: 'L', ...props } as never, ctx);
const rects = (s: Scene) => s.marks.filter((m): m is RectMark => m.type === 'rect');

describe('3D', () => {
  const turns = Array.from({ length: 48 }, (_, i) => (i / 48) * Math.PI * 2);
  const heights = byId('surface-plot').props;

  it('never draws the data over an axis that is in front of it, at any angle', () => {
    for (const pitch of [-0.1, 0.2, 0.5, 1]) {
      for (const yaw of turns) {
        const { marks } = build('SurfacePlot', heights, context(yaw, pitch));
        const faces = marks.filter((m): m is PolygonMark => m.type === 'polygon');
        const covered = (m: LineMark) => {
          const [x0, y0, x1, y1] = m.points;
          return Array.from({ length: 19 }, (_, k) => (k + 1) / 20).some((t) => faces.some((f) => pointInPolygon(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, f.points)));
        };
        const axes = marks.filter((m): m is LineMark => m.type === 'line' && m.stroke === 'muted');
        expect(axes).toHaveLength(3);
        const under = axes.filter((m) => marks.indexOf(m) < marks.indexOf(faces[0]) && covered(m));
        // Seen almost square on, the eye is between the two sides of the box, and a peak can truly
        // stand in front of the floor edge running away from the viewer. Nothing else may be covered.
        const between = [Math.sin(yaw), Math.cos(yaw)].filter((v) => Math.abs(4.5 * Math.cos(pitch) * v) <= 1).length;
        expect(under.length, `yaw ${yaw.toFixed(2)} pitch ${pitch}`).toBeLessThanOrEqual(between);
      }
    }
  });

  it('writes a scale, with no two labels on top of each other', () => {
    for (const yaw of turns) {
      const { labels } = build('PointCloud', byId('point-cloud').props, context(yaw));
      const boxes = labels.filter((l) => l.kind === 'tick').map((l) => [l.x - (l.anchor === 'end' ? l.text.length * 6 : l.text.length * 3), l.y, l.text.length * 6]);
      expect(boxes.length).toBeGreaterThan(4);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(Math.abs(a[1] - b[1]) >= 11 || a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0]).toBe(true)));
    }
  });

  it('keeps hits in data order as it turns, so a readout stays on its item', () => {
    for (const id of ['surface-plot', 'point-cloud'] as const) {
      const { name, props } = byId(id);
      const at = (yaw: number) => build(name as never, props, context(yaw)).hits.map((h) => JSON.stringify(h.datum));
      expect(at(2)).toEqual(at(-0.6));
    }
  });

  it('leaves a hole where a height is null', () => {
    const full = build('SurfacePlot', { data: [[1, 2, 3], [2, 3, 4], [3, 4, 5]] });
    const holed = build('SurfacePlot', { data: [[null, 2, 3], [2, 3, 4], [3, 4, 5]] });
    expect([full.hits.length, holed.hits.length]).toEqual([4, 3]);
    expect(checkSpec({ chart: 'SurfacePlot', label: 'L', data: [[1, 2], [3, 4]], xValues: [5, 1] }).warnings.join()).toContain('xValues');
  });
});

describe('parts', () => {
  it('FunnelChart compares each stage with the first and the one before', () => {
    const scene = build('FunnelChart', { data: [{ label: 'A', value: 200 }, { label: 'B', value: 100 }, { label: 'C', value: 25 }] });
    expect(scene.table.rows[2]).toEqual(['C', '25', '13%', '25%']);
    const [a, b] = rects(scene);
    expect(b.w / a.w).toBeCloseTo(0.5);
    expect(checkSpec({ chart: 'FunnelChart', label: 'L', data: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }] }).warnings.join()).toContain('larger');
  });

  it('MarimekkoChart draws areas in proportion to the values', () => {
    const data = [['a', 'p', 30], ['a', 'q', 10], ['b', 'p', 5], ['b', 'q', 15]].map(([x, series, y]) => ({ x, series, y }));
    const boxes = build('MarimekkoChart', { data }).hits.map((h) => (h.box![2] + 2) * (h.box![3] + 2));
    expect(boxes[0] / boxes[1]).toBeCloseTo(3, 1);
    expect(boxes[0] / boxes[2]).toBeCloseTo(6, 1);
  });

  it('WaffleChart always fills exactly 100 squares', () => {
    for (const values of [[1, 1, 1], [5, 3, 99, 0.1], [7], Array.from({ length: 30 }, (_, i) => i + 1)]) {
      const scene = build('WaffleChart', { data: values.map((value, i) => ({ label: `p${i}`, value })) });
      expect(rects(scene)).toHaveLength(100);
      for (const h of scene.hits) expect(pointInPolygon(h.x, h.y, h.polygon!)).toBe(true);
    }
    expect(checkSpec({ chart: 'WaffleChart', label: 'L', data: [{ label: 'a', value: 1000 }, { label: 'b', value: 1 }] }).warnings.join()).toContain('"b"');
  });

  it('DivergingBar puts the named series left and splits the middle one', () => {
    const data = ['bad', 'ok', 'good'].map((series) => ({ x: 'r', series, y: 10 }));
    const scene = build('DivergingBar', { data, left: ['bad'], middle: 'ok', mode: 'percent' });
    const zero = (scene.marks.at(-1) as LineMark).points[0];
    const [bad, ok, good] = rects(scene);
    expect(bad.x + bad.w).toBeLessThan(zero);
    expect(ok.x + ok.w / 2).toBeCloseTo(zero, 0);
    expect(good.x).toBeGreaterThan(zero);
    expect(checkSpec({ chart: 'DivergingBar', label: 'L', data }).errors.join()).toContain('`left`');
    expect(checkSpec({ chart: 'DivergingBar', label: 'L', data, left: ['baad'] }).warnings.join()).toContain('"baad"');
  });
});

describe('ranks and ranges', () => {
  const data = [['a', 5, 1], ['b', 3, 9], ['c', 1, 4]].flatMap(([series, p, q]) => [{ x: 'one', series, y: p }, { x: 'two', series, y: q }]);
  it('BumpChart works out places, either way round', () => {
    expect(build('BumpChart', { data }).table.rows).toEqual([['a', '1 (5)', '3 (1)'], ['b', '2 (3)', '1 (9)'], ['c', '3 (1)', '2 (4)']]);
    expect(build('BumpChart', { data, best: 'low' }).table.rows[0]).toEqual(['a', '3 (5)', '1 (1)']);
  });
  it('BumpChart breaks the line where an item is missing, and reports ties', () => {
    const gap = [...['x1', 'x2', 'x3', 'x4', 'x5'].map((x) => ({ x, series: 'a', y: 2 })), ...['x1', 'x2', 'x4', 'x5'].map((x) => ({ x, series: 'b', y: 1 }))];
    expect(build('BumpChart', { data: gap }).marks.filter((m) => m.type === 'line' && !m.chrome)).toHaveLength(3);
    expect(checkSpec({ chart: 'BumpChart', label: 'L', data: [{ x: 1, series: 'a', y: 2 }, { x: 1, series: 'b', y: 2 }] }).warnings.join()).toContain('tie');
  });
  it('IntervalPlot says which ranges are clear of the target', () => {
    const rows = [{ label: 'a', value: 2, low: 1.5, high: 3 }, { label: 'b', value: 1.1, low: 0.8, high: 1.6 }];
    const scene = build('IntervalPlot', { data: rows, target: 1, xScale: 'log' });
    expect(scene.summary).toContain('1 of them clear of 1');
    expect(scene.marks.filter((m) => m.type === 'point' && m.symbol === 'ring')).toHaveLength(1);
    expect(checkSpec({ chart: 'IntervalPlot', label: 'L', data: [{ label: 'a', value: 2, low: 3, high: 1 }] }).warnings.join()).toContain('right way round');
  });
});

describe('distributions', () => {
  it('CumulativePlot reads exact shares', () => {
    const scene = build('CumulativePlot', { data: [1, 2, 3, 4].map((value) => ({ value })), domain: [0, 5] });
    const at = (v: number) => scene.hits.reduce((a, b) => (Math.abs(b.x - v) < Math.abs(a.x - v) ? b : a));
    const [left, right] = [scene.hits[0].x, scene.hits.at(-1)!.x];
    expect(at(left + (right - left) * 0.5).rows[0].value).toBe('50%');
    expect(scene.hits.at(-1)!.rows[0].value).toBe('100%');
    expect(scene.table.rows[0]).toContain('2.5');
  });
  it('RidgelinePlot gives every group a row in order', () => {
    const ys = build('RidgelinePlot', byId('ridgeline-plot').props).hits.map((h) => h.y);
    expect(ys).toHaveLength(12);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  });
});

describe('trees', () => {
  it('IcicleChart puts children under their parent, filling it', () => {
    const { hits } = build('IcicleChart', { data: [{ label: 'a', children: [{ label: 'b', value: 3 }, { label: 'c', value: 1 }] }] });
    expect(hits[1].box![2] + hits[2].box![2]).toBeCloseTo(hits[0].box![2] - 1);
    expect(hits[1].box![1]).toBeGreaterThan(hits[0].box![1]);
  });
  it('TreeDiagram needs no values and centres a parent on its children', () => {
    const spec = { chart: 'TreeDiagram' as const, label: 'L', data: [{ label: 'a', children: [{ label: 'b' }, { label: 'c' }] }] };
    expect(checkSpec(spec).ok).toBe(true);
    const [a, b, c] = build('TreeDiagram', { data: spec.data }).hits;
    expect(a.y).toBeCloseTo((b.y + c.y) / 2);
  });
});

describe('map', () => {
  const square = (x: number, y: number, s: number) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
  const shapes = {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', id: 'a', properties: { name: 'Alpha', code: 'AA' }, geometry: { type: 'Polygon', coordinates: [square(0, 0, 4), square(1, 1, 2)] } },
      { type: 'Feature', id: 'b', properties: { name: 'Beta', code: 'BB' }, geometry: { type: 'MultiPolygon', coordinates: [[square(5, 0, 4)], [square(5, 5, 1)]] } },
    ],
  };
  const data = [{ id: 'a', value: 1 }, { id: 'b', value: 100 }];

  it('keeps holes open and every part of a region', () => {
    const scene = build('MapChart', { shapes, data, projection: 'flat' });
    expect(scene.marks.filter((m: Mark) => m.type === 'polygon')).toHaveLength(3);
    const alpha = scene.hits[0].polygon!;
    const xs = alpha.filter((_, i) => i % 2 === 0);
    const ys = alpha.filter((_, i) => i % 2 === 1);
    expect(pointInPolygon((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, alpha)).toBe(false);
    for (const h of scene.hits) expect(pointInPolygon(h.x, h.y + 0.01, h.polygon!)).toBe(true);
  });

  it('matches rows by any property, and says what does not match', () => {
    expect(checkSpec({ chart: 'MapChart', label: 'L', shapes, shapeKey: 'code', region: 'c', data: [{ c: 'AA', value: 1 }, { c: 'BB', value: 2 }] }).ok).toBe(true);
    expect(checkSpec({ chart: 'MapChart', label: 'L', shapes, data: [...data, { id: 'zz', value: 1 }] }).warnings.join()).toContain('"zz"');
    expect(checkSpec({ chart: 'MapChart', label: 'L', data }).errors.join()).toContain('`shapes`');
    expect(checkSpec({ chart: 'MapChart', label: 'L', shapes: { features: 3 }, data }).errors.join()).toContain('GeoJSON');
  });

  it('cuts several holes without losing area', () => {
    const flat = (ring: number[][]) => ring.slice(0, -1).flat();
    const outline = cutHoles(flat(square(0, 0, 10)), [flat(square(1, 1, 2)), flat(square(6, 1, 2)), flat(square(3, 6, 3))]);
    const t = triangulate(outline);
    let area = 0;
    for (let i = 0; i < t.length; i += 6) area += Math.abs(ringArea(t.slice(i, i + 6))) / 2;
    expect(area).toBeCloseTo(100 - 4 - 4 - 9);
    // Random round holes on a grid.
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 150; round++) {
      const holes: number[][] = [];
      for (let cell = 0; cell < 9; cell++) {
        if (random() < 0.4) continue;
        const n = 4 + Math.floor(random() * 9);
        holes.push(Array.from({ length: n }, () => 0.5 + random() * 0.7).flatMap((r, i) => [1.7 + (cell % 3) * 3.3 + r * Math.cos((i / n) * 6.2832), 1.7 + Math.floor(cell / 3) * 3.3 + r * Math.sin((i / n) * 6.2832)]));
      }
      const cut = triangulate(cutHoles(flat(square(0, 0, 10)), holes));
      let got = 0;
      for (let i = 0; i < cut.length; i += 6) got += Math.abs(ringArea(cut.slice(i, i + 6))) / 2;
      expect(got).toBeCloseTo(100 - holes.reduce((a, h) => a + Math.abs(ringArea(h)) / 2, 0), 3);
    }
  });
});

describe('packed circles', () => {
  const data = Array.from({ length: 6 }, (_, g) => ({ label: `g${g}`, children: Array.from({ length: 5 + g * 9 }, (_, i) => ({ label: `${i}`, value: 1 + ((i * 7 + g * 3) % 23) })) }));
  const { hits } = build('CirclePacking', { data });
  const depth = (t: string) => t.split(' / ').length;
  const [parents, leaves] = [hits.filter((h) => depth(h.title) === 1), hits.filter((h) => depth(h.title) === 2)];
  const apart = (a: (typeof hits)[0], b: (typeof hits)[0]) => Math.hypot(a.x - b.x, a.y - b.y);
  it('never overlap, and stay inside their parent and the chart', () => {
    for (const list of [parents, leaves]) list.forEach((a, i) => list.slice(i + 1).forEach((b) => expect(apart(a, b)).toBeGreaterThan(a.radius! + b.radius! - 0.01)));
    for (const leaf of leaves) {
      const parent = parents.find((p) => p.title === leaf.title.split(' / ')[0])!;
      expect(apart(leaf, parent) + leaf.radius!).toBeLessThan(parent.radius! + 0.01);
    }
    for (const p of parents) for (const [at, room] of [[p.x, 600], [p.y, 360]]) expect(at - p.radius! > -0.01 && at + p.radius! < room + 0.01).toBe(true);
  });
  it('have areas in step with their values', () => {
    const per = leaves.map((h) => h.radius! ** 2 / (h.amount as number));
    expect(Math.max(...per) / Math.min(...per)).toBeCloseTo(1, 5);
  });
});

describe('ArcDiagram', () => {
  it('keeps the order given, adds up repeats and tells there from back', () => {
    const data = [{ source: 'a', target: 'b', value: 1 }, { source: 'a', target: 'b', value: 2 }, { source: 'b', target: 'a', value: 5 }, { source: 'c', target: 'c', value: 9 }];
    const scene = build('ArcDiagram', { data, order: ['b', 'a', 'zzz'] });
    expect(scene.labels.map((l) => l.text)).toEqual(['b', 'a']);
    const [there, back] = [scene.hits.find((h) => h.title === 'a to b')!, scene.hits.find((h) => h.title === 'b to a')!];
    expect(there.amount).toBe(3);
    expect(Math.abs(there.y - back.y)).toBeGreaterThan(5);
    expect(scene.warnings!.join()).toContain('added together');
    expect(scene.warnings!.join()).toContain('itself');
  });
});

describe('HorizonChart', () => {
  const data = [-20, -5, 0, 10, 30, null, 30, 12].map((y, x) => ({ x, y }));
  const scene = build('HorizonChart', { data, bands: 3 });
  const bands = scene.marks.filter((m) => m.type === 'band');
  it('fills a band to the top exactly where the value passes it', () => {
    const lowest = bands.find((b) => b.key === '/0/0')!;
    const tops = lowest.top.filter((_, i) => i % 2);
    expect(lowest.fill).toMatch(/^div:0\.[67]/);
    // From 0 at x=2 to 10 at x=3: a 10-step band is full from there on.
    const x = scene.hits.map((h) => h.x);
    const full = lowest.top.filter((v, i) => i % 2 === 0 && lowest.top[i + 1] === Math.min(...tops));
    expect(Math.min(...full)).toBeCloseTo(x[3]);
  });
  it('breaks at a missing value, names every band in the legend, and says so in numbers', () => {
    expect(new Set(bands.map((b) => b.key!.split('/')[1]))).toEqual(new Set(['0', '1']));
    expect(scene.legend!.map((l) => l.label)).toContain('20 to 30');
    expect(scene.legend!.map((l) => l.label)).toContain('-20 to -10'.replaceAll('-', scene.legend![0].label.startsWith('-') ? '-' : '−'));
    expect(scene.hits).toHaveLength(7);
  });
});

describe('UpSetPlot', () => {
  it('counts exact combinations, whichever way round they are written', () => {
    const scene = build('UpSetPlot', { data: [{ sets: ['a', 'b'] }, { sets: ['b', 'a'] }, { sets: ['a'] }, { sets: [] }, { sets: ['c', 'c'] }] });
    const said = new Map(scene.hits.map((h) => [h.title, h.rows[0].value]));
    expect(said.get('a and b')).toBe('2');
    expect(said.get('a only')).toBe('1');
    expect(said.get('a')).toBe('3');
    expect(said.get('c')).toBe('1');
    expect(scene.warnings!.join()).toContain('in no set');
  });
  it('says what it does not draw', () => {
    const data = Array.from({ length: 5 }, (_, i) => ({ sets: [`s${i}`], n: i + 1 }));
    const scene = build('UpSetPlot', { data, value: 'n', limit: 2 });
    expect(scene.warnings!.join()).toContain('3 smaller combinations');
    expect(scene.table.rows).toHaveLength(10);
  });
});

describe('ScatterMatrix', () => {
  it('draws each pair once and writes its correlation', () => {
    const data = [1, 2, 3, 4].map((a) => ({ a, b: -2 * a, c: a % 2 }));
    const scene = build('ScatterMatrix', { data, dimensions: ['a', 'b', 'c'] });
    expect(scene.panels).toHaveLength(3);
    expect(scene.hits).toHaveLength(12);
    expect(scene.panels![0].title).toContain('−1.00');
    expect(scene.summary).toContain('a and b go together most closely');
  });
});

describe('TernaryPlot', () => {
  it('puts a whole at its corner and an even split in the middle, whatever the units', () => {
    const scene = build('TernaryPlot', { data: [{ a: 7, b: 0, c: 0 }, { a: 0, b: 2, c: 0 }, { a: 0, b: 0, c: 1 }, { a: 9, b: 9, c: 9 }, { a: -1, b: 1, c: 1 }] });
    const [a, b, c, even] = scene.hits;
    expect(a.y).toBeLessThan(b.y);
    expect(b.x).toBeLessThan(c.x);
    expect(even.x).toBeCloseTo((a.x + b.x + c.x) / 3);
    expect(even.y).toBeCloseTo((a.y + b.y + c.y) / 3);
    expect(scene.warnings!.join()).toContain('1 row is left out');
  });
});

describe('VectorField', () => {
  it('points arrows the way the numbers do, with the head at the far end', () => {
    const scene = build('VectorField', { data: [{ x: 0, y: 0, u: 0, v: 3 }, { x: 1, y: 1, u: -1, v: 0 }, { x: 2, y: 0, u: 0, v: 0 }] });
    expect(scene.hits.map((h) => h.rows[1].value)).toEqual(['up', 'left', 'nowhere']);
    const head = scene.marks.find((m): m is PolygonMark => m.type === 'polygon')!;
    expect(head.points[1]).toBeLessThan(scene.hits[0].y);
  });
});

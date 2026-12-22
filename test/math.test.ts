import { describe, expect, it } from 'vitest';
import { forceLayout, squarify } from '../src/charts/hierarchy';
import { bins, dateString, dayNumber, density, linear, niceDomain, quantile, ticks, weekday } from '../src/core/math';
import { pack, SHAPE_FLOATS, VERTEX_FLOATS } from '../src/gpu/pack';
import { arcBand, pointInPolygon, thinPolyline, triangulate } from '../src/marks/geometry';
import { lineDef, calendarDef, barDef } from '../src';

const ctx = { width: 600, height: 200, view: { yaw: 0, pitch: 0 }, metrics: { lineWidth: 2, radius: 3, pointSize: 3, fontSize: 11, measure: (t: string) => t.length * 6 } };

const area = (t: number[]) => {
  let total = 0;
  for (let i = 0; i < t.length; i += 6) total += Math.abs((t[i + 2] - t[i]) * (t[i + 5] - t[i + 1]) - (t[i + 4] - t[i]) * (t[i + 3] - t[i + 1])) / 2;
  return total;
};

describe('scales', () => {
  it('maps and inverts', () => {
    const s = linear([-10, 10], [0, 200]);
    expect(s(0)).toBe(100);
    expect(s.invert(150)).toBe(5);
  });
  it('rounds domains, including negative and flat ones', () => {
    expect(niceDomain([-7, 93])).toEqual([-20, 100]);
    expect(niceDomain([5, 5])[0]).toBeLessThan(5);
    expect(niceDomain([0, 0])).toEqual([-1, 1]);
  });
  it('gives clean ticks without float noise', () => {
    expect(ticks([0, 1], 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  });
});

describe('dates', () => {
  it('round trips across a leap day', () => {
    expect(dateString(dayNumber('2024-02-28') + 1)).toBe('2024-02-29');
    expect(weekday(dayNumber('2026-12-08'))).toBe(2);
  });
});

describe('statistics', () => {
  it('interpolates quantiles', () => expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5));
  it('counts every value into a bin', () => expect(bins([1, 2, 2, 9, 10], 5).reduce((n, b) => n + b.count, 0)).toBe(5));
  it('densities integrate to about one', () => {
    const at = Array.from({ length: 400 }, (_, i) => -20 + i * 0.1);
    expect(density([1, 2, 3, 4], at).reduce((a, b) => a + b * 0.1, 0)).toBeCloseTo(1, 2);
  });
});

describe('geometry', () => {
  it('triangulates a concave shape without losing area', () => {
    const ell = [0, 0, 20, 0, 20, 10, 10, 10, 10, 20, 0, 20];
    expect(area(triangulate(ell))).toBeCloseTo(300);
    expect(area(triangulate([...ell].reverse().map((_, i, a) => a[i % 2 ? i - 1 : i + 1])))).toBeCloseTo(300);
  });
  it('tests points against outlines', () => {
    const { top, bottom } = arcBand(0, 0, 5, 10, 0, Math.PI);
    expect(top).toHaveLength(bottom.length);
    expect(pointInPolygon(1, 1, [0, 0, 4, 0, 4, 4, 0, 4])).toBe(true);
    expect(pointInPolygon(5, 1, [0, 0, 4, 0, 4, 4, 0, 4])).toBe(false);
  });
  it('treemap rectangles fill the box', () => {
    const boxes = squarify([6, 6, 4, 3, 2, 2, 1], [0, 0, 600, 400]);
    expect(boxes.reduce((a, b) => a + b[2] * b[3], 0)).toBeCloseTo(240000);
    for (const [x, y, w, h] of boxes) expect(x + w <= 600.001 && y + h <= 400.001 && x >= 0 && y >= 0).toBe(true);
  });
  it('force layout is repeatable', () => expect(forceLayout(5, [[0, 1], [1, 2]])).toEqual(forceLayout(5, [[0, 1], [1, 2]])));
});

describe('gpu packing', () => {
  it('keeps draw order across pipelines', () => {
    const base = { patternId: 0, fillRGBA: [1, 1, 1, 1] as [number, number, number, number] };
    const packed = pack([
      { type: 'rect', x: 0, y: 0, w: 5, h: 5, ...base },
      { type: 'polygon', points: [0, 0, 5, 0, 5, 5], ...base },
      { type: 'point', x: 1, y: 1, r: 2, ...base },
    ]);
    expect(packed.batches).toEqual([
      { mesh: false, first: 0, count: 1 },
      { mesh: true, first: 0, count: 3 },
      { mesh: false, first: 1, count: 1 },
    ]);
    expect(packed.shapes).toHaveLength(2 * SHAPE_FLOATS);
    expect(packed.vertices).toHaveLength(3 * VERTEX_FLOATS);
  });
});

describe('chart behaviour', () => {
  const lines = (data: unknown[]) => lineDef.build({ label: 't', data } as never, ctx).marks.filter((m) => m.type === 'line' && !m.chrome && m.stroke?.startsWith('series'));

  it('breaks a line at a missing day and at a null', () => {
    const d = (n: number, y: number | null = n) => ({ x: `2025-01-${String(n).padStart(2, '0')}`, y });
    expect(lines([d(1), d(2), d(3), d(4), d(5)])).toHaveLength(1);
    expect(lines([d(1), d(2), d(6), d(7)])).toHaveLength(2);
    expect(lines([d(1), d(2), d(3, null), d(4), d(5)])).toHaveLength(2);
  });

  it('keeps negative values inside the plot', () => {
    const scene = lineDef.build({ label: 't', data: [{ x: 1, y: -40 }, { x: 2, y: -5 }, { x: 3, y: 12 }] } as never, ctx);
    for (const hit of scene.hits) {
      expect(hit.y).toBeGreaterThanOrEqual(0);
      expect(hit.y).toBeLessThanOrEqual(200);
    }
  });

  it('draws negative bars downward from zero', () => {
    const rects = barDef.build({ label: 't', data: [{ x: 'a', y: 10 }, { x: 'b', y: -10 }] } as never, ctx).marks.filter((m) => m.type === 'rect');
    const [up, down] = rects as { y: number; h: number }[];
    expect(up.y + up.h).toBeCloseTo(down.y);
  });

  it('covers a chosen date range on the calendar', () => {
    const scene = calendarDef.build({ label: 't', data: [{ date: '2025-01-05', value: 3 }], start: '2025-01-01', end: '2025-01-31', weekStart: 0 } as never, ctx);
    expect(scene.hits).toHaveLength(31);
    expect(scene.table.rows).toEqual([['2025-01-05', '3']]);
  });
});

describe('thinPolyline', () => {
  const line = (n: number) => Array.from({ length: n }, (_, i) => [(i / n) * 800, Math.sin(i / 37) * 100 + (i % 13)]).flat();
  it('keeps at most four points per pixel column, with every column extreme', () => {
    const points = line(200_000);
    const thin = thinPolyline(points);
    expect(thin.length / 2).toBeLessThanOrEqual(4 * 801);
    for (let c = 0; c < 800; c += 97) {
      const ys = (p: number[]) => p.filter((_, i) => i % 2 === 1 && Math.floor(p[i - 1]) === c);
      expect(Math.min(...ys(thin))).toBe(Math.min(...ys(points)));
      expect(Math.max(...ys(thin))).toBe(Math.max(...ys(points)));
    }
    for (let i = 2; i < thin.length; i += 2) expect(thin[i]).toBeGreaterThanOrEqual(thin[i - 2]);
  });
  it('leaves short lines and lines that turn back alone', () => {
    const short = line(500);
    expect(thinPolyline(short)).toBe(short);
    const back = [...line(10_000), 0, 0];
    expect(thinPolyline(back)).toBe(back);
  });
});

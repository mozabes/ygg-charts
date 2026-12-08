import { describe, expect, it } from 'vitest';
import { samples } from '../src/catalog/samples';
import type { BuildContext, Scene } from '../src/core/types';
import { pack } from '../src/gpu/pack';
import type { Mark, ResolvedMark } from '../src/marks/types';
import * as core from '../src/core';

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

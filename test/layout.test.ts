/** Every chart with awkward data: nothing invalid, nothing off the edge, no label on top of another. */
import { describe, expect, it } from 'vitest';
import { samples } from '../src/catalog/samples';
import { buildScene, chartHeight } from '../src/core/build';
import { textWidth } from '../src/core/palette';
import type { Label, Scene } from '../src/core/types';

type Props = Record<string, any>;
const isRow = (d: unknown): d is Props => typeof d === 'object' && d !== null && !Array.isArray(d);
const FIXED = new Set(['x', 'date', 'id']);

const eachNumber = (f: (v: number) => number | null) => (p: Props): Props => {
  const visit = (d: any): any =>
    typeof d === 'number' ? f(d) : Array.isArray(d) ? d.map(visit) : isRow(d) ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, FIXED.has(k) || typeof v === 'string' ? v : visit(v)])) : d;
  return { ...p, data: p.data?.map(visit), ...(typeof p.value === 'number' ? { value: f(p.value) } : {}), target: undefined };
};
const eachName = (g: (s: string) => string) => (p: Props): Props => {
  const visit = (d: any): any => (Array.isArray(d) ? d.map(visit) : isRow(d) ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'string' && k !== 'id' && !/^\d{4}-/.test(v) ? g(v) : Array.isArray(v) ? visit(v) : v])) : d);
  return { ...p, data: p.data?.map(visit), left: p.left?.map(g), middle: p.middle && g(p.middle), highlight: p.highlight?.map(g) };
};

const cases: Record<string, (p: Props) => Props> = {
  'as they are': (p) => p,
  'long names': eachName((s) => `${s} and the surrounding districts`),
  'equal values': eachNumber(() => 7),
  zeros: eachNumber(() => 0),
  'negative values': eachNumber((v) => -Math.abs(v)),
  'huge values': eachNumber((v) => v * 1e9),
  'tiny values': eachNumber((v) => v * 1e-6),
  'values far from zero': eachNumber((v) => 1e6 + v * 1e-3),
  'one row': (p) => ({ ...p, data: p.data?.slice(0, 1) }),
  'missing values': (p) => ({ ...p, data: p.data?.map((d: unknown, i: number) => (i % 3 || !isRow(d) || d.children ? d : Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'number' ? null : v])))) }),
};

function box(l: Label): [number, number, number, number] {
  const size = l.kind === 'title' ? 22 : 11;
  const w = Math.min(textWidth(l.text, size), l.maxWidth ?? Infinity);
  const x = l.x - (l.anchor === 'end' ? w : l.anchor === 'middle' ? w / 2 : 0);
  const y = l.y - (l.baseline === 'bottom' ? size : l.baseline === 'top' ? 0 : size / 2);
  return [x, y, x + w, y + size];
}

function problems(scene: Scene, width: number, height: number): string[] {
  const found: string[] = [];
  const text = JSON.stringify([scene.marks, scene.labels, scene.hits.map((h) => [h.x, h.y, h.title, h.rows]), scene.table.rows, scene.summary], (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'NaN' : v));
  if (/NaN|undefined|Infinity/.test(text)) found.push('an invalid number');
  const boxes = scene.labels.map(box);
  boxes.forEach((a, i) => {
    if (a[0] < -3 || a[1] < -3 || a[2] > width + 3 || a[3] > height + 3) found.push(`"${scene.labels[i].text}" runs off the edge`);
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 2 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 3) found.push(`"${scene.labels[i].text}" overlaps "${scene.labels[j].text}"`);
    }
  });
  for (const m of scene.marks) {
    const points = m.type === 'rect' ? [m.x, m.y, m.x + m.w, m.y + m.h] : m.type === 'point' ? [m.x, m.y] : m.type === 'band' ? [...m.top, ...m.bottom] : m.points;
    if (points.some((v, i) => v < -8 || v > (i % 2 ? height : width) + 8) || (m.type === 'rect' && (m.w < 0 || m.h < 0))) found.push(`a ${m.type} outside the plot`);
  }
  return [...new Set(found)].slice(0, 4);
}

describe.each(Object.entries(cases))('with %s', (_, change) => {
  it.each(samples.flatMap((s) => [300, 700].map((width) => [s.name, width, s] as const)))('%s lays out cleanly at %i px', (_name, width, s) => {
    const props = change(s.props) as never;
    const height = chartHeight(s.def, props, width);
    const scene = buildScene(s.def, props, { width, height, view: { yaw: -0.6, pitch: 0.5 }, metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: 11, measure: (t) => textWidth(t, 11) } });
    expect(problems(scene, width, height)).toEqual([]);
  });
});

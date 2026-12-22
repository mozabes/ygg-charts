/** How sets overlap, past the three a Venn diagram can show. */
import { bandAxisX, emptyScene, plotArea, valueFrame } from '../core/frame';
import { accessor, formatNumber, maxOf, num, sum, unique, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import type { Mark } from '../marks/types';
import { describe, seriesColor } from './shared';

export interface UpSetProps<T = any> extends CommonProps {
  /** One row per thing, or per combination with its count. */
  data: T[];
  /** Reads the list of sets a row is in. Default `"sets"`. */
  sets?: Accessor<T>;
  /** Reads how many things a row stands for. Default: one. */
  value?: Accessor<T>;
  /** The most combinations to draw, largest first. Default 12. */
  limit?: number;
  formatValue?: (v: number) => string;
}

const setsOf = (v: unknown): string[] => unique((Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]).map(String));

function buildUpSet(props: UpSetProps, ctx: BuildContext): Scene {
  const getSets = accessor(props.sets, 'sets');
  const getValue = props.value === undefined ? null : accessor(props.value, 'value');
  const format = props.formatValue ?? formatNumber;
  const totals = new Map<string, number>();
  const found = new Map<string, { sets: string[]; v: number; data: unknown[] }>();
  let loose = 0;
  let unread = 0;
  (props.data ?? []).forEach((d, i) => {
    const sets = setsOf(getSets(d, i));
    const v = getValue ? num(getValue(d, i)) : 1;
    if (v === null || v < 0) return void unread++;
    if (!sets.length) return void loose++;
    for (const s of sets) totals.set(s, (totals.get(s) ?? 0) + v);
    const key = [...sets].sort().join('\u0000');
    const old = found.get(key);
    if (old) {
      old.v += v;
      old.data.push(d);
    } else found.set(key, { sets, v, data: [d] });
  });
  const all = [...found.values()].filter((c) => c.v > 0).sort((a, b) => b.v - a.v || a.sets.length - b.sets.length);
  const warnings = [
    ...(loose ? [`${loose} row${loose === 1 ? ' is' : 's are'} in no set and left out.`] : []),
    ...(unread ? [`${unread} row${unread === 1 ? ' has' : 's have'} no count of zero or more and ${unread === 1 ? 'is' : 'are'} left out.`] : []),
  ];
  if (!all.length) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const shown = all.slice(0, Math.max(1, props.limit ?? 12));
  const more = all.length - shown.length;
  const names = [...totals].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const title = (sets: string[]) => {
    const list = names.filter((n) => sets.includes(n));
    return list.length === 1 ? `${list[0]} only` : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  };

  // Names and set sizes on the left, the combinations' bars above their dots.
  const nameRoom = Math.min(ctx.width * 0.22, maxOf(names.map((n) => ctx.metrics.measure(n))) + 10);
  const barRoom = Math.min(90, ctx.width * 0.16);
  const left = nameRoom + barRoom + 10;
  const row = Math.min(26, (ctx.height * 0.55) / names.length);
  const below = row * names.length + 10;
  const frame = valueFrame({ ...ctx, width: ctx.width - left }, { y: { data: [0, shown[0].v], zero: true, format: props.formatValue }, bottom: below, right: 2, top: ctx.metrics.fontSize + 6 });
  const shift = left;
  const plot = plotArea(ctx, { left: left + frame.plot.left, right: 2, top: frame.plot.top, bottom: below });
  const { step, center } = bandAxisX(plot, shown.map(() => ''), ctx);
  const marks: Mark[] = frame.marks.map((m) => (m.type === 'line' ? { ...m, points: m.points.map((p, i) => (i % 2 ? p : p + shift)) } : m));
  const labels: Label[] = frame.labels.map((l) => ({ ...l, x: l.x + shift }));
  const hits: Hit[] = [];
  const y = (i: number) => plot.bottom + 10 + row * (i + 0.5);
  const largest = maxOf(totals.values());
  const right = nameRoom + barRoom;
  names.forEach((name, i) => {
    const total = totals.get(name)!;
    const w = Math.max(1, (total / largest) * barRoom);
    if (i % 2 === 0) marks.push({ type: 'rect', x: plot.left, y: y(i) - row / 2, w: plot.width, h: row, fill: 'grid', opacity: 0.35, chrome: true });
    marks.push({ type: 'rect', x: right - w, y: y(i) - row * 0.3, w, h: row * 0.6, radius: ctx.metrics.radius / 2, fill: 'muted', key: `set/${name}` });
    labels.push({ x: nameRoom - 8, y: y(i), text: name, anchor: 'end', baseline: 'middle', kind: 'label', maxWidth: nameRoom - 8 });
  });
  const r = Math.min(6, row * 0.3, step * 0.3);
  const wide = Math.min(step * 0.66, 34);
  shown.forEach((c, i) => {
    const x = center(i);
    const top = frame.y(c.v);
    const key = [...c.sets].sort().join('/');
    marks.push({ type: 'rect', x: x - wide / 2, y: top, w: wide, h: Math.max(1, plot.bottom - top), radius: ctx.metrics.radius, fill: seriesColor(0), series: 0, value: c.v / shown[0].v, from: 'bottom', key });
    const inside = names.flatMap((n, k) => (c.sets.includes(n) ? [k] : []));
    names.forEach((_, k) => inside.includes(k) || marks.push({ type: 'point', x, y: y(k), r, fill: 'grid', chrome: true }));
    if (inside.length > 1) marks.push({ type: 'line', points: [x, y(inside[0]), x, y(inside[inside.length - 1])], width: 2, stroke: 'ink', key: `${key}/line` });
    for (const k of inside) marks.push({ type: 'point', x, y: y(k), r, fill: 'ink', key: `${key}/${names[k]}` });
    if (ctx.metrics.measure(format(c.v)) <= step) labels.push({ x, y: top - 3, text: format(c.v), anchor: 'middle', baseline: 'bottom', kind: 'value' });
    hits.push({ x, y: top, box: [x - step / 2, plot.top, step, ctx.height - plot.top], title: title(c.sets), amount: c.v, rows: [{ label: 'In exactly these', value: format(c.v), color: seriesColor(0) }], datum: c.data.length === 1 ? c.data[0] : c.data });
  });
  names.forEach((name, i) => hits.push({ x: right, y: y(i), box: [0, y(i) - row / 2, right, row], title: name, rows: [{ label: 'In this set', value: format(totals.get(name)!) }], datum: name }));
  if (more) warnings.push(`${more} smaller combination${more === 1 ? ' is' : 's are'} in the table but not drawn. \`limit\` sets how many are.`);
  return {
    marks,
    labels,
    hits,
    table: { columns: ['Combination', 'Count'], rows: [...all.map((c) => [title(c.sets), format(c.v)]), ...names.map((n) => [`All of ${n}`, format(totals.get(n)!)])] },
    summary: describe(props.label, names.length, 'set', `, ${format(sum(all.map((c) => c.v)))} in all, in ${all.length} combination${all.length === 1 ? '' : 's'}. The largest is ${title(all[0].sets)}, ${format(all[0].v)}${more ? `. ${more} smaller one${more === 1 ? ' is' : 's are'} not drawn` : ''}`),
    warnings,
  };
}

export const upsetDef: ChartDef<UpSetProps> = { name: 'UpSetPlot', build: buildUpSet, defaultHeight: 340 };

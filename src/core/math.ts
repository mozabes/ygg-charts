/** Scales, ticks, dates and statistics. Pure functions, no DOM. */

export type Accessor<T, V = unknown> = keyof T | ((d: T, i: number) => V);

export function accessor<T>(a: Accessor<T> | undefined, fallback: string): (d: T, i: number) => unknown {
  if (typeof a === 'function') return a;
  const key = (a ?? fallback) as keyof T;
  return (d) => d[key];
}

/** A finite number, or null for anything that should be treated as missing. */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function extent(values: Iterable<number | null>): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v === null || !Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo <= hi ? [lo, hi] : null;
}

export interface Linear {
  (v: number): number;
  domain: [number, number];
  range: [number, number];
  invert(px: number): number;
}

export function linear(domain: [number, number], range: [number, number]): Linear {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  const scale = ((v: number) => (span === 0 ? (r0 + r1) / 2 : r0 + ((v - d0) / span) * (r1 - r0))) as Linear;
  scale.domain = domain;
  scale.range = range;
  scale.invert = (px) => (r1 === r0 ? d0 : d0 + ((px - r0) / (r1 - r0)) * span);
  return scale;
}

export function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / power;
  return (f >= 7.5 ? 10 : f >= 3.5 ? 5 : f >= 1.5 ? 2 : 1) * power;
}

const tidy = (v: number) => Number(v.toPrecision(12));

/** Widen a domain to round numbers. A flat domain gets room around its single value. */
export function niceDomain(domain: [number, number], count = 5): [number, number] {
  let [lo, hi] = domain;
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.5 || 1;
    lo -= pad;
    hi += pad;
  }
  const step = niceStep(hi - lo, count);
  return [tidy(Math.floor(lo / step) * step), tidy(Math.ceil(hi / step) * step)];
}

export function ticks(domain: [number, number], count = 5): number[] {
  const [lo, hi] = domain;
  if (!(hi > lo)) return [lo];
  const step = niceStep(hi - lo, count);
  const out: number[] = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) out.push(tidy(i * step));
  return out;
}

export function formatNumber(v: number): string {
  const abs = Math.abs(v);
  const text =
    abs >= 1e9 ? `${trim(v / 1e9)}B` : abs >= 1e6 ? `${trim(v / 1e6)}M` : abs >= 1e4 ? `${trim(v / 1e3)}k` : trim(v);
  return text.replace('-', '−');
}

function trim(v: number): string {
  const abs = Math.abs(v);
  const digits = abs >= 100 || Number.isInteger(v) ? 0 : abs >= 10 ? 1 : 2;
  return String(Number(v.toFixed(digits)));
}

/* ---- dates: YYYY-MM-DD strings, handled in UTC so no time zone can shift a day ---- */

const DAY = 86_400_000;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Whole days since 1970-01-01. */
export function dayNumber(date: string): number {
  return Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / DAY);
}

export function dateString(day: number): string {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

export const weekday = (day: number) => (((day + 4) % 7) + 7) % 7;

export function formatDate(date: string, withYear = false): string {
  const text = `${+date.slice(8, 10)} ${MONTHS[+date.slice(5, 7) - 1]}`;
  return withYear ? `${text} ${date.slice(0, 4)}` : text;
}

/** Round tick positions for a range of day numbers. */
export function dateTicks(domain: [number, number], count: number): { day: number; label: string }[] {
  const [lo, hi] = domain;
  const span = hi - lo;
  const out: { day: number; label: string }[] = [];
  if (span <= count * 31) {
    const step = [1, 2, 7, 14, 28].find((s) => span / s <= count) ?? 31;
    for (let d = lo; d <= hi; d += step) out.push({ day: d, label: formatDate(dateString(d)) });
    return out;
  }
  const months = span / 30.44;
  const step = [1, 2, 3, 6, 12, 24, 60, 120].find((s) => months / s <= count) ?? 240;
  const first = new Date(lo * DAY);
  let y = first.getUTCFullYear();
  let m = first.getUTCMonth();
  for (;;) {
    const day = Math.round(Date.UTC(y, m, 1) / DAY);
    if (day > hi) break;
    if (day >= lo && (y * 12 + m) % step === 0) {
      out.push({ day, label: step >= 12 || m === 0 ? String(y) : MONTHS[m] });
    }
    if (++m > 11) {
      m = 0;
      y++;
    }
  }
  return out;
}

/* ---- statistics ---- */

/** Quantile of an already sorted list, interpolating between neighbours. */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export interface Bin {
  x0: number;
  x1: number;
  count: number;
}

export function bins(values: number[], count?: number, domain?: [number, number]): Bin[] {
  const range = domain ?? extent(values);
  if (!range || !values.length) return [];
  const wanted = count ?? Math.min(40, Math.ceil(Math.log2(values.length) + 1));
  const [lo, hi] = niceDomain(range, wanted);
  const step = niceStep(hi - lo, wanted);
  const n = Math.max(1, Math.round((hi - lo) / step));
  const out = Array.from({ length: n }, (_, i) => ({ x0: tidy(lo + i * step), x1: tidy(lo + (i + 1) * step), count: 0 }));
  for (const v of values) {
    if (v < lo || v > hi) continue;
    out[Math.min(n - 1, Math.floor((v - lo) / step + 1e-9))].count++;
  }
  return out;
}

/** Gaussian kernel density estimate, sampled at `at`. Bandwidth by Silverman's rule. */
export function density(values: number[], at: number[], bandwidth?: number): number[] {
  const n = values.length;
  if (!n) return at.map(() => 0);
  const sorted = [...values].sort((a, b) => a - b);
  const mean = sum(values) / n;
  const sd = Math.sqrt(sum(values.map((v) => (v - mean) ** 2)) / Math.max(1, n - 1));
  const iqr = (quantile(sorted, 0.75) - quantile(sorted, 0.25)) / 1.34;
  const h = bandwidth ?? (0.9 * (Math.min(sd, iqr || sd) || 1)) / Math.pow(n, 0.2);
  const k = 1 / (n * h * Math.sqrt(2 * Math.PI));
  return at.map((x) => {
    let total = 0;
    for (const v of values) total += Math.exp(-0.5 * ((x - v) / h) ** 2);
    return total * k;
  });
}

export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export const linspace = (a: number, b: number, n: number) => range(n).map((i) => a + ((b - a) * i) / Math.max(1, n - 1));

/** Values in first-seen order. */
export function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

/** Largest value, or -Infinity for none. `Math.max(...values)` overflows the stack on big arrays. */
export function maxOf(values: Iterable<number>): number {
  let m = -Infinity;
  for (const v of values) if (v > m) m = v;
  return m;
}

/** Smallest value, or Infinity for none. */
export function minOf(values: Iterable<number>): number {
  let m = Infinity;
  for (const v of values) if (v < m) m = v;
  return m;
}

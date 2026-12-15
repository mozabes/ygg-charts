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

const minus = (text: string) => text.replace('-', '−');

/** Digits kept after the point: at least two places, and at least `significant` digits for small values. */
const places = (abs: number, significant = 4) => (abs === 0 ? 0 : Math.min(20, Math.max(2, significant - 1 - Math.floor(Math.log10(abs)))));

/** Thousands separators from 10,000 up, so years and other four-digit numbers stay plain. */
function grouped(text: string, from = 5): string {
  const [whole, part] = text.split('.');
  const digits = whole.replace('-', '').length;
  const body = digits >= from ? whole.replace(/\B(?=(\d{3})+$)/g, ',') : whole;
  return part ? `${body}.${part}` : body;
}

/**
 * A value as a reader should see it in a readout, a label or the table: never shortened to `12.3k`, and a
 * small value keeps its leading digits instead of becoming 0.
 */
export function formatNumber(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e15 || (abs > 0 && abs < 1e-6)) return minus(String(Number(v.toPrecision(4))));
  return minus(grouped(String(plain(v, places(abs)))));
}

/** `toFixed` without trailing zeros, and never in exponent form. */
function plain(v: number, digits: number): string {
  const text = v.toFixed(digits);
  return text.includes('.') ? text.replace(/\.?0+$/, '').replace(/^-0$/, '0') : text;
}

const UNITS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']];

/** Four significant digits with a k, M, B or T from 10,000 up. */
export function formatCompact(v: number): string {
  const abs = Math.abs(v);
  const [unit, suffix] = abs >= 1e4 ? UNITS.find(([u]) => abs >= u)! : [1, ''];
  if (unit === 1) return formatNumber(v);
  return minus(`${Number((v / unit).toPrecision(4))}${suffix}`);
}

/** One way of writing every tick on an axis, with enough digits that no two ticks read the same. */
export function axisFormat(values: number[]): (v: number) => string {
  const top = maxOf(values.map(Math.abs));
  const digits = (unit: number) => {
    for (let d = 0; d < 15; d++) if (values.every((v) => Math.abs(Number((v / unit).toFixed(d)) - v / unit) <= Math.abs(v / unit) * 1e-9)) return d;
    return 15;
  };
  const [unit, suffix] = top >= 1e4 && top < 1e15 ? UNITS.find(([u]) => top >= u)! : [1, ''];
  if (top >= 1e15) return (v) => minus(String(Number(v.toPrecision(6))));
  if (unit > 1 && digits(unit) <= 2) return (v) => (v === 0 ? '0' : minus(`${plain(v / unit, 2)}${suffix}`));
  const d = digits(1);
  return (v) => minus(grouped(plain(v, d)));
}

export interface NumberStyle {
  /** An ISO code such as `"USD"`. */
  currency?: string;
  /** 0.42 is written 42%. */
  percent?: boolean;
  /** 12345 is written 12.35k. */
  compact?: boolean;
  /** Digits after the point. */
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

/** How to write numbers, as plain data: `"percent"`, `"compact"`, `"integer"`, a currency code, or the parts. */
export type NumberFormat = string | NumberStyle;

export function numberFormat(format: NumberFormat): (v: number) => string {
  const style: NumberStyle =
    typeof format !== 'string'
      ? format
      : format === 'percent'
        ? { percent: true }
        : format === 'compact'
          ? { compact: true }
          : format === 'integer'
            ? { decimals: 0 }
            : { currency: format };
  const { currency, percent, compact, decimals, prefix = '', suffix = '' } = style;
  if (currency !== undefined && !/^[a-z]{3}$/i.test(currency)) {
    throw new Error(`"${currency}" is not a number format. Use "percent", "compact", "integer", a currency code such as "USD", or { currency, percent, compact, decimals, prefix, suffix }.`);
  }
  // The symbol alone; the digits are written the same way everywhere.
  const symbol = currency
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), currencyDisplay: 'narrowSymbol' }).formatToParts(1).find((p) => p.type === 'currency')!.value
    : '';
  const sign = symbol.length > 1 && /^[A-Z]+$/.test(symbol) ? `${symbol} ` : symbol;
  return (raw) => {
    const v = percent ? raw * 100 : raw;
    const abs = Math.abs(v);
    const cents = currency && abs >= 0.01 && !Number.isInteger(Number(abs.toFixed(2))) ? 2 : undefined;
    const fixed = decimals ?? (compact && abs >= 1e4 ? undefined : cents);
    let text: string;
    if (compact && abs >= 1e4) {
      const [unit, letter] = UNITS.find(([u]) => abs >= u)!;
      text = `${decimals === undefined ? Number((abs / unit).toPrecision(4)) : (abs / unit).toFixed(decimals)}${letter}`;
    } else if (fixed !== undefined) text = grouped(abs.toFixed(fixed), 4);
    // An amount or a count is never a year, so it takes separators from 1,000.
    else text = formatNumber(currency && abs >= 0.01 ? Number(abs.toFixed(2)) : abs).replace(/^(\d)(\d{3})(?=$|\.)/, '$1,$2');
    const negative = v < 0 && /[1-9]/.test(text);
    return `${negative ? '−' : ''}${prefix}${sign}${text}${percent ? '%' : ''}${suffix}`;
  };
}

/* ---- logarithmic scales ---- */

export function logScale(domain: [number, number], range: [number, number]): Linear {
  const inner = linear([Math.log10(domain[0]), Math.log10(domain[1])], range);
  const scale = ((v: number) => inner(Math.log10(v))) as Linear;
  scale.domain = domain;
  scale.range = range;
  scale.invert = (px) => Math.pow(10, inner.invert(px));
  return scale;
}

/** Widen a positive domain to 1, 2 or 5 times a power of ten. */
export function niceLogDomain([lo, hi]: [number, number]): [number, number] {
  const round = (v: number, up: boolean) => {
    const power = Math.pow(10, Math.floor(Math.log10(v) + 1e-9));
    const f = v / power;
    const step = up ? [1, 2, 5, 10].find((s) => f <= s * (1 + 1e-9))! : [5, 2, 1].find((s) => f >= s * (1 - 1e-9))!;
    return tidy(step * power);
  };
  const out: [number, number] = [round(lo, false), round(hi, true)];
  return out[0] < out[1] ? out : [tidy(out[0] / 10), tidy(out[1] * 10)];
}

export function logTicks([lo, hi]: [number, number], count = 5): number[] {
  const decades = Math.log10(hi / lo);
  if (decades < 0.7) return ticks([lo, hi], count).filter((v) => v > 0);
  const inside = (v: number) => v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9);
  const out: number[] = [];
  const every = Math.max(1, Math.ceil(decades / Math.max(1, count)));
  const steps = decades <= count / 3 ? [1, 2, 5] : [1];
  for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++) {
    if (p % every) continue;
    for (const s of steps) if (inside(s * Math.pow(10, p))) out.push(tidy(s * Math.pow(10, p)));
  }
  return out;
}

/*
 * ---- dates and times ----
 * A position in time is a number of days since 1970-01-01, with a fraction for the time of day. Everything is
 * handled in UTC, so no time zone can shift a day: a timestamp with no offset is drawn as written, and one with
 * an offset (or a Date) is drawn at its UTC time.
 */

const DAY = 86_400_000;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TIME = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)? ?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** Written like a date or a timestamp, whether or not that day exists. */
export const looksLikeTime = (v: unknown): boolean => v instanceof Date || (typeof v === 'string' && TIME.test(v));

/** Whether a value names an instant rather than a wall-clock time. */
export const hasOffset = (v: unknown): boolean => v instanceof Date || (typeof v === 'string' && v.length > 16 && /(Z|[+-]\d{2}:?\d{2})$/.test(v));

/** Days since 1970-01-01 for `YYYY-MM-DD`, an ISO timestamp or a Date. Null for anything else, and for days that don't exist. */
export function parseTime(v: unknown): number | null {
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() / DAY : null;
  const m = typeof v === 'string' ? TIME.exec(v) : null;
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  const day = Date.UTC(y, mo - 1, d) / DAY;
  if (m[4] === undefined) return day;
  const [h, min, s] = [+m[4], +m[5], +(m[6] ?? 0)];
  if (h > 23 || min > 59 || s > 59) return null;
  const zone = m[8] && m[8] !== 'Z' ? (m[8][0] === '-' ? -1 : 1) * (+m[8].slice(1, 3) * 60 + +m[8].slice(-2)) : 0;
  return day + ((h * 60 + min - zone) * 60 + s + Number(m[7] ?? 0)) / 86_400;
}

/** A real day written `YYYY-MM-DD`. */
export const isDate = (v: unknown): v is string => typeof v === 'string' && v.length === 10 && parseTime(v) !== null;

/** Whole days since 1970-01-01. */
export function dayNumber(date: string): number {
  return Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / DAY);
}

const iso = (day: number) => new Date(Math.round(day * DAY)).toISOString();

export const dateString = (day: number): string => iso(day).slice(0, 10);

/** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm:ss` when the position falls inside a day. */
export const timeString = (day: number): string => (Number.isInteger(day) ? dateString(day) : iso(day).slice(0, 19));

export const weekday = (day: number) => (((Math.floor(day) + 4) % 7) + 7) % 7;

export function formatDate(date: string, withYear = false): string {
  const text = `${+date.slice(8, 10)} ${MONTHS[+date.slice(5, 7) - 1]}`;
  return withYear ? `${text} ${date.slice(0, 4)}` : text;
}

/** `1 Mar 09:00`, with seconds when there are any. */
export function formatTime(day: number, withYear = false): string {
  const text = iso(day);
  return `${formatDate(text, withYear)} ${text.slice(17, 19) === '00' ? text.slice(11, 16) : text.slice(11, 19)}`;
}

const CLOCK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200];

/** Round tick positions for a range of day numbers. `times` allows ticks within a day. */
export function dateTicks(domain: [number, number], count: number, times = false): { day: number; label: string }[] {
  const [lo, hi] = domain;
  const span = hi - lo;
  const out: { day: number; label: string }[] = [];
  if (times && span > 0 && span / count < 1) {
    const step = CLOCK_STEPS.find((s) => (span * 86_400) / s <= count);
    if (step) {
      for (let i = Math.ceil((lo * 86_400) / step - 1e-6); (i * step) / 86_400 <= hi + 1e-9; i++) {
        const day = (i * step) / 86_400;
        const clock = iso(day).slice(11, step < 60 ? 19 : 16);
        out.push({ day, label: /^00:00(:00)?$/.test(clock) ? formatDate(iso(day)) : clock });
      }
      return out;
    }
  }
  if (span <= count * 31) {
    const step = [1, 2, 7, 14, 28].find((s) => span / s <= count) ?? 31;
    for (let d = Math.ceil(lo); d <= hi; d += step) out.push({ day: d, label: formatDate(dateString(d)) });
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
  // Of the round widths, the one that comes closest to the number of bins asked for.
  const span = range[1] - range[0] || Math.abs(range[0]) || 1;
  const rough = 10 ** Math.floor(Math.log10(span / wanted));
  const off = (width: number) => Math.abs(Math.log((Math.ceil(range[1] / width - 1e-9) - Math.floor(range[0] / width + 1e-9)) / wanted));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * rough).reduce((best, width) => (off(width) < off(best) ? width : best));
  const lo = Math.floor(range[0] / step + 1e-9) * step;
  const hi = Math.max(lo + step, Math.ceil(range[1] / step - 1e-9) * step);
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

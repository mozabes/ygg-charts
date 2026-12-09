/** Reads chart colours and sizes from CSS custom properties on the chart's element. */
import { PATTERN_IDS, type Color, type Mark, type Pattern, type ResolvedMark, type RGBA } from '../marks/types';
import type { Metrics } from '../core/types';

const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

const AUTO_PATTERNS: Pattern[] = ['none', 'diagonal', 'horizontal', 'antidiagonal', 'vertical', 'dense', 'diagonal', 'horizontal'];

export interface Theme {
  color(color: Color): RGBA;
  /** The same colour as a CSS string, for legends and readouts. */
  css(color: Color): string;
  patternFor(series: number): Pattern;
  resolve(marks: Mark[]): ResolvedMark[];
  metrics: Metrics;
  surface: RGBA;
  ink: RGBA;
  /** Every resolved colour, pattern and size the theme hands out, so callers can tell whether it changed. */
  signature: string;
}

const mix = (a: RGBA, b: RGBA, t: number): RGBA => [0, 1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * t) as RGBA;
export const luminance = ([r, g, b]: RGBA) => {
  const l = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b);
};

let parser: CanvasRenderingContext2D | null = null;

/** Any CSS colour string to 0..1 channels, by letting a canvas paint it. */
export function parseColor(css: string): RGBA {
  parser ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!parser) return [0, 0, 0, 1];
  parser.clearRect(0, 0, 1, 1);
  parser.fillStyle = '#000';
  parser.fillStyle = css;
  parser.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = parser.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255, a / 255];
}

export function readTheme(element: HTMLElement): Theme {
  const probe = document.createElement('span');
  probe.style.display = 'none';
  element.appendChild(probe);
  const cache = new Map<string, RGBA>();

  const expression = (css: string): RGBA => {
    let value = cache.get(css);
    if (!value) {
      probe.style.color = '';
      probe.style.color = css;
      value = parseColor(getComputedStyle(probe).color);
      cache.set(css, value);
    }
    return value;
  };

  const style = getComputedStyle(element);
  const variable = (name: string) => style.getPropertyValue(name).trim();
  const number = (name: string, fallback: number) => {
    const v = parseFloat(variable(name));
    return Number.isFinite(v) ? v : fallback;
  };

  // The first painted background behind the chart says whether this is a light or dark surface.
  let behind: RGBA = [1, 1, 1, 1];
  for (let el: Element | null = element; el; el = el.parentElement) {
    const background = parseColor(getComputedStyle(el).backgroundColor);
    if (background[3] > 0.5) {
      behind = background;
      break;
    }
  }
  const surfaceToken = variable('--yggc-surface');
  const surface = surfaceToken ? expression('var(--yggc-surface)') : behind;
  const dark = luminance(surface) < 0.35;
  const ink = expression(`var(--yggc-ink, var(--ygg-text-strong, ${dark ? '#efefef' : '#191919'}))`);
  const palette = dark ? DARK : LIGHT;

  const role = (name: string): RGBA => {
    switch (name) {
      case 'ink':
        return ink;
      case 'surface':
        return surface;
      case 'muted':
        return expression(`var(--yggc-muted, var(--ygg-text-muted, ${dark ? '#9c9c9c' : '#666666'}))`);
      case 'grid':
        return expression(`var(--yggc-grid, ${dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)'})`);
      case 'accent':
        return expression(`var(--yggc-accent, ${palette[0]})`);
      case 'positive':
        return expression(`var(--yggc-positive, ${dark ? '#2fbf71' : '#13803f'})`);
      case 'negative':
        return expression(`var(--yggc-negative, ${dark ? '#f0705f' : '#c33d2c'})`);
      default:
        return ink;
    }
  };

  const color = (c: Color): RGBA => {
    if (c === 'none') return [0, 0, 0, 0];
    if (c.startsWith('series-')) {
      const i = Math.max(0, Number(c.slice(7)) || 0) % palette.length;
      return expression(`var(--yggc-series-${i + 1}, ${palette[i]})`);
    }
    if (c.startsWith('ramp:')) {
      const t = Math.min(1, Math.max(0, Number(c.slice(5)) || 0));
      const low = expression(`var(--yggc-ramp-low, ${dark ? '#17304f' : '#dce9f9'})`);
      const high = expression(`var(--yggc-ramp-high, ${dark ? '#7db8ff' : '#0b4a99'})`);
      return mix(low, high, t);
    }
    if (c.startsWith('div:')) {
      const t = Math.min(1, Math.max(0, Number(c.slice(4)) || 0));
      const low = expression(`var(--yggc-diverging-low, ${dark ? '#f08a5d' : '#b84a14'})`);
      const middle = expression(`var(--yggc-diverging-mid, ${dark ? '#3a3a3d' : '#e8e8e6'})`);
      const high = expression(`var(--yggc-diverging-high, ${dark ? '#5aa9f5' : '#1760b0'})`);
      return t < 0.5 ? mix(low, middle, t * 2) : mix(middle, high, t * 2 - 1);
    }
    if (['ink', 'surface', 'muted', 'grid', 'accent', 'positive', 'negative'].includes(c)) return role(c);
    return expression(c);
  };

  const usePatterns = variable('--yggc-patterns') === '1';
  const patternFor = (series: number): Pattern => {
    if (!usePatterns) return 'none';
    const own = variable(`--yggc-pattern-${(series % 8) + 1}`) as Pattern;
    return own && own in PATTERN_IDS ? own : AUTO_PATTERNS[series % AUTO_PATTERNS.length];
  };

  const family = variable('--yggc-font') || style.fontFamily || 'sans-serif';
  const fontSize = number('--yggc-font-size', 11);
  const ruler = document.createElement('canvas').getContext('2d');

  const theme: Theme = {
    color,
    css(c) {
      const [r, g, b, a] = color(c);
      return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
    },
    patternFor,
    resolve(marks) {
      return marks.map((mark) => {
        const pattern = mark.pattern === 'auto' ? patternFor(mark.series ?? 0) : (mark.pattern ?? 'none');
        return {
          ...mark,
          fillRGBA: mark.fill && mark.fill !== 'none' ? color(mark.fill) : undefined,
          strokeRGBA: mark.stroke && mark.stroke !== 'none' ? color(mark.stroke) : undefined,
          patternId: PATTERN_IDS[pattern as Exclude<Pattern, 'auto'>] ?? 0,
        };
      });
    },
    metrics: {
      lineWidth: number('--yggc-line-width', 2),
      radius: number('--yggc-radius', 3),
      pointSize: number('--yggc-point-size', 3.5),
      fontSize,
      measure(text) {
        if (!ruler) return text.length * fontSize * 0.6;
        ruler.font = `${fontSize}px ${family}`;
        return ruler.measureText(text).width;
      },
    },
    surface,
    ink,
    signature: '',
  };
  theme.signature = JSON.stringify([
    surface,
    ink,
    ['muted', 'grid', 'accent', 'positive', 'negative', 'ramp:0', 'ramp:1', 'div:0', 'div:0.5', 'div:1'].map(color),
    palette.map((_, i) => color(`series-${i}`)),
    palette.map((_, i) => patternFor(i)),
    family,
    fontSize,
    theme.metrics.lineWidth,
    theme.metrics.radius,
    theme.metrics.pointSize,
  ]);
  // Resolve the roles now, while the probe is attached; later lookups reattach it.
  const lazy = <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A): R => {
    const attached = probe.isConnected;
    if (!attached) element.appendChild(probe);
    const result = fn(...args);
    if (!attached) probe.remove();
    return result;
  };
  probe.remove();
  theme.color = lazy(color);
  theme.css = lazy(theme.css);
  theme.resolve = lazy(theme.resolve);
  return theme;
}

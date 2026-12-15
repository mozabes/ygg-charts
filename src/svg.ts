/** A chart as an SVG string, with no browser: for an agent to look at, a server to send, or a report to embed. */
import { buildScene, chartHeight } from './core/build';
import { defaults, textWidth } from './core/palette';
import type { ChartDef, CommonProps, Label } from './core/types';
import { bandOutline } from './marks/geometry';
import type { Mark } from './marks/types';

export interface SvgOptions {
  /** Default 640. */
  width?: number;
  dark?: boolean;
  /** Write the chart's `label` above it. Default true. */
  title?: boolean;
}

const FONT = 11;
const FAMILY = 'Helvetica, Arial, sans-serif';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const n = (v: number) => String(Math.round(v * 100) / 100);
const path = (points: number[], close: boolean) => {
  let d = '';
  for (let i = 0; i < points.length; i += 2) d += `${i ? 'L' : 'M'}${n(points[i])} ${n(points[i + 1])}`;
  return close ? `${d}Z` : d;
};

function mix(a: string, b: string, t: number): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

function painter(dark: boolean) {
  const theme = defaults(dark);
  const unit = (text: string) => Math.min(1, Math.max(0, Number(text) || 0));
  return (color: string): string => {
    if (color.startsWith('series-')) return theme.series[Math.max(0, Number(color.slice(7)) || 0) % theme.series.length];
    if (color.startsWith('ramp:')) return mix(theme.ramp[0], theme.ramp[1], unit(color.slice(5)));
    if (color.startsWith('div:')) {
      const t = unit(color.slice(4));
      const [low, middle, high] = theme.diverging;
      return t < 0.5 ? mix(low, middle, t * 2) : mix(middle, high, t * 2 - 1);
    }
    if (color === 'accent') return theme.series[0];
    return color === 'ink' || color === 'muted' || color === 'grid' || color === 'surface' || color === 'positive' || color === 'negative' ? theme[color] : color;
  };
}

function draw(mark: Mark, color: (c: string) => string): string {
  const fill = mark.fill ? color(mark.fill) : 'none';
  const stroke = mark.stroke ? ` stroke="${escape(color(mark.stroke))}" stroke-width="${n(mark.strokeWidth ?? 1)}"` : '';
  const opacity = mark.opacity !== undefined && mark.opacity < 1 ? ` opacity="${n(mark.opacity)}"` : '';
  const paint = ` fill="${escape(fill)}"${stroke}${opacity}`;
  switch (mark.type) {
    case 'rect':
      return mark.w > 0 && mark.h > 0 ? `<rect x="${n(mark.x)}" y="${n(mark.y)}" width="${n(mark.w)}" height="${n(mark.h)}"${mark.radius ? ` rx="${n(Math.min(mark.radius, mark.w / 2, mark.h / 2))}"` : ''}${paint}/>` : '';
    case 'polygon':
      return `<path d="${path(mark.points, true)}"${paint}/>`;
    case 'band':
      return `<path d="${path(bandOutline(mark.top, mark.bottom), true)}"${paint}/>`;
    case 'line':
      if (!mark.stroke || mark.points.length < 4) return '';
      return `<path d="${path(mark.points, false)}" fill="none" stroke="${escape(color(mark.stroke))}" stroke-width="${n(mark.width)}" stroke-linejoin="round"${mark.dash ? ` stroke-dasharray="${mark.dash.join(' ')}"` : ' stroke-linecap="round"'}${opacity}/>`;
    case 'point': {
      const { x, y, r } = mark;
      const symbol = mark.symbol ?? 'circle';
      const base = escape(color(mark.fill ?? mark.stroke ?? 'ink'));
      if (symbol === 'ring') return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(Math.max(0.5, r - 0.75))}" fill="none" stroke="${base}" stroke-width="1.5"${opacity}/>`;
      if (symbol === 'cross') return `<path d="M${n(x - r)} ${n(y)}H${n(x + r)}M${n(x)} ${n(y - r)}V${n(y + r)}" fill="none" stroke="${base}" stroke-width="1.5"${opacity}/>`;
      const edge = mark.fill ? stroke : '';
      if (symbol === 'circle') return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${base}"${edge}${opacity}/>`;
      const outline =
        symbol === 'square'
          ? [x - r * 0.85, y - r * 0.85, x + r * 0.85, y - r * 0.85, x + r * 0.85, y + r * 0.85, x - r * 0.85, y + r * 0.85]
          : symbol === 'diamond'
            ? [x, y - r * 1.2, x + r * 1.2, y, x, y + r * 1.2, x - r * 1.2, y]
            : [x, y - r * 1.15, x + r * 1.1, y + r * 0.8, x - r * 1.1, y + r * 0.8];
      return `<path d="${path(outline, true)}" fill="${base}"${edge}${opacity}/>`;
    }
  }
}

function write(label: Label, color: (c: string) => string): string {
  const size = label.kind === 'title' ? FONT * 2.4 : FONT;
  let text = label.text;
  if (label.maxWidth !== undefined && textWidth(text, size) > label.maxWidth) {
    while (text.length > 1 && textWidth(`${text}…`, size) > label.maxWidth) text = text.slice(0, -1);
    text += '…';
  }
  const w = textWidth(text, size);
  const h = size * 1.3;
  const anchor = label.anchor ?? 'start';
  const top = label.baseline === 'top' ? label.y : label.baseline === 'bottom' ? label.y - h : label.y - h / 2;
  const left = anchor === 'end' ? label.x - w : anchor === 'middle' ? label.x - w / 2 : label.x;
  const patch = label.inverted ? `<rect x="${n(left - 3)}" y="${n(top)}" width="${n(w + 6)}" height="${n(h)}" rx="2" fill="${color('surface')}" opacity="0.86"/>` : '';
  const strong = label.inverted || (label.kind && !['tick', 'note'].includes(label.kind));
  const turn = label.rotate ? ` transform="rotate(${label.rotate} ${n(label.x)} ${n(label.y)})"` : '';
  return `${patch}<text x="${n(label.x)}" y="${n(top + h * 0.77)}" text-anchor="${anchor}" font-size="${n(size)}" fill="${color(strong ? 'ink' : 'muted')}"${label.kind === 'note' ? ' font-style="italic"' : ''}${turn}>${escape(text)}</text>`;
}

/** Draw any chart definition to SVG. Shaders and hatching don't apply; colours are the library's own. */
export function renderSvg<P extends CommonProps>(def: ChartDef<P>, props: P, { width = 640, dark = false, title = true }: SvgOptions = {}): string {
  const height = chartHeight(def, props, width);
  const scene = buildScene(def, props, {
    width,
    height,
    view: { yaw: -0.6, pitch: 0.5 },
    metrics: { lineWidth: 2, radius: 3, pointSize: 3.5, fontSize: FONT, measure: (text) => textWidth(text, FONT) },
  });
  const color = painter(dark);
  const pad = 16;
  const head: string[] = [];
  let y = pad;
  if (title) {
    head.push(`<text x="${pad}" y="${y + 12}" font-size="14" font-weight="bold" fill="${color('ink')}">${escape(props.label ?? '')}</text>`);
    y += 26;
  }
  if ((props.legend ?? true) && scene.legend?.length) {
    let x = pad;
    for (const item of scene.legend) {
      const w = textWidth(item.label, FONT) + 30;
      if (x > pad && x + w > width + pad) {
        x = pad;
        y += 18;
      }
      const key = escape(color(item.color));
      head.push(
        item.symbol === 'line'
          ? `<rect x="${n(x)}" y="${n(y + 4)}" width="14" height="3" fill="${key}"/>`
          : item.symbol && item.symbol !== 'square'
            ? draw({ type: 'point', x: x + 6, y: y + 6, r: 4.5, symbol: item.symbol, fill: item.color }, color)
            : `<rect x="${n(x)}" y="${n(y + 1)}" width="10" height="10" fill="${key}"/>`,
        `<text x="${n(x + 18)}" y="${n(y + 10)}" font-size="${FONT}" fill="${color('ink')}">${escape(item.label)}</text>`,
      );
      x += w;
    }
    y += 24;
  }
  const body = scene.empty
    ? `<text x="${n(width / 2)}" y="${n(height / 2)}" text-anchor="middle" font-size="${FONT}" fill="${color('muted')}">${escape(props.emptyText ?? 'No data')}</text>`
    : scene.marks.map((m) => draw(m, color)).join('') + scene.labels.map((l) => write(l, color)).join('');
  const [w, h] = [n(width + pad * 2), n(y + height + pad)];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FAMILY}" role="img"><title>${escape(scene.summary)}</title><rect width="100%" height="100%" fill="${color('surface')}"/>${head.join('')}<g transform="translate(${pad} ${n(y)})">${body}</g></svg>`;
}

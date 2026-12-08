/** The theming studio's settings. One map from settings to CSS, used both to style and to print. */
export interface Settings {
  surface: string;
  ink: string;
  muted: string;
  grid: string;
  series: string[];
  rampLow: string;
  rampHigh: string;
  patterns: boolean;
  radius: number;
  lineWidth: number;
  pointSize: number;
  fontSize: number;
  font: string;
}

export const FONTS: Record<string, string> = {
  Franklin: "'Libre Franklin', system-ui, sans-serif",
  Caslon: "'Libre Caslon Text', Georgia, serif",
  System: 'system-ui, sans-serif',
  Mono: 'ui-monospace, monospace',
};

const base = { patterns: false, radius: 3, lineWidth: 2, pointSize: 3.5, fontSize: 11, font: 'System' };

export const PRESETS: Record<string, Settings> = {
  Paper: { ...base, surface: '#f4ecda', ink: '#241d14', muted: '#5c5040', grid: '#d8caa9', series: ['#c8442c', '#2b62a8', '#a87a00', '#1f8a70', '#93477f'], rampLow: '#dfdcc8', rampHigh: '#1d4373', patterns: true, radius: 0, lineWidth: 2.2, font: 'Franklin' },
  Night: { ...base, surface: '#1f1a14', ink: '#efe6d0', muted: '#b3a58a', grid: '#453b2c', series: ['#d8603f', '#3d8bd9', '#c08a00', '#22a07e', '#b565b0'], rampLow: '#2c3238', rampHigh: '#a9cdf2', patterns: true, radius: 0, font: 'Franklin' },
  Blueprint: { ...base, surface: '#0f3260', ink: '#eef6ff', muted: '#b4cbe8', grid: '#2a5690', series: ['#c98a00', '#2f9fd8', '#e0603f', '#2ea87a', '#b878d8'], rampLow: '#173f73', rampHigh: '#eef6ff', radius: 0, lineWidth: 1.8, font: 'Mono' },
  Instrument: { ...base, surface: '#0b1116', ink: '#e6f0f2', muted: '#8ea0ab', grid: '#1e2c35', series: ['#00a896', '#c27c0e', '#7c74f2', '#e0567a', '#3b8fe0'], rampLow: '#10212a', rampHigh: '#7ff5e1', radius: 2, font: 'Mono' },
  Plain: { ...base, surface: '#ffffff', ink: '#191919', muted: '#666666', grid: '#e5e5e5', series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'], rampLow: '#dce9f9', rampHigh: '#0b4a99', radius: 4 },
};

export function variables(s: Settings): Record<string, string> {
  return {
    '--yggc-surface': s.surface,
    '--yggc-ink': s.ink,
    '--yggc-muted': s.muted,
    '--yggc-grid': s.grid,
    ...Object.fromEntries(s.series.map((c, i) => [`--yggc-series-${i + 1}`, c])),
    '--yggc-accent': s.series[0],
    '--yggc-ramp-low': s.rampLow,
    '--yggc-ramp-high': s.rampHigh,
    '--yggc-patterns': s.patterns ? '1' : '0',
    '--yggc-radius': String(s.radius),
    '--yggc-line-width': String(s.lineWidth),
    '--yggc-point-size': String(s.pointSize),
    '--yggc-font-size': `${s.fontSize}px`,
    '--yggc-font': FONTS[s.font],
    '--yggc-font-display': s.font === 'Franklin' || s.font === 'Caslon' ? "'Bricolage Grotesque', system-ui, sans-serif" : FONTS[s.font],
  };
}

export const css = (s: Settings) => `.my-charts {\n${Object.entries(variables(s)).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;

/** The library's own colours, as CSS. A theme's variables replace them on a page; SVG output uses them as they are. */
export const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

export const defaults = (dark: boolean) => ({
  series: dark ? DARK : LIGHT,
  surface: dark ? '#191919' : '#ffffff',
  ink: dark ? '#efefef' : '#191919',
  muted: dark ? '#9c9c9c' : '#666666',
  grid: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
  positive: dark ? '#2fbf71' : '#13803f',
  negative: dark ? '#f0705f' : '#c33d2c',
  ramp: dark ? ['#17304f', '#7db8ff'] : ['#dce9f9', '#0b4a99'],
  diverging: dark ? ['#f08a5d', '#3a3a3d', '#5aa9f5'] : ['#b84a14', '#e8e8e6', '#1760b0'],
});

/** Roughly how wide text is in a plain sans-serif, for laying out with no browser. */
export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const c of text) em += /[iljtfrI.,:;|!'()[\] ]/.test(c) ? 0.31 : /[mwMW%@—]/.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.68 : c > '⹿' ? 1 : 0.556;
  return em * size;
}

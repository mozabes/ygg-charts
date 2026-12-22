/** The elements around a chart's canvas. */

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

let uid = 0;

export function createParts(name: string) {
  const id = `yggc-${++uid}`;
  const root = el('div', 'yggc');
  root.dataset.chart = name;
  const legend = el('ul', 'yggc-legend');
  const plot = el('div', 'yggc-plot');
  plot.tabIndex = 0;
  plot.setAttribute('role', 'group');
  plot.setAttribute('aria-roledescription', 'chart');
  plot.setAttribute('aria-describedby', `${id}-summary`);
  const stage = el('div', 'yggc-stage');
  stage.setAttribute('aria-hidden', 'true');
  const text = el('div', 'yggc-labels');
  text.setAttribute('aria-hidden', 'true');
  const guideX = el('div', 'yggc-guide yggc-guide-x');
  const guideY = el('div', 'yggc-guide yggc-guide-y');
  const ring = el('div', 'yggc-focus');
  const tip = el('div', 'yggc-tip');
  tip.setAttribute('aria-hidden', 'true');
  const brush = el('div', 'yggc-brush');
  brush.hidden = true;
  const reset = el('button', 'yggc-reset', 'Reset zoom');
  reset.type = 'button';
  reset.hidden = true;
  const empty = el('div', 'yggc-empty');
  const live = el('div', 'yggc-sr');
  live.setAttribute('aria-live', 'polite');
  const summary = el('p', 'yggc-sr');
  summary.id = `${id}-summary`;
  const tableHost = el('div', 'yggc-table');
  plot.append(stage, text, guideX, guideY, brush, ring, tip, empty, reset);
  root.append(legend, plot, summary, live, tableHost);
  return { root, legend, plot, stage, text, guideX, guideY, ring, tip, brush, reset, empty, live, summary, tableHost };
}

export type Parts = ReturnType<typeof createParts>;

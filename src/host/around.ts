/** What sits around the canvas as plain DOM: axis and mark labels, the legend and the data table. */
import type { CommonProps, Scene } from '../core/types';
import { el, type Parts } from './dom';
import type { Theme } from './theme';

export function renderLabels({ text }: Parts, next: Scene) {
  text.replaceChildren(
    ...next.labels.map((label) => {
      const node = el('span', `yggc-label yggc-label-${label.kind ?? 'tick'}`, label.text);
      const x = label.anchor === 'end' ? '-100%' : label.anchor === 'middle' ? '-50%' : '0';
      const y = label.baseline === 'bottom' ? '-100%' : label.baseline === 'top' ? '0' : '-50%';
      node.style.left = `${label.x}px`;
      node.style.top = `${label.y}px`;
      node.style.transform = label.rotate ? `translate(${x}, ${y}) rotate(${label.rotate}deg)` : `translate(${x}, ${y})`;
      if (label.inverted) node.dataset.inverted = '';
      if (label.maxWidth !== undefined) node.style.maxWidth = `${label.maxWidth}px`;
      return node;
    }),
  );
}

export function renderLegend({ legend }: Parts, next: Scene, theme: Theme, wanted = true) {
  const items = wanted ? (next.legend ?? []) : [];
  legend.hidden = !items.length;
  legend.replaceChildren(
    ...items.map((item) => {
      const li = el('li');
      const key = el('span', 'yggc-key');
      key.dataset.symbol = item.symbol ?? 'square';
      key.dataset.pattern = item.pattern === 'auto' ? theme.patternFor(Number(item.color.slice(7)) || 0) : (item.pattern ?? 'none');
      key.style.setProperty('--key', theme.css(item.color));
      li.append(key, item.label);
      return li;
    }),
  );
}

/** The data table. Rebuilt only when what it says has changed. */
export function createTable({ tableHost }: Parts) {
  let drawn = '';
  return {
    render(next: Scene, label: string, mode: NonNullable<CommonProps['table']> = 'hidden') {
      // Lazy tables (very many points) format only the rows the page shows.
      const limit = 500;
      const count = next.table.count ?? next.table.rows.length;
      const shown = next.table.row ? Array.from({ length: Math.min(limit, count) }, (_, i) => next.table.row!(i)) : next.table.rows.slice(0, limit);
      const signature = JSON.stringify([mode, label, next.table.columns, count, shown]);
      if (signature === drawn) return;
      drawn = signature;
      const table = el('table');
      table.append(el('caption', undefined, label));
      const head = table.createTHead().insertRow();
      for (const column of next.table.columns) {
        // A grid's corner heads nothing, so it isn't a header.
        const cell = el(column ? 'th' : 'td', undefined, column);
        if (column) cell.setAttribute('scope', 'col');
        head.append(cell);
      }
      const body = table.createTBody();
      // A very large table would stall the page; say so instead of silently cutting it.
      for (const row of shown) {
        const tr = body.insertRow();
        row.forEach((value, i) => {
          const cell = el(i ? 'td' : 'th', undefined, String(value));
          if (!i) cell.setAttribute('scope', 'row');
          tr.append(cell);
        });
      }
      if (count > limit) {
        const cell = body.insertRow().insertCell();
        cell.colSpan = next.table.columns.length;
        cell.textContent = `${count - limit} more rows not listed.`;
      }
      tableHost.className = mode === 'hidden' ? 'yggc-table yggc-sr' : 'yggc-table';
      if (mode === 'details') {
        const details = el('details');
        details.append(el('summary', undefined, 'Data table'), table);
        tableHost.replaceChildren(details);
      } else tableHost.replaceChildren(table);
    },
    /** Build it again next time, even if it says the same. */
    reset() {
      drawn = '';
    },
  };
}

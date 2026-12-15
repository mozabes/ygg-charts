/** Invented examples of what charts share: axis titles, notes, ranges, zoom and panels. Used by Storybook and the site. */
import { range, timeString, dayNumber } from '../core/math';
import type { ChartSpec } from '../spec';

const START = dayNumber('2025-03-01');
const hour = (h: number) => timeString(START + h / 24).padEnd(19, 'T00:00:00').slice(0, 16);
const day = (d: number) => timeString(START + d);
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

export interface Feature {
  id: string;
  title: string;
  note: string;
  spec: ChartSpec;
}

export const features: Feature[] = [
  {
    id: 'times',
    title: 'Time of day, with notes',
    note: 'Timestamps are placed by the clock. `annotations` adds reference lines, shaded ranges and notes.',
    spec: {
      chart: 'LineChart',
      label: 'Ferry passengers through the weekend',
      yLabel: 'Passengers per hour',
      data: range(40).map((i) => ({ x: hour(i * 1.2), y: Math.round(300 + 200 * Math.sin(i / 4)) })),
      annotations: [{ y: 450, label: 'Full boat' }, { x: '2025-03-01T16:00', label: 'Second ferry' }, { x: ['2025-03-02T02:00', '2025-03-02T06:00'], label: 'No service' }],
    },
  },
  {
    id: 'forecast',
    title: 'A range around a line',
    note: '`low` and `high` shade a confidence interval, and draw error bars on BarChart and ScatterChart.',
    spec: {
      chart: 'LineChart',
      label: 'Orders, with a forecast',
      yLabel: 'Orders per day',
      low: 'low',
      high: 'high',
      data: range(24).map((i) => ({ x: day(i), y: 20 + i + (i % 3), low: i > 13 ? 20 + i - (i - 13) : null, high: i > 13 ? 22 + i + (i - 13) * 1.2 : null })),
    },
  },
  {
    id: 'budget',
    title: 'A line over bars',
    note: '`lines` draws other columns on the same axis. `format` writes the numbers.',
    spec: { chart: 'BarChart', label: 'Spending against budget', x: 'month', y: 'spent', yLabel: 'Spent', lines: ['budget'], format: { currency: 'USD', compact: true }, data: months.map((month, i) => ({ month, spent: 12000 + i * 2400, budget: 15000 + i * 1500 })) },
  },
  {
    id: 'shares',
    title: 'Stacked to 100%',
    note: '`mode="percent"` here, `stack="percent"` on AreaChart.',
    spec: { chart: 'BarChart', label: 'Cargo by kind', mode: 'percent', series: 'kind', values: true, data: months.flatMap((x, i) => ['Grain', 'Fish', 'Iron'].map((kind, k) => ({ x, kind, y: 5 + ((i * 7 + k * 5) % 11) }))) },
  },
  {
    id: 'log',
    title: 'Logarithmic scales',
    note: '`xScale` and `yScale` take "log". The trend is fitted on the scales shown.',
    spec: { chart: 'ScatterChart', label: 'Town size and harbour traffic', xLabel: 'People', yLabel: 'Ships a year', xScale: 'log', yScale: 'log', trend: true, data: range(60).map((i) => ({ x: Math.round(10 ** (2 + i / 15)), y: Math.round(4 * 10 ** (i / 20) * (1 + 0.6 * Math.sin(i * 7))) })) },
  },
  {
    id: 'panels',
    title: 'Small multiples',
    note: '`facet` draws a panel per group, all on the same scales.',
    spec: { chart: 'LineChart', label: 'Rain by station', facet: 'station', yLabel: 'mm', data: ['Harbour', 'Uplands', 'Ford', 'Mill'].flatMap((station, k) => range(30).map((i) => ({ station, x: day(i), y: Math.round(((k + 1) * 5 + 4 * Math.sin(i / 3 + k)) * 10) / 10 }))) },
  },
  {
    id: 'zoom',
    title: 'Zoom',
    note: 'With `zoom`, drag across the plot to look closer, or focus it and press + and −. Double-click or 0 resets.',
    spec: { chart: 'LineChart', label: 'Water level over two years', yLabel: 'Metres', zoom: true, data: range(730).map((i) => ({ x: day(i), y: Math.round((6 + 2 * Math.sin(i / 58) + 0.6 * Math.sin(i / 3.5)) * 100) / 100 })) },
  },
];

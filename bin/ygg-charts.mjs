#!/usr/bin/env node
// The command line agents (and people) use against the installed package. Node built-ins only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'dist/docs');
const read = (path) => readFileSync(path, 'utf8');

const HELP = `ygg-charts <command>

  docs                 every chart, one line each
  docs <Name...>       props, types and examples for each name
  search <words...>    find a chart by what you want to show
  check <file.json>    check a chart written as JSON ("-" reads stdin); no browser needed
  init                 point this project's agent files at the commands above`;

function index() {
  if (!existsSync(join(DOCS, 'index.json'))) throw new Error('No docs in this build of ygg-charts. In the library repo, run `yarn build`.');
  return JSON.parse(read(join(DOCS, 'index.json')));
}

/** Words people use for what they want to show, beyond what a chart's own note says. */
const WANTS = {
  LineChart: 'trend over time change daily history series', AreaChart: 'trend total volume stacked', Streamgraph: 'mix over time composition', Sparkline: 'inline tiny trend tile table cell',
  BarChart: 'compare categories ranking counts grouped stacked', LollipopChart: 'compare ranking', DumbbellChart: 'before after difference gap two values', SlopeChart: 'before after rank change', Waterfall: 'budget profit running total bridge increase decrease',
  Histogram: 'distribution frequency bins spread', DensityPlot: 'distribution smooth spread compare', BoxPlot: 'distribution quartiles median outliers spread', ViolinPlot: 'distribution shape spread', Beeswarm: 'distribution individual points',
  ScatterChart: 'correlation relationship two variables bubble', Hexbin: 'correlation dense many points', ContourPlot: 'density clusters', ParallelCoordinates: 'multivariate many dimensions', MatrixHeatmap: 'grid two categories intensity hour weekday', RadarChart: 'spider profile several metrics',
  CalendarHeatmap: 'day days daily active activity streak contributions year habit', Timeline: 'gantt schedule project spans duration', Candlestick: 'stock price ohlc finance',
  DonutChart: 'pie share percentage proportion breakdown', Treemap: 'hierarchy share size disk', Sunburst: 'hierarchy nested share', RoseChart: 'cyclic months polar nightingale',
  Gauge: 'single value kpi dial meter', ProgressRings: 'goals completion activity', BulletChart: 'kpi target actual', Sankey: 'flow funnel from to stages', ChordDiagram: 'flow between groups matrix', ForceGraph: 'network graph connections relationships nodes',
  SurfacePlot: '3d height terrain function', PointCloud: '3d scatter three variables',
};

function search(words) {
  const terms = words.join(' ').toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 2 && !['the', 'and', 'for', 'with', 'chart', 'show', 'how', 'was', 'were', 'each', 'per', 'over', 'from', 'that'].includes(w)) ?? [];
  const patterns = terms.map((t) => new RegExp(`\\b${t.length > 4 ? t.replace(/(ations?|ing|ed|es|s)$/, '') : t}`, 'i'));
  return index()
    .map((c) => {
      const text = `${c.note} ${c.family} ${WANTS[c.name] ?? ''}`;
      const name = c.name.replace(/([a-z])([A-Z])/g, '$1 $2');
      return [patterns.reduce((n, p) => n + (p.test(text) ? 1 : 0) + (p.test(name) ? 2 : 0), 0), c];
    })
    .filter(([score]) => score > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 6)
    .map(([, c]) => `- ${c.name} (${c.family}): ${c.note}`)
    .join('\n');
}

function docs(names) {
  const all = index();
  if (!names.length) return all.map((c) => `- ${c.name}: ${c.note}`).join('\n');
  return names
    .map((asked) => {
      const found = all.find((c) => c.name.toLowerCase() === asked.toLowerCase() || c.id === asked.toLowerCase());
      if (!found) throw new Error(`No chart called "${asked}".\n${search([asked]) || '`ygg-charts docs` lists everything.'}`);
      return read(join(DOCS, `${found.id}.md`)).trim();
    })
    .join('\n\n---\n\n');
}

/** The library's own check, plus what needs the docs: prop names and accessor keys. */
async function check(spec) {
  const { checkSpec } = await import(new URL('../dist/index.js', import.meta.url));
  const report = checkSpec(spec);
  const chart = index().find((c) => c.name === spec?.chart);
  if (chart) {
    for (const key of Object.keys(spec)) if (key !== 'chart' && !chart.props.includes(key)) report.warnings.push(`${chart.name} has no prop called "${key}".`);
    const row = Array.isArray(spec.data) ? spec.data[0] : undefined;
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      for (const name of chart.accessors) {
        if (typeof spec[name] === 'string' && !spec.data.some((d) => d && spec[name] in d)) report.warnings.push(`${name}="${spec[name]}" but no row in data has that key. Keys: ${Object.keys(row).join(', ')}.`);
      }
    }
  }
  report.ok = !report.errors.length && !report.warnings.length;
  return report;
}

function describe(report) {
  const lines = [...report.errors.map((e) => `error: ${e}`), ...report.warnings.map((w) => `warning: ${w}`)];
  if (report.summary) lines.push(`summary: ${report.summary}`);
  if (report.table.rows.length) {
    lines.push(`table (${report.table.rows.length} rows): ${report.table.columns.join(' | ')}`);
    for (const row of report.table.rows.slice(0, 5)) lines.push(`  ${row.join(' | ')}`);
  }
  lines.push(report.ok ? 'ok' : 'not ok');
  return lines.join('\n');
}

const START = '<!-- ygg-charts:start -->';
const END = '<!-- ygg-charts:end -->';
const POINTER = `${START}
## Charts

Draw charts with \`@mozabes/ygg-charts\`. Don't hand-build one.

- Pick one: \`npx --no-install ygg-charts search <what you want to show>\`
- Before using it: \`npx --no-install ygg-charts docs <Name>\` (props, types, examples)
- Check data fits: \`npx --no-install ygg-charts check spec.json\`
- Rules: \`node_modules/@mozabes/ygg-charts/AGENTS.md\`
${END}`;

function init() {
  const write = (file) => {
    const before = existsSync(file) ? read(file) : '';
    const from = before.indexOf(START);
    const to = before.indexOf(END);
    const after =
      from !== -1 && to > from
        ? before.slice(0, from) + POINTER + before.slice(to + END.length)
        : `${before}${before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : ''}${POINTER}\n`;
    if (after === before) return console.log(`${file}: already up to date`);
    writeFileSync(file, after);
    console.log(`${file}: ${before ? 'updated' : 'created'}`);
  };
  const present = ['AGENTS.md', 'CLAUDE.md'].filter((f) => existsSync(f));
  if (present.length) present.forEach(write);
  else {
    write('AGENTS.md');
    writeFileSync('CLAUDE.md', '@AGENTS.md\n');
    console.log('CLAUDE.md: created (imports AGENTS.md)');
  }
}

const [command, ...args] = process.argv.slice(2);
const commands = {
  docs: () => console.log(docs(args)),
  search: () => console.log(search(args) || 'Nothing matches. `ygg-charts docs` lists everything.'),
  check: async () => {
    if (!args[0]) throw new Error('ygg-charts check <file.json | ->');
    const report = await check(JSON.parse(read(args[0] === '-' ? 0 : args[0])));
    console.log(describe(report));
    if (!report.ok) process.exitCode = 1;
  },
  init,
};

try {
  if (Object.hasOwn(commands, command ?? '')) await commands[command]();
  else {
    console.log(HELP);
    if (command && command !== 'help' && command !== '--help') process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

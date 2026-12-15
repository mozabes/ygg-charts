#!/usr/bin/env node
// The command line agents (and people) use against the installed package. Node built-ins only.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'dist/docs');
const read = (path) => readFileSync(path, 'utf8');
const library = () => import(new URL('../dist/index.js', import.meta.url));

const HELP = `ygg-charts <command>

  docs                 every chart, one line each: read this to pick one
  docs <Name...>       props, types and examples for each name
  check <file.json>    check a chart written as JSON ("-" reads stdin); no browser needed
  render <file.json>   draw it as SVG, to stdout or to -o <file>
                         -o <file.svg|file.png>   PNG needs rsvg-convert, resvg or ImageMagick installed
                         --width <pixels>         default 640
                         --dark
  init                 point this project's agent files at the commands above`;

function index() {
  if (!existsSync(join(DOCS, 'index.json'))) throw new Error('No docs in this build of ygg-charts. In the library repo, run `yarn build`.');
  return JSON.parse(read(join(DOCS, 'index.json')));
}

function docs(names) {
  const all = index();
  if (!names.length) return all.map((c) => `- ${c.name} (${c.family}): ${c.note}`).join('\n');
  return names
    .map((asked) => {
      const found = all.find((c) => c.name.toLowerCase() === asked.toLowerCase() || c.id === asked.toLowerCase());
      if (!found) throw new Error(`No chart called "${asked}". \`ygg-charts docs\` lists all ${all.length}.`);
      return read(join(DOCS, `${found.id}.md`)).trim();
    })
    .join('\n\n---\n\n');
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

const spec = (file, command) => {
  if (!file) throw new Error(`ygg-charts ${command} <file.json | ->`);
  return JSON.parse(read(file === '-' ? 0 : file));
};

/** Converters that may be installed, and how each turns SVG on stdin into a PNG file at twice the size. */
const CONVERTERS = [
  ['rsvg-convert', (out) => ['--zoom', '2', '-o', out]],
  ['resvg', (out) => ['--zoom', '2', '-', out]],
  ['magick', (out) => ['-density', '192', 'svg:-', out]],
];

async function render(args) {
  const options = {};
  let file;
  let out;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-o') out = args[++i];
    else if (args[i] === '--width') options.width = Number(args[++i]);
    else if (args[i] === '--dark') options.dark = true;
    else if (args[i].startsWith('--')) throw new Error(`Unknown option ${args[i]}`);
    else file = args[i];
  }
  if (args.includes('-o') && !out) throw new Error('-o needs a file name.');
  if (options.width !== undefined && !(options.width >= 60)) throw new Error('--width needs a number of pixels, at least 60.');
  const { checkSpec, renderSpec } = await library();
  const chart = spec(file, 'render');
  const { errors, warnings } = checkSpec(chart, options);
  for (const w of warnings) console.error(`warning: ${w}`);
  if (errors.length) throw new Error(errors.map((e) => `error: ${e}`).join('\n'));
  const svg = renderSpec(chart, options);
  if (!out) return console.log(svg);
  if (/\.png$/i.test(out)) {
    const used = CONVERTERS.find(([name, flags]) => spawnSync(name, flags(out), { input: svg }).status === 0);
    if (!used) throw new Error(`Writing a PNG needs one of ${CONVERTERS.map(([n]) => n).join(', ')}. Use -o ${out.replace(/png$/i, 'svg')} instead.`);
  } else writeFileSync(out, svg);
  console.log(`wrote ${out}`);
}

const START = '<!-- ygg-charts:start -->';
const END = '<!-- ygg-charts:end -->';
const POINTER = `${START}
## Charts

Draw charts with \`@mozabes/ygg-charts\`. Don't hand-build one.

- Pick one: \`npx --no-install ygg-charts docs\`
- Before using it: \`npx --no-install ygg-charts docs <Name>\` (props, types, examples)
- Check data fits: \`npx --no-install ygg-charts check spec.json\`
- See it: \`npx --no-install ygg-charts render spec.json -o chart.png\` (or .svg)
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
  check: async () => {
    const { checkSpec } = await library();
    const report = checkSpec(spec(args[0], 'check'));
    console.log(describe(report));
    if (!report.ok) process.exitCode = 1;
  },
  render: () => render(args),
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

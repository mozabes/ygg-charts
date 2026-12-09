# ygg-charts

Dependency-free charts on WebGPU with a Canvas 2D fallback, with framework wrappers.
`@mozabes/ygg-charts`, MIT, public:
no personal data, vault content or home paths, and sample data is made up.

## Layers

Dependencies point one way. Only a wrapper folder may import its framework; `src/index.ts` and
everything it exports import nothing.

```
src/core/     maths, scales, Scene and ChartDef types, axes
src/marks/    the five mark types (rect, point, line, polygon, band) and their geometry
src/charts/   pure builders: ChartDef.build(props, ctx) -> Scene. No DOM
src/canvas/   Canvas 2D surface
src/gpu/      WebGPU surface and WGSL
src/host/     mountChart: sizing, theme, labels, legend, table, keyboard, pointer, tweening
src/react/    createChart(def) and one export per chart; same shape in vue/, solid/, svelte/
src/registry.ts  every chart by name
src/spec.ts      charts as JSON: checkSpec, mountSpec
bin/          the `ygg-charts` command line (Node built-ins only)
src/catalog/  invented sample data shared by stories and the site
site/         docs site; uses ygg-ui for everything that isn't a chart
```

Put behaviour in `host/`, never in one wrapper. `host/wrap.ts` holds what wrappers share.

## Adding a chart

1. A `ChartDef` in `src/charts/`, returning marks, labels, hits, table and summary.
2. Export it from `src/index.ts`, add it to `src/registry.ts`, and to each wrapper's `index.ts`.
3. A sample in `src/catalog/samples.ts`, and a story in `src/stories/`.
4. Both surfaces must draw it. Builders emit marks only, so this normally needs no renderer work.
5. `yarn docs` (rewrites `CHARTS.md`, `site/src/props.json` and the agent docs), add its search words
   in `bin/ygg-charts.mjs`, then `yarn typecheck` and `yarn test`. A new boolean prop goes in
   `BOOLEAN_PROPS`; a test says so if you forget.

## Rules

- No runtime dependencies. Frameworks are optional peers of their own wrapper.
- Colours are roles (`series-1`, `ink`, `ramp:0.5`), resolved from CSS in `host/theme.ts`.
- Colour is never the only signal: series also get a pattern, symbol or dash.
- A new palette goes through a colour-blindness check before it ships.
- No screenshot or visual-diff tooling in the repo.
- Commit on `main`, and only when asked.

## Large data

`test/charts.test.ts` builds 100k points per chart with a time limit; keep it passing. Readouts that would
format a string per point are getters on a class (see `SeriesHit` in `charts/line.ts`), tables with very
many rows use `lazyTable`, and long monotonic lines go through `thinPolyline`. No `Math.max(...array)`: use
`maxOf`/`minOf`.

## Testing notes

Stories are the browser tests, plus `test/wrappers/` for each framework. The WebGPU ones skip with a warning when there is no adapter, so a
green run on a machine without a GPU has not tested the GPU path. CI may get a software adapter and then
lose it, so never assume a chart keeps one renderer: wait with `drawn()`. Headless Chromium gets a real
adapter with the flags in `vite.config.ts`.

Ports: Storybook 6007, site 5193.

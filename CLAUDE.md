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
src/host/     mount.ts puts these together: painter (surface, tweening), around (labels, legend, table),
              readout, speech (what a screen reader hears), cursor, zoom, input (pointer, keyboard), locate (what is under the pointer)
src/react/    createChart(def) and one export per chart; same shape in vue/, solid/, svelte/
src/registry.ts  every chart by name
src/spec.ts      charts as JSON: checkSpec, renderSpec, mountSpec
src/fields.ts    what each chart needs from its rows, for checkSpec
src/schema.ts    prop types for checkSpec; written by `yarn docs`, don't edit
src/svg.ts       a scene as an SVG string, with no browser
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
5. `yarn docs` (rewrites `src/schema.ts`, `CHARTS.md`, `site/src/props.json` and the agent docs), add the columns it
   needs to `REQUIRED` in `src/fields.ts`, then `yarn typecheck` and `yarn test`. A new boolean prop goes in
   `BOOLEAN_PROPS`; a test says so if you forget.

## Shared pieces for charts with axes

`core/frame.ts` and `charts/shared.ts` hold axes, titles and x scales; `charts/annotate.ts` the notes;
`charts/facet.ts` wraps a ChartDef to add `facet`. A new axis chart should use them, so it gets the same props.

- Pass `props.formatValue` (maybe undefined) to the axis helpers, not `formatNumber`: the axis then picks enough
  digits to tell its ticks apart. Use `formatNumber` for readouts, labels and tables.
- Axes that can show less than the data (`yDomain`, zoom) end with `trim(...)`, which cuts marks in geometry, so
  the renderers know nothing about it.
- Numbers along x come from `ticksX` and names from `spacedNames`; both measure the text, so labels never touch.
  `keepInside` then moves any label that would run off the edge. Names round a circle use `rimLabel`.
- `ctx.frame` is set when a chart is a layer of `LayerChart`: `valueFrame` and `xScale` then use its scales and draw no
  axes. Set `at` on hits and `xs` on the scene: the combined readout and `link` both find a place along x by them.
- Anything a builder drops, merges or can't place goes in `scene.warnings`. Never drop data silently.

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

## GPU device

One device is shared by every chart. Don't hang a callback on `device.lost` per chart: the promise keeps it, and
the chart and its data, for as long as the device lives. Use `watchers` in `gpu/surface.ts`.

## Testing notes

`test/layout.test.ts` draws every sample with awkward data (long names, zeros, huge and tiny numbers, gaps) and fails
on an invalid number, a label off the edge or two labels touching. `test/size.test.ts` fails if importing one chart
brings others along: write `/* @__PURE__ */` before a `createChart(...)` or `faceted(...)` call at module level.

Stories are the browser tests, plus `test/wrappers/` for each framework. The WebGPU ones skip with a warning when there is no adapter, so a
green run on a machine without a GPU has not tested the GPU path. CI may get a software adapter and then
lose it, so never assume a chart keeps one renderer: wait with `drawn()`. Headless Chromium gets a real
adapter with the flags in `vite.config.ts`.

Ports: Storybook 6007, site 5193.

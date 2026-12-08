# ygg-charts

React charts on WebGPU with a Canvas 2D fallback. `@mozabes/ygg-charts`, MIT, meant to be public:
no personal data, vault content or home paths, and sample data is made up.

## Layers

Dependencies point one way. Only `src/react/` and `src/index.ts` may import React.

```
src/core/     maths, scales, Scene and ChartDef types, axes
src/marks/    the five mark types (rect, point, line, polygon, band) and their geometry
src/charts/   pure builders: ChartDef.build(props, ctx) -> Scene. No DOM
src/canvas/   Canvas 2D surface
src/gpu/      WebGPU surface and WGSL
src/host/     mountChart: sizing, theme, labels, legend, table, keyboard, pointer, tweening
src/react/    createChart(def), a thin wrapper
src/catalog/  invented sample data shared by stories and the site
site/         docs site; uses ygg-ui for everything that isn't a chart
```

Vue, Solid and Svelte wrappers are likely later: put behaviour in `host/`, not in the React wrapper.

## Adding a chart

1. A `ChartDef` in `src/charts/`, returning marks, labels, hits, table and summary.
2. Export it from `src/core.ts` and add the component to `src/index.ts` with a doc comment.
3. A sample in `src/catalog/samples.ts`, and a story in `src/stories/`.
4. Both surfaces must draw it. Builders emit marks only, so this normally needs no renderer work.
5. `yarn docs` (rewrites `CHARTS.md` and `site/src/props.json`), `yarn typecheck`, `yarn test`.

## Rules

- No runtime dependencies besides React.
- Colours are roles (`series-1`, `ink`, `ramp:0.5`), resolved from CSS in `host/theme.ts`.
- Colour is never the only signal: series also get a pattern, symbol or dash.
- A new palette goes through a colour-blindness check before it ships.
- No screenshot or visual-diff tooling in the repo.
- Commit on `main`, and only when asked.

## Testing notes

Stories are the browser tests. The WebGPU ones skip with a warning when there is no adapter, so a
green run on a machine without a GPU has not tested the GPU path. Headless Chromium gets a real
adapter with the flags in `vite.config.ts`.

Ports: Storybook 6007, site 5193.

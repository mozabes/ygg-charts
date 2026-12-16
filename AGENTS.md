# ygg-charts: guide for agents

`@mozabes/ygg-charts` is a chart library with no runtime dependencies, drawn with WebGPU or Canvas
2D, with wrappers for React, Vue, Solid and Svelte. If you are putting a chart in an app, read this.
If you are changing the library itself, read `CLAUDE.md` in the repository.

## The loop

The package installs a `ygg-charts` command. Run it with `npx --no-install` (or `yarn`).

| Step | Command |
|---|---|
| Pick a chart | `ygg-charts docs`: all of them, one line each |
| Learn its API | `ygg-charts docs BarChart Sankey` |
| Check the data fits | `ygg-charts check spec.json` |
| See it | `ygg-charts render spec.json -o chart.png` (PNG needs rsvg-convert, resvg or ImageMagick; `.svg` needs nothing) |
| Check your code | `tsc --noEmit` |

Read a chart's docs before using it; don't guess props. `ygg-charts init` writes these steps into a
project's `AGENTS.md` / `CLAUDE.md`.

## Charts as data

A chart can be written as JSON: `chart` is its name, the rest are its props.

```json
{ "chart": "BarChart", "label": "Ships built by port", "data": [{ "x": "Lisbon", "y": 78 }] }
```

`check` runs the real layout with no browser. An error is a prop or row the chart can't use. A warning is
something it would drop, add together or show in a misleading way: unknown props, text where numbers belong,
repeated categories, days that don't exist, zeros on a log scale. Then it prints the summary a screen reader
would hear and the data as the chart read it. Read that back for the wrong unit, which no check can catch.

`render` draws the same layout as a picture. Look at it when the layout matters: long names, many series, notes.

In code, `checkSpec(spec)` does the same as `check`, `renderSpec(spec)` returns the SVG, and
`mountSpec(element, spec)` draws it on a page. An app that lets a model produce charts should accept specs,
check them, and show the errors and warnings back to the model. A spec is data only: it cannot carry functions,
so use `format` for numbers.

## Props many charts share

| Prop | Example | What it does |
|---|---|---|
| `xLabel`, `yLabel` | `"Price (USD)"` | Titles the axes. Give one whenever the unit isn't obvious |
| `format` | `"USD"`, `"percent"`, `"compact"`, `{ "decimals": 1, "suffix": " km" }` | Writes the numbers. `percent` expects 0.42 for 42% |
| `annotations` | `[{ "y": 45, "label": "Goal" }, { "x": ["2025-03-01", "2025-03-08"], "label": "Storm" }]` | Reference lines, shaded ranges, and notes where both x and y are given |
| `low`, `high` | `"low": "p10", "high": "p90"` | A shaded range on lines; error bars on bars and scatters |
| `yScale` | `"log"` | For values spanning powers of ten |
| `facet` | `"region"` | One panel per group on shared scales. Better than many colours |
| `zoom` | `true` | Lets a reader pick a stretch of x |
| `link` | `"trip"` | Charts with the same name share a cursor, and those with `zoom` zoom together. Needs an x along the bottom, or CalendarHeatmap |

`ygg-charts docs <Name>` says which of these a chart takes.

## Rules

- `label` is required and should say what the chart shows.
- Import `@mozabes/ygg-charts/styles` once.
- Pass a new array when data changes; editing one in place is not noticed.
- Don't set colours per chart. Theme with `--yggc-*` variables.
- Dates are `YYYY-MM-DD` strings. With a time of day, `YYYY-MM-DDTHH:mm`: drawn as written, or in UTC when it has an
  offset. For a reader's local time, convert first and leave the offset off.
- A `null` value is a gap, not zero. In a stack it breaks the whole stack there; leave the row out to count nothing.
- Rows that repeat a category are added together, with a warning. Combine them first if you want an average.
- `MapChart` needs GeoJSON in `shapes`; the library ships no borders. `shapeKey` says which property your ids match.
- To combine charts, use `LayerChart`: each layer is `{ "chart": "BarChart", "y": "rain", "label": "Rain" }` with that chart's own props.
  `horizontal`, `yScale`, `rightScale` and `facet` go on the LayerChart, not on a layer. A layer whose rows lack the `facet` key is drawn in every panel.
- For two units, prefer two charts with the same `link`: pointing at one shows the values on both. Use a right axis
  (`"axis": "right"` on a layer) only when one picture matters, and title both axes: where the lines cross means nothing.

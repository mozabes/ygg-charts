# ygg-charts: guide for agents

`@mozabes/ygg-charts` is a chart library with no runtime dependencies, drawn with WebGPU or Canvas
2D, with wrappers for React, Vue, Solid and Svelte. If you are putting a chart in an app, read this.
If you are changing the library itself, read `CLAUDE.md` in the repository.

## The loop

The package installs a `ygg-charts` command. Run it with `npx --no-install` (or `yarn`).

| Step | Command |
|---|---|
| Pick a chart | `ygg-charts search <what you want to show>`, or `ygg-charts docs` for all of them |
| Learn its API | `ygg-charts docs BarChart Sankey` |
| Check the data fits | `ygg-charts check spec.json` |
| Check your code | `tsc --noEmit` |

Read a chart's docs before using it; don't guess props. `ygg-charts init` writes these steps into a
project's `AGENTS.md` / `CLAUDE.md`.

## Charts as data

A chart can be written as JSON: `chart` is its name, the rest are its props.

```json
{ "chart": "BarChart", "label": "Ships built by port", "data": [{ "x": "Lisbon", "y": 78 }] }
```

`check` runs the real layout with no browser and prints problems, the summary a screen reader would
hear, and the data as the chart read it. Read that back: it catches the wrong key, the wrong unit and
the empty chart that type checking cannot. It does not show what the chart looks like.

In code, `checkSpec(spec)` does the same and `mountSpec(element, spec)` draws it. An app that lets a
model produce charts should accept specs, check them, and show the errors back to the model. A spec
is data only: it cannot carry functions, so format values before putting them in.

## Rules

- `label` is required and should say what the chart shows.
- Import `@mozabes/ygg-charts/styles` once.
- Pass a new array when data changes; editing one in place is not noticed.
- Don't set colours per chart. Theme with `--yggc-*` variables.
- Dates are `YYYY-MM-DD` strings. A `null` value is a gap, not zero.

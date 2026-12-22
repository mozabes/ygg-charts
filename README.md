# ygg-charts

Charts drawn with WebGPU, with a Canvas 2D fallback. 54 chart types, no dependencies, and wrappers
for React, Vue, Solid and Svelte. Themed with CSS variables and, if you want, your own WGSL.

**Site:** https://ygg-charts.mikeobrien.io/ · **Storybook:** https://ygg-charts.mikeobrien.io/storybook/

![A rose chart, a scatter chart, a streamgraph and a surface plot in the paper theme](.github/charts.png)

```tsx
import { LineChart } from '@mozabes/ygg-charts/react'; // or /vue, /solid
import '@mozabes/ygg-charts/styles';

<LineChart label="Minutes walked per day" data={days} x="date" y="minutes" target={45} />;
```

| Import | What you get | Needs |
|---|---|---|
| `@mozabes/ygg-charts` | chart definitions, `mountChart`, `mountSpec`, `checkSpec`, shaders | nothing |
| `…/react` | components | React 19+ |
| `…/vue` | components | Vue 3.4+ |
| `…/solid` | components | Solid 2 (`solid-js` and `@solidjs/web`) |
| `…/svelte` | actions: `<div use:barChart={props}>` | nothing imported from Svelte |

Without a framework:

```ts
import { lineDef, mountChart } from '@mozabes/ygg-charts';

const chart = mountChart(element, lineDef, { label: 'Visits', data });
chart.update({ label: 'Visits', data: next });
chart.destroy();
```

Pass new arrays when data changes; editing an array in place is not noticed. Not published to npm yet.

## For agents

- `ygg-charts docs`, `check` and `render` on the command line; `ygg-charts init` writes them into a
  project's agent files.
- A chart can be written as JSON (`{ "chart": "BarChart", "label": …, "data": … }`), checked and rendered to
  SVG with no browser, and drawn with `mountSpec`. The check reports what a chart would drop, merge or misread.
- [AGENTS.md](AGENTS.md) ships in the package; the site has `llms.txt` and a Markdown page per chart.

## The charts

| Family | Charts |
|---|---|
| Trends | LineChart, AreaChart, Streamgraph, LayerChart, HorizonChart, Sparkline |
| Comparison | BarChart, LollipopChart, DumbbellChart, SlopeChart, BumpChart, DivergingBar, Waterfall |
| Distribution | Histogram, DensityPlot, BoxPlot, ViolinPlot, Beeswarm, RidgelinePlot, CumulativePlot, IntervalPlot |
| Relationship | ScatterChart, Hexbin, ContourPlot, ParallelCoordinates, MatrixHeatmap, RadarChart, ScatterMatrix, TernaryPlot, UpSetPlot, VectorField |
| Time | CalendarHeatmap, Timeline, Candlestick |
| Parts | DonutChart, Treemap, Sunburst, IcicleChart, CirclePacking, MarimekkoChart, WaffleChart, RoseChart |
| Progress | Gauge, ProgressRings, BulletChart, FunnelChart |
| Flow | Sankey, ChordDiagram, ForceGraph, ArcDiagram, TreeDiagram |
| Place | MapChart |
| 3D | SurfacePlot, PointCloud |

[CHARTS.md](CHARTS.md) has a one-line example of each. `ygg-charts docs <Name>`, the docs site and Storybook have the props.

## Shared features

- **Axis titles:** `xLabel` and `yLabel`.
- **Numbers:** `format` takes `"USD"`, `"percent"`, `"compact"`, `"integer"` or `{ decimals, prefix, suffix }`; `formatValue` takes a function.
  Readouts and tables never round a value to fit; only axes shorten.
- **Dates and times:** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` with a time. A timestamp with an offset, or a `Date`, is drawn in UTC.
- **Notes:** `annotations` for reference lines, shaded ranges and labelled points.
- **Uncertainty:** `low` and `high` shade a range on LineChart and draw error bars on BarChart and ScatterChart.
- **Lines over bars:** `lines={['budget']}` on BarChart, on the same axis.
- **Layers:** `LayerChart` draws bars, lines, areas, points and candles on one x axis, with a right axis for a second unit. It can lie on its side, use log scales and split into small multiples.
- **Linked charts:** charts with the same `link` share a cursor and zoom together, across frameworks and chart types.
- **100% stacks:** `mode="percent"` on BarChart, `stack="percent"` on AreaChart.
- **Log scales:** `yScale="log"` on LineChart, ScatterChart (also `xScale`), BoxPlot and Candlestick.
- **Small multiples:** `facet="region"` on LineChart, AreaChart, Streamgraph, BarChart, ScatterChart and Histogram.
- **Zoom:** `zoom` on LineChart, AreaChart, Streamgraph, ScatterChart and Candlestick, by wheel, pinch, drag or keyboard; `onRangeChange` reports the stretch.
- **SVG:** `renderSvg(def, props)` draws any chart to a string, with no browser.

## Theming

- **Tokens.** `--yggc-*` CSS variables for colour and type. `--ygg-*` variables from ygg-ui are
   used when present, and light or dark follows the surface colour.
- **Mark style.** Variables for line width, corner radius, point size and hatching.
- **Mark shader.** The `shader` prop: a WGSL `fn paint(m: Mark) -> vec4f`.
- **Plot shader.** The `effect` prop: a WGSL `fn effect(uv: vec2f) -> vec4f` over the whole plot.

`shaders` and `effects` export ready-made ones. A shader that doesn't compile is reported to
`onShaderError` and the chart draws without it. On the Canvas 2D fallback, tokens and mark style apply;
shaders don't. `@mozabes/ygg-charts/themes/paper.css` is a ready theme
(`class="yggc-theme-paper"`, add `yggc-theme-paper-dark` for night).

## Large data

Builders stay near linear in the number of points. A LineChart thins each line to at most four points
per half pixel of width (first, lowest, highest and last: the same picture), formats readouts and table rows
only when they are shown, and the pointer finds the nearest point by binary search or a grid rather than a
scan. In Node, building a 300k-point LineChart takes about 0.5 s, and packing its marks for the GPU a few
milliseconds. Scatter-type charts still draw one mark per point. Above 4,000 marks a data change doesn't
animate, and the data table lists the first 500 rows.

`thinPolyline` and `lazyTable` are exported for charts of your own.

## Accessibility

`label` is required. Each chart also has a summary sentence, a data table (`table="hidden"`,
`"details"` or `"visible"`), and a keyboard readout. Series get patterns or symbols as well as colour, and motion stops
under reduced-motion.

With a screen reader, a chart says its label, its summary and which keys read it. Every reading ends with its
place ("3 of 12"):

| Key | Reads |
|---|---|
| Arrows | The next or previous value; along both sides of a grid |
| Home, End | The first, the last |
| H, L | The highest, the lowest, and which series it belongs to |
| Page Up, Page Down | Another panel, in small multiples |
| S | The summary again |
| ? | The keys this chart has |
| Enter, Escape | Choose this one (`onSelect`); close the readout |
| +, −, 0 | Zoom in, out and all the way out, with `zoom` |
| Shift+arrows | Turn a 3D chart |

On a phone, where there are no keys, the data table is the way to read the values. What is announced is
covered by tests, but nobody has used it with a real screen reader yet.

## Develop

```bash
yarn            # install
yarn storybook  # :6007
yarn test       # unit tests, plus every story in Chromium
yarn typecheck
yarn lint
yarn build      # the library, into dist/
yarn site       # docs site, :5193
```

The first test run needs `yarn playwright install chromium`. The docs site (and the second half of
`yarn typecheck`) also needs [ygg-ui](https://github.com/mozabes/ygg-ui) checked out and built at
`../ygg-ui`. The library itself does not.

MIT licensed.

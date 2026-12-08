# ygg-charts

React charts drawn with WebGPU, with a Canvas 2D fallback. 35 chart types, themed with CSS variables
and, if you want, your own WGSL. The only runtime dependency is React (19+).

```tsx
import { LineChart } from '@mozabes/ygg-charts';
import '@mozabes/ygg-charts/styles';

<LineChart label="Minutes walked per day" data={days} x="date" y="minutes" target={45} />;
```

Not published to npm yet.

## The charts

| Family | Charts |
|---|---|
| Trends | LineChart, AreaChart, Streamgraph, Sparkline |
| Comparison | BarChart, LollipopChart, DumbbellChart, SlopeChart, Waterfall |
| Distribution | Histogram, DensityPlot, BoxPlot, ViolinPlot, Beeswarm |
| Relationship | ScatterChart, Hexbin, ContourPlot, ParallelCoordinates, MatrixHeatmap, RadarChart |
| Time | CalendarHeatmap, Timeline, Candlestick |
| Parts | DonutChart, Treemap, Sunburst, RoseChart |
| Progress | Gauge, ProgressRings, BulletChart |
| Flow | Sankey, ChordDiagram, ForceGraph |
| 3D | SurfacePlot, PointCloud |

[CHARTS.md](CHARTS.md) has a one-line example of each. The docs site and Storybook have the props.

## Theming

1. **Tokens.** `--yggc-*` CSS variables for colour and type. `--ygg-*` variables from ygg-ui are
   used when present, and light or dark follows the surface colour.
2. **Mark style.** Variables for line width, corner radius, point size and hatching.
3. **Mark shader.** The `shader` prop: a WGSL `fn paint(m: Mark) -> vec4f`.
4. **Plot effect.** The `effect` prop: a WGSL `fn effect(uv: vec2f) -> vec4f` over the whole plot.

`shaders` and `effects` export ready-made ones. A shader that doesn't compile is reported to
`onShaderError` and the chart draws without it. On the Canvas 2D fallback, levels 1 and 2 apply;
shaders and effects don't. `@mozabes/ygg-charts/themes/atlas.css` is a ready theme
(`class="yggc-theme-atlas"`, add `yggc-theme-atlas-dark` for night).

## Accessibility

`label` is required. Each chart also has a summary sentence, a data table (`table="hidden"`,
`"details"` or `"visible"`), and a keyboard readout: arrows, Home, End, Enter and Escape;
Shift+arrows turns the 3D charts. Series get patterns or symbols as well as colour, and motion stops
under reduced-motion. It has not yet been tested with a screen reader.

## Without React

The charts themselves are plain TypeScript. `@mozabes/ygg-charts/core` imports no React:

```ts
import { lineDef, mountChart } from '@mozabes/ygg-charts/core';
import '@mozabes/ygg-charts/styles';

const chart = mountChart(element, lineDef, { label: 'Visits', data });
chart.update({ label: 'Visits', data: next });
chart.destroy();
```

Pass new arrays when data changes; editing an array in place is not noticed.

## Develop

```bash
yarn            # install
yarn storybook  # :6007
yarn test       # unit tests, plus every story in Chromium
yarn typecheck
yarn build      # the library, into dist/
yarn site       # docs site, :5193
```

The first test run needs `yarn playwright install chromium`. The docs site (and the second half of
`yarn typecheck`) also needs [ygg-ui](https://github.com/mozabes/ygg-ui) checked out and built at
`../ygg-ui`. The library itself does not.

MIT licensed.

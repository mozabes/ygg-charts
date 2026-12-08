# ygg-charts index

One line per chart, for whoever (or whichever agent) is building with it.

- Import from `@mozabes/ygg-charts`, and `@mozabes/ygg-charts/styles` once.
- Every chart needs `label`: its accessible name.
- Data is plain arrays. Accessors (`x`, `y`, `value`...) are a key or a function.
- Dates are `YYYY-MM-DD` strings.
- Width follows the container; set `height` in pixels to override the default.
- Theme with `--yggc-*` CSS variables; `@mozabes/ygg-charts/themes/atlas.css` is a ready theme.
- Without React, use `mountChart(element, lineDef, props)` from `@mozabes/ygg-charts/core`.

## Index

### Trends
- **LineChart** — Values over dates, numbers or categories. Missing days stay as gaps.
  `<LineChart label="Minutes walked per day" data={days} x="date" y="minutes" target={45} />`
- **AreaChart** — Series overlaid or stacked.
  `<AreaChart label="Harvest by month" data={rows} x="month" y="tons" series="crop" stack="stacked" />`
- **Streamgraph** — A stack centred on the middle, for shifting mixes.
  `<Streamgraph label="Harvest mix" data={rows} x="month" y="tons" series="crop" />`
- **Sparkline** — A tiny trend for a tile or table cell.
  `<Sparkline label="Recent minutes" data={[41, 38, 52, null, 47]} variant="area" />`

### Comparison
- **BarChart** — Single, grouped or stacked, upright or sideways.
  `<BarChart label="Harvest by crop" data={rows} x="month" y="tons" series="crop" mode="stacked" />`
- **LollipopChart** — A lighter bar chart.
  `<LollipopChart label="Ships built" data={[{ x: 'Lisbon', y: 78 }]} horizontal />`
- **DumbbellChart** — The gap between two values.
  `<DumbbellChart label="Literacy, two surveys" data={[{ label: 'Lisbon', start: 62, end: 78 }]} />`
- **SlopeChart** — Change between two moments.
  `<SlopeChart label="Rank movement" data={towns} startLabel="1870" endLabel="1890" />`
- **Waterfall** — How a total is built step by step.
  `<Waterfall label="Treasury" data={[{ x: 'Opening', y: 120 }, { x: 'Wages', y: -48 }, { x: 'Closing', total: true }]} />`

### Distribution
- **Histogram** — How often numbers fall in each range.
  `<Histogram label="Parcel weights" data={weights} bins={20} />`
- **DensityPlot** — Smoothed distribution curves.
  `<DensityPlot label="Readings" data={[{ group: 'North', value: 51.2 }]} />`
- **BoxPlot** — Median, middle half and outliers.
  `<BoxPlot label="Readings by quarter" data={readings} group="group" value="value" />`
- **ViolinPlot** — The shape of each distribution.
  `<ViolinPlot label="Readings by quarter" data={readings} />`
- **Beeswarm** — Every value as a dot, without overlap.
  `<Beeswarm label="Readings by quarter" data={readings} />`

### Relationship
- **ScatterChart** — Two numbers per item, with a symbol per group.
  `<ScatterChart label="Density against hardness" data={stones} series="series" trend />`
- **Hexbin** — Dense points counted into hexagons.
  `<Hexbin label="Soundings" data={points} />`
- **ContourPlot** — Density as contour bands.
  `<ContourPlot label="Where wrecks lie" data={points} points />`
- **ParallelCoordinates** — Many measures per item.
  `<ParallelCoordinates label="Soil samples" data={soil} dimensions={['x', 'y', 'z']} series="series" />`
- **MatrixHeatmap** — A value for every pair of categories.
  `<MatrixHeatmap label="Footfall" data={[{ x: 'Mon', y: 'Morning', value: 42 }]} values />`
- **RadarChart** — Several measures as a shape.
  `<RadarChart label="Two harbours" data={scores} series="series" max={10} />`

### Time
- **CalendarHeatmap** — One cell per day, shaded by quartile.
  `<CalendarHeatmap label="Pages written per day" data={days} weekStart={1} onSelect={openDay} />`
- **Timeline** — Spans of time in lanes.
  `<Timeline label="Atlas production" data={[{ label: 'Survey', start: '2025-03-04', end: '2025-04-18' }]} />`
- **Candlestick** — Open, high, low and close.
  `<Candlestick label="Price of salt" data={[{ date: '2025-03-01', open: 100, high: 103, low: 99, close: 102 }]} />`

### Parts
- **DonutChart** — Parts of a whole. hole={0} makes a pie.
  `<DonutChart label="Cargo by kind" data={[{ label: 'Timber', value: 38 }]} center="100" />`
- **Treemap** — Nested parts as rectangles.
  `<Treemap label="Land use" data={[{ label: 'Forest', children: [{ label: 'Pine', value: 420 }] }]} />`
- **Sunburst** — Nested parts as rings.
  `<Sunburst label="Land use" data={tree} />`
- **RoseChart** — Petals whose area is the value.
  `<RoseChart label="Storms by month" data={[{ label: 'Jan', value: 61 }]} />`

### Progress
- **Gauge** — One value on a dial.
  `<Gauge label="Reservoir level" value={68} target={80} unit="percent full" />`
- **ProgressRings** — Several goals at once.
  `<ProgressRings label="This week" data={[{ label: 'Walking', value: 82, max: 100 }]} />`
- **BulletChart** — A value against a target and bands.
  `<BulletChart label="Yearly goals" data={[{ label: 'Maps drawn', value: 31, target: 36, ranges: [15, 28] }]} />`

### Flow
- **Sankey** — Flows between stages.
  `<Sankey label="Where raw goods go" data={[{ source: 'Timber', target: 'Sawmill', value: 60 }]} />`
- **ChordDiagram** — Flows among one set of groups.
  `<ChordDiagram label="Journeys" data={[{ source: 'Bergen', target: 'Oslo', value: 34 }]} />`
- **ForceGraph** — A network that always lays out the same way.
  `<ForceGraph label="Paths" data={[{ source: 'Mill', target: 'Ford', value: 1 }]} />`

### 3D
- **SurfacePlot** — A grid of heights. Drag to turn it.
  `<SurfacePlot label="Sea floor" data={heights} />`
- **PointCloud** — A 3D scatter. Drag to turn it.
  `<PointCloud label="Specimens" data={points} series="series" />`

## Props every chart takes

- `label`: `string` — Accessible name. Required: say what the chart shows.
- `height?`: `number` — Plot height in CSS pixels. Width always follows the container.
- `renderer?`: `'auto' | 'webgpu' | 'canvas'` — `auto` uses WebGPU when the browser has it, else Canvas 2D.
- `table?`: `'hidden' | 'details' | 'visible'` — Where the data table goes: for screen readers only, behind a disclosure, or always shown.
- `legend?`: `boolean` — Set false to hide the legend.
- `animate?`: `boolean` — Set false to turn off transitions.
- `emptyText?`: `string` — Text shown when there is nothing to plot.
- `shader?`: `string` — WGSL defining `fn paint(m: Mark) -> vec4f`. WebGPU only.
- `effect?`: `string` — WGSL defining `fn effect(uv: vec2f) -> vec4f`, applied to the whole plot. WebGPU only.
- `shaderAnimated?`: `boolean` — Redraw every frame so shaders can use `u.time`.
- `onShaderError?`: `void`
- `onSelect?`: `void` — A mark was clicked, or Enter pressed on it.

## Props by chart

### LineChart
- `target?`: `number` — A dashed reference line at this value.
- `targetLabel?`: `string`
- `step?`: `boolean` — Draw steps instead of straight segments.
- `points?`: `boolean` — Mark each data point.
- `maxGap?`: `number` — Break the line where neighbours are further apart than this (days for dates).
- `endLabels?`: `boolean` — Name each series at the end of its line.
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Dates (`YYYY-MM-DD`), numbers or categories. Default `"x"`.
- `y?`: `Accessor<T>` — Default `"y"`. A null or missing value leaves a gap.
- `series?`: `Accessor<T>` — Splits the data into one series per value.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.
- `formatX?`: `(v: unknown) => string` — How x values are written.

### AreaChart
- `stack?`: `'none' | 'stacked' | 'stream'` — `stream` centres the stack, which makes a streamgraph.
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Dates (`YYYY-MM-DD`), numbers or categories. Default `"x"`.
- `y?`: `Accessor<T>` — Default `"y"`. A null or missing value leaves a gap.
- `series?`: `Accessor<T>` — Splits the data into one series per value.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.
- `formatX?`: `(v: unknown) => string` — How x values are written.

### Streamgraph
- `stack?`: `'none' | 'stacked' | 'stream'` — `stream` centres the stack, which makes a streamgraph.
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Dates (`YYYY-MM-DD`), numbers or categories. Default `"x"`.
- `y?`: `Accessor<T>` — Default `"y"`. A null or missing value leaves a gap.
- `series?`: `Accessor<T>` — Splits the data into one series per value.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.
- `formatX?`: `(v: unknown) => string` — How x values are written.

### Sparkline
- `data`: `T[]` — Numbers (null for a gap), or records read with `value`.
- `value?`: `Accessor<T>` — Reads each row’s number. A key or a function; default "value".
- `variant?`: `'line' | 'area' | 'bar'`
- `domain?`: `[number, number]` — Fixed [low, high] for the value axis. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### BarChart
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Category (or date) of each bar. Default `"x"`.
- `y?`: `Accessor<T>` — Default `"y"`.
- `series?`: `Accessor<T>` — Splits the data into one series per value, with a legend.
- `mode?`: `'grouped' | 'stacked'` — How several series share a category.
- `horizontal?`: `boolean` — Lay categories down the side.
- `values?`: `boolean` — Write each bar's value beside it.
- `target?`: `number` — A reference line at this value.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.
- `formatX?`: `(v: unknown) => string` — How x values are written.

### LollipopChart
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `y?`: `Accessor<T>` — Reads each row’s y. A key or a function; default "y".
- `horizontal?`: `boolean` — Lay categories down the side.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### DumbbellChart
- `data`: `T[]` — The rows to plot.
- `name?`: `Accessor<T>` — Default `"label"`.
- `start?`: `Accessor<T>` — Default `"start"`.
- `end?`: `Accessor<T>` — Default `"end"`.
- `startLabel?`: `string` — Name of the first value.
- `endLabel?`: `string` — Name of the second value.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### SlopeChart
- `data`: `T[]` — The rows to plot.
- `name?`: `Accessor<T>` — Default `"label"`.
- `start?`: `Accessor<T>` — Default `"start"`.
- `end?`: `Accessor<T>` — Default `"end"`.
- `startLabel?`: `string` — Name of the first value.
- `endLabel?`: `string` — Name of the second value.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Waterfall
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `y?`: `Accessor<T>` — The change at each step. Default `"y"`.
- `total?`: `Accessor<T>` — True for a step that shows the running total instead of a change.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Histogram
- `data`: `T[]` — Numbers, or records read with `value`.
- `value?`: `Accessor<T>` — Reads each row’s number. A key or a function; default "value".
- `bins?`: `number` — Roughly how many bins.
- `domain?`: `[number, number]` — Fixed [low, high] for the value axis. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### DensityPlot
- `data`: `T[]` — The rows to plot.
- `value?`: `Accessor<T>` — The number being measured. Default `"value"`.
- `group?`: `Accessor<T>` — One box, violin, swarm or curve per group. Default `"group"`.
- `domain?`: `[number, number]` — Fixed [low, high] for the value axis. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### BoxPlot
- `data`: `T[]` — The rows to plot.
- `value?`: `Accessor<T>` — The number being measured. Default `"value"`.
- `group?`: `Accessor<T>` — One box, violin, swarm or curve per group. Default `"group"`.
- `domain?`: `[number, number]` — Fixed [low, high] for the value axis. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### ViolinPlot
- `data`: `T[]` — The rows to plot.
- `value?`: `Accessor<T>` — The number being measured. Default `"value"`.
- `group?`: `Accessor<T>` — One box, violin, swarm or curve per group. Default `"group"`.
- `domain?`: `[number, number]` — Fixed [low, high] for the value axis. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Beeswarm
- `data`: `T[]` — The rows to plot.
- `value?`: `Accessor<T>` — The number being measured. Default `"value"`.
- `group?`: `Accessor<T>` — One box, violin, swarm or curve per group. Default `"group"`.
- `domain?`: `[number, number]` — Fixed [low, high] for the value axis. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### ScatterChart
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `y?`: `Accessor<T>` — Reads each row’s y. A key or a function; default "y".
- `series?`: `Accessor<T>` — Splits the data into one series per value, with a legend.
- `size?`: `Accessor<T>` — Makes it a bubble chart: point area follows this value.
- `name?`: `Accessor<T>` — Reads each row’s name.
- `maxRadius?`: `number`
- `xDomain?`: `[number, number]` — Fixed [low, high] for x. Default: fitted to the data.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `trend?`: `boolean` — Least-squares line through all points.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.
- `formatX?`: `(v: unknown) => string` — How x values are written.

### Hexbin
- `radius?`: `number` — Hexagon radius in pixels.
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `y?`: `Accessor<T>` — Reads each row’s y. A key or a function; default "y".
- `xDomain?`: `[number, number]` — Fixed [low, high] for x. Default: fitted to the data.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### ContourPlot
- `levels?`: `number` — How many levels to draw.
- `points?`: `boolean` — Draw the points over the contours.
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `y?`: `Accessor<T>` — Reads each row’s y. A key or a function; default "y".
- `xDomain?`: `[number, number]` — Fixed [low, high] for x. Default: fitted to the data.
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### ParallelCoordinates
- `data`: `T[]` — The rows to plot.
- `dimensions`: `string[]` — Keys of the numeric columns, one axis each.
- `series?`: `Accessor<T>` — Splits the data into one series per value, with a legend.
- `name?`: `Accessor<T>` — Reads each row’s name.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### MatrixHeatmap
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `y?`: `Accessor<T>` — Reads each row’s y. A key or a function; default "y".
- `value?`: `Accessor<T>` — Reads each row’s number. A key or a function; default "value".
- `diverging?`: `boolean` — Two hues around a midpoint, for values with a direction.
- `midpoint?`: `number` — Where the two hues meet. Default 0.
- `values?`: `boolean` — Write the values on the chart.
- `domain?`: `[number, number]` — Fixed [low, high] for the value axis. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### RadarChart
- `data`: `T[]` — One row per axis and series.
- `axis?`: `Accessor<T>` — Default `"axis"`.
- `value?`: `Accessor<T>` — Reads each row’s number. A key or a function; default "value".
- `series?`: `Accessor<T>` — Splits the data into one series per value, with a legend.
- `max?`: `number` — High end of the scale.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### CalendarHeatmap
- `data`: `T[]` — The rows to plot.
- `date?`: `Accessor<T>` — Default `"date"`.
- `value?`: `Accessor<T>` — Default `"value"`. Several rows for one day are added together.
- `start?`: `string` — First and last day shown. Default: a year ending on the latest date in the data.
- `end?`: `string` — Reads where each item ends.
- `weekStart?`: `0 | 1` — 0 for Sunday, 1 for Monday.
- `levels?`: `number[]` — Ascending thresholds: a value at or above `levels[i]` gets shade `i + 1`. Default: quartiles.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Timeline
- `data`: `T[]` — One bar per row of data.
- `name?`: `Accessor<T>` — Row name. Rows with the same name share a lane. Default `"label"`.
- `start?`: `Accessor<T>` — Reads where each item begins.
- `end?`: `Accessor<T>` — Reads where each item ends.
- `series?`: `Accessor<T>` — Splits the data into one series per value, with a legend.
- `marker?`: `string | number` — A vertical line, such as today.
- `formatX?`: `(v: unknown) => string` — How x values are written.

### Candlestick
- `data`: `T[]` — `{ date, open, high, low, close }`
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `yDomain?`: `[number, number]` — Fixed [low, high] for y. Default: fitted to the data.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### DonutChart
- `hole?`: `number` — Hole size from 0 (a pie) to 0.9.
- `center?`: `string` — Large text in the hole, and a line under it.
- `centerNote?`: `string`
- `data`: `T[]` — The rows to plot.
- `name?`: `Accessor<T>` — Default `"label"`.
- `value?`: `Accessor<T>` — Default `"value"`.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Treemap
- `data`: `TreeNode[]` — The rows to plot.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Sunburst
- `data`: `TreeNode[]` — The rows to plot.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### RoseChart
- `data`: `T[]` — The rows to plot.
- `name?`: `Accessor<T>` — Default `"label"`.
- `value?`: `Accessor<T>` — Default `"value"`.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Gauge
- `value`: `number | null` — Reads each row’s number. A key or a function; default "value".
- `min?`: `number` — Low end of the scale. Default 0.
- `max?`: `number` — High end of the scale.
- `target?`: `number` — A reference line at this value.
- `unit?`: `string` — Written under the number.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### ProgressRings
- `data`: `T[]` — `{ label, value, max? }`, outermost first.
- `max?`: `number` — High end of the scale.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### BulletChart
- `data`: `T[]` — `{ label, value, target?, ranges?: number[], max? }`
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### Sankey
- `data`: `Link[]` — The rows to plot.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### ChordDiagram
- `data`: `Link[]` — The rows to plot.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### ForceGraph
- `data`: `Link[]` — The rows to plot.
- `nodes?`: `GraphNode[]` — Optional: adds groups, sizes and unconnected nodes.
- `allLabels?`: `boolean` — Label every node, not only the best connected.

### SurfacePlot
- `data`: `number[][]` — `data[row][column]` is the height there.
- `xLabel?`: `string` — Name of the x axis.
- `yLabel?`: `string` — Name of the height axis.
- `zLabel?`: `string` — Name of the depth axis.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

### PointCloud
- `data`: `T[]` — The rows to plot.
- `x?`: `Accessor<T>` — Reads each row’s x. A key or a function; default "x".
- `y?`: `Accessor<T>` — Reads each row’s y. A key or a function; default "y".
- `z?`: `Accessor<T>` — Reads each row’s depth. A key or a function; default "z".
- `series?`: `Accessor<T>` — Splits the data into one series per value, with a legend.
- `formatValue?`: `(v: number) => string` — How values are written on axes, readouts and the table.

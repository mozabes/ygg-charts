# ygg-charts index

One line per chart, for whoever (or whichever agent) is building with it. `ygg-charts docs <Name>` gives props.

- Components: `@mozabes/ygg-charts/react`, `/vue`, `/solid`; Svelte actions: `/svelte`. Import `@mozabes/ygg-charts/styles` once.
- No framework: `mountChart(element, lineDef, props)` or `mountSpec(element, { chart: 'LineChart', ... })` from `@mozabes/ygg-charts`.
- Every chart needs `label`: its accessible name.
- Data is plain arrays. Accessors (`x`, `y`, `value`...) are a key or a function.
- Dates are `YYYY-MM-DD` strings.
- Width follows the container; set `height` in pixels to override the default.
- Theme with `--yggc-*` CSS variables; `@mozabes/ygg-charts/themes/paper.css` is a ready theme.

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
  `<Timeline label="Map production" data={[{ label: 'Survey', start: '2025-03-04', end: '2025-04-18' }]} />`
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

import { Code, Container, Hero, List, Prose, Section, Stack, Text } from '@mozabes/ygg-ui';

const block = (language: string, code: string) => <Code block language={language} copyable>{code}</Code>;

export function Guide() {
  return (
    <>
      <Hero contained size="compact" title="Guide" lede="Installing, using it without React, accessibility, and how a chart is put together." />
      <Container size="medium">
        <Stack gap="large" padding="medium">
          <Section title="Install" rule>
            <Text>The package is not on a registry yet. Build it and pack it, then depend on the tarball.</Text>
            {block('sh', 'yarn build\nnpm pack')}
            {block('tsx', "import '@mozabes/ygg-charts/styles';\nimport '@mozabes/ygg-charts/themes/atlas.css'; // optional\nimport { BarChart } from '@mozabes/ygg-charts';")}
          </Section>
          <Section title="Data" rule>
            <List items={[
              'Plain arrays. An accessor such as x, y or value is a key or a function.',
              'Dates are YYYY-MM-DD strings, so no time zone can move a day.',
              'A null value is a gap, not a zero. A line also breaks where dates skip.',
              'Width follows the container. Give height in pixels to override the default.',
            ]} />
          </Section>
          <Section title="Without React" rule>
            <Text>A chart is a pure function from props and size to a scene. The host puts it on the page with plain DOM, so a wrapper for another framework only has to mount, update and destroy.</Text>
            {block('ts', "import { mountChart, lineDef } from '@mozabes/ygg-charts/core';\n\nconst chart = mountChart(element, lineDef, { label: 'Visits', data });\nchart.update({ label: 'Visits', data: newer });\nchart.destroy();")}
            <Text size="small" tone="muted">Vue, Solid and Svelte wrappers are planned, not written.</Text>
          </Section>
          <Section title="Accessibility" rule>
            <List items={[
              'label is required: it names the chart.',
              'A summary sentence and a data table are always present. table="details" or "visible" shows the table to everyone.',
              'Tab to a plot, then use the arrow keys, Home, End, Enter and Escape. Each move is announced.',
              '3D charts turn with a drag, or Shift and the arrow keys.',
              'Motion stops when the system asks for reduced motion.',
            ]} />
            <Text size="small" tone="muted">Not yet tested with a screen reader.</Text>
          </Section>
          <Section title="Layers" rule>
            <Prose>
              <p><strong>Math</strong> (scales, ticks, statistics, layouts), then <strong>marks</strong> (rectangles, points, lines, polygons and bands), then <strong>charts</strong>. Both renderers draw the same marks, so a chart never knows which one is in use.</p>
              <p>You can write your own chart as a definition and hand it to <code>createChart</code>.</p>
            </Prose>
            {block('tsx', "import { createChart, type ChartDef, type CommonProps } from '@mozabes/ygg-charts';\n\nconst dots: ChartDef<CommonProps & { values: number[] }> = {\n  name: 'Dots',\n  defaultHeight: 80,\n  build: ({ values }, { width, height }) => ({\n    marks: values.map((v, i) => ({ type: 'point', x: ((i + 0.5) / values.length) * width, y: height / 2, r: v, fill: 'series-0' })),\n    labels: [],\n    hits: [],\n    table: { columns: ['Value'], rows: values.map((v) => [v]) },\n    summary: `${values.length} dots.`,\n  }),\n};\n\nexport const Dots = createChart(dots);")}
          </Section>
        </Stack>
      </Container>
    </>
  );
}

import { Card, Code, Container, Heading, Hero, List, Prose, Section, Stack, Text } from '@mozabes/ygg-ui';

import { features, linkedCharts } from '../../../src/catalog/features';
import { samples } from '../../../src/catalog/samples';
import type { ChartSpec } from '../../../src/spec';
import { components } from '../ChartCard';
import { Note } from '../Note';

function Feature({ spec: { chart, ...props } }: { spec: ChartSpec }) {
  const Chart = components[samples.find((s) => s.name === chart)!.id];
  return <Chart {...props} />;
}

const block = (language: string, code: string) => <Code block language={language} copyable>{code}</Code>;

export function Guide() {
  return (
    <>
      <Hero contained="medium" size="compact" title="Guide" lede="Installing, using it with your framework, accessibility, and how a chart is put together." />
      <Container size="medium">
        <Stack gap="large" className="page">
          <Section title="Install" rule>
            <Text>The package is not on a registry yet. Build it and pack it, then depend on the tarball.</Text>
            {block('sh', 'yarn build\nnpm pack')}
            {block('ts', "import '@mozabes/ygg-charts/styles';\nimport '@mozabes/ygg-charts/themes/paper.css'; // optional\n\nimport { BarChart } from '@mozabes/ygg-charts/react'; // or /vue, /solid\nimport { barChart } from '@mozabes/ygg-charts/svelte';\nimport { mountChart, barDef } from '@mozabes/ygg-charts'; // no framework")}
            <Text size="small" tone="muted">The package has no dependencies. React, Vue and Solid are optional peers, needed only by their own wrapper. The Svelte wrapper imports nothing from Svelte.</Text>
          </Section>
          <Section title="Data" rule>
            <List items={[
              'Plain arrays. An accessor such as x, y or value is a key or a function.',
              'Dates are YYYY-MM-DD strings, so no time zone can move a day.',
              'With a time of day, write YYYY-MM-DDTHH:mm. It is drawn as written, or in UTC when it has an offset.',
              'A null value is a gap, not a zero. A line also breaks where dates skip.',
              'Width follows the container. Give height in pixels to override the default.',
            ]} />
          </Section>
          <Section title="What charts share" rule>
            <Stack gap="large" className="feature-list">
              <Card className="chart-card">
                <Stack gap="large">
                  <Stack gap="small">
                    <Heading level={3} size="large">Linked charts</Heading>
                    <Text size="small" tone="muted"><Note>Charts with the same `link` share a cursor, and those with `zoom` zoom together. Point at one to read both.</Note></Text>
                  </Stack>
                  {linkedCharts.map((spec) => <Feature key={spec.chart} spec={spec} />)}
                </Stack>
              </Card>
              {features.map(({ id, title, note, spec }) => (
                <Card key={id} className="chart-card">
                  <Stack gap="small">
                    <Heading level={3} size="large">{title}</Heading>
                    <Text size="small" tone="muted"><Note>{note}</Note></Text>
                    <Feature spec={spec} />
                  </Stack>
                </Card>
              ))}
            </Stack>
          </Section>
          <Section title="Frameworks" rule>
            <List items={[
              'React and Solid: components with the chart props plus ordinary div props.',
              'Vue: the same. Events are @select and @shader-error, and a switch can be written bare, as in <BarChart horizontal />.',
              'Svelte: actions, written use:barChart={props} on any element.',
              'In every one, pass a new array when data changes. Editing one in place is not noticed.',
              'Charts draw in the browser. On a server each renders an empty element.',
            ]} />
            <Text>With no framework, a chart is mounted, updated and destroyed by hand:</Text>
            {block('ts', "import { mountChart, lineDef } from '@mozabes/ygg-charts';\n\nconst chart = mountChart(element, lineDef, { label: 'Visits', data });\nchart.update({ label: 'Visits', data: newer });\nchart.destroy();")}
          </Section>
          <Section title="Accessibility" rule>
            <List items={[
              'label is required: it names the chart.',
              'A summary sentence and a data table are always present. table="details" or "visible" shows the table to everyone.',
              'Tab to a plot and read it with the arrow keys. Each reading is announced with its place, like 3 of 12.',
              'H and L go to the highest and lowest, S repeats the summary, Page Up and Page Down change panel, and ? lists the keys.',
              '3D charts turn with a drag, or Shift and the arrow keys.',
              'Motion stops when the system asks for reduced motion.',
            ]} />
            <Text size="small" tone="muted">What is announced is tested, but nobody has used it with a real screen reader yet.</Text>
          </Section>
          <Section title="Layers" rule>
            <Prose>
              <p><strong>Math</strong> (scales, ticks, statistics, layouts), then <strong>marks</strong> (rectangles, points, lines, polygons and bands), then <strong>charts</strong>. Both renderers draw the same marks, so a chart never knows which one is in use.</p>
              <p>You can write your own chart as a definition and hand it to the <code>createChart</code> of your framework.</p>
            </Prose>
            {block('tsx', "import type { ChartDef, CommonProps } from '@mozabes/ygg-charts';\nimport { createChart } from '@mozabes/ygg-charts/react';\n\nconst dots: ChartDef<CommonProps & { values: number[] }> = {\n  name: 'Dots',\n  defaultHeight: 80,\n  build: ({ values }, { width, height }) => ({\n    marks: values.map((v, i) => ({ type: 'point', x: ((i + 0.5) / values.length) * width, y: height / 2, r: v, fill: 'series-0' })),\n    labels: [],\n    hits: [],\n    table: { columns: ['Value'], rows: values.map((v) => [v]) },\n    summary: `${values.length} dots.`,\n  }),\n};\n\nexport const Dots = createChart(dots);")}
          </Section>
        </Stack>
      </Container>
    </>
  );
}

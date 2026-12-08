import { Button, Container, Grid, Hero, Section, Stack, Text } from '@mozabes/ygg-ui';
import { byId, samples } from '../../../src/catalog/samples';
import { Frameworks } from '../Frameworks';
import { ChartCard } from '../ChartCard';

const FEATURED = ['sankey', 'calendar-heatmap', 'rose-chart', 'scatter-chart', 'streamgraph', 'surface-plot'];

export function Home() {
  return (
    <>
      <Hero
        contained
        align="center"
        size="display"
        title="ygg-charts"
        lede={`${samples.length} charts, drawn with WebGPU, for React, Vue, Solid, Svelte or no framework at all. No dependencies.`}
        actions={
          <>
            <Button variant="primary" href="/charts">See the charts</Button>
            <Button href="/theming">Restyle them</Button>
            <Button href="/agents">Use with an agent</Button>
          </>
        }
      />
      <Container>
        <Stack gap="large" padding="medium">
          <Grid minColumnWidth="22rem" gap="large">
            {FEATURED.map((id) => <ChartCard key={id} sample={byId(id)} height={260} linked />)}
          </Grid>
          <Section title="One import, plain data" rule>
            <Frameworks name="LineChart" code='<LineChart label="Minutes walked per day" data={days} x="date" y="minutes" target={45} />' spec={{ chart: 'LineChart', label: 'Minutes walked per day', data: [{ date: '2026-03-01', minutes: 41 }], x: 'date', y: 'minutes', target: 45 }} />
          </Section>
          <Grid minColumnWidth="16rem" gap="large">
            <Section title="Read by everyone">
              <Text>Every chart has a name, a one-sentence summary, a data table and a keyboard readout. Patterns and symbols back up colour where a theme asks for them.</Text>
            </Section>
            <Section title="Yours to restyle">
              <Text>Set a few CSS variables, change the mark style, write a WGSL paint function for the marks, or run an effect over the whole plot.</Text>
            </Section>
            <Section title="No dependencies">
              <Text>The charts are plain functions that draw into any element. Each framework wrapper is a few lines, and you only bring the framework you already use.</Text>
            </Section>
            <Section title="Built for agents">
              <Text>A command line to find and read charts, and charts written as JSON that can be checked without a browser.</Text>
            </Section>
          </Grid>
        </Stack>
      </Container>
    </>
  );
}

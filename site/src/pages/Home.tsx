import { Button, Code, Container, Grid, Hero, Section, Stack, Text } from '@mozabes/ygg-ui';
import { byId, samples } from '../../../src/catalog/samples';
import { Plate } from '../Plate';

const FEATURED = ['sankey', 'calendar-heatmap', 'rose-chart', 'scatter-chart', 'streamgraph', 'surface-plot'];

export function Home() {
  return (
    <>
      <Hero
        contained
        align="center"
        size="display"
        eyebrow="An atlas for React"
        title="ygg-charts"
        lede={`${samples.length} charts, drawn with WebGPU and inked for any theme. Where there is no WebGPU, the same marks are drawn on Canvas 2D.`}
        actions={
          <>
            <Button variant="primary" href="/charts">Open the atlas</Button>
            <Button href="/theming">Restyle it</Button>
          </>
        }
      />
      <Container>
        <Stack gap="large" padding="medium">
          <Grid minColumnWidth="22rem" gap="large">
            {FEATURED.map((id) => <Plate key={id} sample={byId(id)} height={260} linked />)}
          </Grid>
          <Section title="One import, plain data" rule>
            <Code block language="tsx" copyable>{`import '@mozabes/ygg-charts/styles';
import { LineChart } from '@mozabes/ygg-charts';

<LineChart label="Minutes walked per day" data={days} x="date" y="minutes" target={45} />`}</Code>
          </Section>
          <Grid minColumnWidth="18rem" gap="large">
            <Section title="Read by everyone">
              <Text>Every chart has a name, a one-sentence summary, a data table and a keyboard readout. Patterns and symbols back up colour where a theme asks for them.</Text>
            </Section>
            <Section title="Yours to ink">
              <Text>Set a few CSS variables, change the mark style, write a WGSL paint function for the marks, or run an effect over the whole plot.</Text>
            </Section>
            <Section title="Light to carry">
              <Text>React is the only dependency. The charts themselves are plain functions, so wrappers for Vue, Solid and Svelte can be thin.</Text>
            </Section>
          </Grid>
        </Stack>
      </Container>
    </>
  );
}

import { Container, Grid, Hero, Section, Stack } from '@mozabes/ygg-ui';
import { samples } from '../../../src/catalog/samples';
import { ChartCard } from '../ChartCard';

export function Charts() {
  const families = [...new Set(samples.map((s) => s.family))];
  return (
    <>
      <Hero contained size="compact" title="The charts" lede="Every one is live. Hover, or tab to a plot and use the arrow keys. Open a chart for its props and examples." />
      <Container>
        <Stack gap="large" padding="medium">
          {families.map((family) => (
            <Section key={family} id={family.toLowerCase()} title={family} rule>
              <Grid minColumnWidth="22rem" gap="large" className="feature-list">
                {samples.filter((s) => s.family === family).map((s) => <ChartCard key={s.id} sample={s} linked />)}
              </Grid>
            </Section>
          ))}
        </Stack>
      </Container>
    </>
  );
}

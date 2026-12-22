import { Card, Heading, Link, Stack, Text } from '@mozabes/ygg-ui';
import type { ReactNode } from 'react';
import type { Sample } from '../../src/catalog/samples';
import { samples } from '../../src/catalog/samples';
import { createChart } from '../../src/react/createChart';

export const components = Object.fromEntries(samples.map((s) => [s.id, createChart<any>(s.def)]));

export function Live({ sample, ...rest }: { sample: Sample } & Record<string, unknown>) {
  const Chart = components[sample.id];
  return <Chart {...(sample.props as any)} {...rest} />;
}

/** A chart on a card. Cards in a row share a height, so shorter charts sit in the middle. */
export function ChartCard({ sample, height, footer, linked = false, level = 3 }: { sample: Sample; height?: number; footer?: ReactNode; linked?: boolean; level?: 2 | 3 }) {
  const own = sample.name === 'Sparkline' ? 48 : sample.name === 'CalendarHeatmap' ? undefined : height;
  return (
    <Card className="chart-card" footer={footer} fill>
      <Stack gap="3xSmall" align="center">
        <Heading level={level} size="large">{linked ? <Link href={`/charts/${sample.id}`} variant="muted">{sample.name}</Link> : sample.name}</Heading>
        <Text size="small" tone="muted" className="note">{sample.note}</Text>
      </Stack>
      <Stack grow justify="center" className="chart-body">
        <Live sample={sample} height={own} />
      </Stack>
    </Card>
  );
}

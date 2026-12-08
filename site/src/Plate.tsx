import { Card, Heading, Link, Stack, Text } from '@mozabes/ygg-ui';
import type { ReactNode } from 'react';
import type { Sample } from '../../src/catalog/samples';
import { samples } from '../../src/catalog/samples';
import { createChart } from '../../src/react/createChart';

export const components = Object.fromEntries(samples.map((s) => [s.id, createChart<any>(s.def)]));

export function roman(n: number): string {
  const table: [number, string][] = [[40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [value, text] of table) while (n >= value) (out += text), (n -= value);
  return out;
}

export const plateNumber = (sample: Sample) => `Plate ${roman(samples.indexOf(sample) + 1)}`;

export function Live({ sample, ...rest }: { sample: Sample } & Record<string, unknown>) {
  const Chart = components[sample.id];
  return <Chart {...(sample.props as any)} {...rest} />;
}

export function Plate({ sample, height, footer, linked = false }: { sample: Sample; height?: number; footer?: ReactNode; linked?: boolean }) {
  return (
    <Card className="plate" footer={footer}>
      <Stack gap="small">
        <Stack gap="3xSmall" align="center">
          <Text size="xSmall" tone="muted">{plateNumber(sample)}</Text>
          <Heading level={3} size="large">{linked ? <Link href={`/charts/${sample.id}`} variant="muted">{sample.name}</Link> : sample.name}</Heading>
          <Text size="small" tone="muted" className="note">{sample.note}</Text>
        </Stack>
        <Live sample={sample} height={sample.name === 'Sparkline' ? 48 : height} />
      </Stack>
    </Card>
  );
}

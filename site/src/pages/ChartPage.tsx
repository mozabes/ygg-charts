import { Card, Code, Container, Grid, Hero, Link, PrevNext, Section, SimpleTable, Stack, Switch, Text, ToggleGroup } from '@mozabes/ygg-ui';
import { Note } from '../Note';
import { useState } from 'react';
import { samples, type Sample } from '../../../src/catalog/samples';
import { Frameworks } from '../Frameworks';
import { Live } from '../ChartCard';
import { BASE } from '../router';
import props from '../props.json';

interface Prop { name: string; type: string; optional: boolean; doc: string }

function PropsTable({ rows, caption }: { rows: Prop[]; caption: string }) {
  return (
    <SimpleTable caption={caption} density="compact">
      <thead>
        <tr><th>Prop</th><th>Type</th><th>Notes</th></tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.name}>
            <td><Code>{p.name}</Code>{p.optional ? '' : ' (required)'}</td>
            <td><Code>{p.type}</Code></td>
            <td><Note>{p.doc}</Note></td>
          </tr>
        ))}
      </tbody>
    </SimpleTable>
  );
}

export function ChartPage({ sample }: { sample: Sample }) {
  const [renderer, setRenderer] = useState('auto');
  const [table, setTable] = useState(false);
  const [used, setUsed] = useState('');
  const [selected, setSelected] = useState('');
  const [zoomable, setZoomable] = useState(false);
  const at = samples.indexOf(sample);
  const takesZoom = (props.own as Record<string, Prop[]>)[sample.name].some((p) => p.name === 'zoom');
  const link = (s: Sample | undefined) => (s ? { title: s.name, href: `/charts/${s.id}` } : undefined);
  return (
    <>
      <Hero contained size="compact" eyebrow={sample.family} title={sample.name} lede={sample.note} />
      <Container>
        <Stack gap="large" className="page">
          <Stack direction="row" gap="large" wrap align="center">
            <ToggleGroup aria-label="Renderer" value={renderer} onChange={(v) => v && setRenderer(v)} options={[{ value: 'auto', label: 'Auto' }, { value: 'webgpu', label: 'WebGPU' }, { value: 'canvas', label: 'Canvas 2D' }]} />
            <Switch label="Show data table" checked={table} onChange={(e) => setTable(e.target.checked)} />
          </Stack>
          <Card className="chart-card">
            <div ref={(node) => {
              if (!node) return;
              const read = () => {
                setUsed(node.querySelector<HTMLElement>('.yggc')?.dataset.renderer ?? '');
                setZoomable(Boolean(node.querySelector('[data-zoom]')));
              };
              const watch = new MutationObserver(read);
              watch.observe(node, { subtree: true, attributes: true, attributeFilter: ['data-renderer', 'data-zoom'] });
              read();
              return () => watch.disconnect();
            }}>
              <Live sample={sample} zoom={takesZoom || undefined} renderer={renderer} table={table ? 'visible' : 'hidden'} height={sample.name === 'Sparkline' ? 64 : undefined} onSelect={(_: unknown, hit: { title: string }) => setSelected(hit.title)} />
            </div>
          </Card>
          <Text size="small" tone="muted" aria-live="polite">
            Drawn with {used === 'webgpu' ? 'WebGPU' : used === 'canvas' ? 'Canvas 2D' : '…'}.{selected ? ` Selected: ${selected}.` : ' Click a mark, or press Enter on it, to select.'}
            {zoomable && ' Scroll or pinch to zoom, drag to pick a stretch, double-click to reset.'}
          </Text>
          <Section title="Example" rule>
            <Frameworks name={sample.name} code={sample.code} />
            <Text size="small">
              <Link href={`${BASE}/docs/${sample.id}.md`} external>This page as Markdown, for an agent</Link>
            </Text>
          </Section>
          <Section title="Props" rule>
            <Grid columns={1} gap="large">
              <PropsTable caption={`${sample.name} props`} rows={(props.own as Record<string, Prop[]>)[sample.name]} />
              <PropsTable caption="Props every chart takes" rows={props.common as Prop[]} />
            </Grid>
            <Text size="small" tone="muted">Native div props such as className, style, id and ref go to the outer element.</Text>
          </Section>
          <PrevNext previous={link(samples[at - 1])} next={link(samples[at + 1])} />
        </Stack>
      </Container>
    </>
  );
}

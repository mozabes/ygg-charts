import { Alert, Card, Code, ColorPicker, Container, Grid, Heading, Hero, Range, Section, Select, SimpleTable, Stack, Switch, Text, Textarea, ToggleGroup } from '@mozabes/ygg-ui';
import { useDeferredValue, useEffect, useState, type CSSProperties } from 'react';
import { byId } from '../../../src/catalog/samples';
import { gpuDevice } from '../../../src/gpu/surface';
import { effects, shaders } from '../../../src/shaders';
import { Live } from '../ChartCard';
import { css, FONTS, PRESETS, variables, type Settings } from './themes';

const DEMOS = ['bar-chart', 'line-chart', 'donut-chart', 'calendar-heatmap', 'area-chart', 'scatter-chart'];
const SHADED = ['bar-chart', 'donut-chart', 'area-chart'];

const LABELS: Record<string, string> = {
  fade: 'Fade to the base',
  halftone: 'Halftone dots',
  inkWash: 'Uneven ink',
  engraving: 'Engraved lines',
  shimmer: 'Moving light',
  grain: 'Paper grain',
  glow: 'Glow',
  misprint: 'Off register',
};

export function Theming() {
  const [preset, setPreset] = useState('Paper');
  const [settings, setSettings] = useState<Settings>(PRESETS.Paper);
  // Start with one on, so the section shows what it does before anything is touched.
  const [shaderName, setShader] = useState('halftone');
  const [effectName, setEffect] = useState('none');
  const [shaderCode, setShaderCode] = useState<string>(shaders.halftone);
  const [effectCode, setEffectCode] = useState('');
  const [editing, setEditing] = useState('marks');
  const [animated, setAnimated] = useState(true);
  const [error, setError] = useState('');
  const [gpu, setGpu] = useState<boolean | null>(null);
  useEffect(() => {
    gpuDevice().then((d) => setGpu(!!d));
  }, []);
  // Typing shouldn't compile a pipeline on every key.
  const shader = useDeferredValue(useSettled(shaderCode));
  const effect = useDeferredValue(useSettled(effectCode));

  const set = (change: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...change }));
    setPreset('');
  };
  const colour = (label: string, value: string, onChange: (v: string) => void) => (
    <ColorPicker key={label} label={label} value={value} onChange={onChange} swatches={settings.series.concat(settings.surface, settings.ink)} />
  );
  const slider = (label: string, key: 'radius' | 'lineWidth' | 'pointSize' | 'fontSize', min: number, max: number, step: number) => (
    <Range label={label} min={min} max={max} step={step} value={settings[key]} format={(v) => `${v}px`} onChange={(e) => set({ [key]: Number(e.target.value) })} />
  );
  const jsx = [
    '<BarChart',
    '  className="my-charts"',
    '  label="Harvest"',
    '  data={rows}',
    ...(shader ? ['  shader={paint}'] : []),
    ...(effect ? ['  effect={effect}'] : []),
    ...((shader || effect) && animated ? ['  shaderAnimated'] : []),
    '/>',
  ].join('\n');

  return (
    <>
      <Hero contained size="compact" title="Theming" lede="From a few CSS variables to your own WGSL. Change anything here and copy what it prints." />
      <Container>
        <Stack gap="large" className="page">
          <Section title="What you can change" rule>
            <SimpleTable>
              <thead><tr><th>Part</th><th>What you change</th><th>Canvas 2D fallback</th></tr></thead>
              <tbody>
                <tr><td>Tokens</td><td>--yggc-* variables for colour and type; --ygg-* tokens are read too</td><td>Same</td></tr>
                <tr><td>Mark style</td><td>Line width, corner radius, point size, hatching</td><td>Same</td></tr>
                <tr><td>Mark shader</td><td>The shader prop: how each mark is filled</td><td>Plain fill</td></tr>
                <tr><td>Plot shader</td><td>The effect prop: a pass over the whole plot</td><td>No effect</td></tr>
              </tbody>
            </SimpleTable>
          </Section>

          <Stack direction="row" gap="medium" wrap align="center">
            <Text weight="semibold">Start from</Text>
            <ToggleGroup aria-label="Preset" value={preset} onChange={(v) => { if (!v) return; setPreset(v); setSettings(PRESETS[v]); }} options={Object.keys(PRESETS).map((p) => ({ value: p, label: p }))} />
          </Stack>

          <Grid aside="start" asideWidth="19rem" gap="large">
            <Card>
              <Stack gap="large">
                <Heading level={3} size="medium">Colours and type</Heading>
                {colour('Surface', settings.surface, (v) => set({ surface: v }))}
                {colour('Text', settings.ink, (v) => set({ ink: v }))}
                {colour('Grid', settings.grid, (v) => set({ grid: v }))}
                {settings.series.slice(0, 3).map((c, i) => colour(`Series ${i + 1}`, c, (v) => set({ series: settings.series.map((x, k) => (k === i ? v : x)) })))}
                {colour('Ramp, low', settings.rampLow, (v) => set({ rampLow: v }))}
                {colour('Ramp, high', settings.rampHigh, (v) => set({ rampHigh: v }))}
                <Select label="Font" value={settings.font} onChange={(e) => set({ font: e.target.value })}>
                  {Object.keys(FONTS).map((f) => <option key={f}>{f}</option>)}
                </Select>
                {slider('Text size', 'fontSize', 9, 16, 1)}
                <Heading level={3} size="medium">Mark style</Heading>
                {slider('Line width', 'lineWidth', 1, 5, 0.2)}
                {slider('Corner radius', 'radius', 0, 10, 1)}
                {slider('Point size', 'pointSize', 2, 7, 0.5)}
                <Switch label="Hatching" checked={settings.patterns} onChange={(e) => set({ patterns: e.target.checked })} />
                <Text size="small" tone="muted">Check new colours for colour-blind readers before relying on them.</Text>
              </Stack>
            </Card>
            <Card className="studio-stage" style={{ ...variables(settings), background: settings.surface, color: settings.ink } as CSSProperties}>
              <Grid minColumnWidth="18rem" gap="large">
                {DEMOS.map((id) => (
                  <Stack key={id} justify="center">
                    <Live sample={byId(id)} height={id === 'calendar-heatmap' ? undefined : 220} />
                  </Stack>
                ))}
              </Grid>
            </Card>
          </Grid>

          <Section title="Mark and plot fill shaders" rule lede="A mark shader decides how bars, slices and areas are filled. A plot shader runs over the finished picture. Pick one to see it, then edit its code.">
            {gpu === false && <Alert variant="warning" className="no-gpu">This browser has no WebGPU, so these charts are drawn on Canvas 2D and ignore shaders.</Alert>}
            <Grid minColumnWidth="24rem" gap="large">
              <Stack gap="medium">
                <Grid minColumnWidth="13rem" gap="medium">
                  <Select label="Mark shader" value={shaderName} onChange={(e) => { setError(''); setEditing('marks'); setShader(e.target.value); setShaderCode(shaders[e.target.value as keyof typeof shaders] ?? ''); }}>
                    <option value="none">None</option>
                    {Object.keys(shaders).map((k) => <option key={k} value={k}>{LABELS[k] ?? k}</option>)}
                  </Select>
                  <Select label="Plot shader" value={effectName} onChange={(e) => { setError(''); setEditing('plot'); setEffect(e.target.value); setEffectCode(effects[e.target.value as keyof typeof effects] ?? ''); }}>
                    <option value="none">None</option>
                    {Object.keys(effects).map((k) => <option key={k} value={k}>{LABELS[k] ?? k}</option>)}
                  </Select>
                </Grid>
                <ToggleGroup aria-label="Code to edit" value={editing} onChange={(v) => v && setEditing(v)} options={[{ value: 'marks', label: 'Mark code' }, { value: 'plot', label: 'Plot code' }]} />
                {editing === 'marks' ? (
                  <Textarea label="WGSL paint function" className="code-input" rows={12} spellCheck={false} value={shaderCode} placeholder={'fn paint(m: Mark) -> vec4f {\n  return m.color;\n}'} onChange={(e) => { setError(''); setShaderCode(e.target.value); }} />
                ) : (
                  <Textarea label="WGSL effect function" className="code-input" rows={12} spellCheck={false} value={effectCode} placeholder={'fn effect(uv: vec2f) -> vec4f {\n  return plot(uv);\n}'} onChange={(e) => { setError(''); setEffectCode(e.target.value); }} />
                )}
                <Switch label="Redraw every frame, so u.time moves" checked={animated} onChange={(e) => setAnimated(e.target.checked)} />
                {error && <Alert variant="danger">The shader did not compile, so the plain one is used. {error}</Alert>}
                <Text size="small" tone="muted">
                  A paint function receives m.color, m.uv (0 to 1 across the mark), m.px (pixels), m.value and m.series. Both kinds can read u.time, u.size, u.ink and u.surface. A plot shader samples the drawing with plot(uv), premultiplied. Shaders never touch text or controls.
                </Text>
              </Stack>
              {/* Hatching is off here so the shader is what you see. */}
              <Card className="studio-stage" style={{ ...variables({ ...settings, patterns: false }), background: settings.surface, color: settings.ink } as CSSProperties}>
                <Stack gap="large">
                  {SHADED.map((id) => (
                    <Live key={id} sample={byId(id)} height={210} shader={shader || undefined} effect={effect || undefined} shaderAnimated={animated && Boolean(shader || effect)} onShaderError={setError} />
                  ))}
                </Stack>
              </Card>
            </Grid>
          </Section>

          <Section title="What to copy" rule>
            <Grid minColumnWidth="22rem" gap="large">
              <Code block language="css" copyable maxHeight="24rem">{css(settings)}</Code>
              <Stack gap="medium">
                <Code block language="tsx" copyable>{jsx}</Code>
                {shader && <Code block language="wgsl" copyable maxHeight="14rem">{shader}</Code>}
                {effect && <Code block language="wgsl" copyable maxHeight="14rem">{effect}</Code>}
              </Stack>
            </Grid>
          </Section>
        </Stack>
      </Container>
    </>
  );
}

function useSettled(value: string, delay = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

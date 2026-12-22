import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, spyOn, userEvent, waitFor } from 'storybook/test';
import { byId, samples } from '../catalog/samples';
import { gpuDevice } from '../gpu/surface';
import { effects, shaders } from '../index';
import { BarChart, CalendarHeatmap, LineChart, SurfacePlot } from '../react';
import { chartFor, drawn } from './helpers';

const meta: Meta = { title: 'Behaviour' };
export default meta;
type Story = StoryObj;

const bars = [
  { x: 'Oak', y: 12 },
  { x: 'Elm', y: 30 },
  { x: 'Ash', y: 21 },
];
const select = fn();

export const KeyboardAndSelect: Story = {
  render: () => <BarChart label="Trees" data={bars} onSelect={select} />,
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    const plot = root.querySelector<HTMLElement>('.yggc-plot')!;
    const live = root.querySelector('[aria-live]')!;
    plot.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(live.textContent).toBe('Oak, Value 12. 1 of 3');
    await userEvent.keyboard('{ArrowRight}{Enter}');
    expect(select.mock.calls.at(-1)![0]).toEqual({ x: 'Elm', y: 30 });
    await userEvent.keyboard('{End}');
    expect(live.textContent).toBe('Ash, Value 21. 3 of 3');
    await userEvent.keyboard('{Escape}');
    expect(root.querySelector<HTMLElement>('.yggc-tip')!.hidden).toBe(true);
  },
};

const twoSeries = [
  { day: '2025-03-01', temp: 4, town: 'Hill' },
  { day: '2025-03-02', temp: 9, town: 'Hill' },
  { day: '2025-03-01', temp: 6, town: 'Shore' },
  { day: '2025-03-02', temp: 2, town: 'Shore' },
];

/** What a screen reader is told, key by key. */
export const Spoken: Story = {
  render: () => (
    <>
      <BarChart label="Trees" data={bars} table="visible" />
      <LineChart label="Temperature" data={twoSeries} x="day" y="temp" series="town" />
      <LineChart label="Temperature by town" data={twoSeries} x="day" y="temp" facet="town" zoom />
    </>
  ),
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    const [trees, lines, towns] = [...canvasElement.querySelectorAll<HTMLElement>('.yggc')].map((root) => {
      const plot = root.querySelector<HTMLElement>('.yggc-plot')!;
      const said = async (keys: string) => {
        plot.focus();
        await userEvent.keyboard(keys);
        return root.querySelector('[aria-live]')!.textContent;
      };
      return { root, plot, said };
    });
    // Anything else and a screen reader keeps the arrow keys to itself.
    expect(trees.plot.getAttribute('role')).toBe('application');
    const described = trees.plot.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent);
    expect(described[0]).toBe('Trees. 3 bar groups.');
    expect(described[1]).toContain('question mark');
    expect([...trees.root.querySelectorAll('tbody th[scope=row]')].map((c) => c.textContent)).toEqual(['Oak', 'Elm', 'Ash']);

    expect(await trees.said('h')).toBe('Highest. Elm, Value 30. 2 of 3');
    expect(await trees.said('l')).toBe('Lowest. Oak, Value 12. 1 of 3');
    expect(await trees.said('{ArrowLeft}')).toBe('Start. Oak, Value 12. 1 of 3');
    // The same words again have to be a change, or they aren't spoken.
    const once = await trees.said('{ArrowLeft}');
    expect(await trees.said('{ArrowLeft}')).not.toBe(once);
    expect(await trees.said('{End}{ArrowRight}')).toBe('End. Ash, Value 21. 3 of 3');
    expect(await trees.said('s')).toBe(described[0]);
    const help = await trees.said('?');
    expect(help).toContain('highest and lowest');
    expect(help).not.toMatch(/zoom|panel|Shift|Enter/);
    const before = await trees.said('{ArrowRight}');
    expect(await trees.said('{Control>}h{/Control}')).toBe(before);

    // One reading of several series says which of them it is.
    expect(await lines.said('h')).toMatch(/^Highest\. .*Mar.*, Hill 9\. 2 of 2$/);
    expect(await lines.said('l')).toMatch(/^Lowest\. .*Mar.*, Shore 2\. 2 of 2$/);

    expect(await towns.said('{PageDown}')).toMatch(/^Hill, .* 4\. 1 of 2$/);
    expect(await towns.said('{ArrowRight}')).not.toContain('Hill,');
    expect(await towns.said('{PageDown}')).toMatch(/^Shore, .* 6\. 1 of 2$/);
    expect(await towns.said('{PageDown}')).toMatch(/^Last panel\. /);
    expect(await towns.said('?')).toContain('another panel');
  },
};

/** The browser dropped the canvas's contents and gave it back empty: the chart draws itself again. */
export const RestoredCanvas: Story = {
  render: () => <BarChart label="Trees" data={bars} renderer="canvas" animate={false} />,
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    const canvas = root.querySelector('canvas')!;
    // Watch the drawing, not the pixels: where the GPU process really is restarting, as it does in CI,
    // reading a canvas can leave it blank for good.
    const fill = spyOn(canvas.getContext('2d')!, 'fill');
    canvas.dispatchEvent(new Event('contextrestored'));
    expect(fill.mock.calls.length).toBeGreaterThanOrEqual(bars.length);
  },
};

export const PointerReadout: Story = {
  render: () => <BarChart label="Trees" data={bars} animate={false} />,
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    const plot = root.querySelector<HTMLElement>('.yggc-plot')!;
    const { left, top, width, height } = plot.getBoundingClientRect();
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: left + width / 2, clientY: top + height - 40, bubbles: true }));
    expect(root.querySelector('.yggc-tip-title')!.textContent).toBe('Elm');
  },
};

export const CalendarArrows: Story = {
  render: () => <CalendarHeatmap label="Days" data={[{ date: '2025-01-01', value: 1 }]} start="2025-01-01" end="2025-02-28" />,
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    const live = root.querySelector('[aria-live]')!;
    root.querySelector<HTMLElement>('.yggc-plot')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(live.textContent).toContain('1 Jan 2025');
    await userEvent.keyboard('{ArrowRight}');
    expect(live.textContent).toContain('8 Jan 2025');
    await userEvent.keyboard('{ArrowDown}');
    expect(live.textContent).toContain('9 Jan 2025');
  },
};

export const Empty: Story = {
  render: () => <LineChart label="Nothing yet" data={[]} emptyText="No walks logged" />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('.yggc-empty')!.textContent).toBe('No walks logged'));
  },
};

function Changing() {
  const [data, setData] = useState(bars);
  const [shown, setShown] = useState(true);
  return (
    <>
      <button onClick={() => setData([...bars, { x: 'Yew', y: 44 }])}>Add</button>
      <button onClick={() => setShown(false)}>Remove</button>
      {shown && <BarChart label="Trees" data={data} className="own-class" data-testid="chart" table="visible" />}
    </>
  );
}

export const PropsUpdateAndUnmount: Story = {
  render: () => <Changing />,
  play: async ({ canvasElement, canvas }) => {
    await drawn(canvasElement);
    expect(canvas.getByTestId('chart').className).toBe('own-class');
    expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(3);
    await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(4));
    expect(canvasElement.querySelectorAll('canvas')).toHaveLength(1);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove' }));
    expect(canvasElement.querySelector('.yggc')).toBeNull();
  },
};

/** Pixels of the 2D canvas that have any ink. */
const inked = (canvas: HTMLCanvasElement) => {
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) n++;
  return n;
};

export const CanvasDrawsEveryChart: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 260px)', gap: 12 }}>
      {samples.map((s) => {
        const Chart = chartFor(s);
        return <Chart key={s.id} {...(s.props as any)} renderer="canvas" animate={false} legend={false} height={160} />;
      })}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('canvas')).toHaveLength(samples.length));
    for (const root of canvasElement.querySelectorAll<HTMLElement>('.yggc')) {
      expect(root.dataset.renderer).toBe('canvas');
      await waitFor(() => expect(inked(root.querySelector('canvas')!), root.dataset.chart).toBeGreaterThan(50));
    }
  },
};

/** Copy a WebGPU canvas into a 2D one, in the same task as its frame, and count inked pixels. */
async function gpuInk(root: HTMLElement) {
  const source = root.querySelector('canvas')!;
  const bitmap = await createImageBitmap(source);
  const copy = document.createElement('canvas');
  copy.width = bitmap.width;
  copy.height = bitmap.height;
  copy.getContext('2d')!.drawImage(bitmap, 0, 0);
  return inked(copy);
}

const gpuErrors: string[] = [];

export const WebGpuDrawsEveryChart: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 260px)', gap: 12 }}>
      {samples.map((s) => {
        const Chart = chartFor(s);
        return <Chart key={s.id} {...(s.props as any)} animate={false} legend={false} height={160} shaderAnimated shader={shaders.fade} />;
      })}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const device = await gpuDevice();
    if (!device) {
      console.warn('SKIPPED: no WebGPU adapter here, so the GPU renderer was not exercised.');
      return;
    }
    gpuErrors.length = 0;
    device.addEventListener('uncapturederror', (e) => gpuErrors.push((e as GPUUncapturedErrorEvent).error.message));
    const roots = [...canvasElement.querySelectorAll<HTMLElement>('.yggc')];
    for (const root of roots) {
      await waitFor(() => expect(root.dataset.renderer).toBe('webgpu'), { timeout: 10000 });
      root.scrollIntoView();
      await waitFor(async () => expect(await gpuInk(root), root.dataset.chart).toBeGreaterThan(50), { timeout: 5000 });
    }
    expect(gpuErrors).toEqual([]);
  },
};

const shaderError = fn();

export const EveryShaderCompiles: Story = {
  render: () => (
    <div style={{ width: 420 }}>
      {Object.entries(shaders).map(([name, code]) => (
        <BarChart key={name} label={name} data={bars} height={80} shader={code} onShaderError={shaderError} />
      ))}
      {Object.entries(effects).map(([name, code]) => (
        <BarChart key={name} label={name} data={bars} height={80} effect={code} onShaderError={shaderError} />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    if (!(await gpuDevice())) {
      console.warn('SKIPPED: no WebGPU adapter here, so no shader was compiled.');
      return;
    }
    shaderError.mockClear();
    for (const root of canvasElement.querySelectorAll<HTMLElement>('.yggc')) {
      await waitFor(() => expect(root.dataset.renderer).toBe('webgpu'), { timeout: 10000 });
      await waitFor(async () => expect(await gpuInk(root), root.textContent!).toBeGreaterThan(50), { timeout: 5000 });
    }
    expect(shaderError).not.toHaveBeenCalled();
  },
};

const broken = fn();

export const BrokenShaderFallsBack: Story = {
  render: () => <BarChart label="Trees" data={bars} shader="fn paint(m: Mark) -> vec4f { return nonsense; }" effect="not wgsl" onShaderError={broken} />,
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    if (root.dataset.renderer !== 'webgpu') return;
    await waitFor(() => expect(broken).toHaveBeenCalled());
    await waitFor(async () => expect(await gpuInk(root)).toBeGreaterThan(50));
  },
};

export const Turning: Story = {
  render: () => <SurfacePlot {...(byId('surface-plot').props as any)} animate={false} renderer="canvas" />,
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    const picture = () => root.querySelector('canvas')!.toDataURL();
    const before = picture();
    root.querySelector<HTMLElement>('.yggc-plot')!.focus();
    await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowRight}{/Shift}');
    await waitFor(() => expect(picture()).not.toBe(before));
  },
};

function Restyled() {
  const [series, setSeries] = useState('#ff0000');
  return (
    <div style={{ '--yggc-series-1': series } as React.CSSProperties}>
      <button onClick={() => setSeries('#0000ff')}>Blue</button>
      <BarChart label="Trees" data={bars} renderer="canvas" animate={false} />
    </div>
  );
}

export const FollowsThemeChanges: Story = {
  render: () => <Restyled />,
  play: async ({ canvasElement, canvas }) => {
    const root = await drawn(canvasElement);
    const count = (channel: number) => {
      const c = root.querySelector('canvas')!;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i + channel] > 200 && d[i + (2 - channel)] < 60) n++;
      return n;
    };
    await waitFor(() => expect(count(0)).toBeGreaterThan(500));
    await userEvent.click(canvas.getByRole('button', { name: 'Blue' }));
    await waitFor(() => expect(count(2)).toBeGreaterThan(500));
    expect(count(0)).toBe(0);
  },
};

export const RecoversFromALostDevice: Story = {
  render: () => <BarChart label="Trees" data={bars} animate={false} />,
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    const device = await gpuDevice();
    if (!device || root.dataset.renderer !== 'webgpu') {
      console.warn('SKIPPED: no WebGPU adapter here, so device loss was not exercised.');
      return;
    }
    const before = root.querySelector('canvas');
    // The renderer stays named all the way through the swap.
    const gaps: unknown[] = [];
    const watch = new MutationObserver(() => root.dataset.renderer ?? gaps.push(root.dataset.renderer));
    watch.observe(root, { attributes: true, attributeFilter: ['data-renderer'] });
    device.destroy();
    await waitFor(() => expect(root.querySelector('canvas')).not.toBe(before), { timeout: 8000 });
    await drawn(canvasElement);
    // A new device where one can be had, else Canvas 2D: either way, a picture.
    expect(['webgpu', 'canvas']).toContain(root.dataset.renderer);
    watch.disconnect();
    expect(gaps).toHaveLength(0);
  },
};

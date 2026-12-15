import type { Meta, StoryObj } from '@storybook/react-vite';
import { createElement } from 'react';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import { byId } from '../catalog/samples';
import { features } from '../catalog/features';
import { gpuDevice, surfaceCount } from '../gpu/surface';
import { mountChart, lineDef } from '../index';
import { chartFor, drawn } from './helpers';
import { charts } from '../registry';
import { samples } from '../catalog/samples';

const meta: Meta = { title: 'Features' };
export default meta;
type Story = StoryObj;

const story = (id: string): Story => {
  const { title, spec } = features.find((f) => f.id === id)!;
  const { chart, ...props } = spec;
  const sample = samples.find((s) => s.def === (charts[chart] as unknown))!;
  return {
    name: title,
    render: (_args, context) => createElement(chartFor(sample), { ...props, renderer: context.globals['renderer'] } as never),
    play: async ({ canvasElement }) => {
      await drawn(canvasElement);
    },
  };
};

export const Times: Story = story('times');
export const Forecast: Story = story('forecast');
export const Budget: Story = story('budget');
export const Shares: Story = story('shares');
export const Log: Story = story('log');

export const Panels: Story = {
  ...story('panels'),
  play: async ({ canvasElement }) => {
    const root = await drawn(canvasElement);
    const plot = root.querySelector<HTMLElement>('.yggc-plot')!;
    const { left, top, width, height } = plot.getBoundingClientRect();
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: left + width - 40, clientY: top + height - 60, bubbles: true }));
    expect(root.querySelector('.yggc-tip-title')!.textContent).toMatch(/^Mill, /);
  },
};

const picked = fn();

export const Zoom: Story = {
  render: () => createElement(chartFor(byId('line-chart')), { ...features.find((f) => f.id === 'zoom')!.spec, animate: false, onRangeChange: picked } as never),
  play: async ({ canvasElement }) => {
    picked.mockClear();
    const root = await drawn(canvasElement);
    const plot = root.querySelector<HTMLElement>('.yggc-plot')!;
    const reset = root.querySelector<HTMLButtonElement>('.yggc-reset')!;
    const ticks = () => [...root.querySelectorAll('.yggc-label')].map((l) => l.textContent).join();
    const before = ticks();
    expect(reset.hidden).toBe(true);

    const { left, top, width } = plot.getBoundingClientRect();
    const at = (type: string, part: number) => plot.dispatchEvent(new PointerEvent(type, { clientX: left + width * part, clientY: top + 60, bubbles: true, pointerId: 1, button: 0 }));
    // A made-up pointer can't be captured.
    plot.setPointerCapture = () => {};
    at('pointerdown', 0.4);
    at('pointermove', 0.6);
    expect(root.querySelector<HTMLElement>('.yggc-brush')!.hidden).toBe(false);
    at('pointerup', 0.6);
    expect(picked).toHaveBeenCalledTimes(1);
    const [from, to] = picked.mock.calls[0][0];
    expect(from < to && from > '2025-03-01' && to < '2027-03-01').toBe(true);
    expect(ticks()).not.toBe(before);

    await userEvent.click(reset);
    expect(picked.mock.calls.at(-1)![0]).toBeNull();
    expect(ticks()).toBe(before);

    plot.focus();
    await userEvent.keyboard('+');
    expect(reset.hidden).toBe(false);
    await userEvent.keyboard('-');
    expect(reset.hidden).toBe(true);
  },
};

/** A destroyed chart must leave nothing behind on the shared GPU device, or it is never freed. */
export const DestroyLetsGo: Story = {
  render: () => <div />,
  play: async ({ canvasElement }) => {
    const device = await gpuDevice();
    if (!device) {
      console.warn('SKIPPED: no WebGPU adapter here, so surface clean-up was not exercised.');
      return;
    }
    const before = surfaceCount(device);
    const made = [1, 2, 3].map(() => {
      const host = canvasElement.appendChild(document.createElement('div'));
      return mountChart(host, lineDef, { label: 'Brief', data: [{ x: 1, y: 1 }, { x: 2, y: 3 }], renderer: 'webgpu', animate: false });
    });
    await waitFor(() => expect(surfaceCount(device)).toBe(before + 3), { timeout: 10000 });
    for (const chart of made) chart.destroy();
    expect(surfaceCount(device)).toBe(before);
  },
};

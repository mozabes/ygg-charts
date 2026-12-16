import type { Meta, StoryObj } from '@storybook/react-vite';
import { createElement } from 'react';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import { byId } from '../catalog/samples';
import { features, linkedCharts } from '../catalog/features';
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
export const Layers: Story = story('layers');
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

    // The wheel zooms the chart, and a pinch must never reach the browser, which would zoom the page.
    const wheel = (init: WheelEventInit) => {
      const event = new WheelEvent('wheel', { clientX: left + width / 2, clientY: top + 60, bubbles: true, cancelable: true, ...init });
      plot.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(wheel({ deltaY: 100 })).toBe(false); // nothing to zoom out of: the page scrolls
    expect(wheel({ deltaY: 100, ctrlKey: true })).toBe(true);
    await new Promise((r) => setTimeout(r, 300));
    expect(wheel({ deltaY: -200 })).toBe(true);
    await waitFor(() => expect(reset.hidden).toBe(false));
    await waitFor(() => expect(picked.mock.calls.at(-1)![0]).not.toBeNull());
    await userEvent.click(reset);

    plot.focus();
    await userEvent.keyboard('+');
    expect(reset.hidden).toBe(false);
    await userEvent.keyboard('-');
    expect(reset.hidden).toBe(true);
  },
};

export const Linked: Story = {
  render: (_args, context) => (
    <div style={{ display: 'grid', gap: 32 }}>
      {linkedCharts.map(({ chart, ...props }) => createElement(chartFor(samples.find((s) => s.name === chart)!), { key: chart, ...props, animate: false, renderer: context.globals['renderer'] } as never))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    const [line, bars] = [...canvasElement.querySelectorAll<HTMLElement>('.yggc')];
    const plot = (root: HTMLElement) => root.querySelector<HTMLElement>('.yggc-plot')!;
    const tip = (root: HTMLElement) => root.querySelector<HTMLElement>('.yggc-tip')!;
    const title = (root: HTMLElement) => root.querySelector('.yggc-tip-title')?.textContent;
    const spoken = (root: HTMLElement) => root.querySelector('[aria-live]')!.textContent;
    const move = (root: HTMLElement, part: number) => {
      const { left, top, width, height } = plot(root).getBoundingClientRect();
      plot(root).dispatchEvent(new PointerEvent('pointermove', { clientX: left + width * part, clientY: top + height - 40, bubbles: true }));
    };
    const out = (root: HTMLElement) => plot(root).dispatchEvent(new PointerEvent('pointerleave'));

    move(line, 0.5);
    expect(tip(bars).hidden).toBe(false);
    expect(title(bars)).toBe(title(line));
    // Only the chart being read speaks.
    expect(spoken(bars)).toBe('');
    out(line);
    expect(tip(bars).hidden).toBe(true);

    // It works both ways, and by keyboard.
    plot(bars).focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(title(line)).toBe(title(bars));
    // Taking over with the pointer, then leaving the first chart, must not end the new readout.
    move(line, 0.7);
    const now = title(line);
    plot(bars).blur();
    expect(tip(line).hidden).toBe(false);
    expect(title(bars)).toBe(now);
    out(line);
    expect([tip(line).hidden, tip(bars).hidden]).toEqual([true, true]);
  },
};

const days = Array.from({ length: 60 }, (_, i) => ({ x: i, a: Math.sin(i / 6) + 2, b: Math.cos(i / 6) + 2 }));

export const LinkedZoom: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 32 }}>
      {(['a', 'b'] as const).map((y) => createElement(chartFor(byId('line-chart')), { key: y, label: y, data: days, x: 'x', y, zoom: true, link: 'zoomed', animate: false } as never))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    const [first, second] = [...canvasElement.querySelectorAll<HTMLElement>('.yggc')];
    const reset = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('.yggc-reset')!;
    const ticks = (root: HTMLElement) => [...root.querySelectorAll('.yggc-label')].map((l) => l.textContent).join();
    const plot = first.querySelector<HTMLElement>('.yggc-plot')!;
    const { left, top, width } = plot.getBoundingClientRect();
    plot.dispatchEvent(new WheelEvent('wheel', { clientX: left + width / 2, clientY: top + 60, deltaY: -300, bubbles: true, cancelable: true }));
    await waitFor(() => expect(reset(second).hidden).toBe(false));
    expect(ticks(second)).toBe(ticks(first));
    await userEvent.click(reset(second));
    await waitFor(() => expect(reset(first).hidden).toBe(true));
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

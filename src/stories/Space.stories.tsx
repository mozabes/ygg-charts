import type { Meta, StoryObj } from '@storybook/react-vite';
import { createElement } from 'react';
import { expect, fn } from 'storybook/test';
import { byId } from '../catalog/samples';
import { chartFor, chartStory, drawn } from './helpers';

const meta: Meta = { title: 'Charts/3D' };
export default meta;

export const SurfacePlot: StoryObj = chartStory('surface-plot');
export const PointCloud: StoryObj = chartStory('point-cloud');

const selected = fn();

/** A turn must not select what is under the pointer, or move the readout to another item. */
export const Turn: StoryObj = {
  render: () => createElement(chartFor(byId('surface-plot')), { ...byId('surface-plot').props, animate: false, onSelect: selected } as never),
  play: async ({ canvasElement }) => {
    selected.mockClear();
    const root = await drawn(canvasElement);
    const plot = root.querySelector<HTMLElement>('.yggc-plot')!;
    const { left, top, width, height } = plot.getBoundingClientRect();
    plot.setPointerCapture = () => {};
    const at = (type: string, dx: number) => plot.dispatchEvent(new PointerEvent(type, { clientX: left + width / 2 + dx, clientY: top + height / 2, bubbles: true, pointerId: 1, button: 0 }));
    const title = () => root.querySelector('.yggc-tip-title')!.textContent;
    at('pointermove', 0);
    const before = title();
    expect(before).toMatch(/East/);
    at('pointerdown', 0);
    at('pointermove', 160);
    expect(title()).toBe(before);
    at('pointerup', 160);
    at('click', 160);
    expect(selected).not.toHaveBeenCalled();
    at('pointerdown', 0);
    at('pointerup', 0);
    at('click', 0);
    expect(selected).toHaveBeenCalledTimes(1);
  },
};

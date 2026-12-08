import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { random } from '../catalog/samples';
import { range } from '../core/math';
import { ScatterChart } from '../react';

const meta: Meta = { title: 'Behaviour/Scale' };
export default meta;

const next = random(3);
const many = range(100_000).map(() => {
  const x = next() * 100;
  return { x, y: x * 0.5 + (next() - 0.5) * 60 * next() };
});

/** 100,000 points. The time to first picture is printed, not asserted: it depends on the machine. */
export const HundredThousandPoints: StoryObj = {
  render: () => <ScatterChart label="Many points" data={many} animate={false} />,
  play: async ({ canvasElement }) => {
    const started = performance.now();
    const root = canvasElement.querySelector<HTMLElement>('.yggc')!;
    await waitFor(() => expect(Number(root.dataset.drawn)).toBeGreaterThan(100_000), { timeout: 20_000 });
    console.log(`100k points on ${root.dataset.renderer}: drawn ${Math.round(performance.now() - started)} ms after mount`);
  },
};

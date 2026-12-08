import { createElement } from 'react';
import { expect, waitFor } from 'storybook/test';
import type { Sample } from '../catalog/samples';
import { byId } from '../catalog/samples';
import { createChart } from '../react/createChart';

const components = new Map<string, ReturnType<typeof createChart<any>>>();
export function chartFor(sample: Sample) {
  let C = components.get(sample.id);
  if (!C) components.set(sample.id, (C = createChart(sample.def)));
  return C;
}

/** Wait until the chart has picked a renderer and drawn something. */
export async function drawn(canvasElement: HTMLElement) {
  const root = canvasElement.querySelector<HTMLElement>('.yggc')!;
  await waitFor(
    () => {
      expect(Number(root.dataset.drawn)).toBeGreaterThan(0);
      // Briefly unset while a surface is replaced, as after a lost GPU device.
      expect(root.dataset.renderer).toBeDefined();
    },
    { timeout: 8000 },
  );
  return root;
}

/** The story every chart gets: render it, then check what a reader relies on. */
export function chartStory(id: string) {
  const sample = byId(id);
  return {
    name: sample.name,
    render: (_args: unknown, context: { globals: Record<string, any> }) =>
      createElement(chartFor(sample), { ...sample.props, renderer: context.globals['renderer'], table: 'details' } as never),
    play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const root = await drawn(canvasElement);
      expect(['webgpu', 'canvas']).toContain(root.dataset.renderer);
      expect(root.querySelector('.yggc-plot')!.getAttribute('aria-label')).toBe(sample.props.label);
      expect(root.querySelectorAll('.yggc-table tbody tr').length).toBeGreaterThan(0);
      const plot = root.querySelector<HTMLElement>('.yggc-plot')!;
      plot.focus();
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect(root.querySelector('[aria-live]')!.textContent).not.toBe('');
      expect(root.querySelector<HTMLElement>('.yggc-tip')!.hidden).toBe(false);
      plot.blur();
    },
  };
}

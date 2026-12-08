import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createComponent, createSignal } from 'solid-js';
import { render as solidRender } from 'solid-js/web';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { BarChart as ReactBars } from '../../src/react';
import { BarChart as SolidBars } from '../../src/solid';
import { BarChart as VueBars } from '../../src/vue';
import Probe from './Probe.svelte';

const one = [{ x: 'a', y: 1 }];
const two = [...one, { x: 'b', y: 2 }];

let host: HTMLDivElement;
const stage = () => {
  host = document.body.appendChild(document.createElement('div'));
  host.style.width = '400px';
  return host;
};
afterEach(() => host.remove());

const rows = () => host.querySelectorAll('tbody tr').length;
const charts = () => host.querySelectorAll('.yggc').length;

/** Every wrapper has the same job: mount once, pass changes on, and clean up. */
describe('framework wrappers', () => {
  it('React', async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const root = createRoot(stage());
    await act(async () => root.render(createElement(ReactBars, { label: 'b', data: one, table: 'visible', className: 'mine' })));
    expect(rows()).toBe(1);
    expect(host.querySelector('.mine .yggc')).not.toBeNull();
    await act(async () => root.render(createElement(ReactBars, { label: 'b', data: two, table: 'visible', className: 'mine' })));
    expect(rows()).toBe(2);
    expect(charts()).toBe(1);
    await act(async () => root.unmount());
    expect(charts()).toBe(0);
  });

  it('Vue', async () => {
    const data = ref(one);
    const select = vi.fn();
    const app = createApp({ render: () => h(VueBars, { label: 'b', data: data.value, table: 'visible', class: 'mine', horizontal: '' as never, onSelect: select }) });
    app.mount(stage());
    expect(rows()).toBe(1);
    expect(host.querySelector('.mine .yggc')).not.toBeNull();
    data.value = two;
    await nextTick();
    expect(rows()).toBe(2);
    expect(charts()).toBe(1);
    app.unmount();
    expect(charts()).toBe(0);
  });

  it('Solid', async () => {
    const [data, setData] = createSignal(one);
    const dispose = solidRender(
      () => createComponent(SolidBars, { label: 'b', table: 'visible', class: 'mine', get data() { return data(); } }),
      stage(),
    );
    await vi.waitFor(() => expect(rows()).toBe(1));
    expect(host.querySelector('.mine .yggc')).not.toBeNull();
    setData(two);
    await vi.waitFor(() => expect(rows()).toBe(2));
    expect(charts()).toBe(1);
    dispose();
    expect(charts()).toBe(0);
  });

  it('Svelte', async () => {
    const probe = mount(Probe, { target: stage() }) as unknown as { grow: () => void };
    flushSync();
    expect(rows()).toBe(1);
    flushSync(() => probe.grow());
    await vi.waitFor(() => expect(rows()).toBe(2));
    expect(charts()).toBe(1);
    await unmount(probe as never);
    expect(charts()).toBe(0);
  });
});

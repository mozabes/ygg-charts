/** The whole Solid layer: a div that mounts a chart and passes new props to it. Client side only. */
import { createComponent, createEffect, onCleanup, onMount, type Component, type JSX } from 'solid-js';
import { Dynamic, isServer } from 'solid-js/web';
import type { ChartDef, CommonProps } from '../core/types';
import { mountChart, type ChartHandle } from '../host/mount';
import { isNative } from '../host/wrap';

export function createChart<P extends CommonProps>(def: ChartDef<P>): Component<P & Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof P>> {
  return (all) => {
    const source = all as unknown as Record<string, unknown>;
    // Getters keep Solid's fine-grained reactivity: each value is read where it is used.
    const native: Record<string, unknown> = { component: 'div' };
    for (const key of Object.keys(source)) {
      if (isNative(key) && key !== 'ref') Object.defineProperty(native, key, { enumerable: true, get: () => source[key] });
    }
    // On the server there is no DOM: render the empty box and draw once in the browser.
    const host = isServer ? undefined : document.createElement('div');
    if (host) {
      native.children = host;
      native.ref = source.ref;
    }
    const read = () => Object.fromEntries(Object.keys(source).filter((k) => !isNative(k)).map((k) => [k, source[k]])) as unknown as P;

    let handle: ChartHandle<P> | undefined;
    onMount(() => {
      handle = mountChart(host!, def, read());
    });
    createEffect(() => {
      const next = read();
      handle?.update(next);
    });
    onCleanup(() => handle?.destroy());

    return createComponent(Dynamic, native as never);
  };
}

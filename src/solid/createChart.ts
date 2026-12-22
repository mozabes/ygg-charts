/** The whole Solid layer: a div that mounts a chart and passes new props to it. Solid 2, client side only. */
import { createComponent, createEffect, onSettled, untrack, type Component } from 'solid-js';
import { dynamic, type JSX } from '@solidjs/web';
import type { ChartDef, CommonProps } from '../core/types';
import { mountChart, type ChartHandle } from '../host/mount';
import { isNative } from '../host/wrap';

const Box = /* @__PURE__ */ dynamic(() => 'div' as const);

export function createChart<P extends CommonProps>(def: ChartDef<P>): Component<P & Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof P>> {
  return (all) => {
    const source = all as unknown as Record<string, unknown>;
    let box: HTMLDivElement | undefined;
    // Getters keep Solid's fine-grained reactivity: each value is read where it is used.
    const native: Record<string, unknown> = {
      ref: (el: HTMLDivElement) => {
        box = el;
        const { ref } = source;
        if (typeof ref === 'function') ref(el);
      },
    };
    for (const key of Object.keys(source)) {
      if (isNative(key) && key !== 'ref') Object.defineProperty(native, key, { enumerable: true, get: () => source[key] });
    }
    const read = () => Object.fromEntries(Object.keys(source).filter((k) => !isNative(k)).map((k) => [k, source[k]])) as unknown as P;

    let handle: ChartHandle<P> | undefined;
    createEffect(read, (next) => handle?.update(next));
    onSettled(() => {
      const made = mountChart(box!, def, untrack(read));
      handle = made;
      return () => made.destroy();
    });

    return createComponent(Box, native as never);
  };
}

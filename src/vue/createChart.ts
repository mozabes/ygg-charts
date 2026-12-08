/** The whole Vue layer: a div that mounts a chart and passes new props to it. */
import { camelize, defineComponent, h, onBeforeUnmount, onMounted, onUpdated, ref, type DefineSetupFnComponent, type HTMLAttributes } from 'vue';
import type { ChartDef, CommonProps } from '../core/types';
import { mountChart, type ChartHandle } from '../host/mount';
import { BOOLEAN_PROPS, isNative } from '../host/wrap';

export function createChart<P extends CommonProps>(def: ChartDef<P>) {
  return defineComponent(
    (_props, { attrs }) => {
      const host = ref<HTMLDivElement>();
      let handle: ChartHandle<P> | undefined;
      let chart = {} as P;
      onMounted(() => {
        handle = mountChart(host.value!, def, chart);
      });
      onUpdated(() => handle?.update(chart));
      onBeforeUnmount(() => handle?.destroy());

      return () => {
        const native: Record<string, unknown> = {};
        const props: Record<string, unknown> = {};
        // Reading every attribute here is what makes Vue render again when one changes.
        for (const [key, value] of Object.entries(attrs)) {
          if (isNative(key)) {
            native[key] = value;
            continue;
          }
          const name = camelize(key);
          // `<BarChart horizontal />` arrives as an empty string.
          props[name] = value === '' && BOOLEAN_PROPS.has(name) ? true : value;
        }
        chart = props as P;
        return h('div', native, [h('div', { ref: host })]);
      };
    },
    { name: def.name, inheritAttrs: false },
  ) as unknown as DefineSetupFnComponent<P & Omit<HTMLAttributes, keyof P>>;
}

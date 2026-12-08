/** The whole React layer: a div that mounts a chart and passes new props to it. */
import { useEffect, useLayoutEffect, useRef, type HTMLAttributes, type ReactElement, type Ref } from 'react';
import type { ChartDef, CommonProps } from '../core/types';
import { mountChart, type ChartHandle } from '../host/mount';

/** Native `<div>` props, minus the ones a chart gives its own meaning. */
export type HostProps = Omit<HTMLAttributes<HTMLDivElement>, keyof CommonProps | 'onSelect' | 'children'> & {
  ref?: Ref<HTMLDivElement>;
};

const NATIVE = /^(className|style|id|title|role|tabIndex|hidden|dir|lang|slot|ref)$|^(data|aria)-|^on(?!Select$|ShaderError$)[A-Z]/;

export function createChart<P extends CommonProps>(def: ChartDef<P>) {
  function Chart(all: P & HostProps): ReactElement {
    const native: Record<string, unknown> = {};
    const chart: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(all)) (NATIVE.test(key) ? native : chart)[key] = value;

    const host = useRef<HTMLDivElement>(null);
    const handle = useRef<ChartHandle<P> | null>(null);
    const latest = useRef(chart as unknown as P);
    latest.current = chart as unknown as P;
    const mounted = useRef(false);

    useLayoutEffect(() => {
      handle.current = mountChart(host.current!, def, latest.current);
      mounted.current = false;
      return () => handle.current?.destroy();
    }, []);

    useEffect(() => {
      // The first pass already drew these props.
      if (mounted.current) handle.current?.update(latest.current);
      mounted.current = true;
    });

    const { ref, ...rest } = native as HostProps;
    return (
      <div {...rest} ref={ref}>
        <div ref={host} />
      </div>
    );
  }
  Chart.displayName = def.name;
  return Chart;
}

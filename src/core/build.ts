import { keepInside } from './frame';
import { numberFormat } from './math';
import type { BuildContext, ChartDef, CommonProps, Scene } from './types';

/** A chart's scene, with the props that mean the same everywhere already applied. */
export function buildScene<P extends CommonProps>(def: ChartDef<P>, props: P, ctx: BuildContext): Scene {
  const own = props as P & { formatValue?: unknown };
  const scene = def.build(props.format !== undefined && !own.formatValue ? { ...props, formatValue: numberFormat(props.format) } : props, ctx);
  return { ...scene, labels: keepInside(scene.labels, ctx) };
}

export const chartHeight = <P extends CommonProps>(def: ChartDef<P>, props: P, width: number): number =>
  props.height ?? (typeof def.defaultHeight === 'function' ? def.defaultHeight(width, props) : def.defaultHeight);

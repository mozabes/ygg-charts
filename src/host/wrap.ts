/** What framework wrappers need to know to tell element attributes from chart props. */

const NATIVE = /^(class|className|classList|style|id|title|role|tabIndex|tabindex|hidden|dir|lang|slot|ref)$|^(data|aria)-|^on[:A-Z]/;

export const isNative = (key: string) => NATIVE.test(key) && key !== 'onSelect' && key !== 'onShaderError';

/** Chart props that are plain switches, for template languages that write `<Chart horizontal />`. */
export const BOOLEAN_PROPS = new Set<string>([
  'allLabels',
  'animate',
  'diverging',
  'endLabels',
  'horizontal',
  'legend',
  'points',
  'shaderAnimated',
  'step',
  'trend',
  'values',
]);

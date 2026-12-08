import { describe, expect, it } from 'vitest';
import * as react from '../src/react';
import * as solid from '../src/solid';
import * as svelte from '../src/svelte';
import * as vue from '../src/vue';
import { BOOLEAN_PROPS, isNative } from '../src/host/wrap';
import { charts, checkSpec } from '../src';
import props from '../site/src/props.json';

describe('wrappers', () => {
  it('each export every chart', () => {
    for (const name of Object.keys(charts)) {
      expect(react, name).toHaveProperty(name);
      expect(vue, name).toHaveProperty(name);
      expect(solid, name).toHaveProperty(name);
      expect(svelte, name).toHaveProperty(name[0].toLowerCase() + name.slice(1));
    }
  });

  it('know every switch prop', () => {
    const booleans = [props.common, ...Object.values(props.own)].flat().filter((p) => p.type === 'boolean').map((p) => p.name);
    expect([...BOOLEAN_PROPS].sort()).toEqual([...new Set(booleans)].sort());
  });

  it('tell element attributes from chart props', () => {
    for (const key of ['class', 'style', 'data-testid', 'aria-describedby', 'onClick', 'ref']) expect(isNative(key), key).toBe(true);
    for (const key of ['label', 'data', 'x', 'horizontal', 'onSelect', 'onShaderError', 'shader']) expect(isNative(key), key).toBe(false);
  });
});

describe('checkSpec', () => {
  it('reads back what the chart would show', () => {
    const report = checkSpec({ chart: 'BarChart', label: 'Ships', data: [{ x: 'Lisbon', y: 78 }] });
    expect(report.ok).toBe(true);
    expect(report.summary).toContain('Ships');
    expect(report.table.rows[0]).toContain('Lisbon');
  });

  it('suggests a name for a chart that does not exist', () => {
    const report = checkSpec({ chart: 'Heatmap' as never, label: 'x' });
    expect(report.errors[0]).toContain('CalendarHeatmap');
  });

  it('flags a missing label and an empty chart', () => {
    const report = checkSpec({ chart: 'LineChart', label: '', data: [] });
    expect(report.ok).toBe(false);
    expect(report.errors.join()).toContain('label');
    expect(report.warnings.join()).toContain('empty');
  });

  it('reports bad input instead of throwing', () => {
    expect(() => checkSpec({ chart: 'Treemap', label: 'x', data: 5 })).not.toThrow();
    expect(() => checkSpec(null as never)).not.toThrow();
  });
});

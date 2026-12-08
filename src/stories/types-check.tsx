// Compile-only: `yarn typecheck` fails if the public prop types stop accepting normal use.
import { useRef } from 'react';
import { mountChart, lineDef } from '../index';
import { BarChart, CalendarHeatmap, Gauge, LineChart } from '../react';

export function Use() {
  const ref = useRef<HTMLDivElement>(null);
  mountChart(document.body, lineDef, { label: 'a', data: [] }).destroy();
  return (
    <>
      <LineChart ref={ref} className="a" style={{ width: 10 }} data-testid="x" label="Walks" data={[{ d: '2025-01-01', m: 3 }]} x="d" y={(r: { m: number }) => r.m} target={2} onSelect={(d) => d} />
      <BarChart label="b" data={[]} horizontal onClick={() => {}} />
      <CalendarHeatmap label="c" data={[]} weekStart={0} />
      <Gauge label="g" value={3} aria-describedby="y" />
      {/* @ts-expect-error label is required */}
      <BarChart data={[]} />
    </>
  );
}

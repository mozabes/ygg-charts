/** Regions shaded by value, from GeoJSON the caller supplies. */
import { emptyScene } from '../core/frame';
import { accessor, axisFormat, extent, formatNumber, num, ticks, type Accessor } from '../core/math';
import type { BuildContext, ChartDef, CommonProps, Hit, Label, Scene } from '../core/types';
import { cutHoles, ringArea } from '../marks/geometry';
import type { Mark } from '../marks/types';
import { describe, mergedWarning } from './shared';

/** The parts of a GeoJSON FeatureCollection a map reads. */
export interface GeoShapes {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    id?: string | number;
    properties?: Record<string, unknown> | null;
    /** Polygon or MultiPolygon, in degrees. Anything else is skipped. */
    geometry: { type: string; coordinates?: unknown } | null;
  }[];
}

export interface MapProps<T = any> extends CommonProps {
  data: T[];
  /** GeoJSON regions, with longitude and latitude. The library ships none. */
  shapes: GeoShapes;
  /** The region a row is about. Default `"id"`. */
  region?: Accessor<T>;
  value?: Accessor<T>;
  /** Which property of a shape `region` matches. Default: the feature's `id`, or its `id` or `name` property. */
  shapeKey?: string;
  /** Which property of a shape is its name. Default `"name"`. */
  shapeName?: string;
  /** `equal-area` keeps sizes honest, `mercator` matches web maps, `flat` draws coordinates as they are. Default `equal-area`. */
  projection?: 'equal-area' | 'mercator' | 'flat';
  /** Write each region's name where it fits. */
  names?: boolean;
  /** How many shades. Default 5. */
  levels?: number;
  formatValue?: (v: number) => string;
}

const RAD = Math.PI / 180;

type Project = (lon: number, lat: number) => [number, number];

function projection(kind: MapProps['projection'], centre: number): Project {
  // Measured from the middle of the map, so it isn't skewed there.
  const turn = (lon: number) => {
    const d = lon - centre;
    return d > 180 ? d - 360 : d < -180 ? d + 360 : d;
  };
  if (kind === 'flat') return (lon, lat) => [lon, -lat];
  if (kind === 'mercator') {
    return (lon, lat) => {
      const held = Math.max(-85, Math.min(85, lat)) * RAD;
      return [turn(lon) * RAD, -Math.log(Math.tan(Math.PI / 4 + held / 2))];
    };
  }
  // Equal Earth (Šavrič, Patterson and Jenny, 2018).
  const [a1, a2, a3, a4] = [1.340264, -0.081106, 0.000893, 0.003796];
  const m = Math.sqrt(3) / 2;
  return (lon, lat) => {
    const t = Math.asin(m * Math.sin(lat * RAD));
    const t2 = t * t;
    const t6 = t2 * t2 * t2;
    return [(turn(lon) * RAD * Math.cos(t)) / (m * (a1 + 3 * a2 * t2 + t6 * (7 * a3 + 9 * a4 * t2))), -t * (a1 + a2 * t2 + t6 * (a3 + a4 * t2))];
  };
}

/** A ring's points in pixels, without those too close together to see. */
function drawRing(ring: [number, number][], at: (lon: number, lat: number) => [number, number]): number[] {
  const out: number[] = [];
  for (const [lon, lat] of ring) {
    const [x, y] = at(lon, lat);
    const n = out.length;
    if (!n || Math.hypot(x - out[n - 2], y - out[n - 1]) >= 0.7) out.push(x, y);
  }
  // GeoJSON repeats the first point at the end.
  while (out.length > 6 && Math.hypot(out[0] - out[out.length - 2], out[1] - out[out.length - 1]) < 0.7) out.length -= 2;
  return out;
}

const isRing = (r: unknown): r is [number, number][] => Array.isArray(r) && r.length > 3 && r.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));

function polygonsOf(geometry: GeoShapes['features'][number]['geometry']): [number, number][][][] {
  const found = geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  return (Array.isArray(found) ? found : []).filter((p): p is [number, number][][] => Array.isArray(p) && p.length > 0 && p.every(isRing));
}

function buildMap(props: MapProps, ctx: BuildContext): Scene {
  const features = Array.isArray(props.shapes?.features) ? props.shapes.features : [];
  const data = props.data ?? [];
  const keyOf = (f: GeoShapes['features'][number]) => {
    const found = props.shapeKey !== undefined ? f.properties?.[props.shapeKey] : (f.id ?? f.properties?.id ?? f.properties?.name);
    return found === undefined || found === null ? null : String(found);
  };
  const regions = features.map((f) => ({ key: keyOf(f), name: String(f.properties?.[props.shapeName ?? 'name'] ?? keyOf(f) ?? 'Unnamed'), polygons: polygonsOf(f.geometry) })).filter((r) => r.polygons.length);
  if (!regions.length || !data.length) return emptyScene(`${props.label}. No data.`);

  const getRegion = accessor(props.region, 'id');
  const getValue = accessor(props.value, 'value');
  const known = new Set(regions.map((r) => r.key));
  const rows = new Map<string, { v: number; datum: unknown }>();
  const repeated: string[] = [];
  const stray: string[] = [];
  data.forEach((d, i) => {
    const key = String(getRegion(d, i));
    const v = num(getValue(d, i));
    if (!known.has(key)) stray.push(key);
    else if (v !== null) {
      if (rows.has(key)) repeated.push(key);
      else rows.set(key, { v, datum: d });
    }
  });
  const warnings = [
    ...(stray.length ? [`${stray.length} row${stray.length === 1 ? ' matches' : 's match'} no shape: ${stray.slice(0, 3).map((s) => `"${s}"`).join(', ')}${stray.length > 3 ? '…' : ''}. Shapes are called ${regions.slice(0, 3).map((r) => `"${r.key}"`).join(', ')}…; \`shapeKey\` picks another property.`] : []),
    ...(repeated.length ? [mergedWarning(repeated, 'only the first of each was used')] : []),
  ];
  const found = extent([...rows.values()].map((r) => r.v));
  if (!found) return emptyScene(`${props.label}. No data.`, undefined, warnings);
  const format = props.formatValue ?? formatNumber;

  // Shades change at round numbers, so the legend can say what each one means.
  const levels = Math.max(2, Math.min(9, Math.round(props.levels ?? 5)));
  const edges = found[0] === found[1] ? [] : ticks(found, levels).filter((t) => t > found[0] && t < found[1]);
  const shadeOf = (v: number) => edges.filter((e) => v >= e).length;
  const shade = (i: number) => `ramp:${edges.length ? 0.1 + (0.9 * i) / edges.length : 0.6}`;
  const write = props.formatValue ?? axisFormat(edges);
  const band = (i: number) => (!edges.length ? format(found[0]) : i === 0 ? `Under ${write(edges[0])}` : i === edges.length ? `${write(edges[i - 1])} and over` : `${write(edges[i - 1])} to ${write(edges[i])}`);

  // Fit the projected regions to the plot.
  const lons = extent(regions.flatMap((r) => r.polygons.flatMap((p) => p[0].map((q) => q[0]))))!;
  const project = projection(props.projection, lons[1] - lons[0] > 300 ? 0 : (lons[0] + lons[1]) / 2);
  const corners = regions.flatMap((r) => r.polygons.flatMap((p) => p[0].map(([lon, lat]) => project(lon, lat))));
  const [x0, x1] = extent(corners.map((c) => c[0]))!;
  const [y0, y1] = extent(corners.map((c) => c[1]))!;
  const scale = Math.min((ctx.width - 4) / (x1 - x0 || 1), (ctx.height - 4) / (y1 - y0 || 1));
  const at: Project = (lon, lat) => {
    const [x, y] = project(lon, lat);
    return [ctx.width / 2 + (x - (x0 + x1) / 2) * scale, ctx.height / 2 + (y - (y0 + y1) / 2) * scale];
  };

  const marks: Mark[] = [];
  const borders: Mark[] = [];
  const labels: Label[] = [];
  const hits: Hit[] = [];
  regions.forEach((region, i) => {
    const row = region.key === null ? undefined : rows.get(region.key);
    const level = row ? shadeOf(row.v) : 0;
    const shown = region.polygons
      .map((rings) => rings.map((ring) => drawRing(ring, at)).filter((r) => r.length >= 6))
      .filter((rings) => rings.length)
      .map((rings) => ({ rings, area: Math.abs(ringArea(rings[0])) / 2 }))
      .sort((a, b) => a.area - b.area);
    // Islands smaller than a dot are skipped, unless that is all there is.
    const big = shown.filter((s, k) => s.area > 0.6 || k === shown.length - 1);
    if (!big.length) return;
    const title = region.name;
    const readout = [row ? { label: 'Value', value: format(row.v), color: shade(level) } : { label: 'Value', value: 'No data' }];
    big.forEach(({ rings }, k) => {
      const outline = rings.length > 1 ? cutHoles(rings[0], rings.slice(1)) : rings[0];
      marks.push({ type: 'polygon', points: outline, fill: row ? shade(level) : 'grid', value: row && found[1] > found[0] ? (row.v - found[0]) / (found[1] - found[0]) : 0, key: `${i}/${big.length - k}` });
      for (const ring of rings) borders.push({ type: 'line', points: [...ring, ring[0], ring[1]], width: 1, stroke: 'surface', chrome: true });
      if (k < big.length - 1) return;
      // The largest part stands for the region when stepping through with the keyboard.
      const xs = extent(rings[0].filter((_, n) => n % 2 === 0))!;
      const ys = extent(rings[0].filter((_, n) => n % 2 === 1))!;
      const middle = inside(outline, (ys[0] + ys[1]) / 2) ?? [(xs[0] + xs[1]) / 2, (ys[0] + ys[1]) / 2, 0];
      hits.push({ x: middle[0], y: middle[1], polygon: outline, title, amount: row?.v, rows: readout, datum: row?.datum ?? { region: region.key } });
      if (props.names && middle[2] > ctx.metrics.measure(title) + 10 && ys[1] - ys[0] > ctx.metrics.fontSize + 8) labels.push({ x: middle[0], y: middle[1], text: title, anchor: 'middle', baseline: 'middle', kind: 'label', inverted: true });
    });
  });
  const blank = regions.filter((r) => r.key === null || !rows.has(r.key)).length;
  return {
    marks: [...marks, ...borders],
    labels,
    hits,
    legend: [...Array.from({ length: edges.length + 1 }, (_, i) => ({ label: band(i), color: shade(i) })), ...(blank ? [{ label: 'No data', color: 'grid' }] : [])],
    table: { columns: ['Region', 'Value'], rows: regions.map((r) => [r.name, r.key !== null && rows.has(r.key) ? format(rows.get(r.key)!.v) : '—']) },
    summary: describe(props.label, rows.size, 'region', ` from ${format(found[0])} to ${format(found[1])}${blank ? `, and ${blank} without data` : ''}`),
    warnings,
  };
}

/** The middle of the widest stretch of an outline at a height, and how wide it is. */
function inside(ring: number[], y: number): [number, number, number] | null {
  const crossings: number[] = [];
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    if (ring[i + 1] > y !== ring[j + 1] > y) crossings.push(ring[j] + ((y - ring[j + 1]) / (ring[i + 1] - ring[j + 1])) * (ring[i] - ring[j]));
  }
  crossings.sort((a, b) => a - b);
  let best: [number, number, number] | null = null;
  for (let i = 0; i + 1 < crossings.length; i += 2) if (!best || crossings[i + 1] - crossings[i] > best[2]) best = [(crossings[i] + crossings[i + 1]) / 2, y, crossings[i + 1] - crossings[i]];
  return best;
}

export const mapDef: ChartDef<MapProps> = { name: 'MapChart', build: buildMap, defaultHeight: 340 };

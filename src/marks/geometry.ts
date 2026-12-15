/** Shape math shared by charts and renderers. */

export function arcPoints(cx: number, cy: number, r: number, a0: number, a1: number): number[] {
  const steps = Math.max(2, Math.ceil((Math.abs(a1 - a0) * Math.max(r, 1)) / 4));
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return out;
}

/** A ring segment as two edges, ready for a band mark. Angles in radians, 0 = three o'clock. */
export function arcBand(cx: number, cy: number, inner: number, outer: number, a0: number, a1: number) {
  const top = arcPoints(cx, cy, outer, a0, a1);
  const n = top.length / 2 - 1;
  const bottom: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    bottom.push(cx + inner * Math.cos(a), cy + inner * Math.sin(a));
  }
  return { top, bottom };
}

/** Closed outline of a band: top edge forwards, bottom edge backwards. */
export function bandOutline(top: number[], bottom: number[]): number[] {
  const out = top.slice();
  for (let i = bottom.length - 2; i >= 0; i -= 2) out.push(bottom[i], bottom[i + 1]);
  return out;
}

export function cubic(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, steps = 24): number[] {
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    out.push(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3);
  }
  return out;
}

export function pointInPolygon(x: number, y: number, p: number[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const yi = p[i + 1];
    const yj = p[j + 1];
    if (yi > y !== yj > y && x < ((p[j] - p[i]) * (y - yi)) / (yj - yi) + p[i]) inside = !inside;
  }
  return inside;
}

/** Ear clipping for a simple polygon. Returns vertex coordinates, three per triangle. */
export function triangulate(points: number[]): number[] {
  const n = points.length / 2;
  if (n < 3) return [];
  const index = Array.from({ length: n }, (_, i) => i);
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    area += points[j * 2] * points[i * 2 + 1] - points[i * 2] * points[j * 2 + 1];
  }
  if (area < 0) index.reverse();
  const out: number[] = [];
  const cross = (a: number, b: number, c: number) =>
    (points[b * 2] - points[a * 2]) * (points[c * 2 + 1] - points[a * 2 + 1]) -
    (points[b * 2 + 1] - points[a * 2 + 1]) * (points[c * 2] - points[a * 2]);
  const push = (...ids: number[]) => ids.forEach((i) => out.push(points[i * 2], points[i * 2 + 1]));
  let guard = 0;
  let i = 0;
  // A vertex lying on a cut edge normally blocks the cut. If that leaves no ear at all
  // (touching or repeated points), allow it rather than leave a hole.
  let lenient = false;
  const same = (a: number, b: number) => points[a * 2] === points[b * 2] && points[a * 2 + 1] === points[b * 2 + 1];
  while (index.length > 3) {
    if (guard >= index.length * 2) {
      if (lenient) break;
      lenient = true;
      guard = 0;
    }
    const len = index.length;
    const a = index[(i + len - 1) % len];
    const b = index[i % len];
    const c = index[(i + 1) % len];
    const turn = cross(a, b, c);
    let ear = turn > 1e-9;
    if (ear) {
      for (let k = 0; k < len; k++) {
        const p = index[k];
        if (p === a || p === b || p === c) continue;
        // Where an outline touches itself, as at the joint of a hole, a corner repeats. It only blocks
        // the cut if an edge from it runs into the triangle.
        const corner = same(p, a) ? [a, b, c] : same(p, b) ? [b, c, a] : same(p, c) ? [c, a, b] : null;
        if (corner) {
          const [v, after, before] = corner;
          const enters = [index[(k + len - 1) % len], index[(k + 1) % len]].some((q) => cross(v, after, q) > 1e-9 && cross(v, q, before) > 1e-9);
          if (enters) {
            ear = false;
            break;
          }
          continue;
        }
        const sides = [cross(a, b, p), cross(b, c, p), cross(c, a, p)];
        if (sides.every((side) => (lenient ? side > 1e-9 : side >= -1e-9))) {
          ear = false;
          break;
        }
      }
    }
    if (ear || Math.abs(turn) <= 1e-9) {
      if (ear) push(a, b, c);
      index.splice(i % len, 1);
      guard = 0;
    } else {
      i++;
      guard++;
    }
  }
  if (index.length === 3) push(index[0], index[1], index[2]);
  return out;
}

/** Triangles of a band: a strip between its two edges. */
export function stripTriangles(top: number[], bottom: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i + 3 < top.length; i += 2) {
    const a = [top[i], top[i + 1]];
    const b = [top[i + 2], top[i + 3]];
    const c = [bottom[i + 2], bottom[i + 3]];
    const d = [bottom[i], bottom[i + 1]];
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  return out;
}

/**
 * Thin a polyline whose x only increases to at most four points per pixel column: the first, lowest,
 * highest and last point in each. With columns a device pixel wide this is the same picture as the full
 * line (the M4 method), so a 300k-point series costs what its width does. A line with no more than four
 * points per column, or whose x goes backwards, comes back unchanged.
 */
export function thinPolyline(points: number[], column = 1): number[] {
  const n = points.length / 2;
  const span = n ? points[points.length - 2] - points[0] : 0;
  if (n <= 4 * (Math.floor(span / column) + 1)) return points;
  for (let i = 2; i < points.length; i += 2) if (points[i] < points[i - 2]) return points;
  const out: number[] = [];
  let current = Math.floor(points[0] / column);
  let first = 0;
  let low = 0;
  let high = 0;
  let last = 0;
  const flush = () => {
    // In x order, without repeats: first, then min and max in the order they occur, then last.
    const picks = [first, low < high ? low : high, low < high ? high : low, last];
    let previous = -1;
    for (const k of picks) {
      if (k === previous) continue;
      out.push(points[k * 2], points[k * 2 + 1]);
      previous = k;
    }
  };
  for (let k = 0; k < n; k++) {
    const x = points[k * 2];
    const y = points[k * 2 + 1];
    const c = Math.floor(x / column);
    if (c !== current) {
      flush();
      current = c;
      first = low = high = last = k;
      continue;
    }
    if (y < points[low * 2 + 1]) low = k;
    if (y > points[high * 2 + 1]) high = k;
    last = k;
  }
  flush();
  return out;
}

/** Twice the signed area of a closed outline. */
export function ringArea(p: number[]): number {
  let area = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) area += p[j] * p[i + 1] - p[i] * p[j + 1];
  return area;
}

/**
 * Joins holes to their outline with a pair of edges on top of each other, giving one simple outline that
 * `triangulate` and a canvas fill both draw with the holes left open.
 */
export function cutHoles(outline: number[], holes: number[][]): number[] {
  const turned = (ring: number[], positive: boolean) => {
    if (ringArea(ring) > 0 === positive) return ring;
    const out: number[] = [];
    for (let i = ring.length - 2; i >= 0; i -= 2) out.push(ring[i], ring[i + 1]);
    return out;
  };
  const rightmost = (ring: number[]) => {
    let best = 0;
    for (let i = 2; i < ring.length; i += 2) if (ring[i] > ring[best]) best = i;
    return best;
  };
  let out = turned(outline, true);
  // From the right, so a hole can be joined through one already joined.
  const queue = holes.map((h) => turned(h, false)).map((ring) => ({ ring, from: rightmost(ring) })).sort((a, b) => b.ring[b.from] - a.ring[a.from]);
  for (const { ring, from } of queue) {
    const mx = ring[from];
    const my = ring[from + 1];
    // The first edge straight to the right, and its farther end.
    let hit = Infinity;
    let join = -1;
    for (let i = 0, j = out.length - 2; i < out.length; j = i, i += 2) {
      const [ax, ay, bx, by] = [out[j], out[j + 1], out[i], out[i + 1]];
      if (ay > my === by > my) continue;
      const x = ax + ((my - ay) / (by - ay)) * (bx - ax);
      if (x >= mx && x < hit) {
        hit = x;
        join = ax > bx ? j : i;
      }
    }
    if (join < 0) continue;
    // A corner poking into the triangle between them would be crossed: take the one nearest level instead.
    const triangle = [mx, my, hit, my, out[join], out[join + 1]];
    let flattest = Infinity;
    const [px, py] = [out[join], out[join + 1]];
    for (let i = 0; i < out.length; i += 2) {
      if (out[i] <= mx || (out[i] === px && out[i + 1] === py) || !pointInPolygon(out[i], out[i + 1], triangle)) continue;
      const slope = Math.abs(out[i + 1] - my) / (out[i] - mx);
      if (slope < flattest) {
        flattest = slope;
        join = i;
      }
    }
    // That corner may already hold other joints, so it appears more than once. Use the copy that has this
    // hole inside its angle; any other would twist the outline.
    const [jx, jy] = [out[join], out[join + 1]];
    for (let i = 0; i < out.length; i += 2) {
      if (out[i] !== jx || out[i + 1] !== jy) continue;
      const before = (i + out.length - 2) % out.length;
      const after = (i + 2) % out.length;
      const left = (ax: number, ay: number, bx: number, by: number, x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0;
      const [bx, by, nx, ny] = [out[before], out[before + 1], out[after], out[after + 1]];
      const a = left(bx, by, jx, jy, mx, my);
      const b = left(jx, jy, nx, ny, mx, my);
      if (left(bx, by, jx, jy, nx, ny) ? a && b : a || b) {
        join = i;
        break;
      }
    }
    const around = [...ring.slice(from), ...ring.slice(0, from + 2)];
    out = [...out.slice(0, join + 2), ...around, ...out.slice(join)];
  }
  return out;
}

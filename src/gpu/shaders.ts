/** WGSL. User code is appended in place of the default `paint` / `effect`. */

export const DEFAULT_PAINT = /* wgsl */ `
fn paint(m: Mark) -> vec4f {
  return m.color;
}
`;

const COMMON = /* wgsl */ `
struct Uniforms {
  size: vec2f,
  dpr: f32,
  time: f32,
  ink: vec4f,
  surface: vec4f,
};
@group(0) @binding(0) var<uniform> u: Uniforms;

/** What a paint function is told about the pixel it is colouring. */
struct Mark {
  color: vec4f,
  /** 0..1 across the mark. */
  uv: vec2f,
  /** CSS pixels from the plot's top left. */
  px: vec2f,
  value: f32,
  series: f32,
};

fn clip(p: vec2f) -> vec4f {
  return vec4f(p.x / u.size.x * 2.0 - 1.0, 1.0 - p.y / u.size.y * 2.0, 0.0, 1.0);
}

fn stripes(color: vec4f, px: vec2f, pattern: f32) -> vec4f {
  let id = i32(pattern + 0.5);
  if (id == 0) { return color; }
  var t = 0.0;
  var gap = 5.0;
  if (id == 1) { t = (px.x + px.y) * 0.70711; }
  if (id == 2) { t = (px.x - px.y) * 0.70711; gap = 6.0; }
  if (id == 3) { t = px.y; gap = 4.0; }
  if (id == 4) { t = px.x; }
  if (id == 5) { t = (px.x + px.y) * 0.70711; gap = 3.5; }
  let d = abs(t - gap * floor(t / gap + 0.5));
  let line = 1.0 - smoothstep(0.65 - 0.5 / u.dpr, 0.65 + 0.5 / u.dpr, d);
  return vec4f(mix(color.rgb, u.surface.rgb, line * 0.85), color.a);
}
`;

export const markShader = (paint: string) => /* wgsl */ `
${COMMON}

struct ShapeOut {
  @builtin(position) position: vec4f,
  @location(0) local: vec2f,
  @location(1) px: vec2f,
  @location(2) @interpolate(flat) half: vec2f,
  @location(3) @interpolate(flat) fill: vec4f,
  @location(4) @interpolate(flat) stroke: vec4f,
  @location(5) @interpolate(flat) params: vec4f,
  @location(6) @interpolate(flat) data: vec4f,
  @location(7) @interpolate(flat) dash: vec2f,
};

@vertex fn shapeVertex(
  @builtin(vertex_index) v: u32,
  @location(0) box: vec4f,
  @location(1) dir: vec2f,
  @location(2) fill: vec4f,
  @location(3) stroke: vec4f,
  @location(4) params: vec4f,
  @location(5) data: vec4f,
  @location(6) dash: vec2f,
) -> ShapeOut {
  var corners = array<vec2f, 6>(
    vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  // Room around the shape for antialiasing, line caps and symbols that reach past the radius.
  var pad = box.zw * 0.25 + vec2f(2.0);
  if (params.x > 5.5) { pad = vec2f(box.w + 2.0); }
  let local = corners[v] * (box.zw + pad);
  let world = box.xy + vec2f(local.x * dir.x - local.y * dir.y, local.x * dir.y + local.y * dir.x);
  var out: ShapeOut;
  out.position = clip(world);
  out.local = local;
  out.px = world;
  out.half = box.zw;
  out.fill = fill;
  out.stroke = stroke;
  out.params = params;
  out.data = data;
  out.dash = dash;
  return out;
}

fn roundBox(p: vec2f, half: vec2f, r: f32) -> f32 {
  let q = abs(p) - half + vec2f(r);
  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn segment(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

fn triangleDistance(p: vec2f, r: f32) -> f32 {
  let a = vec2f(0.0, -1.15 * r);
  let b = vec2f(1.1 * r, 0.8 * r);
  let c = vec2f(-1.1 * r, 0.8 * r);
  let d = min(segment(p, a, b), min(segment(p, b, c), segment(p, c, a)));
  let s1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  let s2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
  let s3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
  if (s1 >= 0.0 && s2 >= 0.0 && s3 >= 0.0) { return -d; }
  return d;
}

${paint}

// kind: 0 circle, 1 ring, 2 square, 3 diamond, 4 triangle, 5 cross, 6 line segment, 7 rect
@fragment fn shapeFragment(in: ShapeOut) -> @location(0) vec4f {
  let kind = i32(in.params.x + 0.5);
  let radius = in.params.y;
  let strokeWidth = in.params.z;
  let p = in.local;
  let r = in.half.x;
  var d: f32;
  switch kind {
    case 0: { d = length(p) - r; }
    case 1: { d = abs(length(p) - max(0.5, r - 0.75)) - 0.75; }
    case 2: { d = roundBox(p, vec2f(r * 0.85), 0.0); }
    case 3: { d = (abs(p.x) + abs(p.y) - r * 1.2) * 0.70711; }
    case 4: { d = triangleDistance(p, r); }
    case 5: { d = min(segment(p, vec2f(-r, 0.0), vec2f(r, 0.0)), segment(p, vec2f(0.0, -r), vec2f(0.0, r))) - 0.75; }
    case 6: {
      d = segment(p, vec2f(-in.half.x, 0.0), vec2f(in.half.x, 0.0)) - in.half.y;
      if (in.dash.x > 0.0) {
        let along = in.data.w + p.x + in.half.x;
        let period = in.dash.x + in.dash.y;
        if (along - period * floor(along / period) > in.dash.x) { discard; }
      }
    }
    default: { d = roundBox(p, in.half, radius); }
  }
  let aa = 0.5 / u.dpr;
  let cover = 1.0 - smoothstep(-aa, aa, d);
  if (cover <= 0.0) { discard; }
  var color = in.fill;
  if (in.data.z < 0.5) {
    var m: Mark;
    m.color = color;
    m.uv = clamp(p / max(in.half, vec2f(0.001)) * 0.5 + 0.5, vec2f(0.0), vec2f(1.0));
    m.px = in.px;
    m.value = in.data.y;
    m.series = in.data.x;
    color = paint(m);
  }
  color = stripes(color, in.px, in.params.w);
  if (strokeWidth > 0.0 && in.stroke.a > 0.0) {
    let edge = smoothstep(-aa, aa, d + strokeWidth);
    color = mix(color, in.stroke, edge);
  }
  let a = color.a * cover;
  return vec4f(color.rgb * a, a);
}

struct MeshOut {
  @builtin(position) position: vec4f,
  @location(0) px: vec2f,
  @location(1) color: vec4f,
  @location(2) @interpolate(flat) data: vec4f,
  @location(3) uv: vec2f,
};

@vertex fn meshVertex(
  @location(0) position: vec2f,
  @location(1) color: vec4f,
  @location(2) data: vec4f,
  @location(3) uv: vec2f,
) -> MeshOut {
  var out: MeshOut;
  out.position = clip(position);
  out.px = position;
  out.color = color;
  out.data = data;
  out.uv = uv;
  return out;
}

@fragment fn meshFragment(in: MeshOut) -> @location(0) vec4f {
  var color = in.color;
  if (in.data.z < 0.5) {
    var m: Mark;
    m.color = color;
    m.uv = in.uv;
    m.px = in.px;
    m.value = in.data.y;
    m.series = in.data.x;
    color = paint(m);
  }
  color = stripes(color, in.px, in.data.w);
  return vec4f(color.rgb * color.a, color.a);
}
`;

export const effectShader = (effect: string) => /* wgsl */ `
${COMMON}
@group(0) @binding(1) var source: texture_2d<f32>;
@group(0) @binding(2) var sourceSampler: sampler;

/** The drawn plot at uv, premultiplied alpha. */
fn plot(uv: vec2f) -> vec4f {
  return textureSampleLevel(source, sourceSampler, uv, 0.0);
}

struct Screen {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@vertex fn screenVertex(@builtin(vertex_index) v: u32) -> Screen {
  var corners = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  var out: Screen;
  out.position = vec4f(corners[v], 0.0, 1.0);
  out.uv = vec2f(corners[v].x * 0.5 + 0.5, 0.5 - corners[v].y * 0.5);
  return out;
}

${effect}

@fragment fn screenFragment(in: Screen) -> @location(0) vec4f {
  return effect(in.uv);
}
`;

/** Ready-made shaders. Use as `shader={shaders.glow}` or `effect={effects.grain}`, or copy and edit. */

export const shaders = {
  /** Fades each mark toward its base. */
  fade: /* wgsl */ `fn paint(m: Mark) -> vec4f {
  return vec4f(m.color.rgb, m.color.a * mix(1.0, 0.12, m.uv.y));
}`,
  /** Printed dots that grow toward the base. */
  halftone: /* wgsl */ `fn paint(m: Mark) -> vec4f {
  let p = fract(m.px / 6.0) - 0.5;
  let size = mix(0.3, 0.68, m.uv.y);
  let ink = 1.0 - smoothstep(size - 0.08, size + 0.08, length(p));
  return vec4f(mix(u.surface.rgb, m.color.rgb, 0.25 + 0.75 * ink), m.color.a);
}`,
  /** Uneven ink, like a hand press. */
  inkWash: /* wgsl */ `fn hash(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}
fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), s.x),
             mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), s.x), s.y);
}
fn paint(m: Mark) -> vec4f {
  let wash = noise(m.px / 9.0) * 0.7 + noise(m.px / 2.5) * 0.3;
  return vec4f(mix(m.color.rgb, u.surface.rgb, wash * 0.35), m.color.a);
}`,
  /** Engraved horizontal line shading that thickens downwards. */
  engraving: /* wgsl */ `fn paint(m: Mark) -> vec4f {
  let band = fract(m.px.y / 4.0);
  let weight = mix(0.35, 0.95, m.uv.y);
  let ink = step(band, weight);
  return vec4f(m.color.rgb, m.color.a * mix(0.18, 1.0, ink));
}`,
  /** A slow band of light. Set \`shaderAnimated\`. */
  shimmer: /* wgsl */ `fn paint(m: Mark) -> vec4f {
  let wave = 0.5 + 0.5 * sin((m.px.x + m.px.y) / 26.0 - u.time * 2.2);
  return vec4f(m.color.rgb + pow(wave, 6.0) * 0.28, m.color.a);
}`,
};

export const effects = {
  /** Paper grain over the whole plot. */
  grain: /* wgsl */ `fn effect(uv: vec2f) -> vec4f {
  let c = plot(uv);
  let n = fract(sin(dot(floor(uv * u.size), vec2f(12.9898, 78.233))) * 43758.5453);
  return c * (0.86 + n * 0.14);
}`,
  /** Soft light around bright marks. */
  glow: /* wgsl */ `fn effect(uv: vec2f) -> vec4f {
  let c = plot(uv);
  var sum = vec4f(0.0);
  for (var ring = 1; ring <= 3; ring++) {
    for (var i = 0; i < 8; i++) {
      let a = f32(i) * 0.785398;
      sum += plot(uv + vec2f(cos(a), sin(a)) * f32(ring) * 3.0 / u.size);
    }
  }
  let halo = sum / 24.0;
  return c + halo * (1.0 - c.a) * 0.9;
}`,
  /** Ink printed slightly off register. */
  misprint: /* wgsl */ `fn effect(uv: vec2f) -> vec4f {
  let c = plot(uv);
  let ghost = plot(uv + vec2f(2.0, 1.5) / u.size);
  return c + vec4f(ghost.a * 0.22, ghost.a * 0.05, 0.0, ghost.a * 0.22) * (1.0 - c.a);
}`,
};

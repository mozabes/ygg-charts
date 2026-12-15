/**
 * WebGPU renderer. One device is shared by every chart on the page. This folder knows nothing
 * about charts or React: it draws marks.
 */
/// <reference types="@webgpu/types" />
import type { RGBA, Surface } from '../marks/types';
import { pack, SHAPE_FLOATS, VERTEX_FLOATS } from './pack';
import { DEFAULT_PAINT, effectShader, markShader } from './shaders';

const SAMPLES = 4;

/**
 * Who to tell when a device is lost. One promise callback per device reads this list, and a surface takes itself
 * off when it is destroyed. A callback per surface would keep every chart ever drawn, and its data, in memory for
 * as long as the device lives.
 */
const watchers = new WeakMap<GPUDevice, Set<() => void>>();

/** How many live surfaces a device has. For tests. */
export const surfaceCount = (device: GPUDevice) => watchers.get(device)?.size ?? 0;

let devicePromise: Promise<GPUDevice | null> | null = null;

/** The shared device, or null where WebGPU is missing or refused. */
export function gpuDevice(): Promise<GPUDevice | null> {
  devicePromise ??= (async () => {
    try {
      const adapter = await (typeof navigator !== 'undefined' ? navigator.gpu?.requestAdapter() : undefined);
      if (!adapter) return null;
      const device = await adapter.requestDevice();
      const watching = new Set<() => void>();
      watchers.set(device, watching);
      device.lost.then(() => {
        devicePromise = null;
        watchers.delete(device);
        for (const lost of [...watching]) lost();
      });
      return device;
    } catch {
      return null;
    }
  })();
  return devicePromise;
}

interface Pipelines {
  shapes: GPURenderPipeline;
  mesh: GPURenderPipeline;
  effect: GPURenderPipeline | null;
  layout: GPUBindGroupLayout;
  effectLayout: GPUBindGroupLayout | null;
  error: string | null;
}

const cache = new WeakMap<GPUDevice, Map<string, Promise<Pipelines>>>();

const attributes = (sizes: number[]): GPUVertexAttribute[] => {
  let offset = 0;
  return sizes.map((size, shaderLocation) => {
    const attribute = { shaderLocation, offset, format: `float32x${size}` as GPUVertexFormat };
    offset += size * 4;
    return attribute;
  });
};

const blend: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};

async function compile(device: GPUDevice, code: string): Promise<{ module: GPUShaderModule; error: string | null }> {
  const module = device.createShaderModule({ code });
  const info = await module.getCompilationInfo();
  const errors = info.messages.filter((m) => m.type === 'error');
  return { module, error: errors.length ? errors.map((m) => m.message).join('\n') : null };
}

async function build(device: GPUDevice, format: GPUTextureFormat, paint: string, effect: string): Promise<Pipelines> {
  let error: string | null = null;
  let marks = await compile(device, markShader(paint || DEFAULT_PAINT));
  if (marks.error) {
    error = marks.error;
    marks = await compile(device, markShader(DEFAULT_PAINT));
  }
  const layout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }],
  });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const pipeline = (vertex: string, fragment: string, buffer: GPUVertexBufferLayout) =>
    device.createRenderPipelineAsync({
      layout: pipelineLayout,
      vertex: { module: marks.module, entryPoint: vertex, buffers: [buffer] },
      fragment: { module: marks.module, entryPoint: fragment, targets: [{ format, blend }] },
      multisample: { count: SAMPLES },
    });

  let shapes: GPURenderPipeline;
  let mesh: GPURenderPipeline;
  const make = () =>
    Promise.all([
      pipeline('shapeVertex', 'shapeFragment', {
        arrayStride: SHAPE_FLOATS * 4,
        stepMode: 'instance',
        attributes: attributes([4, 2, 4, 4, 4, 4, 2]),
      }),
      pipeline('meshVertex', 'meshFragment', { arrayStride: VERTEX_FLOATS * 4, attributes: attributes([2, 4, 4, 2]) }),
    ]);
  try {
    [shapes, mesh] = await make();
  } catch (e) {
    // A shader can compile yet fail to link (a wrong signature): fall back to the plain paint.
    error ??= String(e);
    marks = await compile(device, markShader(DEFAULT_PAINT));
    [shapes, mesh] = await make();
  }

  let effectPipeline: GPURenderPipeline | null = null;
  let effectLayout: GPUBindGroupLayout | null = null;
  if (effect) {
    const compiled = await compile(device, effectShader(effect));
    if (compiled.error) error = [error, compiled.error].filter(Boolean).join('\n');
    else {
      try {
        // Explicit, so an effect that ignores `u` or the plot still accepts the same bindings.
        effectLayout = device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
            { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
            { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
          ],
        });
        effectPipeline = await device.createRenderPipelineAsync({
          layout: device.createPipelineLayout({ bindGroupLayouts: [effectLayout] }),
          vertex: { module: compiled.module, entryPoint: 'screenVertex' },
          fragment: { module: compiled.module, entryPoint: 'screenFragment', targets: [{ format }] },
        });
      } catch (e) {
        error = [error, String(e)].filter(Boolean).join('\n');
      }
    }
  }
  return { shapes, mesh, effect: effectPipeline, layout, effectLayout, error };
}

export interface GpuOptions {
  shader?: string;
  effect?: string;
  ink: () => RGBA;
  surface: () => RGBA;
  onError?: (message: string) => void;
  /** The device was lost; the caller should make a new surface. */
  onLost?: () => void;
}

export async function createGpuSurface(canvas: HTMLCanvasElement, options: GpuOptions): Promise<Surface | null> {
  const device = await gpuDevice();
  if (!device) return null;
  const format = navigator.gpu.getPreferredCanvasFormat();
  const key = JSON.stringify([format, options.shader ?? '', options.effect ?? '']);
  let byKey = cache.get(device);
  if (!byKey) cache.set(device, (byKey = new Map()));
  let built = byKey.get(key);
  if (!built) byKey.set(key, (built = build(device, format, options.shader ?? '', options.effect ?? '')));
  const pipelines = await built;
  if (pipelines.error) options.onError?.(pipelines.error);

  const context = canvas.getContext('webgpu');
  if (!context) return null;
  context.configure({ device, format, alphaMode: 'premultiplied' });

  let destroyed = false;
  const watching = watchers.get(device);
  const lost = () => options.onLost?.();
  if (watching) watching.add(lost);
  // Lost while the pipelines were being built.
  else queueMicrotask(() => !destroyed && lost());

  const uniforms = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const bind = device.createBindGroup({ layout: pipelines.layout, entries: [{ binding: 0, resource: { buffer: uniforms } }] });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });

  let shapeBuffer: GPUBuffer | null = null;
  let vertexBuffer: GPUBuffer | null = null;
  let multisample: GPUTexture | null = null;
  let offscreen: GPUTexture | null = null;
  let effectBind: GPUBindGroup | null = null;

  const upload = (buffer: GPUBuffer | null, data: Float32Array<ArrayBuffer>) => {
    if (!data.byteLength) return buffer;
    if (!buffer || buffer.size < data.byteLength) {
      buffer?.destroy();
      buffer = device.createBuffer({
        size: Math.ceil((data.byteLength * 1.25) / 256) * 256,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
    }
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };

  let lastMarks: unknown = null;
  let packed = pack([]);

  return {
    kind: 'webgpu',
    draw(marks, width, height, dpr, time) {
      if (destroyed) return;
      const limit = device.limits.maxTextureDimension2D;
      const w = Math.min(limit, Math.max(1, Math.round(width * dpr)));
      const h = Math.min(limit, Math.max(1, Math.round(height * dpr)));
      if (canvas.width !== w || canvas.height !== h || !multisample) {
        canvas.width = w;
        canvas.height = h;
        multisample?.destroy();
        offscreen?.destroy();
        multisample = device.createTexture({ size: [w, h], format, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
        offscreen = null;
        if (pipelines.effect) {
          offscreen = device.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
          effectBind = device.createBindGroup({
            layout: pipelines.effectLayout!,
            entries: [
              { binding: 0, resource: { buffer: uniforms } },
              { binding: 1, resource: offscreen.createView() },
              { binding: 2, resource: sampler },
            ],
          });
        }
      }
      if (marks !== lastMarks) {
        lastMarks = marks;
        packed = pack(marks);
        shapeBuffer = upload(shapeBuffer, packed.shapes);
        vertexBuffer = upload(vertexBuffer, packed.vertices);
      }
      const ink = options.ink();
      const surface = options.surface();
      device.queue.writeBuffer(uniforms, 0, new Float32Array([width, height, dpr, time, ...ink, ...surface]));

      const encoder = device.createCommandEncoder();
      const screen = context.getCurrentTexture().createView();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: multisample.createView(),
            resolveTarget: offscreen ? offscreen.createView() : screen,
            clearValue: [0, 0, 0, 0],
            loadOp: 'clear',
            storeOp: 'discard',
          },
        ],
      });
      pass.setBindGroup(0, bind);
      for (const batch of packed.batches) {
        const buffer = batch.mesh ? vertexBuffer : shapeBuffer;
        if (!buffer) continue;
        pass.setPipeline(batch.mesh ? pipelines.mesh : pipelines.shapes);
        pass.setVertexBuffer(0, buffer);
        if (batch.mesh) pass.draw(batch.count, 1, batch.first);
        else pass.draw(6, batch.count, 0, batch.first);
      }
      pass.end();
      if (offscreen && pipelines.effect && effectBind) {
        const post = encoder.beginRenderPass({
          colorAttachments: [{ view: screen, clearValue: [0, 0, 0, 0], loadOp: 'clear', storeOp: 'store' }],
        });
        post.setPipeline(pipelines.effect);
        post.setBindGroup(0, effectBind);
        post.draw(3);
        post.end();
      }
      device.queue.submit([encoder.finish()]);
    },
    destroy() {
      destroyed = true;
      watching?.delete(lost);
      shapeBuffer?.destroy();
      vertexBuffer?.destroy();
      multisample?.destroy();
      offscreen?.destroy();
      uniforms.destroy();
      context.unconfigure();
    },
  };
}

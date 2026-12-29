/// <reference types="@webgpu/types" />
import { resolveWGSL } from '../rendering/resolve'
// WebGL2 computes linear HDR for both outputs. The optional WebGPU bridge
// transports a logarithmic signal without GPU readback or a clipped white.
export async function hdrPanel(source: HTMLCanvasElement) {
  let pending: GPUDevice | undefined
  try {
    if (!navigator.gpu || !matchMedia('(dynamic-range: high)').matches) return null
    const panel = document.createElement('canvas')
    const context = panel.getContext('webgpu')
    if (!context || !context.getConfiguration) return null
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
    if (!adapter) return null
    const device = await adapter.requestDevice()
    pending = device
    context.configure({
      device,
      format: 'rgba16float',
      alphaMode: 'opaque',
      colorSpace: 'srgb',
      toneMapping: { mode: 'extended' },
    })
    if (context.getConfiguration()?.toneMapping?.mode !== 'extended') {
      device.destroy()
      return null
    }
    const code = device.createShaderModule({
      code: `
     ${resolveWGSL}
     @fragment fn pixel(frag:Projected)->@location(0) vec4f{
       let logColor=resolve(frag);
       let rgb=(exp2(logColor*log2(49.0))-1.0)/12.0;
       let outColor=select(rgb*12.92,1.055*pow(max(rgb,vec3f(0.0)),vec3f(1./2.4))-.055,rgb>vec3f(.0031308));
       return vec4f(outColor,1.);
     }`,
    })
    const program = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: code, entryPoint: 'vertex' },
      fragment: { module: code, entryPoint: 'pixel', targets: [{ format: 'rgba16float' }] },
    })
    const bilinear = device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
    let tex: GPUTexture | undefined,
      bindings: GPUBindGroup,
      enabled = true,
      attached = false
    panel.style.cssText = 'position:absolute;inset:0;pointer-events:none'
    panel.setAttribute('aria-hidden', 'true')
    function revert() {
      if (!enabled) return
      enabled = false
      panel.remove()
      tex?.destroy()
      device.destroy()
    }
    void device.lost.then(revert)
    device.addEventListener('uncapturederror', revert)
    return {
      get active() {
        return enabled
      },
      submit(width: number, height: number) {
        if (!enabled) return
        try {
          if (panel.width !== source.width) panel.width = source.width
          if (panel.height !== source.height) panel.height = source.height
          if (!tex || width !== tex.width || height !== tex.height) {
            tex?.destroy()
            tex = device.createTexture({
              size: [width, height],
              format: 'rgba8unorm',
              usage:
                GPUTextureUsage.TEXTURE_BINDING |
                GPUTextureUsage.COPY_DST |
                GPUTextureUsage.RENDER_ATTACHMENT,
            })
            bindings = device.createBindGroup({
              layout: program.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: tex.createView() },
                { binding: 1, resource: bilinear },
              ],
            })
          }
          device.queue.copyExternalImageToTexture({ source }, { texture: tex }, [width, height])
          const encoder = device.createCommandEncoder()
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: context.getCurrentTexture().createView(),
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: [0, 0, 0, 1],
              },
            ],
          })
          pass.setPipeline(program)
          pass.setBindGroup(0, bindings)
          pass.draw(3)
          pass.end()
          device.queue.submit([encoder.finish()])
          // The adapter can become ready while the game is paused. An empty
          // HDR canvas would hide the last visible WebGL frame indefinitely.
          if (!attached) {
            source.after(panel)
            attached = true
          }
        } catch {
          revert()
        }
      },
    }
  } catch {
    pending?.destroy()
    return null
  }
}

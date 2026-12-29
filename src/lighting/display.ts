/// <reference types="@webgpu/types" />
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
     @group(0) @binding(0) var src: texture_2d<f32>;
     @vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4<f32>{
       var pts=array<vec2f,3>(vec2f(-1.,-1.),vec2f(-1.,3.),vec2f(3.,-1.));
       return vec4f(pts[i],0.,1.);
     }
     @fragment fn pixel(@builtin(position) p:vec4f)->@location(0) vec4f{
       let logColor=textureLoad(src,vec2i(p.xy),0).rgb;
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
      submit() {
        if (!enabled) return
        try {
          const { width, height } = source
          if (!tex || width !== panel.width || height !== panel.height) {
            panel.width = width
            panel.height = height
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
              entries: [{ binding: 0, resource: tex.createView() }],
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

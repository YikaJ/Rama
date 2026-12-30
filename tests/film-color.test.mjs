import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, WebGLRenderTarget } from 'three'
import { createServer } from 'vite'
import { filmAmount } from '../src/lighting/filmColor.ts'

test('the film look is on by default and original colour can be requested without changing the save', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'location', original)
    else delete globalThis.location
  })
  globalThis.location = new URL('https://example.invalid/rama?view=walk')
  const amount = filmAmount()
  assert.equal(amount.value, 1)
  amount.value = 0
  assert.equal(filmAmount().value, 1)
  location.searchParams.set('grade', 'original')
  assert.equal(filmAmount().value, 0)
})

test('colour runs once at display time across film, recorder and station, never during metering or a black cut', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { film } = await vite.ssrLoadModule('/src/rendering/film.ts')
  const { RenderEngine } = await vite.ssrLoadModule('/src/rendering/engine.ts')
  const { recorderOptics } = await vite.ssrLoadModule('/src/lighting/optics.ts')
  const { stationOutput } = await vite.ssrLoadModule('/src/scene/stationOutput.ts')
  const { filmColor } = await vite.ssrLoadModule('/src/lighting/filmColor.ts')
  const camera = new PerspectiveCamera(62, 16 / 9, 0.04, 2600)
  const scene = new Scene()
  const passes = []
  let target
  const renderer = {
    domElement: { width: 0, height: 0 },
    capabilities: { maxTextureSize: 8192 },
    getContext: () => ({
      getExtension: () => null,
      getParameter: () => 8192,
      getInternalformatParameter: () => [4, 2],
    }),
    info: { reset() {} },
    extensions: { has: () => true },
    setSize(width, height) {
      this.resolution = [width, height]
      Object.assign(this.domElement, { width, height })
    },
    setRenderTarget(next) {
      target = next
    },
    render(object) {
      passes.push({ target, material: object.material })
    },
    clear() {
      passes.push({ target, clear: true })
    },
  }
  function check(expected) {
    const final = passes.filter((p) => p.target === null)
    assert.equal(final.length, 1)
    assert.equal(passes.filter((p) => p.material?.fragmentShader.includes(filmColor)).length, 1)
    assert.equal(final[0].material.uniforms.filmAmount.value, expected)
    passes.length = 0
  }
  const pipeline = film(renderer)
  const engine = new RenderEngine(renderer)
  engine.attach(pipeline.resize)
  engine.resize(1809, 1017, 'high', 1)
  for (let i = 0; i < 144; i++) engine.frame(38, 'station', () => {})
  assert.deepEqual(renderer.resolution, [1809, 1017])
  assert.deepEqual([pipeline.width, pipeline.height], [1131, 636])
  pipeline.draw(scene, camera, 0)
  assert.equal(passes.at(-1).material.uniforms.gmUpscale.value, true)
  check(1)
  engine.resize(1280, 720, 'high', 2)
  assert.deepEqual(renderer.resolution, [2560, 1440])
  assert.deepEqual([pipeline.width, pipeline.height], [2560, 1440])
  pipeline.lens.daylight = 1
  pipeline.draw(scene, camera, 0)
  assert.equal(passes.at(-1).material.uniforms.gmUpscale.value, false)
  assert.equal(passes[0].target.samples, 4)
  check(1)
  pipeline.amount.value = 0
  pipeline.draw(scene, camera, 1)
  check(0)
  const recorder = recorderOptics(renderer, {}, 'medium', false)
  pipeline.output(recorder.finish)
  recorder.u.roomGain.value = 1
  pipeline.draw(scene, camera, 2)
  const sceneTarget = passes[0].target
  assert.equal(sceneTarget.texture.generateMipmaps, false)
  assert.equal(passes[1].target.texture.generateMipmaps, true)
  assert.equal(passes[1].target.width, 640)
  let disposals = 0
  sceneTarget.addEventListener('dispose', () => disposals++)
  check(1)
  recorder.u.filmAmount.value = 0
  // The story selects its default and then overrides it inside the hall.
  pipeline.output()
  pipeline.output(recorder.finish)
  pipeline.draw(scene, camera, 3)
  assert.equal(disposals, 0)
  const roomPasses = passes.length
  check(0)
  recorder.u.roomGain.value = 0
  pipeline.draw(scene, camera, 3.1)
  assert.equal(passes.length, roomPasses - 1)
  check(0)
  pipeline.output()
  pipeline.draw(scene, camera, 3.2)
  assert.equal(disposals, 1)
  assert.equal(passes[0].target.texture.generateMipmaps, true)
  check(0)
  pipeline.lens.black = 1
  pipeline.draw(scene, camera, 4)
  assert.deepEqual(passes, [{ target: null, clear: true }])
  passes.length = 0
  const station = stationOutput()
  station(renderer, scene, camera, new WebGLRenderTarget(320, 180), true, false)
  check(1)
})

test('leaving the station can draw before WebGPU responds and survives a failed HDR frame', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { recorderOptics } = await vite.ssrLoadModule('/src/lighting/optics.ts')
  const events = []
  const sizes = [],
    regions = []
  const image = { createView() {}, destroy() {} }
  const pass = { setPipeline() {}, setBindGroup() {}, draw() {}, end() {} }
  const device = {
    createShaderModule() {},
    createSampler() {},
    async createRenderPipelineAsync() {
      return { getBindGroupLayout() {} }
    },
    createTexture: () => image,
    createBindGroup() {},
    createCommandEncoder: () => ({ beginRenderPass: () => pass, finish() {} }),
    addEventListener() {},
    lost: new Promise(() => {}),
    destroy() {
      events.push('destroy')
    },
    queue: {
      copyExternalImageToTexture(_source, _dest, size) {
        sizes.push(size)
      },
      submit() {
        events.push('submit')
      },
    },
  }
  const context = {
    configure() {},
    getConfiguration: () => ({ toneMapping: { mode: 'extended' } }),
    getCurrentTexture: () => image,
  }
  const canvas = {
    style: {},
    setAttribute() {},
    getContext: () => context,
    remove() {
      events.push('remove')
    },
  }
  let allow
  const adapter = new Promise((resolve) => {
    allow = () => resolve({ requestDevice: async () => device })
  })
  const env = {
    navigator: { gpu: { requestAdapter: () => adapter } },
    matchMedia: () => ({ matches: true }),
    document: { createElement: () => canvas },
    GPUTextureUsage: { TEXTURE_BINDING: 1, COPY_DST: 2, RENDER_ATTACHMENT: 4 },
  }
  for (const [key, value] of Object.entries(env)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before)
      else delete globalThis[key]
    })
  }
  let target
  const renderer = {
    domElement: {
      width: 320,
      height: 180,
      after() {
        events.push('attach')
      },
    },
    extensions: { has: () => true },
    clear() {},
    setViewport(...area) {
      regions.push(area)
    },
    setRenderTarget(next) {
      target = next
    },
    render(object) {
      if (!target) events.push(object.material.uniforms.extended.value ? 'log' : 'sdr')
    },
  }
  const camera = new PerspectiveCamera()
  const buffer = new WebGLRenderTarget(320, 180)
  const output = recorderOptics(renderer, {}, 'medium')
  const draw = () => output.finish(buffer, buffer.texture, camera, 0)
  // A never-resolving adapter is allowed. The first frame must already work.
  draw()
  assert.deepEqual(events.splice(0), ['sdr'])
  allow()
  await new Promise(setImmediate)
  assert.equal(output.hdr, true)
  assert.deepEqual(events, [], 'no blank layer while paused')
  draw()
  assert.deepEqual(events.splice(0), ['log', 'submit', 'attach'])
  buffer.setSize(240, 135)
  draw()
  assert.deepEqual(events.splice(0), ['log', 'submit'])
  assert.deepEqual(sizes, [
    [320, 180],
    [240, 135],
  ])
  assert.deepEqual([canvas.width, canvas.height], [320, 180])
  assert.deepEqual(regions, [
    [0, 45, 240, 135],
    [0, 0, 320, 180],
  ])
  device.queue.copyExternalImageToTexture = () => {
    throw Error('lost')
  }
  draw()
  assert.deepEqual(events.splice(0), ['log', 'remove', 'destroy', 'sdr'])
  assert.equal(output.hdr, false)
  draw()
  assert.deepEqual(events, ['sdr'])
})

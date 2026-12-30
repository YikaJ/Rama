import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createServer } from 'vite'

async function renderer(t, color = [4, 2], depth = [4, 2]) {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { RenderEngine, coverageSamples } = await vite.ssrLoadModule('/src/rendering/engine.ts')
  const sizes = [],
    targets = [],
    events = []
  const gl = {
    RGBA16F: 3,
    DEPTH_COMPONENT24: 7,
    getInternalformatParameter: (_, type) => (type === 3 ? color : depth),
    getParameter: () => 8192,
    getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 4 }),
    createQuery: () => ({}),
    deleteQuery() {},
    getQueryParameter: () => false,
    beginQuery() {
      events.push('begin')
    },
    endQuery() {
      events.push('end')
    },
  }
  const webgl = {
    domElement: { width: 0, height: 0 },
    capabilities: { maxTextureSize: 8192 },
    extensions: { has: () => true },
    info: { reset() {} },
    getContext: () => gl,
    setSize(width, height, updateStyle) {
      assert.equal(updateStyle, false)
      sizes.push([width, height])
      Object.assign(this.domElement, { width, height })
    },
  }
  const engine = new RenderEngine(webgl)
  engine.attach((size) => targets.push(size))
  return { engine, sizes, targets, events, coverageSamples }
}

test('the shared frame controller resizes 3D independently, then restores native without a canvas reallocation', async (t) => {
  const { engine, sizes, targets } = await renderer(t)
  engine.resize(1712, 982, 'high', 2)
  const native = [3424, 1964]
  assert.deepEqual(engine.layout.scene, native)
  assert.equal(engine.layout.samples, 2)
  for (let i = 0; i < 6; i++) engine.frame(39, 'ride', () => {})
  assert.deepEqual(engine.layout.output, native)
  assert.deepEqual(engine.layout.scene, [2568, 1473])
  assert.equal(engine.layout.upscale, true)
  assert.equal(engine.layout.samples, 0)
  for (let i = 0; i < 1100; i++) engine.frame(16.67, 'ride', () => {})
  assert.equal(engine.layout.upscale, false)
  assert.deepEqual(engine.layout.scene, native)
  assert.deepEqual(sizes, [native])
  assert.ok(targets.length >= 4)
  engine.resize(1712, 982, 'high', 1)
  assert.deepEqual(engine.layout.scene, [1712, 982])
  assert.equal(engine.layout.samples, 4)
  assert.equal(engine.budget.changes, 0)
  engine.fixed(640, 292)
  assert.deepEqual(engine.layout.output, [640, 292])
  engine.resize(1712, 982, 'high', 1)
  assert.deepEqual(engine.layout.scene, [1712, 982])
})

test('sample selection respects BOTH attachments and survives a fixed frame and a failed pass', async (t) => {
  const { engine, events, coverageSamples } = await renderer(t, [4, 2], [2])
  engine.resize(1280, 720, 'high', 1)
  assert.equal(engine.layout.samples, 2)
  assert.equal(coverageSamples([], engine.layout, 'high', false), 0)
  assert.equal(coverageSamples([4, 2], engine.layout, 'low', false), 0)
  assert.equal(coverageSamples([4, 2], engine.layout, 'medium', true), 2)
  assert.throws(
    () =>
      engine.frame(16, 'cut', () => {
        throw new Error('failed pass')
      }),
    /failed pass/,
  )
  assert.deepEqual(events, ['begin', 'end'])
  for (let i = 0; i < 180; i++) engine.frame(38, 'cut', () => {}, 'fixed')
  assert.equal(engine.budget.scale, 1)
  engine.attach(() => {}, false)
  engine.resize(1280, 720, 'medium', 2)
  assert.equal(engine.layout.samples, 0)
  assert.equal(engine.layout.upscale, false)
})

test('game scenes do not own a second context, DPI multiplier, adaptive scale or timing policy', async () => {
  const root = new URL('../src/', import.meta.url)
  const offenders = []
  for (const path of await readdir(root, { recursive: true })) {
    if (!path.endsWith('.ts') || path === 'rendering/engine.ts') continue
    const code = await readFile(new URL(path, root), 'utf8')
    if (
      /new\s+(?:\w+\.)?(?:WebGLRenderer|GpuTimer|RenderBudget)\s*\(|\.setPixelRatio\(|renderer\.setSize\(/.test(
        code,
      )
    )
      offenders.push(path)
  }
  assert.deepEqual(offenders, [], 'mount game rendering through src/rendering/engine.ts')
})

test('an extra coverage pass gives way before native pixels and incomplete GPU timing cannot hide missed frames', async (t) => {
  const { engine, sizes } = await renderer(t)
  engine.resize(1712, 982, 'high', 2)
  engine.gpu.read = () => ({ ms: 10, area: 'hdr' })
  for (let i = 0; i < 53; i++) engine.frame(21, 'hdr', () => {}, 'external')
  assert.equal(engine.layout.samples, 0)
  assert.deepEqual(engine.layout.scene, [3424, 1964])
  assert.equal(engine.budget.scale, 1)
  for (let i = 0; i < 122; i++) engine.frame(21, 'hdr', () => {}, 'external')
  assert.ok(engine.budget.scale < 1)
  assert.deepEqual(sizes, [[3424, 1964]])
  engine.reset()
  assert.equal(engine.layout.samples, 2)
  assert.equal(engine.layout.upscale, false)
  assert.deepEqual(sizes, [[3424, 1964]])
})

test('a new world can import the public renderer without loading an existing world or a vehicle', async () => {
  const { build } = await import('esbuild')
  const { metafile } = await build({
    entryPoints: ['src/rendering/index.ts', 'src/scene/thirdPerson.ts', 'examples/renderer/main.ts'],
    outdir: 'dev-only',
    bundle: true,
    packages: 'external',
    write: false,
    metafile: true,
    format: 'esm',
  })
  const inputs = Object.keys(metafile.inputs)
  assert.ok(inputs.includes('src/rendering/engine.ts'))
  assert.ok(inputs.includes('examples/renderer/main.ts'))
  assert.deepEqual(
    inputs.filter((p) => /^src\/(?:opening|rama|story|models)\//.test(p)),
    [],
  )
})

test('a single live meter spans the current viewport, skips untimed draws and stops when closed', async (t) => {
  const { engine } = await renderer(t)
  const { PerspectiveCamera } = await import('three')
  const cam = new PerspectiveCamera(62, 1, 0.05, 1600)
  engine.resizeView(cam, 1712, 982, 'high', 2)
  assert.equal(cam.aspect, 1712 / 982)
  assert.ok(
    Math.abs(cam.projectionMatrix.elements[5] / cam.projectionMatrix.elements[0] - cam.aspect) < 1e-7,
  )
  engine.resizeView(cam, 0, 0, 'high', 1)
  assert.equal(cam.aspect, 1712 / 982)
  const reports = []
  Object.assign(engine.renderer.info, {
    render: { calls: 4, triangles: 328 },
    memory: { textures: 2, geometries: 8 },
  })
  engine.observe((report) => reports.push(report))
  engine.gpu.read = () => ({ area: 'exterior', ms: 8 })
  const frame = (ms = 16) => engine.frame(ms, 'exterior', () => {}, 'fixed')
  frame(8200)
  for (let i = 0; i < 64; i++) frame()
  engine.frame(9000, 'warmup', () => {}, 'untimed')
  frame(5400)
  for (let i = 0; i < 64; i++) frame()
  assert.equal(reports.length, 0)
  engine.resetTiming()
  frame(400)
  for (let i = 0; i < 112; i++) frame(i === 4 ? 32 : 16)
  assert.equal(reports.length, 1)
  const r = reports[0]
  assert.equal(r.frames, 112)
  assert.equal(r.late, 1)
  assert.equal(r.p95, 16)
  assert.equal(r.max, 32)
  assert.equal(r.gpuP95, 8)
  assert.equal(r.triangles, 328)
  engine.observe()
  for (let i = 0; i < 150; i++) frame()
  assert.equal(reports.length, 1)
})

test('disposing a world detaches screen and DPI listeners and stops the frame callback', async (t) => {
  const { engine } = await renderer(t)
  const before = globalThis.window
  t.after(() => {
    if (before) globalThis.window = before
    else delete globalThis.window
  })
  const events = new EventTarget(),
    screens = []
  globalThis.window = Object.assign(events, {
    devicePixelRatio: 1,
    matchMedia: () => {
      const next = new EventTarget()
      screens.push(next)
      return next
    },
  })
  let changes = 0,
    disposed = 0
  engine.renderer.setAnimationLoop = (callback) => assert.equal(callback, null)
  engine.renderer.dispose = () => {
    disposed++
  }
  engine.watch(() => changes++)
  events.dispatchEvent(new Event('resize'))
  screens[0].dispatchEvent(new Event('change'))
  assert.equal(changes, 2)
  engine.dispose()
  events.dispatchEvent(new Event('resize'))
  screens[1].dispatchEvent(new Event('change'))
  assert.equal(disposed, 1)
  assert.equal(changes, 2)
})

test('an independent layered shot specifies its own depth range and cannot leak it into the next frame', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { film } = await vite.ssrLoadModule('/src/rendering/film.ts')
  const { PerspectiveCamera, Group, Scene } = await import('three')
  const scene = new Scene(),
    camera = new PerspectiveCamera(62, 1.65, 0.05, 280)
  const { near, far } = camera
  const layers = { distant: new Group(), foreground: new Group(), sky: new Group(), near: 71, far: 89000 }
  layers.sky.visible = false
  const draws = []
  let fail = 0
  const gl = {
    autoClear: true,
    shadowMap: { needsUpdate: true },
    extensions: { has: () => true },
    setRenderTarget() {},
    clearDepth() {
      draws.push('clear')
    },
    render(root, lens) {
      if (root !== scene) return
      draws.push([
        lens.near,
        lens.far,
        layers.distant.visible,
        layers.foreground.visible,
        this.shadowMap.needsUpdate,
      ])
      if (fail === draws.length) throw Error('cancel shot')
    },
  }
  const pipeline = film(gl)
  pipeline.resize({ scene: [720, 540], samples: 2, upscale: false })
  for (fail of [1, 3, 0]) {
    draws.length = 0
    const act = () => pipeline.draw(scene, camera, 0, layers)
    if (fail) assert.throws(act, /cancel shot/)
    else {
      act()
      assert.deepEqual(draws, [[71, 89000, true, false, false], 'clear', [near, far, false, true, true]])
    }
    assert.ok(layers.distant.visible && layers.foreground.visible && !layers.sky.visible)
    assert.ok(gl.autoClear && gl.shadowMap.needsUpdate)
    assert.equal(camera.near, near)
    assert.equal(camera.far, far)
  }
  pipeline.dispose()
})

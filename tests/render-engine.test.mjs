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

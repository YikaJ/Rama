import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import {
  PerspectiveCamera,
  Group,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  ShaderChunk,
} from 'three'
import {
  SceneSlot,
  detailDemand,
  projectedPixels,
} from '../src/scene/residency.ts'
import { BoardingDepth } from '../src/boardingDepth.ts'

test('the same projected footprint selects the same level at different distances and FOVs', () => {
  const policy = { prefetch: 104, enter: 170, leave: 125 }
  assert.equal(
    projectedPixels(4, 24, 900, 60),
    projectedPixels(4, 48, 1800, 60),
  )
  assert.ok(projectedPixels(4, 24, 900, 34) > projectedPixels(4, 24, 900, 60))
  assert.equal(detailDemand(90, false, false, policy), 'release')
  assert.equal(detailDemand(147, false, false, policy), 'prepare')
  assert.equal(detailDemand(147, true, false, policy), 'show')
  assert.equal(detailDemand(171, false, false, policy), 'show')
  assert.equal(detailDemand(1, false, true, policy), 'show')
})

test('fast reversals reuse a slot, cancellation prevents a late build, and expiry frees it only once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const freed = []
  let serial = 0
  const slot = new SceneSlot(
    () => ({ id: ++serial }),
    (o) => freed.push(o.id),
  )
  slot.prepare()
  slot.release()
  t.mock.timers.tick(1000)
  assert.equal(serial, 0)
  slot.prepare()
  t.mock.timers.tick(5)
  const first = slot.require()
  slot.release()
  t.mock.timers.tick(9999)
  assert.equal(slot.require(), first)
  t.mock.timers.tick(10001)
  assert.deepEqual(freed, [])
  slot.release()
  slot.release()
  t.mock.timers.tick(10001)
  assert.equal(slot.resident, undefined)
  assert.deepEqual(freed, [1])
  assert.equal(slot.require().id, 2)
  slot.clear()
  slot.clear()
  assert.deepEqual(freed, [1, 2])
})

test('local depth is scoped, idempotent and preserves material shader hooks', () => {
  assert.match(ShaderChunk.logdepthbuf_fragment, /USE_LOGARITHMIC_DEPTH_BUFFER/)
  const mode = new BoardingDepth()
  const m = new MeshStandardMaterial()
  const original = (shader) => {
    shader.fragmentShader += '// trim'
  }
  m.onBeforeCompile = original
  const old = m.customProgramCacheKey()
  const geo = new BoxGeometry()
  const g = new Group()
  g.add(new Mesh(geo, m), new Mesh(geo, m))
  mode.attach(g)
  mode.attach(g)
  assert.notEqual(m.customProgramCacheKey(), old)
  const shader = { vertexShader: '', fragmentShader: '' }
  m.onBeforeCompile(shader, null)
  assert.match(
    shader.fragmentShader,
    /^#undef USE_LOGARITHMIC_DEPTH_BUFFER\n\/\/ trim$/,
  )
  mode.restore()
  assert.equal(m.customProgramCacheKey(), old)
  assert.equal(m.onBeforeCompile, original)
})

test('distant GM-407 allocates no seats or screens, reattaches the same rig and releases owned buffers', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const doc = globalThis.document
  try {
    const ctx = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (o, k) => o[k] ?? (() => ctx) },
    )
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    const { ShuttleResidence } = await vite.ssrLoadModule(
      '/src/models/ferry/residence.ts',
    )
    const { skins } = await vite.ssrLoadModule('/src/models/structure.ts')
    const r = new ShuttleResidence(),
      camera = new PerspectiveCamera(34, 1.6, 0.045, 2500)
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const baseCount = skins.size
    const ship = r.open()
    camera.position.set(0, 1, 100)
    r.update(camera, 900, false, 0)
    assert.equal(r.report().fittings.loads, 0)
    assert.equal(ship.getObjectByName('flight deck fittings'), undefined)
    const outline = ship.getObjectByName('flight deck outline')
    assert.equal(outline.visible, true)
    const bytes = r.report().bytes
    r.update(camera, 900, true, 0.8)
    const panel = ship.getObjectByName('flight deck fittings')
    assert.ok(panel)
    assert.ok(r.report().bytes > bytes)
    assert.equal(outline.visible, false)
    const slide = panel.getObjectByName('gm407/throttle-carriage')
    assert.ok(Math.abs(slide.position.z - (-14.427 - 0.448 * 0.8)) < 1e-6)
    r.update(camera, 900, false, 0)
    assert.equal(outline.visible, true)
    assert.equal(panel.parent, null)
    t.mock.timers.tick(5000)
    r.update(camera, 900, true, 0.3)
    assert.equal(ship.getObjectByName('flight deck fittings'), panel)
    assert.ok(Math.abs(slide.position.z - (-14.427 - 0.448 * 0.3)) < 1e-6)
    r.close()
    t.mock.timers.tick(10100)
    assert.equal(r.report().bytes, 0)
    assert.equal(r.report().fittings.releases, 1)
    assert.equal(panel.children.length, 0)
    const kept = skins.size
    assert.ok(kept >= baseCount)
    r.open()
    r.pin(0.2)
    r.close()
    t.mock.timers.tick(10100)
    assert.equal(
      skins.size,
      kept,
      'private canvas materials must not accumulate',
    )
  } finally {
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
    await vite.close()
  }
})

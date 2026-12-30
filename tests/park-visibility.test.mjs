import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Matrix4, Vector3, Frustum, PlaneGeometry, Scene, Vector4 } from 'three'
import { createServer } from 'vite'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { planarCapture } from '../src/rendering/planar.ts'
import { sunlight } from '../src/rama/daylight.ts'
import { flowerPlan } from '../src/rama/flowerPlan.ts'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
})
test.after(() => vite.close())
const { SceneView } = await vite.ssrLoadModule('/src/rendering/visibility.ts')

function cameraAt(x, y, z, tilt = 0) {
  const c = new PerspectiveCamera(62, 16 / 9, 0.039, 2600)
  c.position.set(x, y, z)
  c.rotation.x = tilt
  c.updateMatrixWorld()
  return c
}
const frustum = (c) =>
  new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
  )
const id = (p) => [p.x, p.z].map((x) => Math.fround(x).toFixed(3)).join(',')
function drawSet(group) {
  const roots = new Set(),
    matrix = new Matrix4(),
    p = new Vector3()
  let calls = 0,
    tris = 0
  group.traverseVisible((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.count) return
    calls++
    tris += (mesh.count * mesh.geometry.index.count) / 3
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      roots.add(id(p.setFromMatrixPosition(matrix)))
    }
  })
  return { roots, calls, tris }
}

test('moving the park camera culls grass outside its frustum while preserving the visible roots and wind margin', async () => {
  const { understory } = await vite.ssrLoadModule('/src/rama/understory.ts')
  const group = new Group(),
    update = understory(group, 'high'),
    day = sunlight(16.7)
  const c = cameraAt(7.6, 2.42, -71.5, -0.61)
  update(0, c.position, day)
  const total = drawSet(group)
  assert.ok(total.roots.size > 10000)
  const required = new Set(),
    view = frustum(c),
    p = new Vector3(),
    m = new Matrix4()
  group.traverseVisible((mesh) => {
    if (mesh.name !== 'Grass blade') return
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      p.setFromMatrixPosition(m)
      if (view.containsPoint(p) && c.position.distanceToSquared(p) < 5 ** 2) required.add(id(p))
    }
  })
  assert.ok(required.size > 600)
  update(1, c.position, day, undefined, view)
  const seen = drawSet(group)
  for (const key of required) assert.ok(seen.roots.has(key), 'missing blade ' + key)
  assert.ok(seen.calls <= 6, 'too many grass draws: ' + seen.calls)
  assert.ok(seen.tris < total.tris * 0.49, 'invisible roots submitted')
  c.rotation.x = 1.25
  c.updateMatrixWorld()
  update(2, c.position, day, undefined, frustum(c))
  assert.equal(drawSet(group).tris, 0)
  update(3, c.position, day, undefined, view)
  assert.deepEqual(drawSet(group).roots, seen.roots)
})

test('the winding flower path keeps individual blooms in view without submitting all dense tiles', async () => {
  const { floweringBorders } = await vite.ssrLoadModule('/src/rama/flowers.ts')
  const group = new Group(),
    update = floweringBorders(group, 'high'),
    day = sunlight(16.5)
  const c = cameraAt(23, 1.83, 30, -0.25)
  const view = frustum(c),
    p = new Vector3()
  update(0, new SceneView().update(c, 982), day)
  const seen = drawSet(group)
  assert.ok(seen.roots.size > 600)
  for (const f of flowerPlan()) {
    p.set(f.x, f.y + 0.37 * f.height, f.z)
    if (c.position.distanceToSquared(p) < 50 ** 2 && view.containsPoint(p))
      assert.ok(seen.roots.has(id(p)), 'missing blossom ' + id(p))
  }
  assert.ok(seen.calls <= 6, 'too many flower draws: ' + seen.calls)
  assert.ok(seen.tris < 720000, 'submitted ' + seen.tris + ' flower triangles')
})

test('a walking pan reuses guarded views without sampling beyond the far texture', async (t) => {
  const { horizon } = await vite.ssrLoadModule('/src/rama/horizon.ts')
  const city = Object.assign(new Scene(), { transit() {}, irradiate() {} })
  let passes = 0
  const projection = new Matrix4(),
    view = new Matrix4(),
    corner = new Vector4()
  const renderer = {
    capabilities: { maxTextureSize: 4096 },
    extensions: { has: () => true },
    shadowMap: { needsUpdate: true },
    getRenderTarget: () => null,
    setRenderTarget() {},
    render(_, camera) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      passes++
    },
  }
  const c = cameraAt(0, 1.74, 34),
    frame = new Matrix4()
  const render = horizon(renderer, city, new Group(), null, 'high')
  const sun = sunlight(16.7)
  for (let i = 0; i < 240; i++) {
    c.position.z = 34 - i * 0.06
    c.rotation.set(-0.16, (i * 1.84) / 60, 0, 'YXZ')
    c.updateMatrixWorld()
    render(c, sun, frame, 3424, i / 60)
    view.multiplyMatrices(projection, c.matrixWorld).multiply(c.projectionMatrixInverse)
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        corner.set(x, y, 1, 1).applyMatrix4(view)
        assert.ok(Math.max(Math.abs(corner.x), Math.abs(corner.y)) < corner.w * 0.997)
      }
  }
  t.diagnostic('whole cylinder projections per 240 frames: ' + passes)
  assert.ok(passes <= 80, 'whole cylinder redrawn on ' + passes + ' of 240 walking frames')
  assert.ok(renderer.shadowMap.needsUpdate)
  const count = passes
  c.rotation.y += Math.PI
  render(c, sun, frame, 3424, 4)
  assert.equal(passes, count + 1)
  render(c, sunlight(6), frame, 3424, 4.1)
  assert.equal(passes, count + 2)
})

test('distant rail proxies close all seven loops and leave the inspected guideways intact', async () => {
  const { ringGeometry } = await import('../src/rama/rail/ring.ts')
  const detailed = ringGeometry(),
    proxy = ringGeometry(true)
  assert.ok(
    proxy.index.count < detailed.index.count * 0.25,
    'kilometre view should not render individual track fittings',
  )
  const strip = proxy.attributes.position
  const edges = new Map()
  for (let i = 0; i < proxy.index.count; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = proxy.index.getX(i + j),
        b = proxy.index.getX(i + ((j + 1) % 3))
      assert.ok(a < strip.count && b < strip.count && a !== b)
      const key = Math.min(a, b) * strip.count + Math.max(a, b)
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  for (const n of edges.values()) assert.equal(n, 2)
})

test('visibility tracks both the moving rail frame and the logical screen size', () => {
  const c = cameraAt(2, 4, 8),
    m = new Matrix4(),
    query = new SceneView()
  const view = query.update(c, 982, m)
  assert.equal(view.changed, true)
  assert.ok(view.eye.equals(c.position))
  assert.ok(view.frustum.containsPoint(new Vector3(2, 4, 0)))
  assert.equal(query.update(c, 982, m).changed, false)
  m.makeRotationZ(0.2).setPosition(200, 0, 0)
  assert.ok(query.update(c, 982, m).changed)
  assert.ok(!view.frustum.containsPoint(new Vector3(2, 4, 0)))
  const expected = new Vector3(2, 4, 0).applyMatrix4(m.clone().invert())
  assert.ok(view.frustum.containsPoint(expected))
  assert.ok(view.eye.clone().applyMatrix4(m).distanceTo(c.position) < 1e-6)
  const f = view.focal
  assert.equal(query.update(c, 491, m).changed, true)
  assert.equal(view.focal, f / 2)
})

test('water capture reacts to visibility, turns and camera changes without consuming the sun refresh', () => {
  const c = cameraAt(0, 2, 5, -0.35),
    scene = new Scene()
  const mirror = new Reflector(new PlaneGeometry(8, 5), { multisample: 0 })
  mirror.rotation.x = -Math.PI / 2
  const mask = new Group()
  scene.add(mirror, mask)
  const capture = planarCapture(mirror)
  const out = {}
  let target = out,
    count = 0
  const renderer = {
    shadowMap: { needsUpdate: true, autoUpdate: false },
    xr: { enabled: false },
    state: { buffers: { depth: { setMask() {} } } },
    setRenderTarget(t) {
      target = t
    },
    getRenderTarget: () => target,
    render(world, virtual) {
      count++
      assert.equal(virtual, mirror.camera)
      assert.equal(world, scene)
      assert.ok(!mask.visible && !mirror.visible && !renderer.shadowMap.needsUpdate)
      assert.equal(target, mirror.getRenderTarget())
      assert.ok(virtual.projectionMatrix.elements[0] < c.projectionMatrix.elements[0])
    },
  }
  const frame = (time, near = false) => {
    c.updateMatrixWorld()
    capture(renderer, scene, c, time, near, mask)
    assert.ok(mask.visible && mirror.visible && renderer.shadowMap.needsUpdate)
    assert.equal(target, out)
    return count
  }
  assert.equal(frame(0), 1)
  assert.equal(frame(0.03), 1)
  assert.equal(frame(0.08, true), 2)
  c.rotation.y = Math.PI
  assert.equal(frame(0.7), 2)
  c.rotation.y = 0
  assert.equal(frame(0.71), 3)
  c.rotation.y = 0.21
  assert.equal(frame(0.72), 4)
  c.fov = 50
  c.updateProjectionMatrix()
  assert.equal(frame(0.73), 5)
  mirror.position.x = 0.5
  assert.equal(frame(0.74), 6)
  mirror.forceUpdate = true
  assert.equal(frame(0.75), 7)
  mirror.dispose()
})

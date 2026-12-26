import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { PerspectiveCamera, Vector3 } from 'three'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
})
const { focusField, focusRate } = await vite.ssrLoadModule(
  '/src/models/ferry/focus.ts',
)
const { caseMarkers, caseSightline } = await vite.ssrLoadModule(
  '/src/caseMarkers.ts',
)
const { cargo, deck } = await vite.ssrLoadModule('/src/models/ferry/layout.ts')
const { caseQuery, focusCapacity } = await vite.ssrLoadModule(
  '/src/models/ferry/caseQuery.ts',
)
await vite.close()
const cases = cargo
  .filter((p) => p.kind === 'case')
  .map((pack) => ({
    pack,
    lid: { position: { y: pack.h - 0.166 }, rotation: { x: 0 } },
    highlight() {
      assert.fail('must not draw a second contour shell')
    },
  }))

test('focus scales the simulation clock smoothly, independently of frame rate or interaction', () => {
  for (const hz of [30, 60, 120]) {
    const focus = focusField(cases, true)
    const dt = 1 / hz
    assert.equal(focus.tick(dt), 1)
    focus.toggle()
    let last = 1
    for (let f = 0; f < hz; f++) {
      const time = focus.tick(dt)
      assert.ok(time <= last + 1e-10)
      last = time
    }
    assert.ok(Math.abs(last - 0.3) < 1e-9)
    assert.equal(focus.changing(), false)
    assert.equal(focus.visual.amount, 1)
    assert.equal(focus.visual.bounds.length, 3)
    let elapsed = 0
    for (let f = 0; f < hz; f++) elapsed += dt * focus.tick(dt)
    assert.ok(Math.abs(elapsed - focusRate) < 1e-9)
    focus.toggle()
    focus.tick(0.1)
    const amount = focus.visual.amount
    assert.ok(amount > 0 && amount < 1)
    focus.toggle()
    focus.tick(dt)
    assert.ok(focus.visual.amount > amount)
    focus.reset()
    assert.equal(focus.visual.amount, 0)
    assert.equal(focus.tick(dt), 1)
    assert.ok(!focus.active())
  }
})

test('shader receives a matching lid transform and only the active box changes selection', () => {
  const focus = focusField(cases, true)
  focus.toggle()
  focus.tick(0.5)
  cases[1].lid.rotation.x = -1.1
  focus.update(cases[1])
  assert.deepEqual(
    focus.visual.hinges.map((p) => p.w),
    [0, 1, 0],
  )
  assert.equal(focus.visual.hinges[1].y, Math.cos(1.1))
  assert.equal(focus.visual.hinges[1].z, Math.sin(1.1))
  focus.update()
  assert.ok(focus.visual.hinges.every((p) => p.w === 0))
})

test('the three aisle-facing labels have sightlines, a container and a bulkhead block markers', () => {
  const visible = caseSightline()
  const front = (item) =>
    new Vector3(
      item.pack.x - Math.sign(item.pack.x) * (item.pack.w / 2 - 0.044),
      deck.main + item.pack.h - 0.025,
      item.pack.z,
    )
  const eye = new Vector3(0, 0.03, -9.2)
  for (const item of cases)
    assert.equal(visible(eye, front(item), item), true, item.pack.id)
  const b3 = cases[2]
  assert.equal(visible(new Vector3(2.3, 0.1, -2.6), front(b3), b3), false)
  assert.equal(visible(new Vector3(5, 0.1, -8.88), front(b3), b3), false)
})

test('the preview marks visible cases before E is in range, at desktop and side panel sizes', (t) => {
  const pins = []
  const root = {
    style: {},
    append: (el) => pins.push(el),
    replaceChildren: () => (pins.length = 0),
  }
  const legend = {}
  const mockDocument = {
    getElementById: (id) => (id === 'objectMarks' ? root : legend),
    createElement: () => ({
      style: { setProperty() {} },
      classList: { toggle() {} },
    }),
  }
  const before = { document: globalThis.document, window: globalThis.window }
  t.after(() => {
    for (const [key, value] of Object.entries(before))
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
  })
  globalThis.document = mockDocument
  const items = cases.map((item) => ({ ...item, cycle: { pose: { lift: 0 } } }))
  for (const [width, height] of [
    [1280, 720],
    [895, 702],
    [576, 784],
  ]) {
    globalThis.window = { innerWidth: width, innerHeight: height }
    const camera = new PerspectiveCamera(57, width / height, 0.052, 185)
    camera.position.set(0.02, 0.03, -9.31)
    camera.lookAt(0.02, -0.1, -8.31)
    camera.updateMatrixWorld()
    const marks = caseMarkers(camera, items)
    const walker = { x: 0.5, z: -6.52 }
    marks.frame(walker, undefined, true, true)
    assert.equal(legend.hidden, false)
    assert.equal(pins.length, 3)
    assert.ok(
      pins.every((o) => !o.hidden && o.style.transform.includes('translate3d')),
    )
    assert.ok(pins.every((o, i) => o.innerHTML.includes(items[i].pack.id)))
    marks.frame(walker, undefined, false, true)
    assert.ok(legend.hidden)
    assert.deepEqual(
      pins.map((o) => o.hidden),
      [false, false, true],
    )
    marks.frame({ x: 0, z: deck.z }, undefined, true, true)
    assert.ok(root.hidden && legend.hidden)
    marks.dispose()
    assert.equal(pins.length, 0)
  }
})

test('crowded rooms reserve a slot for the selected E target and retire displaced outlines', () => {
  const visible = new Set()
  const scene = Array.from({ length: 21 }, (_, i) => ({
    ...cases[0],
    pack: {
      ...cases[0].pack,
      id: 'test-' + i,
      x: i === 20 ? 2.2 : 1.2,
      z: i * 0.09,
    },
    highlight(n) {
      if (n > 0) visible.add(i)
      else visible.delete(i)
    },
  }))
  const q = caseQuery(scene),
    p = { x: 0, z: 0 }
  const field = focusField(scene, true)
  field.toggle()
  field.tick(0.5)
  q.discover(p, true, scene[20])
  assert.equal(q.slots.length, focusCapacity)
  assert.equal(q.slots[0], scene[20])
  assert.equal(q.extra.length, scene.length - focusCapacity)
  field.update(scene[20], undefined, q.slots, q.extra)
  assert.equal(field.visual.count, focusCapacity)
  assert.equal(field.visual.hinges[0].w, 1)
  assert.equal(visible.size, scene.length - focusCapacity)
  assert.ok(!visible.has(20))
  q.discover(p, true, scene[20], { intersectsSphere: () => false })
  field.update(scene[20], undefined, q.slots, q.extra)
  assert.deepEqual(q.slots, [scene[20]])
  assert.equal(visible.size, 0)
  q.discover(p, true, undefined, undefined, false)
  assert.equal(q.slots.length, 0)
  assert.equal(q.extra.length, 0)
  field.reset()
  assert.equal(field.visual.count, 0)
})

test('tie-breaking is invariant under insertion order and remote objects never reach the narrow phase', () => {
  const first = {
    ...cases[0],
    pack: { ...cases[0].pack, id: 'left', x: -1.5, z: 0 },
  }
  const second = {
    ...cases[0],
    pack: { ...cases[0].pack, id: 'right', x: 1.5, z: 0 },
  }
  const far = Array.from({ length: 10000 }, (_, i) => ({
    pack: { ...cases[0].pack, id: 'd' + i, z: 100 + 2 * i },
  }))
  for (const sequence of [
    [first, second],
    [second, first],
  ]) {
    const q = caseQuery([...far, ...sequence])
    const p = { x: 0, z: 0 }
    assert.equal(q.choose(p, 0), first)
    assert.equal(q.stats().peakNear, 2)
    q.discover(p, true)
    assert.deepEqual(q.slots, [first, second])
    assert.equal(q.stats().peakLocal, 2)
    assert.equal(q.choose(p, 0, true), undefined)
  }
  assert.throws(() => caseQuery([first, first]), /Duplicate case/)
})

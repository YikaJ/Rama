import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import * as T from 'three'
import { cinematic } from '../src/scene/cinematic.ts'

test('cinematic choices and timed cues resolve once, independently of gameplay', () => {
  const results = []
  const resolve = (result) => results.push(result)
  const choose = cinematic(
    { kind: 'choice', options: ['back', 'view'] },
    resolve,
  )
  choose.input.handle('ArrowLeft')
  assert.equal(choose.selected, 1)
  choose.input.handle('KeyE')
  choose.input.handle('Escape')
  choose.choose(0)
  const hit = cinematic({ kind: 'qte', code: 'KeyE', seconds: 0.7 }, resolve)
  hit.input.tick(0.65)
  hit.input.handle('KeyE')
  hit.input.tick(1)
  const miss = cinematic({ kind: 'qte', code: 'Space', seconds: 0.8 }, resolve)
  miss.input.handle('KeyE')
  miss.input.tick(0.81)
  miss.input.handle('Space')
  assert.deepEqual(results, [
    { kind: 'choice', index: 1 },
    { kind: 'qte', hit: true },
    { kind: 'qte', hit: false },
  ])
})

test('gallery uses the common camera, focus, doorway and exclusive cinematic controls', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const original = { document: globalThis.document, window: globalThis.window }
  const ctx = new Proxy({}, { get: () => () => ctx })
  const nodes = new Map()
  function node(id) {
    if (!nodes.has(id)) {
      const attributes = new Map()
      nodes.set(id, {
        hidden: true,
        style: { setProperty() {} },
        dataset: {},
        classList: { toggle() {}, add() {}, remove() {} },
        textContent: id,
        setAttribute: (k, v) => attributes.set(k, v),
        getAttribute: (k) => attributes.get(k),
        blur() {},
        querySelectorAll: () => [node('back'), node('tour')],
      })
    }
    return nodes.get(id)
  }
  globalThis.document = Object.assign(new EventTarget(), {
    body: node('body'),
    getElementById: node,
    createElement: () => ({ getContext: () => ctx }),
  })
  globalThis.window = Object.assign(new EventTarget(), {
    innerWidth: 1280,
    innerHeight: 720,
  })
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {} })
  function key(code, kind = 'keydown', repeat = false) {
    window.dispatchEvent(
      Object.assign(new Event(kind, { cancelable: true }), { code, repeat }),
    )
  }
  const hit = (code) => {
    key(code)
    key(code, 'keyup')
  }
  const actor = {
    root: new T.Group(),
    shadow: new T.Group(),
    opacity: 1,
    ready: () => true,
    fade(value) {
      this.opacity = value
    },
    update() {},
  }
  try {
    const { gallery } = await vite.ssrLoadModule('/src/models/gallery.ts')
    const { bridge } = await vite.ssrLoadModule('/src/walk.ts')
    const city = gallery(),
      cam = new T.PerspectiveCamera(62, 16 / 9, 0.052, 32000)
    let touring = false
    const route = bridge(new T.Scene(), cam, canvas, actor, () => {
      touring = !touring
      route.suspend(touring)
    })
    const p = actor.root.position
    const frames = (n) => {
      for (let i = 0; i < n; i++) route.step(1 / 60)
    }
    const hold = (code, n) => {
      key(code)
      frames(n)
      key(code, 'keyup')
    }
    const initial = () => {
      route.set(true, city, true)
      frames(120)
    }
    initial()
    assert.equal(route.mode, 'thirdPerson')
    const dist = () =>
      cam.position.distanceTo(route.frame.localToWorld(p.clone()))
    const far = dist()
    hit('KeyV')
    frames(130)
    assert.ok(dist() < far - 0.65 && actor.opacity === 1)
    assert.equal(touring, false)
    hit('KeyQ')
    frames(30)
    assert.ok(Math.abs(route.scale - 0.3) < 1e-6)
    assert.equal(cam.fov, 57)
    assert.equal(route.visual.count, 2, 'no terminal through a closed door')
    const start = p.z
    hold('KeyW', 60)
    assert.ok(start - p.z > 0.32 && start - p.z < 0.45)
    hit('Escape')
    frames(25)
    assert.equal(route.scale, 1)
    hold('KeyW', 270)
    assert.ok(p.z >= 0.8 && p.z < 0.9)
    assert.equal(node('caseLabel').textContent, '开启廊桥舱门')
    hit('KeyQ')
    hit('KeyE')
    key('KeyE', 'keydown', true)
    frames(35)
    assert.equal(route.open, false)
    assert.equal(node('caseKey').hidden, true)
    frames(31)
    assert.ok(route.open, 'door mechanics do not wait for bullet time')
    hit('KeyQ')
    frames(30)
    hold('KeyW', 39)
    assert.ok(Math.abs(p.z) < 0.5)
    hit('KeyE')
    frames(90)
    assert.ok(route.open, 'the door cannot close on the player')
    hold('KeyW', 358)
    assert.equal(node('caseLabel').textContent, '查看航班记录')
    hit('KeyQ')
    frames(30)
    assert.equal(route.visual.count, 3)
    hit('KeyE')
    const foot = p.clone()
    assert.equal(route.mode, 'cinematic')
    assert.equal(node('record').hidden, false)
    frames(36)
    const cg = cam.position.clone()
    hold('KeyW', 48)
    hit('KeyV')
    hit('KeyQ')
    frames(6)
    assert.ok(cam.position.distanceTo(cg) < 1e-6)
    assert.ok(p.equals(foot))
    assert.equal(route.visual.amount, 0)
    assert.equal(node('eyeName').textContent, '远过肩')
    hit('Escape')
    frames(2)
    assert.equal(route.mode, 'thirdPerson')
    assert.equal(actor.opacity, 1)
    assert.ok(p.equals(foot))
    hit('KeyE')
    hit('ArrowRight')
    hit('KeyE')
    assert.ok(touring)
    hit('KeyG')
    assert.ok(!touring)
    assert.equal(route.mode, 'thirdPerson')
    const heading = cam.quaternion.clone()
    hold('ArrowRight', 40)
    assert.ok(heading.angleTo(cam.quaternion) > 0.3)
    const turn = cam.quaternion.clone()
    canvas.dispatchEvent(
      Object.assign(new Event('pointerdown'), { button: 0, pointerId: 1 }),
    )
    canvas.dispatchEvent(
      Object.assign(new Event('pointermove'), {
        movementX: -220,
        movementY: 18,
      }),
    )
    canvas.dispatchEvent(new Event('lostpointercapture'))
    frames(65)
    assert.ok(turn.angleTo(cam.quaternion) > 0.28)
    for (let i = 0; i < 3; i++) {
      route.set(false, city, true)
      initial()
    }
    hit('KeyQ')
    frames(30)
    assert.equal(route.visual.amount, 1)
    route.set(false, city, true)
    hit('KeyQ')
    assert.equal(route.visual.amount, 0)
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await vite.close()
  }
})

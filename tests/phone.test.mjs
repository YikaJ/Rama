import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Group, PerspectiveCamera } from 'three'
import { handheld, stickDirection } from '../src/scene/phone.ts'

test('detects a phone in either orientation without trapping a small mouse window', () => {
  assert.equal(handheld(393, 852, true, 5, ''), true)
  assert.equal(handheld(915, 412, true, 5, ''), true)
  assert.equal(handheld(412, 915, false, 0, 'iPhone'), true)
  assert.equal(handheld(390, 844, false, 0, 'desktop'), false)
  assert.equal(handheld(1440, 900, false, 10, 'desktop'), false)
  assert.deepEqual(stickDirection(2, 1, 50), { x: 0, z: 0, fast: false })
  assert.deepEqual(stickDirection(0, -18, 50), { x: 0, z: 1, fast: false })
  const d = stickDirection(-75, 100, 50)
  assert.equal(d.fast, true)
  assert.ok(Math.abs(Math.hypot(d.x, d.z) - 1) < 1e-6)
  assert.ok(d.x < 0 && d.z < 0)
})

test('portrait blocks boot and suspends movement, landscape keeps two independent thumbs and camera takeover', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const install = (k, v) => {
    const before = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, {
      value: v,
      writable: true,
      configurable: true,
    })
    t.after(() =>
      before ? Object.defineProperty(globalThis, k, before) : delete globalThis[k],
    )
  }
  // The hosted game's route changes after #. The outer query stays put.
  install('location', new URL('https://example.invalid/?touch=1#/rama?view=walk'))
  install('innerWidth', 390)
  install('innerHeight', 844)
  install('matchMedia', () => ({ matches: false }))
  const tags = new Map()
  function node(key) {
    if (tags.has(key)) return tags.get(key)
    const n = Object.assign(new EventTarget(), {
      style: {},
      classList: { toggle() {}, add() {}, remove() {} },
      querySelector: node,
      setPointerCapture() {},
      setAttribute() {},
      blur() {},
      append() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      showModal() {
        this.open = true
      },
      close() {
        this.open = false
      },
    })
    tags.set(key, n)
    return n
  }
  const landscape = node('orientation')
  const events = node('window')
  events.screen = { orientation: landscape }
  install('window', events)
  const doc = node('document')
  Object.assign(doc, {
    body: node('body'),
    documentElement: node('html'),
    getElementById: node,
    createElement: node,
  })
  doc.documentElement.dataset = { cradle: 'site' }
  install('document', doc)
  const phone = await vite.ssrLoadModule('/src/scene/phone.ts')
  const { thirdPerson } = await vite.ssrLoadModule('/src/scene/thirdPerson.ts')
  const { readQuality } = await vite.ssrLoadModule('/src/quality.ts')
  let starts = 0
  const boot = phone.waitForLandscape().then(() => starts++)
  await Promise.resolve()
  assert.equal(starts, 0)
  assert.equal(phone.needsTurn(), true)
  assert.equal(node('dialog').open, true)
  // Refused full-screen and screen orientation permission must leave manual rotation working.
  doc.fullscreenEnabled = true
  let tried = 0
  doc.documentElement.requestFullscreen = async () => {
    tried++
    throw Error('denied')
  }
  landscape.lock = async () => {
    tried++
    throw Error('denied')
  }
  await phone.enterLandscape()
  assert.equal(tried, 2)
  assert.equal(phone.needsTurn(), true)
  function rotate() {
    ;[globalThis.innerWidth, globalThis.innerHeight] = [innerHeight, innerWidth]
    events.dispatchEvent(new Event('resize'))
    landscape.dispatchEvent(new Event('change'))
  }
  rotate()
  await boot
  assert.equal(phone.needsTurn(), false)
  assert.equal(node('dialog').open, false)
  assert.equal(readQuality(), 'medium')
  location.href += '&quality=high'
  assert.equal(readQuality(), 'high')
  const root = new Group()
  const canvas = Object.assign(node('canvas'), { closest: () => doc.body })
  const actions = []
  const player = thirdPerson(
    new PerspectiveCamera(),
    { root, ready: () => true, fade() {} },
    canvas,
    {
      gates: () => ({ outer: true, inner: true, cockpit: true }),
      pace: (fast) => (fast ? 3.65 : 1.4),
      floor: () => 0,
      advance(x, z, d) {
        root.position.x += x * d
        root.position.z += z * d
      },
      action: (k) => actions.push(k),
      escape: () => false,
    },
  )
  player.enable(true)
  player.reset(0)
  const motion = node('div'),
    stick = node('.stick')
  const pointer = (id, x, y) => ({
    pointerId: id,
    clientX: x,
    clientY: y,
    button: 0,
    pointerType: 'touch',
    preventDefault() {},
  })
  function swipe(type, id, x, y) {
    canvas.dispatchEvent(
      Object.assign(new Event('pointer' + type), pointer(id, x, y)),
    )
  }
  function frame() {
    player.input(1 / 60)
    player.move(1 / 60)
    player.cameraStep(1 / 60, 0)
  }
  stick.onpointerdown(pointer(1, 50, 5))
  for (let i = 0; i < 45; i++) frame()
  assert.ok(root.position.z < -2)
  swipe('down', 2, 580, 180)
  for (let n = 0; n < 35; n++) {
    const p = root.position.clone()
    swipe('move', 2, 580 - n * 6, 180)
    if (n === 12) stick.onpointerup(pointer(2, 0, 0))
    frame()
    assert.ok(root.position.distanceTo(p) * 60 > 3.62)
  }
  assert.ok(Math.abs(player.heading()) > 0.75)
  swipe('up', 2, 370, 180)
  node('button').onclick()
  assert.deepEqual(actions, ['KeyE'])
  rotate()
  const before = root.position.clone()
  assert.ok(phone.needsTurn())
  node('button').onclick()
  rotate()
  for (let n = 0; n < 30; n++) frame()
  assert.equal(starts, 1)
  assert.deepEqual(actions, ['KeyE'])
  assert.deepEqual(root.position, before)
  stick.onpointerdown(pointer(3, 50, 5))
  player.take({ handle() {} })
  assert.ok(motion.hidden)
  node('button').onclick()
  player.take()
  frame()
  assert.ok(!motion.hidden)
  assert.deepEqual(root.position, before)
  assert.deepEqual(actions, ['KeyE'])
  stick.onpointerdown(pointer(4, 50, 22))
  for (let i = 0; i < 40; i++) frame()
  const start = root.position.clone()
  frame()
  assert.ok(Math.abs(start.distanceTo(root.position) * 60 - 1.4) < 0.01)
  stick.onpointercancel(pointer(4, 0, 0))
  const stop = root.position.clone()
  frame()
  assert.deepEqual(root.position, stop)
  player.enable(false)
  assert.ok(motion.hidden)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Group, PerspectiveCamera } from 'three'
import { handheld, desktopLink, stickDirection } from '../src/scene/phone.ts'

test('phones and mobile tablets require a desktop regardless of orientation or pointer', () => {
  for (const ua of [
    'iPhone OS 17_4',
    'iPad',
    'iPod',
    'Linux; Android 14; Pixel 8 Mobile',
    'Linux; Android 12; Tablet',
    'HarmonyOS',
    'Windows Phone',
    'Mobile/15E148',
  ])
    assert.ok(handheld(ua, 0), ua)
  assert.ok(handheld('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 5))
  assert.ok(handheld('reduced UA', 0, true))
  assert.ok(!handheld('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 0))
  assert.ok(!handheld('Mozilla/5.0 (Windows NT 10.0; Win64; x64; Touch)', 10))
  assert.ok(!handheld('X11; Linux x86_64', 10))
})

test('handoff copies the destination including hash, without re-enabling simulation', () => {
  const url = 'https://example.invalid/?v=11#/rama?view=rail&line=R04&dir=-1'
  assert.equal(desktopLink(url), url)
  assert.equal(desktopLink(url.replace('#', '&touch=1#') + '&touch=1'), url)
  assert.equal(
    desktopLink('https://example.invalid/story?touch=1&chapter=3'),
    'https://example.invalid/story?chapter=3',
  )
})

test('touch-only desktop stick retains analog input', () => {
  assert.deepEqual(stickDirection(2, 1, 50), { x: 0, z: 0, fast: false })
  assert.deepEqual(stickDirection(0, -18, 50), { x: 0, z: 1, fast: false })
  const d = stickDirection(-75, 100, 50)
  assert.equal(d.fast, true)
  assert.ok(Math.abs(Math.hypot(d.x, d.z) - 1) < 1e-6)
  assert.ok(d.x < 0 && d.z < 0)
})

test('all entrances block mobile, touch-only desktop can still move and turn', async (t) => {
  const loadedScenes = []
  const vite = await createServer({
    configFile: false,
    plugins: [
      {
        name: 'check-scene-imports',
        load(id) {
          if (/\/src\/(?:main|(?:rama|opening|story)\/index)\.ts$/.test(id)) loadedScenes.push(id)
        },
      },
    ],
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
    t.after(() => (before ? Object.defineProperty(globalThis, k, before) : delete globalThis[k]))
  }
  // The hosted game's route changes after #. The outer query stays put.
  install('location', new URL('https://example.invalid/?touch=1#/rama?view=walk'))
  install('innerWidth', 390)
  install('innerHeight', 844)
  install('matchMedia', (query) => ({ matches: query.includes('coarse') }))
  install('navigator', { userAgent: 'Linux; Android 12; Mobile', maxTouchPoints: 5 })
  const tags = new Map()
  function node(key) {
    if (tags.has(key)) return tags.get(key)
    const n = Object.assign(new EventTarget(), {
      style: {},
      classList: { toggle() {}, add() {}, remove() {} },
      querySelector: node,
      remove() {
        this.removed = true
      },
      select() {
        this.selected = true
      },
      setPointerCapture() {},
      setAttribute() {},
      blur() {},
      append() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    })
    tags.set(key, n)
    return n
  }
  const events = node('window')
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
  // Exercise the real entry, including the clipboard fallback, before
  // loading any of the desktop input code below.
  location.href = 'https://example.invalid/?v=11#/rama?view=rail&stop=D20'
  await vite.ssrLoadModule('/src/entry.ts')
  assert.ok(node('main').removed)
  assert.equal(node('launchStatus').textContent, '请在电脑上体验')
  assert.ok(node('launchBar').hidden && node('launchRetry').hidden)
  assert.ok(!node('launchCopy').hidden)
  assert.deepEqual(loadedScenes, [])
  const copy = node('launchCopy')
  await copy.onclick()
  assert.equal(node('#manualLink').value, location.href)
  assert.ok(node('#manualLink').selected)
  let copied
  navigator.clipboard = {
    writeText: async (href) => {
      copied = href
    },
  }
  await copy.onclick()
  assert.equal(copied, location.href)
  assert.equal(copy.textContent, '链接已复制')
  location.hash = '#/opening'
  events.dispatchEvent(new Event('hashchange'))
  assert.equal(copy.textContent, '复制游戏链接')
  await copy.onclick()
  assert.equal(copied, location.href)
  const phone = await vite.ssrLoadModule('/src/scene/phone.ts')
  const { thirdPerson } = await vite.ssrLoadModule('/src/scene/thirdPerson.ts')
  const { readQuality } = await vite.ssrLoadModule('/src/quality.ts')
  for (const route of ['/', '/rama?view=rail', '/story', '/opening', '/preview']) {
    location.href = 'https://example.invalid/?touch=0#' + route
    assert.ok(phone.desktopOnly())
    ;[globalThis.innerWidth, globalThis.innerHeight] = [innerHeight, innerWidth]
    assert.ok(phone.desktopOnly())
    assert.ok(!phone.touchGame())
  }
  navigator.userAgent = 'Windows NT 10.0; Touch'
  location.href = 'https://example.invalid/?touch=1#/rama?view=walk'
  assert.ok(phone.desktopOnly())
  location.href = 'https://example.invalid/#/rama?view=walk&touch=1'
  assert.ok(phone.desktopOnly())
  location.href = 'https://example.invalid/#/rama?view=walk'
  assert.ok(!phone.desktopOnly())
  assert.ok(phone.touchGame())
  assert.equal(readQuality(), 'medium')
  location.href += '&quality=high'
  assert.equal(readQuality(), 'high')
  const root = new Group()
  const canvas = Object.assign(node('canvas'), { closest: () => doc.body })
  const actions = []
  const player = thirdPerson(new PerspectiveCamera(), { root, ready: () => true, fade() {} }, canvas, {
    gates: () => ({ outer: true, inner: true, cockpit: true }),
    pace: (fast) => (fast ? 3.65 : 1.4),
    floor: () => 0,
    advance(x, z, d) {
      root.position.x += x * d
      root.position.z += z * d
    },
    action: (k) => actions.push(k),
    escape: () => false,
  })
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
    canvas.dispatchEvent(Object.assign(new Event('pointer' + type), pointer(id, x, y)))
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
  const before = root.position.clone()
  events.dispatchEvent(new Event('blur'))
  for (let n = 0; n < 30; n++) frame()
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

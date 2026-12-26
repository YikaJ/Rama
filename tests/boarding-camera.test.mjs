import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import * as T from 'three'

// Drive the real input handler in a deterministic clock. High renderer FPS can
// conceal a one-frame view discontinuity, especially at the four-way landing.
test('the boarding camera remains continuous through turns, both stairs and the return journey', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const previousDocument = globalThis.document,
    previousWindow = globalThis.window
  const ctx = new Proxy(
    { measureText: () => ({ width: 1 }) },
    { get: (o, k) => o[k] ?? (() => ctx) },
  )
  const handlers = {}
  const events = []
  const uiNodes = new Map()
  const ui = { textContent: '', setAttribute() {}, blur() {} }
  globalThis.document = {
    dispatchEvent: (e) => events.push(e.type),
    querySelector: () => ui,
    getElementById: (id) => {
      if (!uiNodes.has(id)) uiNodes.set(id, { ...ui })
      return uiNodes.get(id)
    },
    addEventListener() {},
    createElement: () => ({ getContext: () => ctx }),
  }
  globalThis.window = { addEventListener: (e, fn) => (handlers[e] = fn) }
  try {
    const { boarding } = await vite.ssrLoadModule('/src/boarding.ts')
    const { shuttle } = await vite.ssrLoadModule('/src/models/shuttle.ts')
    const { rig } = await vite.ssrLoadModule('/src/models/ferry/motion.ts')
    const ship = shuttle(),
      scene = new T.Scene()
    scene.add(ship)
    const camera = new T.PerspectiveCamera(62, 646 / 784, 0.032, 185)
    const player = {
      root: new T.Group(),
      shadow: new T.Object3D(),
      update() {},
      fade(v) {
        this.opacity = v
      },
      ready: () => true,
    }
    const apply = rig(ship)
    let latest
    const trip = boarding(
      scene,
      camera,
      { addEventListener() {} },
      player,
      (state, time) => {
        latest = { state, time }
        apply(state)
      },
    )
    trip.frame.add(player.root)
    const hold = trip.frame.getObjectByName('GM-407 cargo hold')
    const upper = ship.getObjectByName('transfer upper')
    trip.startTest(ship)
    const areas = new Set()
    let exposed = false
    for (let i = 0; i < 60 * 64 && !events.includes('ferryend'); i++) {
      trip.step(1 / 60)
      areas.add(trip.region())
      if (upper.position.y > 0.001 && camera.position.x > 3.78) {
        exposed = true
        assert.ok(
          hold.visible,
          'a visible portal must not cull the cargo walls',
        )
      }
    }
    assert.ok(exposed)
    assert.deepEqual(events, ['ferryend'])
    assert.equal(areas.size, 6)
    assert.equal(trip.region(), '07 号泊位')
    const press = (code) => handlers.keydown({ code, preventDefault() {} })
    const lift = (code) => handlers.keyup({ code })
    const trigger = (code) => {
      press(code)
      lift(code)
    }
    const advance = (n) => {
      for (let i = 0; i < n; i++) trip.step(1 / 60)
    }
    const cue = () =>
      uiNodes.get('casePrompt').hidden
        ? ''
        : uiNodes.get('caseLabel').textContent
    const leaf = ship.getObjectByName('starboard door'),
      slide = ship.getObjectByName('starboard carriage')
    const cockpitLeft = ship.getObjectByName('cockpit left')
    trip.set(ship, true)
    press('ShiftLeft')
    press('KeyW')
    advance(60 * 16)
    const feet = player.root.position
    assert.ok(feet.x >= 3.994 && feet.x < 4.05)
    assert.ok(Math.abs(leaf.position.x) < 1e-8)
    assert.ok(Math.abs(upper.position.y) < 1e-8)
    assert.equal(cue(), '开启登艇舱门')
    trigger('KeyE')
    advance(28)
    assert.ok(leaf.position.x < 0 && Math.abs(slide.position.z) < 1e-8)
    assert.ok(uiNodes.get('caseKey').hidden)
    assert.equal(uiNodes.get('meterName').textContent, '行程')
    trigger('KeyE')
    advance(145)
    assert.ok(slide.position.z < -1)
    assert.ok(feet.x >= 3.994)
    advance(31)
    assert.ok(slide.position.z < -2)
    advance(13)
    assert.ok(feet.x < 3.9 && feet.x > 2.7)
    trigger('KeyE')
    advance(130)
    assert.equal(
      slide.position.z,
      -2.01,
      'cannot retract the sill under the player',
    )
    assert.ok(feet.x >= 0.647 && feet.x < 0.7)
    assert.ok(Math.abs(upper.position.y) < 1e-8)
    assert.equal(cue(), '开启气闸内门')
    trigger('KeyE')
    advance(30)
    assert.ok(upper.position.y > 0 && upper.position.y < 1.297)
    assert.ok(feet.x >= 0.647)
    advance(55)
    lift('KeyW')
    assert.ok(feet.x < 0)
    press('KeyD')
    advance(5 * 60)
    assert.equal(cue(), '开启驾驶舱门')
    assert.ok(feet.z >= -11.978)
    assert.ok(Math.abs(cockpitLeft.position.x) < 1e-8)
    trigger('KeyE')
    advance(42)
    assert.ok(cockpitLeft.position.x < 0 && feet.z >= -11.978)
    advance(99)
    lift('KeyD')
    lift('ShiftLeft')
    assert.equal(trip.region(), '驾驶舱')
    assert.equal(cockpitLeft.position.x, -0.608)
    assert.equal(player.opacity, 1)
    // The lens must be able to back over the pedestal while turning
    // towards the door, without phasing the avatar out of the shot.
    press('ArrowRight')
    advance(102)
    lift('ArrowRight')
    advance(165)
    assert.equal(cue(), '关闭驾驶舱门')
    assert.equal(player.opacity, 1)
    assert.ok(camera.position.z < -13.8)
    trigger('KeyE')
    advance(65)
    assert.equal(cue(), '开启驾驶舱门')
    assert.ok(ship.getObjectByName('flight deck fittings').visible)
    assert.equal(player.opacity, 1)
    trigger('KeyE')
    advance(60)
    assert.equal(cue(), '关闭驾驶舱门')
    // All direct previews use the same E handler. Each door can close
    // again without moving the player or requiring the camera to cut.
    for (const [id, doorName, moving, axis] of [
      ['outer', '登艇舱门', slide, 'z'],
      ['inner', '气闸内门', upper, 'y'],
      ['cockpit', '驾驶舱门', cockpitLeft, 'x'],
    ]) {
      trip.set(ship, true, null, false, id)
      advance(200)
      assert.equal(cue(), '开启' + doorName)
      trigger('KeyQ')
      advance(40)
      assert.equal(trip.focus.amount, 1)
      const still = feet.clone(),
        origin = camera.position.clone(),
        direction = camera.quaternion.clone()
      trigger('KeyE')
      // Interaction runs on unscaled time even at full 0.3x focus.
      const frames = Math.ceil(
        60 * { outer: 3.4, inner: 0.84, cockpit: 0.86 }[id],
      )
      advance(frames - 1)
      assert.ok(uiNodes.get('caseKey').hidden)
      assert.equal(uiNodes.get('meterName').textContent, '行程')
      advance(1)
      assert.ok(camera.position.distanceTo(origin) < 0.00001)
      assert.ok(camera.quaternion.angleTo(direction) < 0.00001)
      assert.equal(player.opacity, 1)
      assert.equal(cue(), '关闭' + doorName)
      assert.ok(Math.abs(moving.position[axis]) > 0.5)
      handlers.keydown({ code: 'KeyE', repeat: true, preventDefault() {} })
      advance(12)
      assert.equal(cue(), '关闭' + doorName)
      trigger('KeyE')
      trip.step(0)
      assert.equal(trip.motionStats().clear[id], false)
      if (id === 'outer') {
        assert.equal(latest.state.action, 'closing')
        assert.equal(latest.time, 0)
        advance(30)
        trip.step(0)
        assert.equal(latest.state.action, 'closing')
        assert.ok(Math.abs(latest.time - 0.5) < 1e-8)
      }
      advance(360)
      assert.equal(cue(), '开启' + doorName)
      assert.ok(Math.abs(moving.position[axis]) < 1e-8)
      assert.ok(still.equals(feet))
      assert.equal(player.opacity, 1)
      assert.equal(trip.needsFrame(), false)
    }
    for (const item of hold.cases) {
      trip.set(ship, true, item.pack.id)
      advance(200)
      const still = camera.position.clone(),
        rotation = camera.quaternion.clone()
      assert.equal(player.opacity, 1)
      assert.equal(camera.fov, 62)
      assert.ok(uiNodes.get('caseLabel').textContent.includes(item.pack.id))
      trigger('KeyE')
      for (let frame = 0; frame < 230; frame++) {
        trip.step(1 / 60)
        assert.equal(player.opacity, 1)
        assert.ok(still.distanceTo(camera.position) < 1e-5)
        assert.ok(rotation.angleTo(camera.quaternion) < 1e-5)
        assert.equal(camera.fov, 62)
      }
      assert.ok(item.cycle.opened)
      trigger('KeyV')
      advance(90)
      assert.equal(player.opacity, 1)
      const eye = camera.position.clone()
      const shoulder = player.root.position
      const horizontal = (v) => Math.hypot(v.x - shoulder.x, v.z - shoulder.z)
      assert.ok(horizontal(eye) > 0.7 && horizontal(eye) < horizontal(still))
      assert.equal(uiNodes.get('eyeName').textContent, '远过肩')
      trigger('KeyE')
      advance(190)
      assert.equal(player.opacity, 1)
      assert.ok(eye.distanceTo(camera.position) < 1e-5)
      assert.equal(item.cycle.pose.phase, 'sealed')
    }
    const box = hold.cases.find((b) => b.pack.id === 'A2')
    trip.set(ship, true, 'A2')
    assert.equal(trip.region(), '货舱')
    assert.ok(uiNodes.get('caseLabel').textContent.includes('开启 A2'))
    trigger('KeyQ')
    advance(28)
    assert.ok(!uiNodes.get('focusMode').hidden)
    assert.equal(trip.focus.amount, 1)
    assert.equal(camera.fov, 57)
    for (const item of hold.cases)
      assert.ok(item.root.getObjectByName('case contour').visible)
    advance(180)
    const originalEye = camera.position.clone(),
      originalDirection = camera.quaternion.clone()
    const unchanged = () => {
      assert.ok(camera.position.distanceTo(originalEye) < 0.00001)
      assert.ok(camera.quaternion.angleTo(originalDirection) < 0.00001)
      assert.equal(camera.fov, 57)
      assert.equal(player.opacity, 1)
    }
    trigger('KeyE')
    advance(57)
    unchanged()
    assert.ok(box.mist.visible)
    assert.equal(trip.focus.amount, 1)
    assert.ok(!uiNodes.get('pressureLine').hidden)
    assert.ok(Math.abs(box.lid.rotation.x) < 1e-8)
    assert.ok(camera.layers.isEnabled(1))
    assert.equal(uiNodes.get('caseLabel').textContent, 'A2　泄压中')
    trigger('KeyE')
    advance(170)
    unchanged()
    assert.ok(box.cycle.opened)
    assert.ok(uiNodes.get('pressureLine').hidden)
    assert.ok(box.tray.visible)
    assert.ok(uiNodes.get('caseLabel').textContent.includes('合上 A2'))
    assert.equal(hold.cases.filter((item) => item.cycle.opened).length, 1)
    advance(200)
    assert.ok(!trip.needsFrame(), 'open case and focus must sleep')
    trigger('KeyE')
    assert.ok(trip.needsFrame())
    advance(222)
    assert.equal(box.cycle.pose.phase, 'sealed')
    unchanged()
    trigger('KeyQ')
    advance(20)
    assert.ok(uiNodes.get('focusMode').hidden)
    assert.equal(camera.fov, 62)
    for (const item of hold.cases)
      assert.ok(!item.root.getObjectByName('case contour').visible)
    // Pressing E must not stop held input, and walking away must not
    // abort pressure equalisation or close a case behind the player.
    press('KeyW')
    advance(4)
    const prev = player.root.position.clone()
    const beforeOpening = trip.motionStats().cases.visits
    trigger('KeyE')
    advance(26)
    assert.ok(player.root.position.distanceTo(prev) > 0.45)
    assert.equal(player.opacity, 1)
    lift('KeyW')
    advance(230)
    assert.ok(box.cycle.opened)
    assert.equal(camera.fov, 62)
    assert.equal(trip.motionStats().cases.visits - beforeOpening, 219)
    assert.equal(trip.motionStats().active, 0)
    assert.equal(
      trip.motionStats().order.find((s) => s.id === 'passage').runs,
      1,
    )
    // An offscreen case keeps its own clock through a stair trial. A new
    // scene, in contrast, cancels those jobs and resets all clearances.
    trip.set(ship, true, 'B1')
    trigger('KeyE')
    advance(140)
    uiNodes.get('walkTrial').onclick()
    assert.equal(trip.motionStats().source, 'stair-trial')
    assert.deepEqual(trip.motionStats().cases.ids, ['case/B1'])
    advance(90)
    assert.ok(hold.cases.find((c) => c.pack.id === 'B1').cycle.opened)
    assert.equal(trip.motionStats().active, 0)
    trip.set(ship, true, 'A2')
    trigger('KeyE')
    advance(100)
    assert.equal(trip.motionStats().active, 1)
    trip.set(ship, true, null, true)
    trigger('KeyQ')
    advance(30)
    press('ShiftLeft')
    press('KeyW')
    for (const [id, frames] of [
      ['B1', 30],
      ['A2', 57],
      ['B3', 81],
    ]) {
      advance(frames)
      assert.equal(trip.motionStats().target, 'case/' + id)
      trigger('KeyE')
    }
    lift('KeyW')
    lift('ShiftLeft')
    assert.deepEqual(trip.motionStats().cases.ids, [
      'case/B1',
      'case/A2',
      'case/B3',
    ])
    assert.equal(trip.motionStats().peak, 3)
    advance(255)
    const concurrent = trip.motionStats()
    assert.equal(concurrent.active, 0)
    assert.equal(concurrent.cases.visits, 3 * 219)
    assert.equal(concurrent.doors.visits, 0)
    assert.ok(
      concurrent.order.find((s) => s.id === 'cases').runs <
        concurrent.cases.visits,
    )
    assert.equal(concurrent.order.find((s) => s.id === 'passage').runs, 1)
    assert.ok(hold.cases.every((c) => c.cycle.opened))
    events.length = 0
    trip.startTest(ship, true)
    assert.equal(trip.motionStats().active, 0)
    assert.equal(trip.motionStats().source, 'benchmark')
    const samples = new Set()
    for (let i = 0; i < 60 * 55 && !events.includes('ferryend'); i++) {
      samples.add(trip.region())
      if (trip.region() === '三箱全开')
        assert.ok(hold.cases.every((item) => item.cycle.opened))
      trip.step(1 / 60)
    }
    assert.deepEqual(
      [...samples],
      ['聚焦移动', '开箱 B1', '开箱 A2', '开箱 B3', '三箱全开', '合箱复压'],
    )
    assert.deepEqual(events, ['ferryend'])
    assert.deepEqual(
      hold.cases.map((item) => item.cycle.opened),
      [false, true, true],
    )
    trip.set(ship, true)
    assert.ok(hold.cases.every((item) => !item.cycle.opened))
    assert.ok(uiNodes.get('casePrompt').hidden)
    for (let i = 0; i < 200; i++) trip.step(1 / 60)
    assert.equal(trip.needsFrame(), false)
    press('KeyW')
    assert.equal(trip.needsFrame(), true)
    trip.step(1 / 60)
    lift('KeyW')
    trip.set(ship, false)
    const last = new T.Vector3(),
      q = new T.Quaternion()
    for (const hz of [30, 60, 120]) {
      for (const fast of [false, true]) {
        for (const first of ['KeyA', 'KeyD']) {
          trip.set(ship, true)
          if (fast) press('ShiftLeft')
          const dt = 1 / hz
          function walk(code, seconds, until) {
            if (code) press(code)
            let reached = false
            for (let i = 0; i < seconds * hz; i++) {
              if (code && /^开启.*门$/.test(cue())) trigger('KeyE')
              last.copy(camera.position)
              q.copy(camera.quaternion)
              trip.step(dt)
              assert.ok(
                last.distanceTo(camera.position) < dt * 7.1,
                'camera jumped at ' + trip.region() + ' / ' + code,
              )
              assert.ok(
                q.angleTo(camera.quaternion) < dt * 4.5,
                'abrupt turn at ' + trip.region(),
              )
              assert.ok(
                player.opacity > 0.99,
                'third person should stay visible at ' + trip.region(),
              )
              if (until?.(player.root.position)) {
                reached = true
                break
              }
            }
            if (code) lift(code)
            if (until)
              assert.ok(reached, 'blocked on ' + code + ' in ' + trip.region())
          }
          const aft = (p) => p.z > 10.56
          const pilot = (p) => p.z < -13.2
          walk('KeyW', 26, (p) => p.x < -0.48)
          walk(null, 0.3)
          walk(first, 26, first === 'KeyA' ? aft : pilot)
          walk(null, 0.4)
          walk('KeyS', 34, first === 'KeyA' ? pilot : aft)
          walk(null, 0.58)
          walk('KeyS', 25, (p) => Math.abs(p.z + 8.88) < 0.37)
          walk(null, 0.36)
          walk(first === 'KeyA' ? 'KeyD' : 'KeyA', 28, (p) => p.x > 14.85)
          assert.equal(trip.region(), '07 号泊位')
          trip.set(ship, false)
          assert.ok(camera.layers.isEnabled(0))
        }
      }
    }
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
    await vite.close()
  }
})

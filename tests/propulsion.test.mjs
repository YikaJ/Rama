import test from 'node:test'
import assert from 'node:assert/strict'
import {
  actions,
  pose,
  timeline,
  voyage,
} from '../src/models/ferry/sequence.ts'

function near(actual, expected, where, tolerance = 1e-7) {
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `${where}: expected ${expected}, got ${actual}`,
  )
}

test('adjacent cues agree on the entire physical state, including optional jump', () => {
  const routes = [
    voyage.map((cue) => cue.action),
    ['cruise', 'charge', 'warp', 'exit', 'approach'],
  ]
  for (const route of routes) {
    for (let i = 1; i < route.length; i++) {
      const a = pose(route[i - 1], 1)
      const b = pose(route[i], 0)
      for (const key of Object.keys(a)) {
        if (key === 'action' || key === 'time') continue
        const where = `${a.action} → ${b.action}: ${key}`
        if (typeof a[key] === 'number') near(a[key], b[key], where)
        else assert.equal(a[key], b[key], where)
      }
    }
  }
})

test('door unlocks before sliding, closes before relatching and stays locked in flight', () => {
  assert.equal(pose('parked', 0).unlock, 0)
  assert.equal(pose('boarding', 1).slide, 1)
  assert.equal(pose('closing', 1).unlock, 0)
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    const opening = pose('boarding', t)
    const closing = pose('closing', 1 - t)
    near(opening.unlock, closing.unlock, 'reverse latch')
    near(opening.slide, closing.slide, 'reverse slide')
    if (opening.slide > 0) assert.equal(opening.unlock, 1)
    for (const action of Object.keys(actions)) {
      const s = pose(action, t)
      if (action !== 'boarding' && action !== 'closing') {
        assert.equal(s.unlock, 0)
        assert.equal(s.slide, 0)
      } else {
        assert.equal(s.gear, 1)
        assert.equal(s.power + s.brake + s.lift + s.altitude, 0)
      }
    }
  }
})

test('restrained ignition fires on deck without movement, then shuts down', () => {
  const s = pose('ignition', 0.5)
  assert.ok(s.power > 0 && s.power < 0.3)
  assert.equal(s.gear, 1)
  assert.equal(s.speed + s.lift + s.altitude + s.brake, 0)
  assert.equal(pose('ignition', 1).power, 0)
})

test('lift balances artificial gravity and vertical acceleration, gear clears the deck', () => {
  for (const action of ['takeoff', 'landing']) {
    const seconds = actions[action].seconds
    // Difference the sampled trajectory in seconds, independently of its easing.
    const dt = 0.001
    const h = (offset) => pose(action, offset / seconds).altitude
    const sign = action === 'takeoff' ? 1 : -1
    let previous = h(0),
      previousGear = pose(action, 0).gear
    for (let i = 1; i < 100; i++) {
      const t = (seconds * i) / 100
      const s = pose(action, t / seconds)
      assert.ok((s.altitude - previous) * sign >= -1e-9)
      previous = s.altitude
      assert.ok((s.gear - previousGear) * sign <= 1e-9)
      previousGear = s.gear
      if (s.gear > 0 && s.gear < 1) assert.ok(s.altitude > 0.1 && !s.space)
      assert.equal(s.power + s.brake + s.speed, 0)
      if (s.altitude < 0.1) assert.equal(s.gear, 1)
      if (s.space) assert.equal(s.gear, 0)
      if (s.altitude > 0.001 && s.altitude < 10.999) {
        const a = (h(t + dt) - 2 * h(t) + h(t - dt)) / (dt * dt)
        near(s.lift * 11 - 6, a, action + ' vertical acceleration', 1e-4)
      }
    }
    near(h(sign === 1 ? seconds : 0), 11, action + ' clearance')
  }
})

test('normalised speed derivative matches signed thrust across all three burns', () => {
  for (const [action, start, end] of [
    ['maneuver', 0, 0.1],
    ['boost', 0.1, 1],
    ['approach', 1, 0],
  ]) {
    near(pose(action, 0).speed, start, action + ' start')
    near(pose(action, 1).speed, end, action + ' end')
    const dt = 0.001,
      step = dt / actions[action].seconds
    for (let i = 1; i < 100; i++) {
      const t = i / 100,
        s = pose(action, t)
      const acceleration =
        (pose(action, t + step).speed - pose(action, t - step).speed) / (2 * dt)
      near(acceleration, 0.1875 * (s.power - s.brake), action + ' acceleration')
      assert.equal(action === 'approach' ? s.power : s.brake, 0)
      assert.ok(action === 'approach' ? s.brake > 0 : s.power > 0)
    }
  }
})

test('inertial coast and jump field never fire conventional thrusters', () => {
  for (const action of ['cruise', 'charge', 'warp', 'exit']) {
    for (const t of [0, 0.15, 0.5, 1]) {
      const s = pose(action, t)
      assert.equal(s.speed, 1)
      assert.equal(s.power + s.lift + s.brake, 0)
      assert.equal(s.gear, 0)
    }
  }
  assert.equal(pose('cruise', 1).warp, 0)
  assert.equal(pose('charge', 1).charge, 1)
  assert.equal(pose('warp', 1).warp, 1)
  assert.equal(pose('exit', 1).warp, 0)
})

test('scrubbing preserves poses and integrated visual travel across holds and cue boundaries', () => {
  const script = timeline([
    { action: 'maneuver' },
    { action: 'boost', duration: 4, hold: 1.5 },
    { action: 'cruise' },
    { action: 'charge' },
    { action: 'warp', hold: 2 },
    { action: 'exit' },
    { action: 'approach' },
    { action: 'landing' },
  ])
  const points = script.entries.flatMap((e) => [
    e.start,
    e.start + e.duration * 0.37,
    e.end,
  ])
  const samples = points.map((t) => script.sample(t))
  for (const i of points.keys()) {
    const j = points.length - i - 1
    assert.deepEqual(script.sample(points[j]), samples[j])
    if (i) assert.ok(samples[i].distance >= samples[i - 1].distance - 1e-9)
  }
  const dt = 1e-4
  for (const entry of script.entries) {
    for (const fraction of [0.18, 0.48, 0.79, 1]) {
      const t = entry.start + fraction * entry.duration
      const s = script.sample(t).pose
      const speed =
        (script.sample(t + dt).distance - script.sample(t - dt).distance) /
        (2 * dt)
      near(speed, 28 * s.speed + 136 * s.warp, entry.action + ' flow', 1e-5)
    }
    const before = script.sample(entry.end - dt)
    const after = script.sample(entry.end)
    near(
      after.distance - before.distance,
      dt * (28 * before.pose.speed + 136 * before.pose.warp),
      entry.action + ' hold',
    )
  }
})

test('a moving last cue integrates through its hold and freezes at timeline end', () => {
  for (const action of ['cruise', 'warp']) {
    const script = timeline([{ action, hold: 2 }])
    const end = script.sample(script.total)
    const holdStart = script.sample(script.total - 2)
    near(
      end.distance - holdStart.distance,
      2 * (action === 'warp' ? 164 : 28),
      action + ' hold distance',
    )
    assert.deepEqual(script.sample(script.total + 12), end)
    assert.deepEqual(script.sample(-12), script.sample(0))
  }
})

test('dual-door script is deterministic on seek and only actuates the named side', () => {
  const script = timeline([
    { action: 'boarding', side: 'port', duration: 3 },
    { action: 'boarding', side: 'starboard', duration: 3 },
    { action: 'closing', side: 'port', duration: 2 },
    { action: 'closing', side: 'starboard', duration: 2 },
  ])
  for (const [time, left, right] of [
    [0, 0, 0],
    [1.5, 0.5, 0],
    [4.5, 1, 0.5],
    [6, 1, 1],
    [8, 0, 1],
    [10, 0, 0],
    [7, 0.5, 1],
    [3, 1, 0],
  ]) {
    const { pose: p } = script.sample(time)
    near(p.port, left, 'port')
    near(p.starboard, right, 'starboard')
  }
  assert.throws(() => timeline([{ action: 'boarding', side: 'bad' }]), /side/)
  const saved = timeline([{ action: 'boarding', side: 'starboard' }], {
    port: 0.47,
    starboard: 0,
  })
  assert.equal(saved.sample(3.4).pose.port, 0.47)
  const routine = timeline(voyage)
  for (const e of routine.entries) {
    assert.equal(routine.sample((e.start + e.end) / 2).pose.port, 0)
  }
})

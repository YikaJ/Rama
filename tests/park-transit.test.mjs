import test from 'node:test'
import assert from 'node:assert/strict'
import { Journey, Lift, deckDoor, groundDoor } from '../src/rama/rail/journey.ts'
import { parkStops, ringHeight, ringLines, route } from '../src/rama/rail/network.ts'
import { lakeLiftX, liftZ, platformZ, fountainZ } from '../src/rama/plan.ts'
import { walks, mayWalk, floorAt } from '../src/rama/walk.ts'
import { walkingPath } from '../src/rama/path.ts'
import { advance } from '../src/models/ferry/layout.ts'

const park = parkStops[1],
  lake = parkStops[2]
const gates = { outer: true, inner: true, cockpit: true }

test('the opposite glass doors open only at their own landing and a closing obstruction reopens', () => {
  const l = new Lift(park)
  assert.ok(l.clear(0, groundDoor, 0.375, false))
  assert.ok(!l.clear(0, deckDoor, 0.375, true))
  assert.ok(!l.clear(0, deckDoor, 0.375, false))
  assert.ok(l.request(true))
  l.tick(0.35)
  l.tick(0.01, true)
  l.tick(1)
  assert.equal(l.phase, 'open')
  assert.equal(l.top, false)
  assert.ok(l.request(true))
  l.tick(1)
  l.tick(3)
  assert.ok(l.height > 0 && l.height < ringHeight)
  assert.equal(l.door, 0)
  assert.ok(!l.clear(0, liftZ, 0.375, false))
  assert.ok(!l.clear(0, deckDoor, 0.375, true))
  l.tick(5)
  l.tick(1)
  assert.ok(l.clear(0, deckDoor, 0.375, true))
  assert.ok(!l.clear(0, groundDoor, 0.375, false))
})

test('the shoulder camera can leave only through the open end and below the door header', () => {
  for (const top of [true, false]) {
    const l = new Lift(lake, top)
    const probe = (outward, y = 0.955) =>
      l.clear(l.x, liftZ + outward * (top ? 1 : -1), 0.085, top, l.height + y)
    assert.ok(probe(-1.5))
    assert.ok(!probe(-1.74), 'the sealed glass door carries a metal rail at camera height')
    assert.ok(probe(2))
    assert.ok(!probe(2, 2.7))
    assert.ok(!l.clear(l.x, liftZ, 0.085, !top, l.height + 1.4))
  }
  const j = new Journey(route(ringLines[3], park, 1), { x: 0, z: deckDoor + 0.42 }, false, () => {})
  assert.equal(j.nearLift, undefined)
})

test('both accessible entrances are connected without walking through railings, graves, trees or the lake', () => {
  for (const [from, to] of [
    ['park', 'metro'],
    ['flowers', 'metro'],
    ['hall', 'landing'],
    ['landing', 'park'],
    ['park', 'flowers'],
    ['park', 'rose'],
    ['park', 'lawn'],
    ['lawn', 'woodland'],
    ['woodland', 'viaduct'],
    ['viaduct', 'metro'],
  ]) {
    const [x, z] = walks[from],
      [a, b] = walks[to]
    const p = { x, z }
    const path = walkingPath(p, { x: a, z: b })
    assert.ok(path.length, from + ' to ' + to)
    for (const goal of path) {
      const start = { ...p }
      const n = Math.ceil(Math.hypot(start.x - goal.x, start.z - goal.z) / 0.05)
      for (let i = 1; i <= n; i++) {
        p.x = start.x + ((goal.x - start.x) * i) / n
        p.z = start.z + ((goal.z - start.z) * i) / n
        assert.ok(mayWalk(p.x, p.z, 1, 0.374), from + ' blocked at ' + JSON.stringify(p))
      }
    }
    assert.ok(Math.hypot(p.x - a, p.z - b) < 0.01)
  }
  assert.ok(!mayWalk(lakeLiftX + 3, 12, 1, 0.374))
  assert.ok(mayWalk(lakeLiftX, fountainZ + 2, 1, 0.374))
})

for (const rate of [24, 60, 120])
  test('one unbroken walk, ascent, train ride, descent and return crossing at ' + rate + ' Hz', () => {
    const [x, z] = walks.park
    const p = { x, z, y: floorAt(x, z) }
    const events = []
    const j = new Journey(route(ringLines[3], park, 1), p, false, (e) => events.push(e))
    const trace = []
    function step() {
      const prev = { ...p }
      j.step(1 / rate, (dx, dy) => {
        p.x += dx
        p.y += dy
      })
      const q = j.waypoint()
      if (q) {
        const d = Math.hypot(q.x - p.x, q.z - p.z)
        const fraction = Math.min(1, 2.16 / (rate * d))
        advance(
          p,
          (q.x - p.x) * fraction,
          (q.z - p.z) * fraction,
          gates,
          (x, z, r) => j.clear(x, z, r) ?? mayWalk(x, z, 1, r),
        )
      }
      p.y = j.floor
      j.moved()
      trace.push(p.y)
      assert.ok(Math.abs(p.y - prev.y) < 8 / rate, 'no vertical jump')
      assert.ok(Math.abs(p.x - prev.x) < 18 / rate, 'no horizontal jump')
    }
    function until(when, seconds = 65) {
      for (let i = 0; i < rate * seconds; i++) {
        step()
        if (when()) return
      }
      assert.fail('stuck ' + JSON.stringify([p, j.local, j.service.phase, j.queue, j.lift?.phase]))
    }
    j.queue.push({ x: 0, z: 42.3 })
    until(() => !j.guided)
    j.joinLift(j.nearLift)
    until(() => j.deck && !j.guided && !j.lift)
    assert.equal(p.y, ringHeight)
    assert.ok(j.platform)
    until(() => j.service.canPass)
    j.cross()
    until(() => j.train && !j.guided)
    const onboardX = p.x
    until(() => j.leg.start === lake && j.service.canPass)
    assert.ok(Math.abs(p.x - onboardX - lakeLiftX) < 1e-5)
    j.cross()
    until(() => j.platform && !j.guided)
    j.joinLift(j.station)
    until(() => !j.deck && !j.guided && !j.lift)
    assert.ok(Math.abs(p.x - lakeLiftX) < 0.05 && p.z < liftZ - 2)
    assert.ok(events.includes('arrival'))
    assert.equal(events.filter((x) => x === 'liftStart').length, 2)
    assert.ok(trace.some((y) => y > 16 && y < 17))
    assert.ok(j.changeService(route(ringLines[3], lake, -1)))
    j.joinLift(j.nearLift)
    until(() => j.deck && !j.guided && !j.lift)
    until(() => j.service.canPass)
    j.cross()
    until(() => j.train && !j.guided)
    until(() => j.leg.start === park && j.service.canPass)
    j.cross()
    until(() => j.platform && !j.guided)
    j.joinLift(j.station)
    until(() => !j.deck && !j.guided && !j.lift)
    assert.ok(Math.abs(p.x) < 0.05 && Math.abs(p.z - 42.25) < 0.1)
    assert.equal(events.filter((x) => x === 'liftStop').length, 4)
  })

test('express travel advances through the middle of the line and brakes normally into the station', () => {
  const p = { x: 0, z: platformZ }
  const j = new Journey(route(ringLines[3], park, 1), p, true, () => {})
  let crossed = false,
    braking = false,
    requested = false
  const carry = (dx) => {
    p.x += dx
  }
  for (let i = 0; i < 60 * 50 && j.leg.start === park; i++) {
    if (!requested && j.service.canSkip) {
      const before = j.center
      j.speedUp()
      assert.equal(j.center, before)
      requested = true
    }
    const prev = p.x
    j.step(1 / 60, carry)
    if (p.x > 127 && p.x < 140 && j.accelerated) crossed = true
    if (p.x > 267 && !j.accelerated && j.service.phase === 'running') braking = true
    assert.ok(p.x >= prev && p.x - prev < 2)
  }
  assert.ok(crossed && braking)
  assert.equal(j.leg.start, lake)
  assert.equal(p.x, lakeLiftX)
})

test('station cameras compare a local height, never the 34 or 59 metre elevation', async () => {
  const { longLines, level } = await import('../src/rama/rail/network.ts')
  for (const line of [ringLines[3], longLines[4]]) {
    const leg = route(line, line.stops[0], 1)
    const j = new Journey(leg, { x: 0, z: 0 }, true, () => {})
    const x = j.center + 3.4
    assert.ok(j.clear(x, platformZ, 0.08, level(line) + 1.52))
    assert.ok(!j.clear(x, platformZ, 0.08, level(line) + 2.53))
    assert.ok(j.clear(x, platformZ - 4, 0.08, level(line) + 1.52))
  }
})

test('a map destination plans a real ride from the current platform and leaves the actor in place', async () => {
  const { directRide } = await import('../src/rama/rail/network.ts')
  for (const from of [park, lake]) {
    const to = from === park ? lake : park,
      line = ringLines[3],
      leg = route(line, from, 1)
    const travel = directRide(leg, to)
    assert.equal(travel.first.end, to)
    assert.equal(travel.count, 1)
    const p = { x: from === park ? 0 : lakeLiftX, z: platformZ - 4 }
    const previous = { ...p }
    const j = new Journey(leg, p, true, () => {})
    assert.ok(j.changeService(travel.first, to))
    assert.equal(j.leg.start, from)
    assert.deepEqual(p, previous)
    assert.ok(j.guided)
    j.cancel()
    assert.equal(j.destination, undefined)
  }
})

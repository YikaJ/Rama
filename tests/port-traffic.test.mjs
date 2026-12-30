import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import {
  portTraffic,
  sampleFlight,
  vesselPose,
} from '../src/scene/portTraffic.ts'
import { berth08, harbor, spinRate } from '../src/models/portLayout.ts'
import {
  bayCycle,
  serviceDuration,
  storyCycle,
  hangar,
} from '../src/scene/bayCycle.ts'
import { RenderBudget } from '../src/rendering/budget.ts'

const up = new Vector3(0, 1, 0)
test('inbound traffic meets a rotating pad in both position and velocity', () => {
  const sim = portTraffic(96),
    pose = vesselPose()
  const expected = new Vector3()
  for (const job of sim.flights) {
    for (const t of [job.land, job.launch]) {
      sampleFlight(job, t, pose)
      expected
        .set(berth08.x, harbor.floor + berth08.y, harbor.radius + berth08.z)
        .applyAxisAngle(up, job.bearing + t * spinRate)
      assert.ok(expected.distanceTo(pose.position) < 1e-6)
      assert.equal(pose.gear, 1)
      const velocity = sampleFlight(job, t + 0.001, pose)
        .position.clone()
        .sub(sampleFlight(job, t - 0.001, pose).position)
        .multiplyScalar(500)
      assert.ok(
        velocity.distanceTo(
          expected.crossVectors(up, expected).multiplyScalar(spinRate),
        ) < 0.01,
      )
    }
    assert.equal(sampleFlight(job, job.launch + 15, pose).gear, 0)
    assert.ok(sampleFlight(job, job.land - 14, pose).brake > 0)
    assert.equal(sampleFlight(job, job.land - 14, pose).power, 0)
  }
})

test('a full revolution has no overlapping gate reservations or intersecting approaches', () => {
  const sim = portTraffic(96)
  const samples = Array.from({ length: 320 }, vesselPose)
  const ports = new Set()
  let closest = Infinity
  const crossingPorts = new Set()
  for (let t = 0; t <= 720; t += 0.5) {
    let n = 0
    const occupied = new Set()
    for (const job of sim.flights) {
      if (t < job.start || t > job.end) continue
      if (t > job.land - 8 && t < job.launch + 8) {
        assert.ok(!occupied.has(job.port), 'exclusive local approach')
        occupied.add(job.port)
        ports.add(job.port)
      }
      const v = sampleFlight(job, t, samples[n])
      assert.ok(Number.isFinite(v.position.length()))
      // Axis-aligned conservative bounds include an extra 26 m around the
      // rotating outer hull in all directions for a banked 42 m GM-407.
      const r = Math.hypot(v.position.x, v.position.z)
      if (r >= 4381 - 26 && r <= 5000 + 26) {
        assert.ok(v.position.y > 218 + 26, 'clear the rotating shield')
        crossingPorts.add(job.port)
      }
      assert.ok(Math.abs(v.rotation.length() - 1) < 1e-6)
      assert.ok(
        v.position.y > 4100 || Math.hypot(v.position.x, v.position.z) > 1150,
        'axis clear',
      )
      for (let i = 0; i < n; i++)
        closest = Math.min(
          closest,
          v.position.distanceToSquared(samples[i].position),
        )
      n++
    }
    sim.advance(0.5)
  }
  assert.ok(
    Math.sqrt(closest) > 55,
    'minimum centre separation ' + Math.sqrt(closest),
  )
  assert.equal(ports.size, 96)
  assert.equal(crossingPorts.size, 96)
  assert.ok(sim.stats.reroutes > 0 && sim.stats.holds > 0)
})

test('the 07 gangway, transfer platform, overhead door and cargo lift are interlocked', () => {
  for (let j = 0; j <= serviceDuration * 50; j++) {
    const t = j / 50,
      a = storyCycle(t),
      b = bayCycle(t, serviceDuration, 1)
    assert.equal(a.x, -b.x)
    if (a.lift > 0) assert.equal(a.clear, 1)
    if (a.clear > 0) assert.equal(a.stairs, 1)
    if (a.ahead > 0) assert.equal(a.lift, 1)
    if (a.cross > 0 && a.cross < 1) {
      assert.ok(a.z + 21 < hangar.door - 1)
      assert.ok(a.z - 21 > -69.5)
    }
    if (a.enter > 0) {
      assert.equal(a.cross, 1)
      assert.equal(a.door, 1)
    }
    if (a.service > 0) assert.equal(a.enter, 1)
  }
})

test('a time jump and fine steps agree on routes, positions and docking phases', () => {
  const a = portTraffic(96, 545),
    b = portTraffic(96, 545)
  a.advance(185)
  for (let j = 0; j < 185 * 8; j++) b.advance(0.125)
  function active(s) {
    const pose = vesselPose()
    return s.flights
      .filter((f) => f.start <= s.now)
      .map((f) => [
        f.port,
        f.id,
        ...sampleFlight(f, s.now, pose).position.toArray(),
      ])
  }
  assert.deepEqual(active(a), active(b))
})

test('a healthy mean cannot hide persistent misses in the 60 Hz station budget', () => {
  const b = new RenderBudget()
  for (let j = 0; j < 120; j++) b.add(j % 8 === 0 ? 19 : 13, 16, true)
  assert.ok(b.scale < 1)
  b.reset()
  for (let j = 0; j < 120; j++) b.add(16.67, 8, true)
  assert.equal(b.scale, 1)
})

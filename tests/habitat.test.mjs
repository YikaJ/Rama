import test from 'node:test'
import assert from 'node:assert/strict'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  effectiveGravity,
  homeRadius,
  homeRate,
  homePeriod,
  standardGravity,
  habitatAngle,
  interfaceRadius,
  interchangePeriod,
  transferPhase,
} from '../src/scene/habitatMotion.ts'
import { harbor, spinRate } from '../src/models/portLayout.ts'
import { residentialCamera } from '../src/scene/residentialCamera.ts'
import { bayCycle, storyCycle, serviceDuration } from '../src/scene/bayCycle.ts'

const near = (a, b, tolerance = 1e-8) =>
  assert.ok(Math.abs(a - b) < tolerance, a + ' differs from ' + b)
const signed = (radians) => Math.atan2(Math.sin(radians), Math.cos(radians))
test('a 4560 m floor has 1 g during coasting, independent of the twelve-minute quay', () => {
  near(homeRadius, 4560)
  near(homePeriod, 135.48835, 0.00001)
  near(spinRate * 720, 2 * Math.PI)
  near(effectiveGravity(homeRadius, homeRate).outward, standardGravity)
  near(
    effectiveGravity(harbor.radius, spinRate).outward / standardGravity,
    0.0327,
    0.0001,
  )
  near(effectiveGravity(0, homeRate).magnitude, 0)
  const burn = effectiveGravity(homeRadius, homeRate, 0.5)
  near(burn.axial, -0.5)
  near(burn.magnitude, Math.hypot(standardGravity, 0.5))
  for (const t of [0, 135, 720, 36000, 1e6])
    near(signed(habitatAngle(t) + t * spinRate - t * homeRate), 0)
})

test('twelve transfer cabins seal only at matched position AND velocity on every lap', () => {
  const visits = new Set()
  const dt = 0.0005
  for (let i = 1; i <= 14400; i++) {
    const t = i * 0.05,
      p = transferPhase(t)
    visits.add(p.state)
    assert.ok(p.rate >= spinRate && p.rate <= homeRate)
    const before = transferPhase(t - dt),
      after = transferPhase(t + dt)
    near(
      signed(after.rotation - before.rotation) / (2 * dt) + spinRate,
      p.rate,
      1e-8,
    )
    assert.ok(
      (Math.abs(after.rate - before.rate) * interfaceRadius) / (2 * dt) < 3.46,
    )
    assert.ok(!p.slowSeal || !p.fastSeal)
    if (p.slowSeal || p.fastSeal) {
      const offset = p.rotation - (p.fastSeal ? habitatAngle(t) : 0)
      near((signed(12 * offset) * interfaceRadius) / 12, 0, 1e-6)
      near(p.rate, p.fastSeal ? homeRate : spinRate)
    }
  }
  assert.equal(visits.size, 4)
  for (let i = 0; i <= 10; i++) {
    const t = i * interchangePeriod
    near(transferPhase(t).slowSeal, 1)
    near(transferPhase(t + interchangePeriod / 2).fastSeal, 1)
    near(
      signed(
        transferPhase(t + 0.0001).rotation -
          transferPhase(Math.max(0, t - 0.0001)).rotation,
      ),
      0,
    )
  }
})

test('camera follows local up round the entire wheel and restores the workshop camera', () => {
  const view = new PerspectiveCamera(62, 16 / 9, 0.15, 28000),
    controls = new OrbitControls(view)
  const lens = residentialCamera(view, controls)
  const up = new Vector3(0, 1, 0),
    fwd = new Vector3(),
    p = new Vector3()
  lens.enter()
  for (let i = 0; i < 361; i++) {
    const angle = i * MathUtils.DEG2RAD
    lens.update(angle)
    const r = Math.hypot(view.position.x, view.position.z)
    near(r, homeRadius - 12, 1e-6)
    p.set(-view.position.x, 0, -view.position.z).normalize()
    near(view.up.dot(p), 1)
    view.getWorldDirection(fwd).applyAxisAngle(up, -angle)
    assert.ok(fwd.x > 0.98)
  }
  for (const delta of [
    [-200, 60, 7],
    [43, -60, 0],
    [0, -80, 22],
    [75, 125, 93],
  ]) {
    controls.object.position.set(...delta)
    controls.update()
    lens.update(1.6)
    const r = Math.hypot(view.position.x, view.position.z)
    assert.ok(r < homeRadius - 5 && r > homeRadius - 61)
    assert.ok(Math.abs(view.position.y) < 16)
  }
  lens.leave()
  assert.equal(controls.object, view)
  assert.equal(controls.maxDistance, Infinity)
  assert.equal(controls.maxTargetRadius, Infinity)
})

test('the four landing feet stay locked on short visits and release for towing or thrust', () => {
  for (const duration of [29, 74, 95, serviceDuration - 1e-12, 111]) {
    for (let j = -40; j <= (duration + 1) * 50; j++) {
      const t = j / 50,
        v = bayCycle(t, duration, 1)
      const u = Math.min(t, duration - t)
      if (u <= 1.7) near(v.mooring, 0)
      if (u > 3.2 && u < 5) near(v.mooring, 1)
      if (v.mooring > 0) assert.equal(v.lift + v.ahead + v.cross + v.enter, 0)
      if (duration < serviceDuration - 0.001) {
        if (u >= 3.2) near(v.mooring, 1)
        assert.equal(
          v.door + v.service + v.lift + v.enter + v.cross + v.ahead,
          0,
        )
      } else if (u >= 7) near(v.mooring, 0)
    }
  }
  near(storyCycle(0).mooring, 1)
  near(storyCycle(7.3).mooring, 0)
  near(storyCycle(50).mooring, 0)
  near(storyCycle(110).mooring, 1)
})

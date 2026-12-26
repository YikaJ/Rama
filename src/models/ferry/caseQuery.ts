import { Sphere, Vector3, type Frustum } from 'three'
import { FootprintIndex } from '../../scene/footprintIndex'
import { deck, type Walker } from './layout'
import type { FlightCase } from './flightCases'

// The range of an E action is independent of the number of display slots.
export const focusCapacity = 8
const reach = 2.04
const discovery = 20 // full length of the GM-407 hold
const glance = 6.8

export function caseInReach(
  items: readonly FlightCase[],
  p: Walker,
  yaw: number,
) {
  let closest: FlightCase | undefined
  let best = Infinity
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  for (const item of items) {
    const { x, z, w, d } = item.pack
    const side = Math.sign(x)
    const dx = x - (side * w) / 2 - p.x,
      dz = z - p.z
    if (dx * side < 0.15 || dx * side > 1.62 || Math.abs(dz) > d * 0.5 + 0.1)
      continue
    const distance = Math.hypot(dx, dz)
    const facing = (-sin * dx - cos * dz) / distance
    if (facing < -0.58 || distance > reach) continue
    const score = distance - 0.28 * facing
    if (
      score < best ||
      (score === best && closest && item.pack.id < closest.pack.id)
    ) {
      best = score
      closest = item
    }
  }
  return closest
}

// Interest is scene-local. The nearest K slots drive the HUD and analytic
// depth mask. Extra visible objects can still draw their own cheap rim.
// A moving assembly never needs to leave this index to continue animating.
export function caseQuery(items: readonly FlightCase[]) {
  const index = new FootprintIndex<FlightCase>(4)
  const ids = new Set<string>()
  for (const item of items) {
    if (ids.has(item.pack.id))
      throw new Error('Duplicate case: ' + item.pack.id)
    ids.add(item.pack.id)
    index.set(item, item.pack)
  }
  const near: FlightCase[] = [],
    local: FlightCase[] = [],
    slots: FlightCase[] = [],
    extra: FlightCase[] = []
  const sphere = new Sphere(new Vector3())
  const distance = new Float64Array(focusCapacity)
  let peakNear = 0,
    peakLocal = 0,
    peakOverflow = 0
  function choose(p: Walker, yaw: number, blocked = false) {
    if (blocked) {
      near.length = 0
      return undefined
    }
    index.query(p.x - reach, p.z - reach, p.x + reach, p.z + reach, near)
    peakNear = Math.max(peakNear, near.length)
    return caseInReach(near, p, yaw)
  }
  function discover(
    p: Walker,
    focused: boolean,
    target?: FlightCase,
    frustum?: Frustum,
    visible = true,
  ) {
    local.length = extra.length = slots.length = 0
    if (!visible) return
    if (!focused && (p.z <= -7.65 || Math.abs(p.x) >= deck.holdHalf)) return
    const r = focused ? discovery : glance
    index.query(p.x - r, p.z - r, p.x + r, p.z + r, local)
    peakLocal = Math.max(peakLocal, local.length)
    for (const item of local) {
      const box = item.pack
      if (item !== target && frustum) {
        // Include the entire sweep of the lid, not just the closed case.
        sphere.center.set(box.x, deck.main + box.h, box.z)
        sphere.radius = Math.hypot(
          box.w * 0.5,
          box.d * 0.5,
          Math.max(box.h, box.w),
        )
        if (!frustum.intersectsSphere(sphere)) continue
      }
      const score =
        item === target ? -1 : (p.x - box.x) ** 2 + (p.z - box.z) ** 2
      let slot = slots.length
      while (
        slot &&
        (score < distance[slot - 1] ||
          (score === distance[slot - 1] && box.id < slots[slot - 1].pack.id))
      )
        slot--
      if (slot === focusCapacity) {
        extra.push(item)
        continue
      }
      if (slots.length === focusCapacity) extra.push(slots.pop()!)
      for (let i = slots.length; i > slot; i--) {
        distance[i] = distance[i - 1]
        slots[i] = slots[i - 1]
      }
      distance[slot] = score
      slots[slot] = item
    }
    peakOverflow = Math.max(peakOverflow, extra.length)
  }
  function reset() {
    slots.length = extra.length = near.length = local.length = 0
    peakNear = peakLocal = peakOverflow = 0
  }
  return {
    choose,
    discover,
    slots,
    extra,
    reset,
    stats: () => ({
      candidates: near.length,
      nearby: local.length,
      slots: slots.length,
      overflow: extra.length,
      peakNear,
      peakLocal,
      peakOverflow,
    }),
  }
}

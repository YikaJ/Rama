import { spinRate } from '../models/portLayout.ts'

// Metres and seconds, in the frame of the convoy. At constant velocity
// the apparent acceleration for a stationary resident is omega² times r.
export const standardGravity = 9.80665
export const homeRadius = 4560
export const homeRate = Math.sqrt(standardGravity / homeRadius)
export const relativeRate = homeRate - spinRate
export const homePeriod = (2 * Math.PI) / homeRate
export const interchangePeriod = (2 * Math.PI) / relativeRate
export const interfaceRadius = 4360

export function effectiveGravity(radius: number, rate: number, thrust = 0) {
  const outward = radius * rate * rate
  return { outward, axial: -thrust, magnitude: Math.hypot(outward, thrust) }
}

// Slow stator and fast rotor never share a rigid passage. Transfer cabins
// dwell at one end, match the other angular velocity, then brake. A half
// cycle advances exactly 90° relative to the stator. The initial and final
// ports line up even after many cycles. No accumulated integration drift.
const halfTurn = interchangePeriod / 2
const dwell = 6
const ramp = halfTurn - 2 * dwell
function integral(t: number) {
  if (t <= dwell) return 0
  if (t >= halfTurn - dwell) return t - halfTurn / 2
  const u = (t - dwell) / ramp
  return ramp * u ** 3 * (1 - 0.5 * u)
}
export function transferPhase(seconds: number) {
  const t = seconds % interchangePeriod
  const braking = t >= halfTurn
  const phase = braking ? t - halfTurn : t
  const u = Math.min(1, Math.max(0, (phase - dwell) / ramp))
  const speed = u * u * (3 - 2 * u)
  const angle = braking
    ? phase + halfTurn / 2 - integral(phase)
    : integral(phase)
  const rotation =
    (Math.floor(seconds / interchangePeriod) % 2) * Math.PI +
    relativeRate * angle
  // Short sleeves are allowed to project only in the synchronous part
  // of a stop. Both ends are clear before the next acceleration.
  const stroke = (distance: number) => {
    const v = Math.min(1, Math.max(0, (dwell - distance) / 2.4))
    return v * v * (3 - 2 * v)
  }
  return {
    slowSeal: stroke(Math.min(t, interchangePeriod - t)),
    fastSeal: stroke(Math.abs(t - halfTurn)),
    rotation,
    rate: spinRate + relativeRate * (braking ? 1 - speed : speed),
    state:
      t <= dwell || t >= interchangePeriod - dwell
        ? '港区停靠'
        : Math.abs(t - halfTurn) <= dwell
          ? '居住带停靠'
          : braking
            ? '减速回港'
            : '加速同步',
  }
}
export function habitatAngle(seconds: number) {
  return (seconds * relativeRate) % (Math.PI * 2)
}

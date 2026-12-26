import { MathUtils } from 'three'
import { berth07, berth08 } from '../models/portLayout.ts'

export const hangar = {
  centre: 69,
  door: -23.2,
  width: 28.8,
  height: 16.2,
  lane: -47.2,
  service: 11,
}

const ease = MathUtils.smootherstep
export const serviceDuration = 96
export const servicePeriod = 114
export const scheduledForService = (duration: number) =>
  duration >= serviceDuration - 1e-6

// A reversible path along the recessed transfer rails. No lateral travel
// until the tail has cleared the door posts. The lift stays engaged until
// the transporter is back in its ground recess.
export function bayCycle(elapsed: number, duration: number, side: -1 | 1) {
  const pad = side < 0 ? berth07 : berth08
  const returning = elapsed > duration / 2
  const remaining = Math.min(elapsed, duration - elapsed)
  const u = scheduledForService(duration) ? remaining : 0
  // A visiting ship must finish its vertical burn before capture. During a
  // long stop the tow car takes over. The reverse sequence releases the ship
  // for departure only after the lift has returned it to the pad.
  const anchored = side < 0 ? 1 : ease(remaining, 1.8, 3.2)
  const mooring = anchored * (1 - ease(u, 5, 7))
  const stairs = ease(u, 0, 2)
  const clear = ease(u, 2, 7)
  const lift = clear === 1 && mooring === 0 ? ease(u, 7.3, 9) : 0
  const ahead = ease(u, 9, 13.7)
  const cross = ease(u, 14, 25)
  const enter = ease(u, 25.5, 38)
  const door = ease(u, 10, 19)
  const service = ease(u, 38, 42)
  const x = MathUtils.lerp(pad.x, side * hangar.centre, cross)
  const z = MathUtils.lerp(
    MathUtils.lerp(pad.z, hangar.lane, ahead),
    hangar.service,
    enter,
  )
  const y = pad.y + 0.48 * lift
  const stage =
    mooring > 0 && mooring < 1
      ? u < 5 !== returning
        ? '锁紧'
        : '解锁'
      : u <= 0
        ? mooring === 1
          ? '锚固停靠'
          : '待泊'
        : u < 7.3
          ? side > 0
            ? '着陆检查'
            : u < 2
              ? returning
                ? '接桥'
                : '收桥'
              : returning
                ? '升梯'
                : '降梯'
          : u < 9
            ? returning
              ? '落座'
              : '托举'
            : u < 14
              ? returning
                ? '复位'
                : '牵引'
              : u < 25.5
                ? '横移'
                : u < 38
                  ? returning
                    ? '出库'
                    : '入库'
                  : '冷链装卸'
  return {
    x,
    y,
    z,
    stairs,
    mooring,
    clear,
    lift,
    ahead,
    cross,
    enter,
    door,
    service,
    stage,
    elapsed,
  }
}

export type BayCycle = ReturnType<typeof bayCycle>
export function storyCycle(now: number) {
  return bayCycle(now % servicePeriod, serviceDuration, -1)
}

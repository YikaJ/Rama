import { MathUtils } from 'three'
// Manual doors, the pressure cycle and observation run on unscaled time.
// The actor moves and animates on the local simulation clock (ADR-0007).
export const focusRate = 0.3
export function focusClock() {
  let progress = 0,
    requested = false
  return {
    active: () => requested,
    toggle: () => {
      requested = !requested
    },
    reset: () => {
      progress = 0
      requested = false
    },
    changing: () => progress !== Number(requested),
    get amount() {
      return MathUtils.smoothstep(progress, 0, 1)
    },
    tick(dt: number) {
      progress = MathUtils.clamp(progress + dt * (requested ? 1 / 0.42 : -1 / 0.29), 0, 1)
      return 1 - (1 - focusRate) * MathUtils.smoothstep(progress, 0, 1)
    },
  }
}

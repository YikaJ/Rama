// Seconds. The hold is pressurised. Each sealed produce case has its own
// small positive differential, vented through two valves before unlatching.
export const caseTiming = {
  vent: 0.56,
  equal: 1.72,
  unlocked: 2.13,
  open: 3.65,
  shut: 1.42,
  locked: 1.83,
  sealed: 2.72,
}
export const lidRadians = (Math.PI * 84) / 180
export type CaseAction = 'open' | 'close'
const ease = (t: number, start: number, end: number) => {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)))
  return x * x * x * (x * (6 * x - 15) + 10)
}

export function casePose(action: CaseAction, t: number) {
  const d = caseTiming
  if (action === 'close') {
    return {
      phase:
        t < d.shut
          ? 'closing'
          : t < d.locked
            ? 'locking'
            : t < d.sealed
              ? 'charging'
              : 'sealed',
      pressure: ease(t, d.locked, d.sealed),
      valve: 0,
      ventTime: -1,
      latch: 1 - ease(t, d.shut, d.locked),
      lift: 1 - ease(t, 0.12, d.shut),
    } as const
  }
  const progress = Math.min(1, Math.max(0, (t - d.vent) / (d.equal - d.vent)))
  const floor = Math.exp(-3.6)
  return {
    phase:
      t < d.equal
        ? 'venting'
        : t < d.unlocked
          ? 'unlocking'
          : t < d.open
            ? 'opening'
            : 'open',
    pressure: (Math.exp(-3.6 * progress) - floor) / (1 - floor),
    valve: ease(t, 0.32, d.vent) * (1 - ease(t, d.equal - 0.19, d.equal)),
    ventTime: t - d.vent,
    latch: ease(t, d.equal, d.unlocked),
    lift: ease(t, d.unlocked, d.open),
  } as const
}

export type CasePose = ReturnType<typeof casePose>
export class CaseCycle {
  action: CaseAction = 'close'
  time = caseTiming.sealed
  pose: CasePose = casePose(this.action, this.time)
  get busy() {
    return this.pose.phase !== 'open' && this.pose.phase !== 'sealed'
  }
  get opened() {
    return this.pose.phase === 'open'
  }
  start() {
    if (this.busy) return false
    this.action = this.opened ? 'close' : 'open'
    this.time = 0
    this.pose = casePose(this.action, 0)
    return true
  }
  step(dt: number) {
    if (!this.busy || dt <= 0) return
    const duration =
      this.action === 'open' ? caseTiming.open : caseTiming.sealed
    this.time = duration - this.time <= dt + 1e-9 ? duration : this.time + dt
    this.pose = casePose(this.action, this.time)
  }
  reset() {
    this.action = 'close'
    this.time = caseTiming.sealed
    this.pose = casePose(this.action, this.time)
  }
}

import { route, type Leg } from './network.ts'

// Scheduled stop from wheel stop to traction. Passenger obstruction
// and assisted boarding can extend it without moving the track clock.
const slideStart = 0.36,
  slideDuration = 1.38,
  closingTime = 1.86,
  throughDwell = 19
const passFraction = 0.88
export const stationSeconds = slideStart + slideDuration * passFraction + throughDwell + closingTime
export const pitch = 16.8
export const centers = [-1.5, -0.5, 0.5, 1.5].map((i) => i * pitch)
export const doorSpacing = 4.52
export const portals = centers.flatMap((x) => [x - doorSpacing, x + doorSpacing])
export const opening = 0.952
export const wall = 1.64,
  edge = 1.72,
  otherTrack = -5.34
export const edgeBar = 2.06
export const deckHalf = 46
export const carriageEnd = 2 * pitch
export const columns = Array.from({ length: 11 }, (_, i) => (i - 5) * 8.4)
export const standX = -35.2,
  standZ = 5.78
export type Position = { x: number; z: number }
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export function ramp(x: number) {
  const u = clamp(x)
  return u * u * (3 - 2 * u)
}
export const nearestDoor = (x: number) =>
  portals.reduce((a, b) => (Math.abs(x - a) < Math.abs(x - b) ? a : b))
export const carAt = (x: number) => Math.min(4, Math.max(1, Math.floor(x / pitch + 2) + 1))

// Smooth traction and braking with continuous acceleration. The first and
// last halves have matching velocity integrals, including short hops.
export function schedule(length: number) {
  const peak = Math.min(62, Math.sqrt(length * 0.95))
  const rise = peak / 0.95,
    coast = Math.max(0, length / peak - rise),
    duration = 2 * rise + coast
  function sample(seconds: number) {
    const t = Math.min(duration, Math.max(0, seconds))
    const decel = t > rise + coast
    const u = clamp((decel ? duration - t : t) / rise)
    const travel = peak * rise * u * u * u * (1 - 0.5 * u)
    return {
      distance: t < rise ? travel : decel ? length - travel : peak * (t - rise * 0.5),
      speed: peak * ramp(u),
      decel,
    }
  }
  return { peak, duration, sample }
}

// Collision and the shoulder camera use the same eight physical apertures.
// The threshold is never walkable unless the vehicle is docked and the
// corresponding pair of sliding leaves is sufficiently far apart.
export function platformClear(x: number, z: number, r: number, door: number, eye?: number) {
  const camera = eye !== undefined
  if (camera && eye! < 0.08) return false
  if (z > edge + r) {
    if (z > 10.26 - r || Math.abs(x) > deckHalf - r) return false
    const dx = Math.abs(x - 8.4 * Math.round(x / 8.4))
    if (Math.abs(x) < 43.5 && Math.hypot(dx, z - 8.28) < 0.37 + r) return false
    if (
      Math.abs(x) < 43.5 &&
      Math.abs(dx - 4.2) < 2.08 + r &&
      z > 8.04 - r &&
      z < 9.55 + r &&
      (!camera || eye! < 1.29)
    )
      return false
    if (Math.abs(x) < 3.55 + r && z > 7.9 - r) return false
    return true
  }
  if (Math.abs(x) > carriageEnd - 0.94 - r || z < -wall + r + 0.1 || (camera && eye! > 2.48 - r))
    return false
  const doorCenter = nearestDoor(x)
  if (z >= wall - 0.155 - r) {
    return (
      door > 0.01 && Math.abs(x - doorCenter) < opening * door - 0.065 - r && (!camera || eye! < 2.19 - r)
    )
  }
  const cx = x - centers[carAt(x) - 1]
  if (Math.abs(cx) > pitch / 2 - 0.48 - r && Math.abs(z) > 0.857 - r) return false
  if (Math.abs(z) > 0.884 - r && (!camera || eye! < 1.22)) {
    const atSeat = Math.abs(cx) < doorSpacing - 1.41 + r || Math.abs(cx) > doorSpacing + 1.41 - r
    if (atSeat) return false
  }
  if (
    Math.abs(z) > 0.874 - r &&
    Math.abs(Math.abs(cx) - doorSpacing) > 1.08 - r &&
    Math.abs(Math.abs(cx) - doorSpacing) < 1.19 + r
  )
    return false
  return true
}

export type EventName = 'opening' | 'lastCall' | 'closing' | 'depart' | 'arrival' | 'hold' | 'passing'
export type Phase = 'arriving' | 'boarding' | 'closing' | 'running' | 'leaving' | 'waiting'
export class RailService {
  phase: Phase = 'arriving'
  age = 0
  door = 0
  x = 4.61
  distance = 0
  speed = 0
  dwell = 25
  traveller = false
  private warned = false
  private holding = false
  private stopped = 0
  private arrived = false
  leg: Leg
  trip: ReturnType<typeof schedule>
  emit: (event: EventName) => void

  constructor(leg: Leg, onEvent: (event: EventName) => void = () => {}) {
    this.leg = leg
    this.trip = schedule(leg.distance)
    this.emit = onEvent
    this.age = approachTime - 3.1
    this.x = 0.48 * 3.1 ** 2
  }
  // Retain door phase and dwell if a passenger picks the other direction.
  retarget(leg: Leg) {
    this.leg = leg
    this.trip = schedule(leg.distance)
  }
  get canPass() {
    return this.phase === 'boarding' && this.door > ramp(passFraction)
  }
  get eta() {
    return this.phase === 'running' ? Math.ceil(this.trip.duration - this.age) : 0
  }
  get blocked() {
    return this.holding
  }
  get canSkip() {
    return this.phase === 'running' && this.age > 1.4 && this.eta > 6
  }
  get secondsToStop() {
    if (this.phase === 'leaving') return Math.ceil(clearTime + interval + approachTime - this.age)
    if (this.phase === 'waiting') return Math.ceil(interval + approachTime - this.age)
    if (this.phase === 'arriving') return Math.ceil(approachTime - this.age)
    return 0
  }
  private begin(phase: Phase) {
    this.phase = phase
    this.age = 0
    if (phase === 'arriving') this.x = 0.48 * approachTime ** 2
    if (phase === 'boarding') {
      this.x = this.speed = this.distance = this.door = 0
      this.dwell = 25
      this.warned = this.holding = false
      this.emit('opening')
    }
  }
  step(dt: number, p: Position, guided = false) {
    if (!(dt > 0)) return
    this.age += dt
    const inside = p.z < wall - 0.56
    const gap = inThreshold(p)
    if (this.phase === 'arriving') {
      const remaining = Math.max(0, approachTime - this.age)
      this.x = 0.48 * remaining ** 2
      this.speed = 0.96 * remaining
      if (!remaining) this.begin('boarding')
    } else if (this.phase === 'boarding') {
      this.door = ramp((this.age - slideStart) / slideDuration)
      if (!this.canPass) return
      if (gap || guided) {
        this.dwell = Math.max(this.dwell, 3.8)
        this.stopped += dt
        if (!this.holding && gap && !guided && this.stopped > 1.5) {
          this.holding = true
          this.emit('hold')
        }
        return
      }
      this.holding = false
      this.stopped = 0
      if (!inside) this.arrived = false
      if (inside && !this.arrived) this.dwell = Math.min(this.dwell, 5.25)
      this.dwell -= dt
      if (this.dwell <= 2.65 && !this.warned) {
        this.warned = true
        this.emit('lastCall')
      }
      if (this.dwell <= 0) {
        this.traveller = inside
        this.door = 1
        this.begin('closing')
        this.emit('closing')
      }
    } else if (this.phase === 'closing') {
      if (gap) {
        this.age = slideStart + slideDuration * Math.max(0, 1 - this.age / slideDuration)
        this.phase = 'boarding'
        this.dwell = 4.8
        this.warned = false
        this.emit('hold')
        return
      }
      this.door = 1 - ramp(this.age / slideDuration)
      if (this.age >= closingTime) {
        this.door = 0
        this.begin(this.traveller ? 'running' : 'leaving')
        this.emit('depart')
      }
    } else if (this.phase === 'running') {
      const sample = this.trip.sample(this.age)
      this.speed = sample.speed
      this.distance = sample.distance
      if (this.age >= this.trip.duration) {
        this.leg = route(this.leg.line, this.leg.end, this.leg.dir)
        this.trip = schedule(this.leg.distance)
        this.begin('boarding')
        this.traveller = false
        this.arrived = true
        this.dwell = throughDwell
        this.emit('arrival')
      }
    } else if (this.phase === 'leaving') {
      this.x = -0.57 * this.age ** 2
      this.speed = 1.14 * this.age
      if (this.age >= clearTime) {
        this.begin('waiting')
        this.emit('passing')
      }
    } else if (this.phase === 'waiting' && this.age >= interval) this.begin('arriving')
  }
}
const approachTime = 21,
  clearTime = 19,
  interval = 3
export function inThreshold(p: Position) {
  return p.z >= wall - 0.56 && p.z <= edge + 0.53 && Math.abs(nearestDoor(p.x) - p.x) < opening + 0.38
}

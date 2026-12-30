import { lakeLiftX, liftHalfDepth, liftZ, platformZ } from '../plan.ts'
import { floorAt } from '../walk.ts'
import { dispatch } from './grid.ts'
import {
  locationAt,
  deckX,
  parkStops,
  ringHeight,
  ringLines,
  route,
  turnRadius,
  type Leg,
  type Stop,
} from './network.ts'
import {
  inThreshold,
  nearestDoor,
  platformClear,
  RailService,
  ramp,
  wall,
  type Position,
  type EventName,
} from './service.ts'

export const groundDoor = liftZ - liftHalfDepth
export const deckDoor = liftZ + liftHalfDepth
export const openingHalfWidth = 1.54
export const liftTravel = 7.4
const stops = [parkStops[1], parkStops[2]]
export const liftCenter = (s: Stop) => (s.id === 'lake' ? lakeLiftX : 0)
export const liftStop = (s: Stop) => stops.includes(s)

export class Lift {
  readonly stop: Stop
  readonly x: number
  readonly bottom: number
  height: number
  door = 1
  phase: 'open' | 'closing' | 'riding' | 'opening' = 'open'
  top: boolean
  private elapsed = 0
  constructor(stop: Stop, top = false) {
    this.stop = stop
    this.x = liftCenter(stop)
    this.bottom = floorAt(this.x, liftZ)
    this.top = top
    this.height = top ? ringHeight : this.bottom
  }
  get descending() {
    return this.phase === 'opening' ? !this.top : this.top
  }
  atLanding(top: boolean) {
    return this.top === top && this.phase === 'open'
  }
  inside(p: Position) {
    return (
      Math.abs(p.x - this.x) < openingHalfWidth - 0.34 && Math.abs(p.z - liftZ) < liftHalfDepth - 0.58
    )
  }
  request(top: boolean) {
    if (this.phase !== 'open' || top === this.top) return false
    this.phase = 'closing'
    this.elapsed = 0
    return true
  }
  tick(dt: number, blocked = false) {
    if (this.phase === 'open') return
    this.elapsed += dt
    if (this.phase === 'closing') {
      if (blocked) {
        this.elapsed = (1 - this.elapsed / 0.94) * 0.94
        this.phase = 'opening'
        return
      }
      this.door = 1 - ramp(this.elapsed / 0.94)
      if (this.elapsed >= 0.94) {
        this.elapsed = 0
        this.phase = 'riding'
      }
    } else if (this.phase === 'riding') {
      const f = ramp(this.elapsed / liftTravel)
      this.height = this.bottom + (ringHeight - this.bottom) * (this.top ? 1 - f : f)
      if (this.elapsed >= liftTravel) {
        this.elapsed = 0
        this.top = !this.top
        this.phase = 'opening'
      }
    } else {
      this.door = ramp(this.elapsed / 0.94)
      if (this.elapsed >= 0.94) {
        this.door = 1
        this.phase = 'open'
      }
    }
  }
  // Only one end opens at a landing. Keep the camera in front of the rear
  // glass and handrail as its boom extends again on the first step out.
  clear(x: number, z: number, r: number, top: boolean, eye?: number) {
    if (!this.atLanding(top)) return false
    const outward = (z - liftZ) * (top ? 1 : -1)
    if (outward < -1.76 + r) return false
    const doorway = outward > 1.69 - r
    if (eye === undefined) return Math.abs(x - this.x) < openingHalfWidth - r
    const h = eye - this.height
    return (
      h > r &&
      h < (doorway ? 2.69 : 3.03) - r &&
      Math.abs(x - this.x) < (doorway ? openingHalfWidth : 2.11) - r
    )
  }
}

export type TripEvent = EventName | 'liftStart' | 'liftStop'
const gap = (p: Position, q: Position) => Math.hypot(q.x - p.x, q.z - p.z)
export class Journey {
  readonly local: Position = { x: 0, z: 0 }
  readonly person: Position
  readonly lifts: Lift[]
  readonly queue: Position[] = []
  service: RailService
  deck: boolean
  lift?: Lift
  waiting = false
  choosing = false
  destination?: Stop
  private reservation?: { leg: Leg; to: Stop; lift: Lift }
  private started = false
  // The default platform action calls a through service. Only the
  // explicit sightseeing ticket uses the local timetable.
  boardDirect() {
    const k = this.leg
    return this.changeService(k.path ? k : dispatch(k.line, k.start, k.end, k.facing), k.end)
  }
  private enter?: Lift
  private express = false
  private notify: (event: TripEvent) => void
  constructor(leg: Leg, player: Position, atStation: boolean, notify: (event: TripEvent) => void) {
    this.notify = notify
    this.person = player
    this.service = new RailService(leg, notify)
    this.deck = atStation
    this.lifts = stops.map((s) => new Lift(s, atStation && leg.start === s))
    this.updateLocal()
  }
  get leg() {
    return this.service.leg
  }
  get calledLift() {
    return this.enter
  }
  get position() {
    return locationAt(this.leg, this.service.distance)
  }
  get center() {
    // A change between axial and orbital tracks must never rebase a
    // passenger on the other coordinate, even for a single frame.
    return deckX(this.position.s * turnRadius)
  }
  get floor() {
    return this.lift?.height ?? (this.deck ? this.position.h : floorAt(this.person.x, this.person.z))
  }
  get station() {
    return this.lifts.find((l) => l.stop === this.leg.start)
  }
  get train() {
    return this.deck && this.local.z < wall - 0.56
  }
  get platform() {
    return this.deck && !this.train && !inThreshold(this.local)
  }
  get guided() {
    return !!(this.queue.length || this.enter || this.waiting || this.reservation)
  }
  get accelerated() {
    return this.express
  }
  speedUp() {
    this.express = this.service.canSkip && !this.express
  }
  get exitZone() {
    return this.platform && Math.abs(this.local.x) < 2.05 && this.local.z > 7.32
  }
  get nearLift() {
    return this.lifts.find(
      (l) =>
        Math.abs(this.person.x - l.x) < 3.45 &&
        this.person.z > 41.35 &&
        (this.person.z < groundDoor ||
          (Math.abs(this.person.x - l.x) < openingHalfWidth && this.person.z < deckDoor)) &&
        (!this.deck || l === this.station),
    )
  }
  private updateLocal() {
    this.local.x = this.center - this.person.x
    this.local.z = platformZ - this.person.z
  }
  cancel() {
    this.reservation = undefined
    this.choosing = this.train && this.service.canPass
    this.destination = undefined
    this.started = false
    this.queue.length = 0
    this.enter = undefined
    this.waiting = false
  }
  reserve(leg: Leg, to: Stop, walk: Position[]) {
    if (this.lift) return false
    if (this.deck) return this.changeService(leg, to)
    const lift = this.lifts.find((l) => l.stop === leg.start)
    if (!lift) return false
    this.cancel()
    this.queue.push(...walk)
    this.reservation = { leg, to, lift }
    return true
  }
  changeService(leg: Leg, destination?: Stop) {
    if (
      this.lift ||
      (this.deck &&
        (leg.start !== this.leg.start ||
          leg.line !== this.leg.line ||
          (!this.platform && !(this.train && this.service.canPass && leg.path && destination))))
    )
      return false
    this.cancel()
    if (leg.start === this.leg.start && leg.line === this.leg.line) this.service.retarget(leg)
    else this.service = new RailService(leg, this.notify)
    this.updateLocal()
    this.destination = destination
    if (destination) this.choosing = false
    if (destination && !this.train) {
      if (this.service.canPass) this.cross()
      else this.waiting = true
    }
    return true
  }
  clear(x: number, z: number, r: number, eye?: number) {
    if (this.lift)
      return (
        eye !== undefined &&
        eye > this.lift.height + 0.035 &&
        eye < this.lift.height + 3.03 &&
        Math.abs(z - liftZ) < 1.825 - r &&
        Math.abs(x - this.lift.x) < 2.11 - r
      )
    if (this.deck) {
      const u = this.center - x,
        v = platformZ - z
      if (this.station && Math.abs(u) < 1.91 - r && v > 6.3) {
        if (z < deckDoor + r) return this.station.clear(x, z, r, true, eye)
        return true
      }
      return platformClear(u, v, r, this.service.door, eye === undefined ? undefined : eye - this.floor)
    }
    for (const l of this.lifts) {
      if (Math.abs(x - l.x) < 1.98 && z > groundDoor - r && z < deckDoor + 0.28)
        return l.clear(x, z, r, false, eye)
    }
    return undefined
  }
  joinLift(l: Lift) {
    this.cancel()
    if (!this.deck && this.leg.start !== l.stop)
      this.changeService(route(ringLines[3], l.stop, l.stop.id === 'lake' ? -1 : 1))
    this.enter = l
    l.request(this.deck)
    if (
      l.inside(this.person) ||
      (!this.deck && Math.abs(this.person.x - l.x) < 1.05 && this.person.z > groundDoor - 0.95)
    )
      return
    if (this.deck) {
      if (this.local.z > 6.1 && Math.abs(this.local.x) > 1.45)
        this.queue.push({ x: this.person.x, z: platformZ - 5.55 })
      if (Math.abs(this.local.x) > 0.22) this.queue.push({ x: l.x, z: platformZ - 5.55 })
    }
    this.queue.push({ x: l.x, z: this.deck ? deckDoor + 1.15 : groundDoor - 1.12 })
  }
  cross() {
    this.waiting = false
    const x = this.center - nearestDoor(this.local.x)
    if (this.platform) {
      if (this.local.z > 6.25) this.queue.push({ x: this.person.x, z: platformZ - 5.72 })
      this.queue.push({ x, z: platformZ - 3.35 }, { x, z: platformZ }, { x: x + 0.78, z: platformZ })
    } else {
      this.destination = undefined
      if (this.train && Math.abs(this.local.z) > 0.37) this.queue.push({ x: this.person.x, z: platformZ })
      this.queue.push({ x, z: this.train ? platformZ : this.person.z }, { x, z: platformZ - 4.45 })
    }
  }
  waypoint() {
    while (this.queue.length && gap(this.person, this.queue[0]) < 0.055) this.queue.shift()
    if (this.queue.length) return this.queue[0]
    if (this.reservation && !this.enter && !this.lift) {
      const ticket = this.reservation
      if (this.deck) {
        this.changeService(ticket.leg, ticket.to)
        return this.queue[0]
      }
      this.joinLift(ticket.lift)
      this.reservation = ticket
      if (this.queue.length) return this.queue[0]
    }
    const l = this.enter
    if (!l || !l.atLanding(this.deck)) return
    const center = { x: l.x, z: liftZ }
    if (gap(this.person, center) > 0.12) return center
    if (!l.inside(this.person) || !l.request(!this.deck)) return
    this.enter = undefined
    this.lift = l
    this.notify('liftStart')
  }
  step(dt: number, carry: (dx: number, dy: number) => void) {
    this.updateLocal()
    const x = this.center,
      height = this.floor
    const rider = this.train
    const insideRail = this.deck && !this.lift
    if (!this.service.canSkip) this.express = false
    // Advance the same trajectory, including the final slow approach.
    const factor = this.express ? Math.min(20, 2 + this.service.eta * 0.15) : 1
    this.service.step(
      dt * factor,
      insideRail ? this.local : { x: 0, z: 5 },
      insideRail && (this.choosing || (this.queue.length > 0 && this.local.z < 6.2)),
      true,
    )
    if (rider && (this.center !== x || this.floor !== height)) carry(this.center - x, this.floor - height)
    if (this.waiting && this.service.canPass) this.cross()
    // A full-circuit ticket names the boarding stop as its destination.
    // It is valid for alighting only once the train has actually left it.
    if (this.service.phase === 'running') this.started = true
    if (this.started && this.destination === this.leg.start && this.train && this.service.canPass) {
      this.cross()
    }
    for (const l of this.lifts) {
      const old = l.height
      const blocked = this.lift === l && !l.inside(this.person)
      l.tick(dt, blocked)
      if (l === this.lift) {
        carry(0, l.height - old)
        if (l.phase === 'open') {
          this.lift = undefined
          this.deck = l.top
          this.queue.push({ x: l.x, z: l.top ? platformZ - 5.7 : groundDoor - 2.75 })
          this.notify('liftStop')
        }
      }
    }
    this.updateLocal()
  }
  moved() {
    const aboard = this.train
    this.updateLocal()
    // Someone who walks in without a booking can choose from the cabin
    // without the doors closing on a countdown for a default destination.
    if (!this.train) this.choosing = false
    else if (!aboard && !this.guided && !this.destination && this.service.canPass) this.choosing = true
    // Moving through the carriage does not forfeit a planned destination.
    // Walking out at an earlier stop does.
    if (this.started && this.destination && this.platform && !this.guided) this.cancel()
  }
}

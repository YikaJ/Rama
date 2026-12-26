import { MathUtils, Vector3 } from 'three'
import {
  deck,
  crewDoor,
  inDoorway,
  radius,
  type GateId,
  type Walker,
} from './layout'
import { actions, doorStroke } from './sequence'
import { travel } from './airlockDrive'

const definitions = {
  outer: {
    name: '登艇舱门',
    label: '01R',
    open: actions.boarding.seconds,
    close: actions.closing.seconds,
  },
  inner: { name: '气闸内门', label: '内门', open: 0.84, close: 0.84 },
  cockpit: { name: '驾驶舱门', label: '驾驶舱', open: 0.86, close: 0.86 },
}

export class DoorActuator<Id extends string = string> {
  readonly id: Id
  readonly spec: { name: string; label: string; open: number; close: number }
  private readonly obstructed: (p: Walker) => boolean
  amount = 0
  private goal = 0
  constructor(
    id: Id,
    spec: DoorActuator['spec'],
    obstructed: (p: Walker) => boolean,
  ) {
    this.id = id
    this.spec = spec
    this.obstructed = obstructed
  }
  get busy() {
    return this.amount !== this.goal
  }
  get open() {
    return this.amount === 1 && this.goal === 1
  }
  get opening() {
    return this.goal === 1
  }
  get duration() {
    return this.opening ? this.spec.open : this.spec.close
  }
  get progress() {
    return this.opening ? this.amount : 1 - this.amount
  }
  get status() {
    if (!this.busy) return this.open ? '关闭' : '开启'
    if (this.id === 'outer' && this.amount < 0.26)
      return this.opening ? '解锁中' : '锁紧中'
    return this.opening ? '开门中' : '关门中'
  }
  start(p: Walker) {
    if (this.busy || this.obstructed(p)) return false
    this.goal = this.open ? 0 : 1
    return true
  }
  step(dt: number) {
    if (!this.busy || dt <= 0) return
    const delta = dt / this.duration
    if (Math.abs(this.amount - this.goal) <= delta + 1e-9)
      this.amount = this.goal
    else this.amount += this.opening ? delta : -delta
  }
  reset(open = false) {
    this.goal = this.amount = Number(open)
  }
}

export class PassageDoor extends DoorActuator<GateId> {
  constructor(id: GateId) {
    super(id, definitions[id], (p) => inDoorway(id, p.x, p.z, radius))
  }
}

export function passageDoors() {
  const outer = new PassageDoor('outer'),
    inner = new PassageDoor('inner'),
    cockpit = new PassageDoor('cockpit')
  const all = [outer, inner, cockpit]
  function reset(prior?: GateId | 'cargo') {
    outer.reset(prior === 'inner' || prior === 'cockpit' || prior === 'cargo')
    inner.reset(prior === 'cockpit' || prior === 'cargo')
    cockpit.reset()
  }
  return {
    outer,
    inner,
    cockpit,
    all,
    reset,
    busy: () => all.some((door) => door.busy),
  }
}
export type PassageDoors = ReturnType<typeof passageDoors>

export type DoorTarget = {
  door: PassageDoor
  anchor: Vector3
  marker: Vector3
  reachable: boolean
}

// Select the face of the actual door bordering the player's compartment.
// Locked 01L and the sealed freight bulkhead have no action. A passage that
// is closed still has a control on its other side.
export function doorSelector(gates: PassageDoors) {
  const target: DoorTarget = {
    door: gates.outer,
    anchor: new Vector3(),
    marker: new Vector3(),
    reachable: false,
  }
  function pick(
    door: PassageDoor,
    p: Walker,
    near: boolean,
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
  ) {
    target.door = door
    target.reachable = near && !inDoorway(door.id, p.x, p.z, radius)
    // Anchor on the jamb so it is still present when the leaf retracts.
    target.anchor.set(x + dx, y, z + dz)
    const retract = MathUtils.smoothstep(door.amount, 0, 0.4)
    // Favour the control side. A centre pin would be hidden by the head
    // in the narrow companionway when approaching from above.
    const offset = 0.64 + 0.36 * retract
    target.marker.set(
      x + dx * offset,
      y + 0.75 - 0.2 * retract,
      z + dz * offset,
    )
    return target
  }
  function select(p: Walker, yaw: number) {
    const { x, z } = p,
      dz = z - deck.z
    const vx = -Math.sin(yaw),
      vz = -Math.cos(yaw)
    const { outer, inner, cockpit } = gates
    if (Math.abs(dz) < 1.07) {
      if (x >= 3.62 + radius && vx < -0.24)
        return pick(outer, p, x <= 5.63, 3.55, -0.49, deck.z, 0, -0.846)
      if (x >= 0.273 + radius && x <= 2.66 - radius) {
        if (vx > 0.23)
          return pick(outer, p, true, 2.387, -0.327, deck.z, 0, 0.77)
        if (vx < -0.23)
          return pick(inner, p, true, 1.315, -0.327, deck.z, 0, -0.77)
      }
      if (x > 2.66 - radius && x < 3.62 + radius && vx < -0.23 && outer.open)
        return pick(inner, p, false, 1.315, -0.327, deck.z, 0, -0.77)
      if (x < 0.65 && vz < -0.4 && inner.open)
        return pick(cockpit, p, false, 0, 1.15, crewDoor.back, 0.535, 0)
      return undefined
    }
    if (Math.abs(x) > 1.03) return undefined
    if (dz > 1.07) {
      // Rear face of the transfer shutter, reached from the cargo aisle.
      if (vz < -0.6)
        return pick(inner, p, dz <= 2.39, 0, -0.44, deck.z + 1.0, 0.76, 0)
      return undefined
    }
    if (z <= crewDoor.foreLimit - radius) {
      if (vz > 0.2)
        return pick(cockpit, p, true, 0, 1.17, crewDoor.front, -0.535, 0)
      return undefined
    }
    if (vz < -0.26 && z >= crewDoor.aftLimit + radius)
      return pick(cockpit, p, z <= -10.72, 0, 1.15, crewDoor.back, 0.535, 0)
    if (vz > 0.3 && dz < -1.07 && dz > -3.44)
      return pick(inner, p, -dz <= 2.37, 0, -0.44, deck.z - 1.0, -0.76, 0)
    return undefined
  }
  return select
}

// Two visible regions are enough for a sliding pair, a lift or a single
// plug. Upload in ship coordinates to the same depth pass as cargo focus.
export function doorField() {
  const min = [new Vector3(), new Vector3()],
    max = [new Vector3(), new Vector3()]
  const state = { min, max, active: 0 }
  const box = (
    i: number,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
  ) => {
    min[i].set(x - a, y - b, z - c)
    max[i].set(x + a, y + b, z + c)
  }
  function update(target?: DoorTarget) {
    state.active = target ? (target.reachable ? 2 : 1) : 0
    if (!target) return
    const { door, anchor } = target
    const t = MathUtils.smoothstep(door.amount, 0, 1)
    const z = deck.z
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1
      if (door.id === 'outer') {
        if (door.open) {
          box(
            i,
            anchor.x > 3 ? 3.54 : 2.405,
            -0.35,
            z + s * 0.86,
            anchor.x > 3 ? 0.108 : 0.19,
            1.25,
            0.101,
          )
        } else {
          const { unlock, slide } = doorStroke(door.amount)
          box(
            i,
            3.49 - travel.inward * unlock,
            -0.38,
            z - travel.along * slide,
            0.096,
            1.256,
            0.826,
          )
        }
      } else if (door.id === 'inner') {
        const side = Math.sign(anchor.z - z)
        const branch = Math.abs(anchor.z - z) > 0.8
        if (door.open) {
          if (branch) box(i, s * 1.038, -0.34, z + side, 0.145, 1.24, 0.16)
          else box(i, 1.19, -0.34, z + s * 0.875, 0.245, 1.24, 0.11)
        } else {
          const y = -0.33 + s * 0.645 + (s > 0 ? 1.297 : -1.27) * t
          if (branch) box(i, 0, y, z + side * 0.912, 1.07, 0.632, 0.087)
          else box(i, 0, y, z, 0.261, 0.65, 0.874)
        }
      } else {
        if (door.open) box(i, s * 0.595, 1.16, -12.55, 0.065, 1.04, 0.235)
        else
          box(
            i,
            s * (0.275 + crewDoor.travel * t),
            1.171,
            (crewDoor.front + crewDoor.back) / 2,
            0.276,
            1.055,
            (crewDoor.back - crewDoor.front) / 2 + 0.005,
          )
      }
    }
  }
  return { state, update }
}

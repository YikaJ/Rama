import { travel } from './airlockDrive'
import { updateThrottle } from './instruments'
import * as T from 'three'
import { doors, doorSides } from './doors'
import { doorStroke, type Pose } from './sequence'

// The inspection timeline and port traffic use the same four pivots.
export function landingGear(ship: T.Group) {
  const legs = ship.getObjectByName('landing gear')!
  const base = legs.children.map((leg) => ({ leg, p: leg.position.clone() }))
  return (amount: number) => {
    legs.visible = amount > 0.001
    for (const { leg, p: rest } of base) {
      const folded = 1 - amount
      leg.position.copy(rest)
      leg.position.y += 1.06 * folded
      leg.position.x *= 1 - 0.31 * folded
      leg.rotation.x = Math.sign(rest.z) * folded * 1.45
    }
  }
}
export function rig(ship: T.Group) {
  const gear = landingGear(ship)
  const plugs = doorSides.map((side) => ({
    side,
    door: ship.getObjectByName(side + ' door')!,
    carriage: ship.getObjectByName(side + ' carriage')!,
  }))
  return function apply(p: Pose) {
    for (const { side, door, carriage } of plugs) {
      const { unlock, slide } = doorStroke(p[side])
      door.position.x = -doors[side].sign * travel.inward * unlock
      carriage.position.z = -travel.along * slide
    }
    updateThrottle(ship, p.power)
    gear(p.gear)
    ship.rotation.set(p.pitch, 0, p.roll)
    ship.updateMatrixWorld(true)
  }
}

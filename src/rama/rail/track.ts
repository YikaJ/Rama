import * as T from 'three'
import { Batch, group } from '../kit'
import { platformZ, point, radius } from '../plan'
import { bayLength, level, locationAt, parkHalfAngle, railRadius, ringHeight, type Leg } from './network'
import { otherTrack } from './service'
import { parts, type Palette, graphite, steel, ivory, white } from './palette'

// The play space stays in metres near zero. The camera for the actual
// cylinder is transformed into the moving orthonormal track frame. Local
// -X is always the train's direction, Y points towards the cylinder axis.
export function railFrame(leg: Leg, distance: number, out = new T.Matrix4(), facing = leg.dir) {
  const { s, a, h } = locationAt(leg, distance)
  const angle = s / radius
  const normal = new T.Vector3(-Math.sin(angle), Math.cos(angle), 0)
  const tail = leg.line.ring
    ? new T.Vector3(-Math.cos(angle) * facing, -Math.sin(angle) * facing, 0)
    : new T.Vector3(0, 0, facing)
  const side = new T.Vector3().crossVectors(tail, normal)
  const center = new T.Vector3(...point(s, a, h)).addScaledVector(side, -otherTrack * 0.5)
  return out.makeBasis(tail, normal, side).setPosition(center)
}

// The park is a level deck between two lift heads. At the first head the
// rail slopes down, at the second it slopes up by exactly the same angle.
function aboutLanding(out: T.Matrix4, x: number, angle: number) {
  const s = Math.sin(angle),
    h = 1 - Math.cos(angle)
  return out.makeRotationZ(angle).setPosition(x * h + ringHeight * s, ringHeight * h - x * s, 0)
}
export const parkToShip = aboutLanding(new T.Matrix4(), 0, parkHalfAngle)

// Ground, moving cabin and rail are coordinate frames in the same cylinder.
// The rider keeps a small, upright space around their feet. Only this basis
// changes as the cabin rises, so no rig, station or camera must be respawned.
export function trackSpace() {
  const ship = new T.Matrix4(),
    park = new T.Matrix4(),
    guide = new T.Matrix4()
  const anchor = new T.Matrix4(),
    flip = new T.Matrix4().makeScale(-1, 1, -1)
  const inverse = new T.Matrix4()
  function update(leg: Leg, distance: number, center: number, lift: number) {
    railFrame(leg, distance, anchor, 1)
    const height = level(leg.line)
    if (lift === 1) {
      ship.multiplyMatrices(anchor, flip.setPosition(center, -height, platformZ))
      park.copy(ship).invert().multiply(parkToShip)
      guide.makeScale(-1, 1, -1).setPosition(center, height, platformZ)
    } else {
      const angle = (center === 0 ? -1 : 1) * parkHalfAngle
      aboutLanding(park, center, -angle * lift)
      ship.multiplyMatrices(parkToShip, inverse.copy(park).invert())
      guide.multiplyMatrices(inverse.copy(ship).invert(), anchor)
    }
  }
  return { ship, park, guide, update }
}

export function trackFrame(group: T.Group, x: number, curved: boolean) {
  // Each 92 m platform is level in its own tangent plane.
  const theta = curved ? x / railRadius : 0
  group.rotation.z = theta
  group.position.x = curved ? railRadius * Math.sin(theta) : x
  group.position.y = railRadius * (1 - Math.cos(theta))
}
export function guideway(root: T.Group, m: Palette, leg: Leg) {
  const parent = group(root)
  const { ring } = leg.line
  const height = level(leg.line)
  const structure = parts(m)
  const dark = new Batch(m.bar, m.rubber)
  const { shell, metal, lit } = structure
  const skids = new Batch(m.bar, m.dark)
  const concrete = new Batch(m.bar, m.stone)
  for (let i = -45; i <= 45; i++) {
    const span = ring ? bayLength : 28
    const d = i * span
    const angle = ring ? d / railRadius : 0
    const x = ring ? railRadius * Math.sin(angle) : d,
      y = railRadius * (1 - Math.cos(angle))
    // Stagger the piers by half a bay to clear the elevator sightline.
    const below = height * 0.5 + 1.69
    const pierAngle = ring ? (d + span / 2) / railRadius : 0
    const px = ring ? railRadius * Math.sin(pierAngle) : d + 14
    const py = ring ? railRadius * (1 - Math.cos(pierAngle)) : 0
    concrete.add(
      px + below * Math.sin(pierAngle),
      py - below * Math.cos(pierAngle),
      otherTrack * 0.5,
      1.172,
      height - 1.67,
      2.3,
      0xb2b5b2,
      0,
      pierAngle,
    )
    concrete.add(px, py - 3, otherTrack * 0.5, 1.764, 1.95, 10.34, 0xc4c5bf, 0, pierAngle)
    dark.add(x, y - 1.823, otherTrack * 0.5, 28.06, 0.586, 10.396, 0x415361, 0, angle)
    shell.add(x, y - 1.639, otherTrack * 0.5, 28.06, 0.362, 10.51, ivory, 0, angle)
    for (const side of [-1, 1]) {
      const z = side === 1 ? 0 : otherTrack
      dark.add(x, y - 1.42, z, 28.04, 0.149, 3.84, 0x263849, 0, angle)
      for (const s of [-1, 1]) {
        dark.add(x, y - 1.212, z + 0.89 * s, 28.08, 0.255, 0.25, 0x4d6571, 0, angle)
        metal.add(x, y - 1.053, z + 0.89 * s, 28.04, 0.078, 0.201, 0xaebcc8, 0, angle)
        lit.add(x, y - 1.134, z + s * 1.025, 27.92, 0.032, 0.042, 0xa2ddd9, 0, angle)
      }
      concrete.add(x, y - 1.257, z + side * 2.374, 28.02, 0.788, 0.24, 0xb5bfbc, 0, angle)
      metal.add(x, y - 0.916, z + side * 2.355, 27.97, 0.123, 0.235, 0x768386, 0, angle)
      lit.add(x, y - 1.221, z + side * 2.526, 27.94, 0.081, 0.059, 0xf9d38b, 0, angle)
      for (let n = -2; n <= 2; n++) {
        metal.add(
          x + n * 5.6,
          y - 1.084 + n * 5.6 * Math.sin(angle),
          z + side * 1.988,
          0.438,
          0.176,
          0.127,
          steel,
          0,
          angle,
        )
      }
      if (Math.abs(i) < 12)
        for (let k = -17; k < 18; k++) {
          skids.add(
            x + k * 0.8,
            y - 1.326 + k * 0.8 * Math.sin(angle),
            z,
            0.217,
            0.142,
            3.335,
            0x606266,
            0,
            angle,
          )
        }
    }
    metal.add(x, y - 0.899, otherTrack * 0.5, 28.084, 0.629, 0.212, 0x465461, 0, angle)
    lit.add(x, y - 0.556, otherTrack * 0.5, 25.1, 0.017, 0.118, 0x99e4ef, 0, angle)
  }
  dark.build(parent)
  skids.build(parent)
  concrete.build(parent)
  structure.build(parent, false)
  // Repeating tie sections advance in the opposite direction to the car.
  return (distance: number) => trackFrame(parent, distance % (ring ? bayLength : 28), ring)
}

export function distantStation(parent: T.Group, m: Palette, height: number) {
  const frame = group(parent),
    b = parts(m)
  for (const d of [1, -1]) {
    const z = otherTrack * 0.5 + d * 8.89
    b.shell.add(0, -0.53, z, 92, 1.11, 9.13, ivory)
    b.shell.add(0, 5.25, z - d * 0.74, 92, 0.42, 10.2, ivory)
    b.dark.add(0, 0.68, z + 4 * d, 92, 1.29, 0.1, steel)
    b.lit.add(0, 4.95, z - 5.74 * d, 92, 0.087, 0.14, white)
    b.dark.add(0, 2.37, z + 2.99 * d, 6.8, 4.75, 2.45, graphite)
    for (let j = -5; j <= 5; j++) {
      b.shell.add(8.4 * j, 2.51, z + 2 * d, 0.63, 5.24, 0.78, ivory)
      b.dark.add(8.4 * j, -height * 0.5, z, 1.33, height, 1.31, steel)
    }
  }
  b.build(frame, false)
  return frame
}

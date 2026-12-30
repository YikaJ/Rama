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
  const { s, a, h, yaw } = locationAt(leg, distance)
  const angle = s / radius
  const normal = new T.Vector3(-Math.sin(angle), Math.cos(angle), 0)
  const heading = yaw ?? (leg.line.ring ? 0 : Math.PI / 2)
  const tangent = Math.cos(heading) * facing
  const tail = new T.Vector3(
    -Math.cos(angle) * tangent,
    -Math.sin(angle) * tangent,
    Math.sin(heading) * facing,
  )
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
    const height = leg.path ? leg.path.at(distance).h : level(leg.line)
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
// Express cars can traverse several decks. Position each strip of track,
// street or platform in the car's frame at its own measured chainage.
// Near either endpoint the guide continues along the station tangent.
export function corridor() {
  let current: Leg, d: number
  const inverse = new T.Matrix4(),
    temp = new T.Matrix4()
  function tangent(out: T.Matrix4, x: number, curved: boolean) {
    const theta = curved ? x / railRadius : 0
    return out
      .makeRotationZ(theta)
      .setPosition(curved ? railRadius * Math.sin(theta) : x, railRadius * (1 - Math.cos(theta)), 0)
  }
  function frame(out: T.Matrix4, x: number) {
    if (!current.path) {
      tangent(out, x, current.line.ring)
      return level(current.line)
    }
    const q = d - x * current.dir
    const end = Math.max(0, Math.min(current.distance, q))
    railFrame(current, end, out, 1).premultiply(inverse)
    const h = current.path.at(end).h
    if (end !== q)
      out.multiply(
        tangent(temp, (end - q) * current.dir, q < 0 ? current.line.ring : current.path.endLine.ring),
      )
    return h
  }
  function place(obj: T.Group, x: number, base?: number) {
    obj.matrixAutoUpdate = false
    const h = frame(obj.matrix, x)
    if (base !== undefined) obj.matrix.multiply(temp.makeTranslation(0, base - h, 0))
    obj.matrixWorldNeedsUpdate = true
  }
  function phase(period: number) {
    const { start, end, line, path, dir, distance } = current
    const origin = line.ring ? (start.s * railRadius) / radius : start.a
    if (!path) return origin + dir * d
    const dest = path.endLine.ring ? (end.s * railRadius) / radius : end.a
    const delta = dest - origin - dir * distance
    // Ease out a fractional repeat before arrival. Replacing the service
    // must not slide an entire block sideways in the last station frame.
    const u = Math.max(0, Math.min(1, (d / distance - 0.13) / 0.74))
    return origin + dir * d + (delta - Math.round(delta / period) * period) * u * u * (3 - 2 * u)
  }
  function update(k: Leg, metres: number) {
    if (current === k && metres === d) return false
    current = k
    d = metres
    railFrame(k, d, inverse, 1).invert()
    return true
  }
  return { update, frame, place, phase }
}
export type Corridor = ReturnType<typeof corridor>

export function guideway(root: T.Group, m: Palette) {
  const parent = group(root)
  const height = ringHeight
  const structure = parts(m)
  const dark = new Batch(m.bar, m.rubber)
  const { shell, metal, lit } = structure
  const skids = new Batch(m.bar, m.dark)
  const concrete = new Batch(m.bar, m.stone)
  const supports = new Batch(m.bar, m.stone)
  for (let i = -45; i <= 45; i++) {
    const x = i * bayLength
    // Supports shared by neighboring bays are centred on the joint.
    const below = height * 0.5 + 1.69
    const px = x + bayLength / 2
    supports.add(px, -below, otherTrack * 0.5, 1.172, height - 1.67, 2.3, 0xb2b5b2)
    supports.add(px, -3, otherTrack * 0.5, 1.764, 1.95, 10.34, 0xc4c5bf)
    dark.add(x, -1.823, otherTrack * 0.5, 28.06, 0.586, 10.396, 0x415361)
    shell.add(x, -1.639, otherTrack * 0.5, 28.06, 0.362, 10.51, ivory)
    for (const side of [-1, 1]) {
      const z = side === 1 ? 0 : otherTrack
      dark.add(x, -1.42, z, 28.04, 0.149, 3.84, 0x263849)
      for (const s of [-1, 1]) {
        dark.add(x, -1.212, z + 0.89 * s, 28.08, 0.255, 0.25, 0x4d6571)
        metal.add(x, -1.053, z + 0.89 * s, 28.04, 0.078, 0.201, 0xaebcc8)
        lit.add(x, -1.134, z + s * 1.025, 27.92, 0.032, 0.042, 0xa2ddd9)
      }
      concrete.add(x, -1.257, z + side * 2.374, 28.02, 0.788, 0.24, 0xb5bfbc)
      metal.add(x, -0.916, z + side * 2.355, 27.97, 0.123, 0.235, 0x768386)
      lit.add(x, -1.221, z + side * 2.526, 27.94, 0.081, 0.059, 0xf9d38b)
      for (let n = -2; n <= 2; n++) {
        metal.add(x + n * 5.6, -1.084, z + side * 1.988, 0.438, 0.176, 0.127, steel)
      }
      if (Math.abs(i) < 12)
        for (let k = -17; k < 18; k++) {
          skids.add(x + k * 0.8, -1.326, z, 0.217, 0.142, 3.335, 0x606266)
        }
    }
    metal.add(x, -0.899, otherTrack * 0.5, 28.084, 0.629, 0.212, 0x465461)
    lit.add(x, -0.556, otherTrack * 0.5, 25.1, 0.017, 0.118, 0x99e4ef)
  }
  dark.build(parent)
  skids.build(parent)
  concrete.build(parent)
  const pierMesh = supports.build(parent)
  structure.build(parent, false)
  // Instance grouping is retained for all fittings. Only the 91 bay
  // transforms and the heights of their halfway supports are dynamic.
  const bays = Array.from({ length: 182 }, (_, i) => ({
    x: (i * 0.5 - 45) * bayLength,
    m: new T.Matrix4(),
    h: height,
  }))
  const groups = parent.children.map((item) => {
    const mesh = item as T.InstancedMesh
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const parts = Array.from({ length: mesh.count }, (_, i) => {
      const m = new T.Matrix4()
      mesh.getMatrixAt(i, m)
      const pier = mesh === pierMesh && i % 2 === 0
      const offset = mesh === pierMesh ? 0.5 : 0
      const index = Math.round(m.elements[12] / bayLength - offset) + offset
      const bay = bays[90 + index * 2]
      m.elements[12] -= bay.x
      return { bay, m, pier }
    })
    return { mesh, parts }
  })
  const matrix = new T.Matrix4()
  return (rail: Corridor) => {
    const phase = rail.phase(bayLength) % bayLength
    for (const bay of bays) bay.h = rail.frame(bay.m, bay.x + phase)
    for (const { mesh, parts } of groups) {
      for (let i = 0; i < parts.length; i++) {
        const { bay, m, pier } = parts[i]
        if (pier) {
          m.elements[5] = bay.h - 1.67
          m.elements[13] = -bay.h * 0.5 - 1.69
        }
        mesh.setMatrixAt(i, matrix.multiplyMatrices(bay.m, m))
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }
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

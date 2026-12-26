import * as T from 'three'
import { landingGear } from './motion'
import { paintSkin } from './livery'
import { stencil } from './finish'
import { freightDoor } from '../serviceBay'
import { hullFinish } from '../stationFinish'
import { outline } from './flightDeck'

// A conservative box around the parked shell, gear and hatch. In-flight
// vessels keep the larger swept sphere so visible jets are never clipped.
export const parkedEnvelope = new T.Box3(
  new T.Vector3(-13, -6.1, -21.5),
  new T.Vector3(13, 6.2, 21.5),
)
let cabinShape: T.Group | undefined

// The fully detailed shell remains intact. Drop only enclosed fittings,
// the far-side mechanism and labels smaller than a couple of pixels.
export function exteriorDetails(ship: T.Group) {
  const fittings = ship.getObjectByName('flight deck fittings')!
  let seats = ship.getObjectByName('flight deck outline')
  if (!seats) {
    seats = (cabinShape ??= outline()).clone()
    ship.add(seats)
  }
  const left = ship.getObjectByName('port airlock')!
  const right = ship.getObjectByName('starboard airlock')!
  const interior = [
    'cockpit left',
    'cockpit right',
    'transfer lower',
    'transfer upper',
  ].map((name) => ship.getObjectByName(name)!)
  const markings: T.Mesh[] = []
  ship.traverse((o) => {
    if (o instanceof T.Mesh && o.userData.inscription) markings.push(o)
  })
  const cockpit = new T.Vector3()
  const finish = hullFinish(ship)
  return (eye: T.Vector3, focal: number, pixels: number) => {
    finish(pixels)
    const px =
      (focal * 4.3) / Math.max(1, cockpit.set(0, 1, -14.15).distanceTo(eye))
    fittings.visible = px > (fittings.visible ? 330 : 420) && eye.z < -11
    seats.visible = !fittings.visible
    left.visible = eye.x < 3.5
    right.visible = eye.x > -3.5
    for (const part of interior) part.visible = px > 75 || pixels > 470
    for (const mark of markings) {
      const width =
        mark.geometry instanceof T.PlaneGeometry
          ? mark.geometry.parameters.width
          : 1
      mark.visible = (pixels * width) / 42 > 3.5
    }
  }
}

// A parked GM-407 owns the mesh buffers and paint. Copies keep those buffers,
// but hinges, struts and transforms are independent. Never clone local lights
// into the fleet, or a changing vessel count recompiles the entire city.
const markings = new Map<string, T.Material>()
export function fleetCopy(source: T.Group, number: number) {
  const ship = source.clone()
  const serial = String(number)
  const lamps: T.Object3D[] = []
  ship.name = 'GM-' + serial
  ship.traverse((o) => {
    if (o instanceof T.Light) lamps.push(o)
    if (!(o instanceof T.Mesh)) return
    o.castShadow = false
    const { livery, inscription } = o.userData
    if (livery) {
      const key = serial + '/' + livery.side
      if (!markings.has(key))
        markings.set(key, paintSkin(livery.side, livery.height, 'GM–' + serial))
      o.material = markings.get(key)!
    } else if (inscription === '407') {
      if (!markings.has(serial)) {
        const label = stencil(
          new T.Group(),
          serial,
          1,
          1,
          [0, 0, 0],
          [0, 0, 0],
          '#e6e2d5',
        )
        markings.set(serial, label.material)
        label.geometry.dispose()
      }
      o.material = markings.get(serial)!
      o.userData.inscription = serial
    }
  })
  for (const lamp of lamps) lamp.removeFromParent()
  return {
    ship,
    gear: landingGear(ship),
    hatch: freightDoor(ship),
    details: exteriorDetails(ship),
  }
}

// Reduce the actual ship in its own reference frame. Weld sub-pixel features
// into neighbouring vertices, retaining the original triangles' material
// colours. A hull edit therefore reaches every range without a second model.
function cluster(shell: T.Group, cell: number, feet: boolean) {
  const nodes = new Map<number, number>()
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const weights: number[] = [],
    duplicates = new Set<number>()
  const vertex = new T.Vector3()
  const gear = shell.getObjectByName('landing gear')!
  function read(root: T.Object3D) {
    if (root.name === 'flight deck fittings' || (!feet && root === gear)) return
    if (!(root instanceof T.Mesh)) {
      for (const child of root.children) read(child)
      return
    }
    if (root.userData.inscription || !root.material.color) return
    const col: T.Color = root.material.color
    const { index, attributes } = root.geometry
    const attr = attributes.position
    function weld(n: number) {
      const { x, y, z } = vertex
        .fromBufferAttribute(attr, index ? index.getX(n) : n)
        .applyMatrix4(root.matrixWorld)
      const key =
        (Math.round(x / cell) * 512 + Math.round(y / cell)) * 512 +
        Math.round(z / cell)
      let id = nodes.get(key)
      if (id === undefined) {
        id = nodes.size
        nodes.set(key, id)
        positions.push(x, y, z)
        weights.push(1)
      } else {
        positions[3 * id] += x
        positions[3 * id + 1] += y
        positions[3 * id + 2] += z
        weights[id]++
      }
      return id
    }
    for (let i = 0; i < (index?.count ?? attr.count); i += 3) {
      const a = weld(i),
        b = weld(i + 1),
        c = weld(i + 2)
      if (a === b || b === c || c === a) continue
      const key = (a * 65536 + b) * 65536 + c
      if (duplicates.has(key)) continue
      duplicates.add(key)
      indices.push(a, b, c)
      for (let k = 0; k < 3; k++) colors.push(col.r, col.g, col.b)
    }
  }
  read(feet ? gear : shell)
  const v = new Float32Array(indices.length * 3)
  indices.forEach((index, i) => {
    for (let j = 0; j < 3; j++)
      v[3 * i + j] = positions[3 * index + j] / weights[index]
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(v, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  // Keep the exact measured silhouette even at the last level.
  geo.computeBoundingBox()
  const bounds = geo.boundingBox!
  const ref = new T.Box3().setFromObject(feet ? gear : shell, true)
  const size = ref
    .getSize(new T.Vector3())
    .divide(bounds.getSize(new T.Vector3()))
  const offset = ref.min.clone().sub(bounds.min.clone().multiply(size))
  geo.scale(size.x, feet ? size.y : 1, size.z)
  geo.translate(offset.x, feet ? offset.y : 0, offset.z)
  return geo
}

const cache = new WeakMap<T.BufferGeometry, ReturnType<typeof derive>>()
function derive(source: T.Group) {
  const local = source.clone()
  local.position.set(0, 0, 0)
  local.quaternion.identity()
  local.updateMatrixWorld(true)
  return {
    hull: cluster(local, 0.62, false),
    far: cluster(local, 1.95, false),
    gear: cluster(local, 0.27, true),
  }
}

export function fleetGeometry(source: T.Group) {
  const key = (source.children[0] as T.Mesh).geometry
  if (!cache.has(key)) cache.set(key, derive(source))
  return cache.get(key)!
}

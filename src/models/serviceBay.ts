import { moorings, mooringRig } from './mooring'
import * as T from 'three'
import { Parts, m } from './parts'
import { Yard } from './structure'
import { sign } from './sign'
import { berth07 } from './portLayout'
import { liftRig } from './boardingLift'
import { paint, stencil } from './ferry/finish'
import { deck, skid } from './ferry/layout'
import { doorStroke } from './ferry/sequence'
import { travel } from './ferry/airlockDrive'
import { hangar, type BayCycle } from '../scene/bayCycle'

const floor = berth07.y + deck.apron
const slats = 27
const pitch = hangar.height / slats
const flat: [number, number, number] = [0, 0, 0]
const ease = T.MathUtils.smootherstep

// Physical roll-up curtain. Each slat follows a straight track, a quarter
// circle and the overhead return with constant arc length between pins.
function roll(mesh: T.InstancedMesh, open: number) {
  const transform = new T.Matrix4(),
    radius = 1.55
  for (let j = 0; j < slats; j++) {
    const along = (j + 0.5) * pitch + open * (hangar.height + 2.45)
    const over = Math.max(0, along - hangar.height)
    const turn = Math.min(Math.PI / 2, over / radius)
    const y = floor + Math.min(along, hangar.height) + Math.sin(turn) * radius
    const z = hangar.door + radius * (1 - Math.cos(turn)) + over - radius * turn
    mesh.setMatrixAt(
      j,
      transform.makeRotationX(turn).scale(slatSize).setPosition(0, y, z),
    )
  }
  mesh.instanceMatrix.needsUpdate = true
}
const slatSize = new T.Vector3(hangar.width + 0.15, pitch - 0.017, 0.29)

function transferCar() {
  const p = new Parts()
  p.box(paint.armor, [0, -0.25, 0], [10.6, 0.32, 25.6], flat, 0.1)
  for (const side of [-1, 1]) {
    p.box(m.orange, [side * 5.2, -0.16, 0], [0.23, 0.21, 24.8])
    for (const z of skid.rows) {
      p.box(
        m.alloy,
        [side * skid.offset(z), -0.07, z],
        [1.95, 0.14, 2.9],
        flat,
        0.045,
      )
      p.box(m.warm, [side * 5.31, -0.18, z], [0.045, 0.12, 0.91])
    }
    for (let j = 0; j < 9; j++) {
      const z = -11.55 + 2.88 * j
      p.box(m.grey, [side * 4.65, -0.37, z], [1.22, 0.22, 1.16])
      p.box(m.black, [side * 4.5, -0.074, z], [0.55, 0.07, 2.17])
    }
  }
  return p.build('transfer car')
}

function freightLoader() {
  const p = new Parts()
  p.box(m.orange, [0, 0.33, 0], [2.86, 0.46, 1.55], flat, 0.1)
  for (const s of [-1, 1]) {
    p.box(m.black, [0, 0.19, s * 0.75], [2.5, 0.38, 0.19], flat, 0.08)
    p.box(m.warm, [-1.44, 0.36, s * 0.48], [0.04, 0.12, 0.32])
  }
  const trolley = p.build('loader')
  trolley.position.set(12.4, floor, hangar.service + deck.z)
  const mast = new Parts()
  for (const s of [-1, 1])
    mast.box(m.alloy, [0, 0.5, s * 0.52], [0.46, 1, 0.16])
  trolley.add(mast.build('lift'))
  const fork = new Parts()
  fork.box(paint.armor, [0, -0.095, 0], [2.93, 0.154, 1.44], flat, 0.021)
  for (let j = 0; j < 18; j++) {
    const x = j * 0.158 - 1.342
    fork.strut(paint.steel, [x, -0.049, -0.66], [x, -0.049, 0.66], 0.049, 12)
  }
  for (const s of [-1, 1]) {
    fork.box(
      paint.steel,
      [0, -0.04, s * 0.69],
      [2.91, 0.075, 0.063],
      flat,
      0.009,
    )
    for (let i = 0; i < 8; i++)
      fork.box(
        paint.gold,
        [-1.26 + i * 0.36, -0.092, s * 0.725],
        [0.16, 0.053, 0.021],
      )
  }
  const bed = fork.build('roller bed')
  bed.position.y = 0.84
  trolley.add(bed)
  const c = new Parts()
  // Sealed agricultural shipper. The insulated skin is distinct from the
  // rubber seal, latches and aluminium edge protection at the service shot.
  c.box(paint.armor, [0, 0.067, 0], [1.38, 0.134, 1.14], flat, 0.025)
  c.box(paint.cream, [0, 0.507, 0], [1.318, 0.75, 1.09], flat, 0.045)
  c.box(paint.graphite, [0, 0.878, 0], [1.34, 0.05, 1.123], flat, 0.014)
  c.box(paint.steel, [0, 0.912, 0], [1.381, 0.055, 1.172], flat, 0.017)
  c.box(paint.bone, [0, 0.979, 0], [1.353, 0.092, 1.148], flat, 0.03)
  for (let i = -2; i <= 2; i++)
    c.box(paint.cream, [0, 1.03, i * 0.166], [0.716, 0.019, 0.095], flat, 0.008)
  for (const s of [-1, 1]) {
    c.box(paint.red, [s * 0.47, 0.558, 0], [0.086, 0.998, 1.176], flat, 0.014)
    c.box(paint.armor, [s * 0.656, 0.53, 0], [0.048, 0.59, 0.87], flat, 0.021)
    c.box(paint.steel, [s * 0.683, 0.54, 0], [0.028, 0.492, 0.798], flat, 0.01)
    for (let j = -2; j <= 2; j++)
      c.box(
        paint.graphite,
        [s * 0.704, 0.48 + j * 0.046, 0],
        [0.015, 0.019, 0.547],
      )
    c.box(paint.cavity, [s * 0.703, 0.704, 0], [0.022, 0.088, 0.4], flat, 0.01)
    c.box(paint.green, [s * 0.719, 0.706, 0], [0.012, 0.032, 0.235])
    for (const side of [-1, 1]) {
      c.box(
        paint.armor,
        [s * 0.635, 0.53, side * 0.533],
        [0.099, 0.91, 0.088],
        flat,
        0.014,
      )
      c.box(
        paint.steel,
        [s * 0.63, 0.134, side * 0.53],
        [0.13, 0.14, 0.129],
        flat,
        0.019,
      )
      c.box(
        paint.armor,
        [s * 0.47, 0.785, side * 0.597],
        [0.126, 0.226, 0.057],
        flat,
        0.016,
      )
      c.box(
        paint.steel,
        [s * 0.47, 0.8, side * 0.634],
        [0.086, 0.105, 0.018],
        flat,
        0.006,
      )
      c.box(paint.gold, [s * 0.47, 0.732, side * 0.634], [0.073, 0.023, 0.023])
      c.box(
        paint.titanium,
        [s * 0.269, 0.361, side * 0.551],
        [0.021, 0.236, 0.018],
      )
    }
  }
  const pallet = c.build('cold chain pallet')
  stencil(
    pallet,
    'AGRI   /   07',
    0.57,
    0.106,
    [0, 0.646, -0.551],
    [0, Math.PI, 0],
  )
  stencil(
    pallet,
    'COLD   CHAIN',
    0.429,
    0.058,
    [0, 0.472, -0.551],
    [0, Math.PI, 0],
  )
  pallet.visible = false
  trolley.add(pallet)
  return trolley
}

export function buildBay(p: Parts, b: Yard, side: number) {
  const x = side * hangar.centre
  const group = new T.Group()
  group.name = 'service bay ' + side
  group.position.x = x
  // The clear bore is 28.8 × 16.2 m, with the rails and jambs outside it.
  p.box(m.dark, [x, 9, 65], [34, 22, 2])
  p.box(m.white, [x, 19.55, 21.5], [34.3, 1.7, 88.4], flat, 0.55)
  p.box(m.black, [x, 17.66, -22.58], [34, 4.94, 3.55], flat, 0.42)
  p.box(m.orange, [x, 20.15, -21.32], [28, 1.34, 2.6], flat, 0.29)
  p.box(m.alloy, [x, 15.38, -24.44], [29, 0.26, 0.44])
  p.box(m.warm, [x, 15.54, -24.71], [19, 0.105, 0.14])
  sign(
    group,
    side === 1 ? 'BAY   08' : 'BAY   07',
    15.8,
    3.4,
    [0, 17.78, -24.39],
    [0, Math.PI, 0],
  )
  for (const a of [-1, 1]) {
    p.box(m.grey, [x + a * 15.98, 8.9, 21.2], [2.04, 22, 88.4], flat, 0.28)
    p.box(
      m.black,
      [x + a * 15.57, 7.36, -23.2],
      [2.27, 17.45, 2.47],
      flat,
      0.19,
    )
    for (let i = 0; i < 3; i++)
      p.box(
        i === 1 ? m.orange : m.alloy,
        [x + a * (14.68 + i * 0.64), 7.76, -24.67],
        [0.45, 17.77, 0.53],
      )
    for (let j = 0; j < 6; j++) {
      b.box(m.ice, [x + a * 14.73, 1.05 + j * 2.54, -24.97], [0.13, 0.85, 0.12])
      b.box(
        m.alloy,
        [x + a * 15.26, 1.11 + j * 2.54, -25.01],
        [1.81, 0.36, 0.17],
      )
    }
    for (let j = 0; j < 12; j++) {
      const z = -19 + j * 7
      b.box(m.alloy, [x + a * 16.55, 9.53, z], [1.82, 21.82, 0.73])
      b.box(m.dark, [x + a * 17.1, 10, z + 3.5], [0.34, 14, 6.28])
      b.box(m.ice, [x + a * 17.36, 15, z + 3.5], [0.25, 0.42, 5.16])
      b.box(m.dark, [x + a * 14.72, 8, z], [0.44, 18, 0.64])
      b.box(m.lit, [x + a * 9.37, 17.68, z + 1.75], [0.48, 0.19, 5.28])
      b.box(m.warm, [x + a * 14.43, 6.15, z], [0.22, 2, 0.12])
      b.box(m.grey, [x + a * 13.2, 14.28, z], [1.36, 0.41, 6.88])
      b.beam(m.alloy, [x + a * 14.52, 12.75, z], [x + a * 10.1, 17.7, z], 0.34)
    }
    for (const dz of [-1, 1]) {
      b.box(m.grey, [x + a * 5.1, floor + 0.008, 2.7], [0.34, 0.04, 106.8])
      b.box(
        m.black,
        [x + a * 5.1 + dz * 0.13, floor + 0.04, 2.7],
        [0.044, 0.025, 106.8],
      )
    }
    b.box(m.orange, [x + a * 6.15, floor + 0.012, 2.7], [0.097, 0.033, 106.6])
    for (let j = 0; j < 16; j++)
      b.box(
        m.warm,
        [x + a * 6.53, floor + 0.026, -47 + j * 6.6],
        [0.15, 0.062, 0.71],
      )
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 4; k++) {
        const px = x + a * (2 + k * 3.46)
        b.box(m.dark, [px, 1.2 + row * 3.21, 53], [3.33, 3.12, 9.3])
        b.box(
          row % 2 ? m.white : m.grey,
          [px, 1.2 + row * 3.21, 48.31],
          [3.09, 2.7, 0.1],
        )
        b.box(m.ice, [px - 0.95, 2.26 + row * 3.21, 48.24], [0.46, 0.07, 0.06])
      }
  }
  for (let j = 0; j < 12; j++)
    b.box(m.alloy, [x, 20.45, -19 + 7 * j], [34.6, 0.63, 0.55])
  // The receiving line runs beside the nose, below the swept wing.
  const lane = x + 12.4,
    handoff = hangar.service + deck.z
  b.box(m.black, [lane, floor + 0.55, -5.45], [1.79, 0.45, 13.41])
  for (let j = 0; j < 41; j++)
    b.box(
      m.alloy,
      [lane, floor + 0.79, handoff - 0.97 - j * 0.312],
      [1.65, 0.1, 0.19],
    )
  for (const a of [-1, 1]) {
    b.box(m.orange, [lane + a * 0.87, floor + 0.79, -5.53], [0.09, 0.16, 13.14])
    b.box(m.grey, [lane + a * 1.05, floor + 1.18, -9.6], [0.25, 2.36, 10.4])
    for (let j = 0; j < 6; j++)
      b.box(
        m.dark,
        [lane + a * 0.69, floor + 0.19, 0.86 - j * 2.2],
        [0.16, 0.38, 0.19],
      )
  }
  b.box(m.alloy, [lane, floor + 2.34, -9.6], [2.43, 0.22, 10.4])
  b.box(m.black, [lane, floor + 1.16, -14.75], [2.33, 2.32, 0.2])
  b.box(m.ice, [lane, floor + 2.18, -4.37], [1.84, 0.08, 0.16])
  for (let j = 0; j < 4; j++) {
    const z = 1 + j * 17
    p.strut(m.grey, [x - 13, 20, z], [x + 13, 20, z], 4, 16)
  }
  const shutter = new T.InstancedMesh(new T.BoxGeometry(), m.grey, slats)
  shutter.name = 'rolling door'
  shutter.instanceMatrix.setUsage(T.DynamicDrawUsage)
  shutter.boundingSphere = new T.Sphere(new T.Vector3(0, 8, -15), 23)
  roll(shutter, 0)
  const car = transferCar()
  car.position.set(side * 17 - x, floor - 0.12, berth07.z)
  car.visible = false
  const loader = freightLoader()
  group.add(shutter, car, loader, moorings(b, side, x))
  return group
}

export function bayRig(dock: T.Group, side: -1 | 1) {
  const bay = dock.getObjectByName('service bay ' + side)!
  const shutter = bay.getObjectByName('rolling door') as T.InstancedMesh
  const anchor = mooringRig(bay.getObjectByName('mooring dogs')!)
  const car = bay.getObjectByName('transfer car')!
  const loader = bay.getObjectByName('loader')!
  const pallet = loader.getObjectByName('cold chain pallet')!
  const fork = loader.getObjectByName('roller bed')!
  const lift = loader.getObjectByName('lift')!
  const stairs =
    side < 0 ? liftRig(dock.getObjectByName('07 boarding stairs')!) : null
  let opening = -1
  return (v: BayCycle) => {
    if (opening !== v.door) {
      roll(shutter, v.door)
      opening = v.door
    }
    // Retract the four shoes below the deck during flight and parking.
    // Keep the buried mechanism out of the depth buffer through contact,
    // including the sub-millimetre tail of both easing curves.
    const height = v.y + deck.apron
    car.visible = height - floor > 0.002
    car.position.set(
      v.x - bay.position.x,
      car.visible ? height : floor - 0.12,
      v.z,
    )
    anchor(v.mooring)
    stairs?.(v.stairs, v.clear)
    const u = ease(Math.min(v.elapsed, 96 - v.elapsed), 38, 42)
    loader.position.x = 12.4 - 6.96 * ease(u, 0, 0.57)
    fork.position.y =
      0.84 + ease(u, 0.57, 1) * (deck.main - deck.apron + 0.48 - 0.84)
    lift.position.y = 0.52
    lift.scale.y = fork.position.y - 0.6
    const take = ease(v.elapsed, 43, 46)
    // Once hidden inside the receiving cabinet the next pallet can be staged
    // behind the sealed hatch. The load stays on the bed throughout travel.
    pallet.visible = v.elapsed >= 38 && v.elapsed < 65
    pallet.position.set(
      (2.4 - loader.position.x) * (1 - take),
      take * fork.position.y + (1 - take) * (deck.main - deck.apron + 0.48),
      -14.1 * ease(v.elapsed, 58, 64.7),
    )
  }
}

export function freightDoor(ship: T.Group) {
  const leaf = ship.getObjectByName('starboard door')!
  const carriage = ship.getObjectByName('starboard carriage')!
  return (elapsed: number) => {
    const v = doorStroke(
      ease(elapsed, 38.6, 42.4) * (1 - ease(elapsed, 46.4, 50.2)),
    )
    leaf.position.x = -travel.inward * v.unlock
    carriage.position.z = -travel.along * v.slide
  }
}

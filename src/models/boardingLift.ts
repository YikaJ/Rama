import * as T from 'three'
import { deck, gangway } from './ferry/layout'
import { paint } from './ferry/finish'
import { fixedBoardingLane } from './ferry/boardingDeck'
import { Parts } from './parts'
import { bakeParts, metal } from './trafficGeometry'
import { berth07 } from './portLayout'

const { top, bottom, steps } = gangway
const { z, apron, main, rail } = deck
const run = (bottom - top) / steps
const up = new T.Vector3(0, 1, 0)
const closed = 0.37
const socket = 4.44
const lip = 3.842
const reach = socket - lip

// The fixed apron rail, foundation, ram pins and bottom pivot never move.
// Only the threshold tongue slides. The gangway lowers into its own cradle.
export function boardingLift() {
  const fixed = new Parts()
  fixed.box(
    paint.tile,
    [(bottom + socket) / 2, apron + 0.038, z],
    [bottom - socket + 0.42, 0.076, 2.35],
  )
  const landing = new Parts(),
    tongue = new Parts(),
    tread = new Parts()
  landing.box(
    paint.graphite,
    [(socket + top - run / 2) / 2, -0.063, z],
    [top - run / 2 - socket, 0.126, 2.13],
  )
  tongue.box(paint.steel, [socket - reach / 2, -0.053, z], [reach, 0.106, 2.11])
  for (let i = 0; i < 6; i++)
    tongue.box(
      paint.armor,
      [lip + 0.06 + i * 0.097, 0.001, z],
      [0.036, 0.005, 1.86],
    )
  tread.box(paint.graphite, [0, -0.047, 0], [run - 0.003, 0.094, 2 * rail])
  tread.box(paint.armor, [0, -0.014, 0], [run - 0.004, 0.028, 2 * rail - 0.125])
  for (let j = -1; j <= 1; j++)
    tread.box(paint.tile, [j * 0.092, 0.001, 0], [0.016, 0.002, 1.81])
  for (const s of [-1, 1]) {
    const at = z + s * rail
    tread.box(
      paint.gold,
      [run * 0.5 - 0.026, -0.029, s * (rail - 0.17)],
      [0.051, 0.06, 0.25],
    )
    fixed.box(
      paint.steel,
      [(bottom + socket) / 2, apron + 0.094, at],
      [bottom - socket + 0.2, 0.08, 0.122],
    )
    for (const x of [socket, 8.95, 12.55, bottom]) {
      fixed.box(paint.graphite, [x, apron + 0.12, at], [0.36, 0.24, 0.4])
      fixed.strut(
        paint.gold,
        [x, apron + 0.16, at - 0.225],
        [x, apron + 0.16, at + 0.225],
        0.071,
        12,
      )
    }
    for (let i = 0; i < 7; i++)
      fixed.box(
        paint.warm,
        [socket + i * 1.56, apron + 0.094, at + s * 0.082],
        [0.25, 0.048, 0.046],
      )
    landing.box(paint.armor, [socket + 0.06, 0.405, at], [0.092, 1.01, 0.092])
    for (const h of [0.45, 0.93])
      landing.strut(paint.copper, [socket + 0.06, h, at], [top, h, at], 0.034)
    // Tall channels register the vertical travel of the landing pins.
    fixed.box(
      paint.tile,
      [top, apron + 0.39, at + s * 0.19],
      [0.28, 0.78, 0.135],
    )
    fixed.box(
      paint.gold,
      [top, apron + 0.65, at + s * 0.26],
      [0.24, 0.07, 0.03],
    )
  }
  const root = fixed.build('07 boarding stairs')
  const moving = landing.build('head landing')
  moving.add(tongue.build('threshold tongue'))
  root.add(moving)
  const cylinder = new T.CylinderGeometry(1, 1, 1, 10)
  function instances(
    name: string,
    geometry: T.BufferGeometry,
    mat: T.Material,
    count: number,
  ) {
    const mesh = new T.InstancedMesh(geometry, mat, count)
    mesh.name = name
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(9, -3.4, z), 7.5)
    root.add(mesh)
  }
  instances('articulated treads', bakeParts(tread).solid, metal, steps)
  instances('stringers', cylinder, paint.armor, 2)
  instances('rail posts', cylinder, paint.steel, 2 * (steps / 3 + 1))
  instances('handrails', cylinder, paint.copper, 4)
  instances('hydraulic cylinders', cylinder, paint.graphite, 4)
  instances('piston rods', cylinder, paint.chrome, 4)
  instances('hinges', cylinder, paint.gold, 4)
  liftRig(root)(0, 0)
  return root
}

export function pairedBoardingLifts() {
  const left = boardingLift()
  const right = left.clone()
  right.name = '08 boarding stairs'
  right.scale.x = -1
  left.position.set(berth07.x, berth07.y, berth07.z)
  right.position.set(-berth07.x, berth07.y, berth07.z)
  liftRig(right)(1, 1)
  const gate = fixedBoardingLane(new Parts(), -berth07.x)
  gate.position.copy(left.position)
  return [left, right, gate]
}

export function liftRig(root: T.Object3D) {
  const group = (name: string) => root.getObjectByName(name) as T.InstancedMesh
  const treads = group('articulated treads'),
    landing = group('head landing')
  const tongue = group('threshold tongue'),
    rails = group('handrails')
  const beams = group('stringers'),
    posts = group('rail posts')
  const cases = group('hydraulic cylinders'),
    rods = group('piston rods'),
    pins = group('hinges')
  const segments = [rails, beams, posts, cases, rods, pins]
  const a = new T.Vector3(),
    v = new T.Vector3(),
    middle = new T.Vector3(),
    scale = new T.Vector3()
  const rotation = new T.Quaternion(),
    matrix = new T.Matrix4()
  function link(
    mesh: T.InstancedMesh,
    radius: number,
    x: number,
    y: number,
    at: number,
    toX: number,
    toY: number,
    toZ = at,
    length = 0,
  ) {
    a.set(x, y, at)
    v.set(toX, toY, toZ).sub(a)
    const span = length || v.length()
    v.normalize()
    rotation.setFromUnitVectors(up, v)
    middle.copy(a).addScaledVector(v, span * 0.5)
    mesh.setMatrixAt(
      mesh.count++,
      matrix.compose(middle, rotation, scale.set(radius, span, radius)),
    )
  }
  let oldHeight = -1
  return (withdraw: number, lower: number) => {
    tongue.position.set(reach * withdraw, -0.15 * Math.min(1, withdraw * 5), 0)
    if (lower === oldHeight) return
    oldHeight = lower
    const h = T.MathUtils.lerp(main - apron, closed, lower)
    const pivot = apron + lower * closed
    const level = (x: number) =>
      pivot + ((apron + h - pivot) * (bottom - x)) / (bottom - top)
    landing.position.y = apron + h
    for (let i = 1; i <= steps; i++) {
      const x = bottom - run * i
      treads.setMatrixAt(i - 1, matrix.makeTranslation(x, level(x), z))
    }
    treads.instanceMatrix.needsUpdate = true
    for (const mesh of segments) mesh.count = 0
    for (const s of [-1, 1]) {
      const at = z + s * rail
      link(
        beams,
        0.086,
        bottom,
        Math.max(apron + 0.16, pivot - 0.09),
        at,
        top,
        apron + h - 0.09,
      )
      for (let j = 0; j <= steps; j += 3) {
        const x = bottom - run * j
        link(posts, 0.031, x, level(x) - 0.07, at, x, level(x) + 0.93)
      }
      for (const y of [0.45, 0.93])
        link(rails, 0.037, bottom, pivot + y, at, top, apron + h + y)
      for (const [x, base, body, rod] of [
        [top, 8.95, 3.35, 2.61],
        [9.2, 12.55, 2.98, 1.24],
      ]) {
        const low = apron + 0.16,
          high = level(x) - 0.083
        link(cases, 0.101, base, low, at, x, high, at, body)
        link(rods, 0.064, x, high, at, base, low, at, rod)
        link(pins, 0.077, x, high, at - 0.15, x, high, at + 0.15)
      }
    }
    for (const mesh of segments) mesh.instanceMatrix.needsUpdate = true
  }
}

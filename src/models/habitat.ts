import * as T from 'three'
import { m, Parts, tau } from './parts'
import { bakeParts, metal, lights } from './trafficGeometry'
import {
  homeRadius,
  interfaceRadius,
  habitatAngle,
  transferPhase,
} from '../scene/habitatMotion'
import { radius, skins, random } from './structure'
import type { Visibility } from './rimDetail'

export const rotorName = 'habitat rotor'
export const transferName = 'transfer cabins'
export const bearing = { fixed: 4377, rotating: 4381 }
const ceramic = new T.MeshStandardMaterial({ color: 0xc0c4be })
const graphite = new T.MeshStandardMaterial({ color: 0x354658 })
const terracotta = new T.MeshStandardMaterial({ color: 0xad4726 })
const insulation = new T.MeshStandardMaterial({ color: 0xb48654 })
const amber = new T.MeshBasicMaterial({ color: new T.Color(2.45, 1.35, 0.52) })
const strip = new T.MeshBasicMaterial({ color: new T.Color(0.67, 1.57, 2.21) })
const warmGlass = new T.MeshBasicMaterial({
  color: new T.Color(0.58, 0.33, 0.16),
})

type Profile = [number, number][]
const hullArcs = 32
function sweep(
  p: Parts,
  mat: T.Material,
  profile: Profile,
  angle = tau / hullArcs,
  segments = 640 / hullArcs,
) {
  const shape = profile.map(([r, y]) => new T.Vector2(r, y))
  shape.push(shape[0])
  p.add(
    new T.LatheGeometry(shape, segments, -angle * 0.5, angle),
    mat,
    [0, 0, 0],
  )
}
function belt(
  p: Parts,
  mat: T.Material,
  inner: number,
  outer: number,
  y: number,
  h: number,
) {
  const a = y - h * 0.5,
    b = y + h * 0.5
  sweep(p, mat, [
    [inner, a],
    [outer, a],
    [outer, b],
    [inner, b],
  ])
}

// Each packet describes one physical section. Its instances rotate together
// and are culled in their own frame, independent of the slow dock batches.
export function repeatPacket(
  parent: T.Group,
  parts: Parts,
  repeat: number,
  name: string,
  range = Infinity,
  offset = 0,
) {
  const geometry = bakeParts(parts)
  for (const [geo, mat] of [
    [geometry.solid, metal],
    [geometry.lamps, lights],
  ] as const) {
    if (!geo) continue
    repeatGeometry(parent, geo, mat, repeat, name, range, offset)
  }
}
export function repeatGeometry(
  parent: T.Group,
  geo: T.BufferGeometry,
  mat: T.Material,
  repeat: number,
  name: string,
  range = Infinity,
  offset = 0,
) {
  const frame = new T.Matrix4()
  const mesh = new T.InstancedMesh(geo, mat, repeat)
  mesh.name = name
  mesh.userData.packet = {
    repeat,
    range: Number.isFinite(range) ? range : 0,
    offset,
  }
  for (let i = 0; i < repeat; i++)
    mesh.setMatrixAt(i, frame.makeRotationY((tau * (i + offset)) / repeat))
  parent.add(mesh)
}

function shell(parent: T.Group) {
  const p = new Parts()
  // From inside out: rotating bearing rail, shielded roof, inhabited volume,
  // habitable floor, water and utility layer, armoured external service skin.
  for (const sign of [-1, 1]) {
    belt(p, m.alloy, bearing.rotating, 4418, sign * 83, 19)
    belt(p, graphite, 4394, 4415, sign * 111, 48)
    belt(p, m.copper, 4391, 4403, sign * 118, 4)
    belt(p, ceramic, 4441, 4845, sign * 158, 9)
    belt(p, m.dark, 4564, 4610, sign * 167, 16)
    belt(p, graphite, 4843, 4894, sign * 112, 18)
  }
  sweep(p, graphite, [
    [4406, -131],
    [4436, -155],
    [4450, -149],
    [4450, 149],
    [4436, 155],
    [4406, 131],
  ])
  sweep(p, m.grey, [
    [homeRadius, -155],
    [4820, -155],
    [4885, -98],
    [4885, 98],
    [4820, 155],
    [homeRadius, 155],
  ])
  sweep(p, m.dark, [
    [4880, -94],
    [4966, -72],
    [4988, -27],
    [4988, 27],
    [4966, 72],
    [4880, 94],
  ])
  belt(p, m.alloy, 4984, radius, 0, 24)
  belt(p, graphite, 4388, 4414, 0, 120)
  repeatPacket(parent, p, hullArcs, 'sealed pressure hull')
}

// UV coordinates run along the arc and across the radial floor levels.
// All windows facing the inspection camera stay on their curved surfaces.
let ribbons: T.MeshBasicMaterial | undefined
function illumination() {
  if (ribbons) return ribbons
  const w = 1024,
    h = 128,
    data = new Uint8Array(w * h * 4),
    rng = random(619)
  const fill = (
    x: number,
    y: number,
    wid: number,
    rows: number,
    c: number[],
    power = 1,
  ) => {
    for (let j = y; j < y + rows; j++)
      for (let i = x; i < x + wid; i++) {
        const pos = 4 * (j * w + i)
        for (let k = 0; k < 3; k++) data[pos + k] = Math.min(255, c[k] * power)
        data[pos + 3] = 255
      }
  }
  fill(0, 0, w, h, [34, 50, 62])
  for (let row = 0; row < 8; row++) {
    fill(0, row * 16 + 1, w, 2, [89, 103, 112])
    for (let col = 0; col < 128; col++) {
      if (col % 16 === 0 || col % 16 === 15) continue
      const tint =
        (Math.floor(col / 16) + row) % 3 === 0
          ? [142, 205, 233]
          : [255, 192, 119]
      const on = rng() > 0.24
      fill(
        col * 8 + 1,
        row * 16 + 5,
        6,
        8,
        tint,
        on ? 0.47 + rng() * 0.53 : 0.16,
      )
      if (on) fill(col * 8 + 1, row * 16 + 5, 6, 1, tint, 1.4)
    }
  }
  const map = new T.DataTexture(data, w, h)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  ribbons = new T.MeshBasicMaterial({
    map,
    side: T.DoubleSide,
    color: new T.Color(2.05, 2.05, 2.05),
  })
  skins.add(ribbons)
  return ribbons
}
function litFace(
  parent: T.Group,
  r1: number,
  r2: number,
  y1: number,
  y2: number,
  repeat: number,
) {
  const n = 768,
    points: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= n; j++) {
    const angle = (tau * j) / n,
      x = Math.sin(angle),
      z = Math.cos(angle)
    points.push(r1 * x, y1, r1 * z, r2 * x, y2, r2 * z)
    uv.push((j / n) * repeat, 0, (j / n) * repeat, 1)
    const k = j * 2
    if (j < n) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const mesh = new T.Mesh(geometry, illumination())
  mesh.name = 'pressure windows'
  parent.add(mesh)
}

function cladding(parent: T.Group, sectors: number) {
  const n = sectors * 4,
    sector = tau / n
  const p = new Parts(),
    trim = new Parts(),
    bulkhead = new Parts()
  // The metal flanks follow the bend of the living band. Recesses between
  // the ribs expose protected strips of warm, occupied decks.
  for (const s of [-1, 1]) {
    const panel: Profile = [
      [4622, 162],
      [4642, 192],
      [4674, 204],
      [4776, 204],
      [4816, 184],
      [4836, 162],
    ]
    const edge: Profile = [
      [4855, 111],
      [4877, 148],
      [4915, 132],
      [4962, 86],
      [4959, 72],
      [4860, 94],
    ]
    const inner: Profile = [
      [4395, 115],
      [4418, 171],
      [4454, 176],
      [4474, 163],
      [4468, 150],
      [4427, 132],
    ]
    const face = (pts: Profile) =>
      s === 1
        ? pts.slice().reverse()
        : pts.map(([x, y]) => [x, -y] as [number, number])
    sweep(p, ceramic, face(panel), sector - 0.0009, 4)
    sweep(p, m.alloy, face(edge), sector - 0.0014, 4)
    sweep(p, m.white, face(inner), sector - 0.0007, 4)
    const w = sector * 4500
    p.box(graphite, [0, s * 168, 4516], [7, 14, 89])
    p.box(m.grey, [0, s * 122, 4396], [12, 55, 16])
    p.box(amber, [0, s * 173, 4452], [w * 0.43, 2.7, 3.2])
    p.box(m.grey, [0, s * 83, 4969], [w * 0.86, 9, 18])
    p.box(graphite, [0, s * 205, 4736], [w * 0.69, 3.1, 79])
    for (let j = 0; j < 7; j++) {
      trim.box(m.blue, [0, s * 207, 4701 + j * 11.4], [w * 0.66, 3.1, 8.1])
      trim.box(m.alloy, [0, s * 208.2, 4697 + j * 11.4], [w * 0.67, 2.2, 1.4])
    }
    for (const sign of [-1, 1]) {
      trim.box(m.dark, [sign * w * 0.419, s * 203, 4728], [3, 6, 107])
      trim.box(insulation, [sign * w * 0.28, s * 196, 4660], [w * 0.18, 9, 24])
      trim.box(m.alloy, [sign * w * 0.29, s * 166, 4516], [3, 8, 88])
      trim.strut(
        m.alloy,
        [sign * w * 0.06, s * 171, 4474],
        [sign * w * 0.24, s * 174, 4555],
        1.95,
        5,
      )
      trim.box(m.grey, [sign * w * 0.39, s * 173, 4443], [4, 7, 28])
      trim.box(m.copper, [sign * w * 0.35, s * 131, 4892], [w * 0.09, 34, 11])
    }
    bulkhead.box(m.dark, [0, s * 185, 4720], [23, 59, 177])
    bulkhead.box(terracotta, [0, s * 214, 4716], [16, 8, 146])
    bulkhead.box(m.alloy, [0, s * 163, 4517], [25, 36, 95])
    bulkhead.box(m.warm, [0, s * 183, 4517], [4, 2.5, 49])
    bulkhead.box(m.alloy, [0, s * 84, 4963], [26, 41, 39])
    bulkhead.box(m.red, [0, s * 104, 4963], [9, 3, 7])
    litFace(parent, 4472, 4558, s * 164, s * 164, sectors)
  }
  p.box(m.grey, [0, 0, 4389], [7, 138, 15])
  p.box(m.ice, [0, 0, 4381.6], [4, 61, 1])
  p.box(m.dark, [0, 0, 4982], [12, 122, 25])
  bulkhead.box(graphite, [0, 0, 4395], [24, 260, 22])
  bulkhead.box(m.orange, [0, 0, 4381.9], [16, 127, 1.4])
  bulkhead.box(amber, [0, 0, 4381.28], [3, 55, 0.44])
  repeatPacket(parent, p, n, 'outer panels')
  repeatPacket(parent, bulkhead, sectors, 'pressure partitions')
  repeatPacket(parent, trim, n, 'radiators and sun shields', 3.7)
  litFace(parent, 4387, 4387, -56, 56, sectors)
  for (const sign of [-1, 1])
    litFace(parent, 4986, 4986, sign * 16, sign * 39, sectors)
}

function coaches() {
  const p = new Parts(),
    trim = new Parts(),
    cars = new T.Group()
  cars.name = transferName
  const r = interfaceRadius
  for (let j = -1; j <= 1; j++) {
    const x = j * 25.8
    p.box(graphite, [x, 144.35, r], [25.6, 9.6, 15.4], [0, 0, 0], 1.86)
    p.box(ceramic, [x, 147.94, r], [24.18, 3.93, 14.8], [0, 0, 0], 1.37)
    p.box(m.dark, [x, 149.83, r], [20.9, 0.52, 10.68])
    p.box(m.grey, [x, 139.83, r], [20.47, 0.53, 12.6])
    for (let i = -3; i <= 3; i++) {
      const a = x + i * 2.94
      trim.box(i === 0 ? m.alloy : m.blue, [a, 150.041, r], [2.8, 0.35, 9.7])
      for (let v = -2; v <= 2; v++)
        trim.box(m.dark, [a, 150.21, r + v * 1.83], [2.66, 0.16, 1.56])
      trim.box(m.alloy, [a + 1.38, 150.29, r], [0.087, 0.28, 9.41])
      if (j === 0 && Math.abs(i) < 2) continue
      for (const s of [-1, 1]) {
        p.box(m.glass, [a, 144.99, r + s * 7.64], [2.89, 2.91, 0.22])
        p.box(warmGlass, [a, 145.1, r + s * 7.765], [2.41, 1.52, 0.07])
        trim.box(m.alloy, [a + 0.52, 145, r + s * 7.83], [0.084, 2, 0.09])
        trim.box(amber, [a, 145.78, r + s * 7.79], [2.17, 0.079, 0.053])
      }
    }
    for (const s of [-1, 1]) {
      p.box(m.orange, [x, 143.18, r + s * 7.71], [22.1, 0.76, 0.19])
      p.box(m.white, [x, 147.62, r + s * 7.29], [22.4, 0.69, 0.64])
      p.box(m.alloy, [x, 149.76, r + s * 5.71], [22.15, 1.08, 0.66])
      p.box(m.orange, [x + s * 10.98, 149.79, r], [0.91, 0.39, 11.89])
      p.box(strip, [x + 11.61, 146, r + s * 6.8], [1.41, 0.69, 1.86])
      for (const t of [-1, 1]) {
        trim.box(m.grey, [x + t * 8.7, 139.5, r + s * 5.2], [3.1, 0.62, 1.8])
        trim.box(
          m.copper,
          [x + t * 8.7, 139.51, r + s * 6.15],
          [2.2, 0.36, 0.28],
        )
        trim.box(
          m.alloy,
          [x + t * 11.17, 144.31, r + s * 7.37],
          [0.76, 6.51, 1.02],
        )
        trim.box(
          m.dark,
          [x + t * 6.8, 149.38, r + s * 6.69],
          [5.13, 0.35, 1.21],
        )
        trim.box(strip, [x + t * 6.8, 149.56, r + s * 6.69], [3.57, 0.15, 0.25])
      }
    }
    if (j < 1) {
      p.box(m.dark, [x + 12.8, 144, r], [2.4, 7.99, 12.67])
      trim.box(m.alloy, [x + 12.9, 144, r], [0.147, 8.37, 13.2])
    }
  }
  for (const side of [-1, 1]) {
    const end = side * 38.62
    p.box(m.alloy, [end, 144.4, r], [0.96, 6.54, 12.67], [0, 0, 0], 0.38)
    p.box(m.glass, [end + side * 0.46, 145.31, r], [0.26, 3.48, 10.47])
    for (let i = -3; i <= 3; i++)
      trim.box(
        m.grey,
        [end + side * 0.59, 145.5, r + i * 1.47],
        [0.18, 3.36, 0.12],
      )
    for (const s of [-1, 1])
      p.box(
        side < 0 ? amber : strip,
        [end + side * 0.51, 142.88, r + s * 3.91],
        [0.27, 0.32, 3.52],
      )
    p.box(m.alloy, [0, 144, r + side * 7.58], [8.8, 7.2, 1.16])
    p.box(m.dark, [0, 144, r + side * 8.16], [7, 6.1, 0.2])
    p.box(strip, [0, 147.34, r + side * 8.18], [6.6, 0.43, 0.19])
    for (const s of [-1, 1]) {
      trim.box(graphite, [s * 1.54, 144, r + side * 8.25], [2.98, 5.68, 0.06])
      trim.box(m.orange, [s * 3.83, 144, r + side * 8.17], [0.44, 6.42, 0.17])
      trim.box(m.grey, [s * 3.77, 149.95, r], [1.12, 1.1, 14.18])
    }
  }
  repeatPacket(cars, p, 12, 'synchronising cars')
  repeatPacket(cars, trim, 12, 'car fittings', 1.21)
  // The pressure sleeve telescopes from the vehicle. Its first and last
  // vertices are always at ±0.5 so a single stroke drives all ribs.
  const tunnel = new Parts()
  tunnel.box(graphite, [0, 0, 0], [6.34, 5.48, 1])
  for (let j = 0; j < 9; j++) {
    const z = (j - 4) * 0.117
    tunnel.box(
      j === 0 || j === 8 ? m.orange : m.alloy,
      [0, 0, z],
      [6.96, 5.98, 0.064],
    )
  }
  for (const s of [-1, 1])
    tunnel.box(m.white, [s * 2.49, 3.07, 0], [0.43, 0.23, 0.95])
  const bellows = bakeParts(tunnel).solid
  for (const side of [-1, 1]) {
    const sleeve = new T.InstancedMesh(bellows, metal, 12)
    sleeve.name = side < 0 ? 'port seals' : 'habitat seals'
    sleeve.instanceMatrix.setUsage(T.DynamicDrawUsage)
    sleeve.frustumCulled = false
    sleeve.visible = false
    cars.add(sleeve)
  }
  return cars
}
export function habitat(sectors: number) {
  const rotor = new T.Group()
  rotor.name = rotorName
  shell(rotor)
  cladding(rotor, sectors)
  const platform = new Parts()
  platform.box(m.grey, [0, 145, 4402], [86, 21, 40])
  platform.box(ceramic, [0, 155, 4399], [84, 3, 33])
  platform.box(graphite, [0, 144, 4382.3], [80, 9, 1.21])
  for (const s of [-1, 1]) {
    platform.box(m.orange, [s * 7, 155, 4395], [2.5, 5, 25])
    platform.box(graphite, [s * 26, 157, 4394], [21, 2, 17])
    platform.box(m.alloy, [s * 6, 144, 4382], [1.14, 11, 1.59])
    platform.box(amber, [s * 5.75, 144, 4381.34], [0.22, 6, 0.39])
    for (let j = 0; j < 6; j++) {
      platform.box(m.alloy, [s * (18 + 3.21 * j), 158, 4395], [2.72, 2.4, 10])
      platform.box(
        m.grey,
        [s * (11 + 4.91 * j), 144, 4381.68],
        [0.84, 10, 0.91],
      )
      platform.box(
        warmGlass,
        [s * (13.3 + 4.91 * j), 144, 4381.6],
        [3.31, 4, 0.51],
      )
    }
  }
  platform.box(m.dark, [0, 144, 4381.7], [10, 8, 1])
  platform.box(strip, [0, 150, 4381.6], [61, 0.41, 0.75])
  repeatPacket(rotor, platform, 12, 'radial airlocks')
  return { rotor, cars: coaches() }
}

export function packetVisibility(root: T.Object3D, horizon = Infinity) {
  const sets = new Map<
    string,
    {
      meshes: T.InstancedMesh[]
      boxes: T.Box3[]
      transforms: T.Matrix4[]
      range: number
      visible: Int8Array
    }
  >()
  root.traverse((o) => {
    if (!(o instanceof T.InstancedMesh) || !o.userData.packet) return
    const { repeat, range } = o.userData.packet
    let batch = sets.get(o.name)
    if (!batch) {
      const transforms = Array.from({ length: repeat }, (_, i) => {
        const mat = new T.Matrix4()
        o.getMatrixAt(i, mat)
        return mat
      })
      batch = {
        meshes: [],
        boxes: transforms.map(() => new T.Box3()),
        transforms,
        range,
        visible: new Int8Array(repeat).fill(-1),
      }
      sets.set(o.name, batch)
    }
    o.geometry.computeBoundingBox()
    const bounds = o.geometry.boundingBox!
    batch.transforms.forEach((mat, i) =>
      batch!.boxes[i].union(bounds.clone().applyMatrix4(mat)),
    )
    batch.meshes.push(o)
    o.frustumCulled = false
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
  })
  const clip = new T.Matrix4(),
    frustum = new T.Frustum(),
    eye = new T.Vector3()
  return (view: Visibility, vp: T.Matrix4) => {
    root.updateMatrix()
    clip.multiplyMatrices(vp, root.matrix)
    frustum.setFromProjectionMatrix(clip)
    eye.copy(view.eye).applyQuaternion(inverse.copy(root.quaternion).invert())
    for (const { meshes, boxes, range, transforms, visible } of sets.values()) {
      let changed = false
      for (let i = 0; i < boxes.length; i++) {
        const reach = range
          ? Math.min(
              horizon,
              range * view.focal * (visible[i] === 1 ? 1.12 : 1),
            )
          : horizon
        const show = Number(
          frustum.intersectsBox(boxes[i]) &&
            (reach === Infinity || boxes[i].distanceToPoint(eye) <= reach),
        )
        if (visible[i] !== show) {
          visible[i] = show
          changed = true
        }
      }
      if (!changed) continue
      let used = 0
      for (let i = 0; i < boxes.length; i++) {
        if (!visible[i]) continue
        for (const mesh of meshes) mesh.setMatrixAt(used, transforms[i])
        used++
      }
      for (const mesh of meshes) {
        mesh.count = used
        mesh.visible = used > 0
        if (used) {
          mesh.instanceMatrix.clearUpdateRanges()
          mesh.instanceMatrix.addUpdateRange(0, used * 16)
          mesh.instanceMatrix.needsUpdate = true
        }
      }
    }
  }
}
const inverse = new T.Quaternion()

export function driveHabitat(rim: T.Object3D) {
  const rotor = rim.getObjectByName(rotorName)!
  const cars = rim.getObjectByName(transferName)!
  const turn = new T.Matrix4(),
    frame = new T.Matrix4(),
    size = new T.Vector3()
  const sleeves = [-1, 1].map(
    (s) =>
      cars.getObjectByName(
        s < 0 ? 'port seals' : 'habitat seals',
      ) as T.InstancedMesh,
  )
  function connect(i: number, stroke: number) {
    const sleeve = sleeves[i]
    sleeve.visible = stroke > 0.001
    if (!sleeve.visible) return
    const sign = i === 0 ? -1 : 1
    // The train's hatch protrudes 8.26 m. The slow and fast airlock
    // faces are 17.5 and 21.2 m from the track centre respectively.
    const length = (i === 0 ? 9.25 : 12.95) * stroke
    frame.makeScale(1, 1, length)
    frame.setPosition(
      size.set(0, 144, interfaceRadius + sign * (8.25 + length / 2)),
    )
    for (let j = 0; j < 12; j++)
      sleeve.setMatrixAt(j, turn.makeRotationY((tau * j) / 12).multiply(frame))
    sleeve.instanceMatrix.needsUpdate = true
  }
  function set(seconds: number) {
    const phase = transferPhase(seconds)
    rotor.rotation.y = habitatAngle(seconds)
    cars.rotation.y = phase.rotation
    connect(0, phase.slowSeal)
    connect(1, phase.fastSeal)
    return phase
  }
  return { rotor, cars, set }
}

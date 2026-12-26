import { finishSurface } from './surface'
import * as T from 'three'
import { Parts, m } from './parts'
import { quay, Yard, skins } from './structure'
import { sign } from './sign'

export const hall = {
  front: -30,
  back: 10,
  half: 3.15,
  portal: 1.3,
  door: 0,
  ceiling: 4,
}
// The gameplay origin is at the inner door, ten metres off the hall centre.
export const galleryX = -(hall.front + hall.back) / 2
export const logStation = { x: -2.32, z: -9, width: 1.92, height: 1.61 }
export const shutterX = (side: number, opening: number) =>
  side * (0.655 + 1.31 * opening)

function shutter(side: number) {
  const p = new Parts()
  p.box(enamel, [0, 1.25, 0], [1.304, 2.47, 0.136], [0, 0, 0], 0.032)
  for (const face of [-1, 1]) {
    const z = (d: number) => face * d
    p.box(pale, [0, 1.278, z(0.075)], [1.188, 2.29, 0.046], [0, 0, 0], 0.034)
    p.box(teal, [0, 0.651, z(0.104)], [1.182, 0.197, 0.018])
    p.box(
      rubber,
      [-side * 0.17, 1.59, z(0.098)],
      [0.583, 0.471, 0.056],
      [0, 0, 0],
      0.052,
    )
    p.box(
      m.glass,
      [-side * 0.17, 1.59, z(0.13)],
      [0.498, 0.389, 0.014],
      [0, 0, 0],
      0.041,
    )
    p.box(light, [side * 0.28, 1.59, z(0.106)], [0.041, 0.285, 0.018])
    p.box(yellow, [-side * 0.592, 1.257, z(0.105)], [0.037, 2.3, 0.019])
    for (let i = 0; i < 6; i++)
      p.box(m.grey, [0, 0.248 + i * 0.038, z(0.1)], [0.85, 0.014, 0.013])
  }
  const group = p.build('gallery shutter ' + side)
  group.position.x = shutterX(side, 0)
  return group
}
const enamel = new T.MeshStandardMaterial({
  color: 0x424b53,
  metalness: 0.34,
  roughness: 0.34,
})
const rubber = new T.MeshStandardMaterial({
  color: 0x10191e,
  metalness: 0.38,
  roughness: 0.45,
})
const yellow = new T.MeshStandardMaterial({ color: 0xf49f37, metalness: 0.21 })
const pale = new T.MeshStandardMaterial({ color: 0x979d9b, metalness: 0.26 })
const light = new T.MeshBasicMaterial({
  color: new T.Color(0.65, 0.93, 1).multiplyScalar(2.15),
})
const lamp = new T.MeshBasicMaterial({
  color: new T.Color(1, 0.36, 0.065).multiplyScalar(3),
})
const teal = new T.MeshStandardMaterial({ color: 0x164350 })
for (const mat of [enamel, rubber, yellow, pale, light, lamp, teal])
  skins.add(mat)
let installed = false
export function gallery() {
  if (!installed) {
    for (const mat of [enamel, rubber, pale, teal])
      finishSurface(mat, 0.95, 1.32)
    installed = true
  }
  const b = new Yard(),
    p = new Parts()
  const g = new T.Group()
  g.name = 'gallery'
  // X points through the glazing, Z runs tangentially along the 07 terminal.
  g.rotation.y = Math.PI / 2
  g.position.set(galleryX, quay.floor, quay.radius)
  b.box(rubber, [0, -0.18, -10], [6.8, 0.27, 40])
  b.box(rubber, [0, 4.18, -10], [6.8, 0.36, 40])
  b.box(m.grey, [-3.27, 2, -10], [0.2, 4, 40])
  for (let i = 0; i < 10; i++) {
    const z = 8 - 4 * i
    // Continuous glazed side with independent sill and mullions
    for (const s of [-1, 1]) {
      b.box(m.grey, [s * 3.2, 0.36, z], [0.24, 0.75, 4])
      b.box(enamel, [s * 3.18, 3.76, z], [0.23, 0.58, 4])
      for (const y of [0.71, 3.52])
        b.box(rubber, [s * 3.06, y, z], [0.2, 0.17, 4])
      b.box(m.alloy, [s * 2.87, 1.05, z], [0.065, 0.064, 4])
      b.box(m.grey, [s * 2.94, 0.86, z + 1.7], [0.18, 0.42, 0.06])
      b.box(enamel, [s * 2.2, 3.88, z], [1.69, 0.2, 3.94])
      for (const h of [0, 0.08])
        b.box(m.alloy, [s * (1.09 + h), 3.92, z], [0.044, 0.085, 4])
      b.box(rubber, [s * 1.52, 3.77, z], [0.32, 0.096, 3.89])
      if (i !== 3 && i !== 8)
        b.box(light, [s * 1.52, 3.71, z], [0.14, 0.042, 3.61])
      b.box(teal, [s * 3.06, 0.34, z], [0.08, 0.41, 3.92])
      b.box(lamp, [s * 3.01, 0.14, z], [0.045, 0.028, 3.45])
      for (let j = 0; j < 4; j++) {
        for (const [x, w] of [
          [0.612, 1.209],
          [1.62, 0.58],
          [2.48, 1.07],
        ]) {
          b.box(
            x === 0.612 ? enamel : m.dark,
            [s * x, -0.025, z - 1.5 + j],
            [w, 0.05, 0.986],
          )
        }
        b.box(yellow, [s * 1.257, -0.016, z - 1.5 + j], [0.046, 0.04, 0.97])
        for (let k = 0; k < 9; k++)
          b.box(
            rubber,
            [s * 2.43, 0.001, z - 1.48 + j + k * 0.115],
            [0.44, 0.003, 0.064],
          )
        for (const edge of [-1, 1])
          b.box(
            rubber,
            [s * 1.14, 0.001, z - 1.5 + j + 0.42 * edge],
            [0.021, 0.004, 0.023],
          )
      }
      const start = z + 1.96
      b.box(rubber, [3.16, 2, start], [0.21, 3.9, 0.16])
      b.box(enamel, [s * 3, 2, start], [0.27, 3.86, 0.22])
      b.beam(pale, [s * 3, 2.94, start], [s * 2.14, 3.8, start], 0.23, 0.21)
      b.box(rubber, [s * 3, 1.55, start], [0.29, 0.68, 0.25])
      b.box(yellow, [s * 3, 1.8, start], [0.31, 0.053, 0.27])
    }
    b.box(m.grey, [0, 3.78, z + 1.96], [5.96, 0.3, 0.23])
    for (let j = 0; j < 5; j++)
      b.box(m.dark, [0, 3.91, z - 1.6 + 0.8 * j], [1.67, 0.2, 0.765])
    for (let j = 0; j < 2; j++) {
      const k = z + 0.98 - j * 2
      b.box(i % 3 === 0 ? teal : enamel, [-3.09, 2.09, k], [0.14, 2.64, 1.91])
      b.box(rubber, [-3, 2.01, k], [0.075, 2.15, 1.56])
      b.box(m.grey, [-2.94, 1.76, k], [0.088, 1.47, 1.46])
      for (let n = 0; n < 8; n++)
        b.box(m.alloy, [-2.957, 2.61 + 0.059 * n, k], [0.07, 0.028, 1.22])
      b.box(m.ice, [-2.88, 1.69, k + 0.54], [0.029, 0.025, 0.17])
      b.box(m.dark, [-2.885, 1.56, k + 0.54], [0.03, 0.079, 0.16])
    }
    sign(
      g,
      'A  /  ' + String(i + 1).padStart(2, '0'),
      0.89,
      0.22,
      [-2.885, 2.18, z + 0.98],
      [0, Math.PI / 2, 0],
    )
  }
  for (const z of [hall.back, hall.front, 0]) {
    const open = z === hall.door
    for (const s of [-1, 1]) {
      if (open) {
        g.add(shutter(s))
        for (const f of [-1, 1]) {
          b.box(m.dark, [s * 2.31, 2, f * 0.22], [2, 4, 0.11])
          b.box(pale, [s * 1.39, 1.3, f * 0.275], [0.18, 2.61, 0.22])
        }
      } else {
        b.box(m.dark, [s * 2.31, 2, z], [2, 4, 0.55])
        b.box(pale, [s * 1.39, 1.3, z], [0.18, 2.61, 0.77])
      }
      b.box(teal, [s * 2.28, 1.6, z + 0.285], [1.65, 2.91, 0.08])
      b.box(yellow, [s * 1.41, 0.55, z + 0.407], [0.17, 1.1, 0.035])
      b.box(light, [s * 1.42, 1.86, z + 0.4], [0.043, 0.78, 0.034])
      b.box(rubber, [s * 1.72, 1.37, z + 0.34], [0.31, 0.57, 0.11])
      b.box(
        open ? m.ice : m.red,
        [s * 1.72, 1.54, z + 0.407],
        [0.23, 0.045, 0.01],
      )
      b.box(m.grey, [s * 1.72, 1.31, z + 0.407], [0.21, 0.25, 0.02])
      b.box(m.alloy, [s * 1.19, 0.007, z], [0.084, 0.015, 0.72])
      if (!open) b.box(enamel, [s * 0.66, 1.23, z], [1.3, 2.48, 0.21])
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        b.box(
          rubber,
          [side * 2.36, 0.2 + j * 0.097, z + 0.34],
          [1.27, 0.048, 0.035],
        )
        b.box(
          enamel,
          [side * (1.52 + j * 0.2), 2.77, z + 0.34],
          [0.16, 0.2, 0.032],
        )
      }
      b.box(m.grey, [side * 2.49, 1.37, z + 0.343], [0.77, 0.04, 0.033])
      for (const x of [1.57, 2.76, 2.94])
        b.box(m.alloy, [side * x, 1.55, z + 0.355], [0.021, 2.9, 0.035])
      b.box(m.alloy, [side * 2.31, 2.54, z + 0.36], [1.35, 0.036, 0.04])
      b.box(rubber, [side * 1.95, 0.13, z + 0.37], [1.14, 0.26, 0.084])
      for (let j = 0; j < 5; j++)
        b.box(
          m.white,
          [side * 1.414, 0.316 + j * 0.105, z + 0.436],
          [0.176, 0.036, 0.019],
          new T.Quaternion().setFromAxisAngle(
            new T.Vector3(0, 0, 1),
            0.44 * side,
          ),
        )
    }
    sign(
      g,
      'CAUTION     /     PRESSURE SEAL',
      1.61,
      0.14,
      [0, 2.68, z + 0.345],
      [0, 0, 0],
      '#ffd29b',
    )
    sign(g, 'AIRLOCK    07', 0.88, 0.153, [-2.35, 1.48, z + 0.374])
    if (open) {
      // Sit within the ribs and to the right of the manual door control.
      sign(g, '磁吸通道', 0.735, 0.184, [2.34, 1.91, z + 0.352])
      sign(
        g,
        'LOW G   /   0.033 g',
        0.756,
        0.123,
        [2.34, 1.71, z + 0.352],
        [0, 0, 0],
        '#ffc175',
      )
    } else {
      sign(g, 'AUTHORIZED', 0.745, 0.16, [2.34, 1.91, z + 0.352])
      sign(g, 'PERSONNEL ONLY', 0.745, 0.125, [2.34, 1.72, z + 0.352])
    }
    b.box(
      rubber,
      [0, (hall.ceiling + quay.doorHeight) / 2, z],
      [6.38, hall.ceiling - quay.doorHeight, 0.64],
    )
    b.box(light, [0, 2.545, z + 0.338], [2.49, 0.048, 0.055])
    sign(
      g,
      open ? '07    出发廊桥    DEPARTURES' : '07    限制区域    ACCESS',
      3.75,
      0.56,
      [0, 2.975, z + 0.334],
    )
    sign(g, '07', 1.35, 1.06, [-2.34, 1.93, z + 0.34], [0, 0, 0], '#c8dcdf')
  }
  const glassMaterial = new T.MeshPhysicalMaterial({
    color: 0x5395ac,
    opacity: 0.11,
    transparent: true,
    roughness: 0.17,
    metalness: 0.71,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const windows = new T.Mesh(
    new T.BoxGeometry(0.025, 2.74, 39.64),
    glassMaterial,
  )
  windows.position.set(3.175, 2.1, -10)
  g.add(windows)
  // Terminal for a local third-person inspection.
  p.box(rubber, [-2.62, 0.79, -9], [0.46, 1.58, 1.92], [0, 0, 0], 0.054)
  for (const z of [-9.7, -9.25, -8.8, -8.35]) {
    p.box(enamel, [-2.374, 0.59, z], [0.066, 0.89, 0.419], [0, 0, 0], 0.019)
    for (let j = 0; j < 10; j++)
      p.box(rubber, [-2.338, 0.24 + j * 0.032, z], [0.009, 0.015, 0.31])
    p.box(light, [-2.337, 0.91, z], [0.012, 0.017, 0.081])
  }
  p.box(teal, [-2.37, 1.33, -9], [0.056, 0.49, 1.77])
  p.box(light, [-2.324, 1.59, -9], [0.02, 0.021, 1.72])
  p.box(yellow, [-2.324, 1.13, -9], [0.02, 0.021, 1.72])
  sign(
    g,
    '07   航班记录   LOG',
    1.58,
    0.27,
    [-2.326, 1.37, -9],
    [0, Math.PI / 2, 0],
  )
  for (let j = 0; j < 10; j++) {
    const z = 8 - 4 * j
    for (const s of [-1, 1]) {
      for (let k = 0; k < 12; k++)
        b.box(m.dark, [s * 1.21, 3.75, z + 0.111 * k], [0.24, 0.05, 0.047])
      for (let k = 0; k < 4; k++)
        b.box(
          m.alloy,
          [s * 2.91, 0.31, z - 0.72 + k * 0.48],
          [0.035, 0.012, 0.29],
        )
      b.box(m.alloy, [s * 1.29, 0.002, z], [0.024, 0.006, 3.92])
      b.box(m.dark, [s * 1.68, 0.003, z], [0.068, 0.009, 3.97])
    }
    for (let k = 0; k < 2; k++)
      b.box(m.alloy, [3.13, 1.99, z - 0.99 + 2 * k], [0.064, 2.7, 0.054])
    b.box(m.dark, [-2.9, 1.24, z], [0.024, 0.055, 3.88])
    b.box(m.grey, [0, 4.33, z], [6.11, 0.12, 3.88])
    b.box(m.dark, [0, 4.48, z], [1.96, 0.22, 3.78])
    for (let i = 0; i < 15; i++)
      b.box(m.alloy, [0, 4.62, z - 1.4 + 0.2 * i], [1.65, 0.12, 0.089])
  }
  for (const z of [3, -5, -17, -25])
    sign(
      g,
      '↑    07    ↑',
      1.68,
      0.48,
      [0, 0.007, z],
      [-Math.PI / 2, 0, 0],
      '#b7c3c4',
    )
  // Maintenance lines recessed under the ceiling.
  for (const s of [-1, 1])
    for (let j = 0; j < 3; j++)
      p.strut(
        j === 2 ? m.copper : m.alloy,
        [s * (2.05 + j * 0.166), 3.67, -30],
        [s * (2.05 + j * 0.166), 3.67, 10],
        0.055,
        12,
      )
  const frame = p.build('trim')
  g.add(frame)
  b.finish(g)
  return g
}

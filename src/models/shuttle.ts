import { deck, skid } from './ferry/layout'
import { hullIdentity, supplyLines, plate as livery } from './ferry/livery'
import { doors, type DoorSide } from './ferry/doors'
import { makeDrive, travel } from './ferry/airlockDrive'
import { vestibule } from './ferry/vestibule'
import { nose, access, aft } from './ferry/hardware'
import { flightDeck } from './ferry/flightDeck'
import * as T from 'three'
import { Parts, tau, type V } from './parts'
import { paint as c, stencil } from './ferry/finish'
import { Shell, gear, rim, tube, plate } from './ferry/form'
import { engine } from './ferry/engine'
import { quay } from './structure'

// Trim in ship coordinates before mirroring and extrusion. Preserve both
// swept edges outside the hull and reserve room for the bevel. A root that
// enters the cargo liner would pop in when the hangar layer becomes visible.
function trimWingRoot(outline: number[][], bevel: number) {
  const cut = deck.holdHalf + 0.055 + bevel
  const kept: number[][] = []
  let prev = outline[outline.length - 1]
  for (const point of outline) {
    if (point[0] < cut !== prev[0] < cut) {
      const u = (cut - prev[0]) / (point[0] - prev[0])
      kept.push([cut, prev[1] + (point[1] - prev[1]) * u])
    }
    if (point[0] >= cut) kept.push(point)
    prev = point
  }
  return kept
}

function airlock(
  frame: Parts,
  root: T.Group,
  which: DoorSide,
  installDrive: ReturnType<typeof makeDrive>,
) {
  const { sign: s, code } = doors[which]
  const p = new Parts(),
    g = new T.Group()
  const { z } = travel,
    side: V = [0, (s * Math.PI) / 2, 0]
  const panel = (
    mat: T.Material,
    x: number,
    y: number,
    w: number,
    h: number,
    depth: number,
    bevel = 0.022,
    dz = 0,
  ) => p.box(mat, [x * s, y, z + dz], [depth, h, w], [0, 0, 0], bevel)
  const surround = (
    mat: T.Material,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
  ) => {
    for (const sign of [-1, 1]) {
      frame.box(
        mat,
        [s * x, y, z + sign * (w + 1.7) * 0.25],
        [d, h, (w - 1.7) * 0.5],
        [0, 0, 0],
        0.02,
      )
      frame.box(
        mat,
        [s * (x + d / 2 - 0.022), y + sign * (h + 2.56) * 0.25, z],
        [0.044, (h - 2.56) * 0.5, 1.71],
        [0, 0, 0],
        0.02,
      )
    }
  }
  surround(c.graphite, 3.336, -0.38, 2.48, 3.27, 0.448)
  surround(c.steel, 3.528, -0.38, 2.09, 2.94, 0.103)
  surround(c.cavity, 3.51, -0.38, 1.83, 2.68, 0.042)
  // The fixed lip covers the perimeter seam. The plug unseats away from
  // this lip before traversing the pocket, leaving the threshold clear.
  for (const j of [-1, 1]) {
    frame.box(c.tile, [s * 3.55, -0.38, z + j * 0.838], [0.034, 2.554, 0.091])
    frame.box(c.tile, [s * 3.55, -0.38 + j * 1.258, z], [0.034, 0.077, 1.6])
  }
  panel(c.door, 3.672, -0.38, 1.646, 2.51, 0.05)
  panel(c.red, 3.702, -1.26, 1.63, 0.149, 0.014, 0.004)
  panel(c.graphite, 3.703, 0.196, 0.91, 0.739, 0.067, 0.032)
  panel(c.glass, 3.74, 0.196, 0.713, 0.55, 0.032, 0.014)
  panel(c.steel, 3.714, -0.674, 0.49, 0.22, 0.059)
  panel(c.red, 3.748, -0.674, 0.362, 0.09, 0.041)
  frame.box(
    c.armor,
    [s * 3.545, 1.139, z],
    [0.071, 0.152, 1.55],
    [0, 0, 0],
    0.018,
  )
  frame.box(c.warm, [s * 3.583, 1.135, z], [0.032, 0.054, 1.36])
  for (const j of [-1, 1]) {
    // Slim recessed pulls live on the jamb, clear of the sliding door.
    const dz = z + j * 1.145
    frame.box(
      c.tile,
      [s * 3.557, -0.38, dz],
      [0.041, 1.86, 0.156],
      [0, 0, 0],
      0.014,
    )
    frame.strut(c.copper, [s * 3.588, -1.23, dz], [s * 3.588, 0.47, dz], 0.021)
    for (const h of [-1.23, 0.47])
      frame.box(c.titanium, [s * 3.574, h, dz], [0.077, 0.084, 0.092])
    for (let i = 0; i < 10; i++)
      frame.box(
        c.chrome,
        [s * 3.579, -1.42 + i * 0.258, z + j * 1.019],
        [0.028, 0.042, 0.042],
      )
  }
  frame.box(c.tile, [s * 3.645, -1.721, z], [0.37, 0.114, 1.96])
  for (let i = 0; i < 16; i++)
    frame.box(
      i % 2 ? c.gold : c.tile,
      [s * 3.833, -1.712, z + (i - 7.5) * 0.12],
      [0.012, 0.109, 0.105],
    )
  stencil(g, 'EXIT   /   ' + code, 1.19, 0.205, [s * 3.704, 0.724, z], side)
  stencil(g, 'EMERGENCY RELEASE', 0.9, 0.082, [s * 3.706, -0.903, z], side)
  stencil(g, '↗    OPEN', 0.57, 0.086, [s * 3.705, -0.46, z], side)
  access(g, p, s, frame, code)
  g.add(p.build('pressure leaf'))
  for (const part of g.children) part.position.x -= 0.19 * s
  g.name = which + ' door'
  root.add(installDrive(which, g))
}

export function shuttle() {
  return assemble(true)
}
export function inspectionShell() {
  return assemble(false)
}
function assemble(detailed: boolean) {
  const p = new Parts(),
    legs = new T.Group(),
    labels = new T.Group()
  // Axial stations in metres. The shallow keel flows into a raised flight deck.
  const hull = new Shell(
    p,
    [
      [-quay.ship / 2, 0.31, 0.173, -1.22],
      [-20.88, 0.96, 0.46, -1.19],
      [-20.42, 1.61, 0.73, -1.14],
      [-19.5, 2.05, 0.95, -1.06],
      [-18.4, 2.42, 1.19, -0.94],
      [-17.25, 2.66, 1.42, -0.72],
      [-16.4, 2.83, 1.76, -0.46],
      [-15.04, 3.03, 2.43, 0.025],
      [-14.2, 3.18, 2.7, 0.13],
      [-12.6, 3.35, 2.94, 0.14],
      [-10.55, 3.47, 3.1, 0.07],
      [-7.5, 3.47, 3.19, 0.04],
      [4.1, 3.51, 3.25, 0.02],
      [9.4, 3.46, 3.12, 0.16],
      [12.5, 3.29, 2.92, 0.29],
      [16.2, 2.8, 2.35, 0.38],
      [18.4, 2.39, 1.94, 0.38],
    ],
    0,
    0.63,
  )
  hull.belt(c.tile, -21, -16.79)
  hull.panel(c.tile, -16.79, -12.47, 1.36, tau - 1.36)
  hull.belt(c.tile, -12.47, 18.4)
  tube(p, c.tile, 0, -1.22, -21, -20.975, 0.31, 0.32, 20)
  hull.panel(c.armor, -20.36, -19.59, -2.21, 2.21, 0.021)
  hull.panel(c.cream, -19.54, -17.36, -2.01, 2.01, 0.046, -1.92, 1.92)
  hull.panel(c.bone, -17.34, -16.77, -1.96, 1.96, 0.027)
  flightDeck(p, hull, labels, detailed)
  const installDrive = makeDrive()
  for (const s of [-1, 1]) {
    const panel = (
      mat: T.Material,
      a: number,
      b: number,
      t: number,
      u: number,
      lift: number,
      t2 = t,
      u2 = u,
    ) =>
      s > 0
        ? hull.panel(mat, a, b, t, u, lift, t2, u2)
        : hull.panel(mat, a, b, -u, -t, lift, -u2, -t2)
    panel(c.bone, -17.2, -10.09, 1.39, 1.957, 0.042, 1.15, 2.16)
    panel(c.red, -17.1, -10.1, 1.71, 1.84, 0.071, 1.78, 1.91)
    panel(c.graphite, -18.77, -17.75, 1.23, 1.64, 0.091)
    for (let k = 0; k < 3; k++)
      panel(
        k < 2 ? c.white : c.warm,
        -18.64 + k * 0.26,
        -18.49 + k * 0.26,
        1.307,
        1.51,
        0.115,
      )
    panel(c.bone, -12.42, -10.51, 0, 1.21, 0.073)
    panel(c.red, -10.47, -9.62, 0, 1.26, 0.092, 0, 1.17)
    panel(c.cream, -9.57, -9.39, 0, 1.23, 0.08)
    // Side sill is a heat shield. Canted plates protect it underneath the window belt.
    panel(c.graphite, -16.1, 13.2, 1.976, 2.38, 0.057, 2.04, 2.64)
    for (let j = 0; j < 24; j++) {
      const z = -14 + j * 1.11
      panel(j % 7 === 0 ? c.armor : c.tile, z, z + 1.071, 2.04, 2.654, 0.099)
      panel(c.steel, z + 0.04, z + 0.11, 2.09, 2.42, 0.127)
    }
    for (const [i, z] of [
      -9.37, -7.24, -4.73, -2.21, 0.19, 2.63, 5.05, 7.52, 9.77, 12.09, 14.21,
      16.32,
    ].entries()) {
      const end = Math.min(18.35, z + (i === 0 ? 2.08 : i < 8 ? 2.295 : 2))
      panel(
        i === 5 ? c.cream : i === 8 ? c.armor : c.bone,
        z,
        end,
        0,
        i >= 1 && i <= 3 ? livery.top - 0.005 : 1.39,
        0.046,
      )
      panel(i % 3 ? c.cream : c.armor, z, end, 1.73, 2.036, 0.05)
      panel(c.graphite, z + 0.205, end - 0.205, 0.47, 0.602, 0.068)
      for (let k = 0; k < 6; k++)
        panel(
          c.steel,
          z + 0.26 + k * 0.245,
          z + 0.32 + k * 0.245,
          0.474,
          0.604,
          0.092,
        )
    }
    // Close service-joint gaps on either side of the painted course.
    panel(c.bone, livery.aft + 0.017, 0.177, 0, 1.365, 0.046)
    for (const [a, b] of [
      [-4.931, -4.743],
      [-2.421, -2.223],
    ])
      panel(c.bone, a, b, 0, livery.top - 0.005, 0.046)
    // One continuous painted shoulder replaces the three overlapping skins.
    panel(
      c.graphite,
      -7.51,
      livery.fore,
      1.245,
      1.79,
      0.08,
      livery.bottom,
      1.79,
    )
    panel(c.graphite, livery.fore, livery.aft, livery.bottom, 1.79, 0.08)
    panel(c.graphite, livery.aft, 0.19, livery.bottom, 1.79, 0.08, 1.245, 1.79)
    panel(c.graphite, 0.19, 10.1, 1.245, 1.79, 0.08)
    for (let i = 0; i < 12; i++) {
      const z = -6.79 + i * 1.367
      p.box(
        c.armor,
        [s * 3.53, 0.36, z],
        [0.198, 1.02, 1.287],
        [0, 0, 0],
        0.095,
      )
      p.box(
        c.tile,
        [s * 3.609, 0.412, z],
        [0.132, 0.771, 1.028],
        [0, 0, 0],
        0.063,
      )
      p.box(
        i === 4 || i === 9 ? c.glass : c.cabin,
        [s * 3.68, 0.417, z],
        [0.04, 0.581, 0.855],
        [0, 0, 0],
        0.019,
      )
      if (i !== 4 && i !== 9) {
        p.box(
          i % 3 ? c.warm : c.phosphor,
          [s * 3.706, 0.619, z],
          [0.022, 0.042, 0.655],
        )
        p.box(c.armor, [s * 3.71, 0.39, z - 0.162], [0.026, 0.536, 0.023])
      }
      p.box(c.steel, [s * 3.545, -0.218, z], [0.131, 0.054, 1.16])
      for (let j = 0; j < 3; j++)
        p.box(
          c.chrome,
          [s * 3.635, -0.026, z + (j - 1) * 0.46],
          [0.03, 0.04, 0.04],
        )
      if (i < 7) p.box(c.red, [s * 3.58, -0.342, z], [0.045, 0.13, 1.35])
    }
    hullIdentity(hull, labels, s)
    airlock(p, labels, s === 1 ? 'starboard' : 'port', installDrive)
    nose(p, labels, hull, s)
    // Swept lifting surfaces and dark leading edge.
    const wing = (
      mat: T.Material,
      y: number,
      outline: number[][],
      t: number,
      edge = 0.063,
    ) =>
      plate(
        p,
        mat,
        trimWingRoot(outline, edge).map(([x, z]) => [s * x, -z]),
        t,
        [0, y, 0],
        [-Math.PI / 2, 0, 0],
        edge,
      )
    wing(
      c.tile,
      -0.84,
      [
        [2.2, -6.5],
        [3.4, -5.7],
        [11.95, 8.1],
        [12.52, 14.41],
        [3.01, 15.67],
      ],
      0.54,
      0.12,
    )
    wing(
      c.cream,
      -0.498,
      [
        [2.35, -5.9],
        [3.5, -5.25],
        [11.79, 8.28],
        [12.17, 14.16],
        [3.1, 15.3],
      ],
      0.13,
    )
    wing(
      c.armor,
      -0.375,
      [
        [8.7, 4.4],
        [11.66, 8.8],
        [12.02, 13.72],
        [8.78, 14.32],
      ],
      0.084,
    )
    wing(
      c.red,
      -0.311,
      [
        [10.83, 7.95],
        [11.46, 8.94],
        [11.81, 13.69],
        [11.18, 13.71],
      ],
      0.02,
      0.017,
    )
    for (let i = 0; i < 4; i++)
      wing(
        c.graphite,
        -0.306,
        [
          [9.01, 9 + i],
          [10.52, 9 + i],
          [10.56, 9.66 + i],
          [9.01, 9.66 + i],
        ],
        0.055,
        0.016,
      )
    for (let j = 0; j < 3; j++) {
      p.box(
        c.armor,
        [s * 11.97, -0.45 + j * 0.13, 12.64],
        [0.34, 0.33, 3],
        [0, 0, 0],
        0.092,
      )
    }
    p.box(
      s < 0 ? c.signal : c.green,
      [s * 12.16, -0.14, 12.04],
      [0.115, 0.153, 0.8],
    )
    supplyLines(p, hull, s)
    for (const z of [-3.8, -0.5, 2.34, 5.11, 7.91]) {
      p.box(
        c.graphite,
        [s * 4.03, -0.26, z + 4],
        [1.33, 0.44, 0.18],
        [0, 0, 0],
        0.067,
      )
    }
    engine(p, s, labels)
    for (const z of [-2, 10.5]) {
      const x = 4.65 * s
      p.add(new T.CylinderGeometry(0.77, 0.61, 0.61, 24), c.graphite, [
        x,
        -1.05,
        z,
      ])
      p.add(new T.CylinderGeometry(0.53, 0.44, 0.16, 28), c.titanium, [
        x,
        -1.36,
        z,
      ])
      p.add(new T.CylinderGeometry(0.38, 0.38, 0.08, 28), c.cavity, [
        x,
        -1.44,
        z,
      ])
      p.add(
        new T.TorusGeometry(0.41, 0.037, 8, 28),
        c.chrome,
        [x, -1.459, z],
        [Math.PI / 2, 0, 0],
      )
    }
    for (const z of skid.rows) {
      const leg = new Parts()
      gear(leg, s, z)
      const pivot = new T.Group()
      pivot.name = 'gear:' + s + ':' + z
      pivot.position.set(s * (z < 0 ? 2.1 : 3.28), -2.45, z)
      const inner = leg.build('landing strut')
      inner.position.copy(pivot.position).negate()
      pivot.add(inner)
      legs.add(pivot)
      p.box(
        c.graphite,
        [pivot.position.x * 0.89, -2.39, z],
        [1.24, 0.24, 3.24],
        [0, 0, 0],
        0.108,
      )
    }
  }
  p.box(c.graphite, [0, 3.071, 0.79], [2.9, 0.62, 21.4], [0, 0, 0], 0.26)
  for (let j = 0; j < 9; j++) {
    const z = -8.32 + j * 2.286
    p.box(
      j === 1 || j === 2 ? c.red : c.cream,
      [0, 3.327, z],
      [2.34, 0.32, 2.212],
      [0, 0, 0],
      0.115,
    )
    if (j % 3 === 0) {
      p.box(c.cavity, [0, 3.49, z], [1.67, 0.08, 1.34])
      for (let l = 0; l < 9; l++)
        p.box(
          c.armor,
          [0, 3.55, z - 0.56 + l * 0.14],
          [1.61, 0.06, 0.065],
          [0.2, 0, 0],
        )
    }
  }
  stencil(
    labels,
    '407',
    1.94,
    1.34,
    [0, 3.492, -3.748],
    [-Math.PI / 2, 0, 0],
    '#ece7d7',
  )
  for (const s of [-1, 1]) {
    p.strut(c.steel, [s * 1.4, 3, -7], [s * 1.46, 3.79, -6.07], 0.032)
    p.box(c.warm, [s * 1.46, 3.79, -6.06], [0.064, 0.06, 0.153])
  }
  vestibule(p, labels)
  aft(p, labels, hull)
  const g = p.build('shuttle')
  legs.name = 'landing gear'
  g.add(labels, legs)
  return g
}

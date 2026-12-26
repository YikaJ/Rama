import * as T from 'three'
import { Parts, tau, type V } from '../parts'
import { paint as c, stencil } from './finish'
import { Shell, cord, rim, tube } from './form'

export function access(
  g: T.Group,
  p: Parts,
  s: number,
  frame: Parts,
  code: string,
) {
  const z = -8.88,
    rot: V = [0, (s * Math.PI) / 2, 0]
  const box = (
    mat: T.Material,
    depth: number,
    h: number,
    dz: number,
    w: number,
    height: number,
    t: number,
    r = 0.004,
  ) => p.box(mat, [s * depth, h, z + dz], [t, height, w], [0, 0, 0], r)
  const type = (
    text: string,
    y: number,
    dz: number,
    w: number,
    h: number,
    color = '#2a292a',
    d = 3.715,
  ) => stencil(g, text, w, h, [s * d, y, z + s * dz], rot, color)
  // Pressure gasket, inset screws, sill grips, hold-open pins and cut-out markings.
  for (const j of [-1, 1]) {
    box(c.steel, 3.712, -0.39, 0.764 * j, 0.011, 2.302, 0.011)
    box(c.graphite, 3.713, 0.196, 0.529 * j, 0.052, 0.698, 0.034)
    for (const y of [-1.535, 0.862]) {
      box(c.titanium, 3.711, y, 0.584 * j, 0.35, 0.017, 0.013)
      box(
        c.titanium,
        3.711,
        y - 0.091 * Math.sign(y),
        0.756 * j,
        0.017,
        0.203,
        0.013,
      )
    }
    for (let k = 0; k < 8; k++) {
      const y = 0.74 - k * 0.309
      box(c.graphite, 3.705, y, 0.799 * j, 0.052, 0.052, 0.011)
      box(c.steel, 3.71, y, 0.799 * j, 0.033, 0.033, 0.006)
    }
    for (let k = 0; k < 5; k++) {
      box(c.red, 3.711, -0.22 + 0.143 * k, 0.642 * j, 0.066, 0.083, 0.009)
      box(
        c.steel,
        3.762,
        0.194 + 0.31 * j,
        0.17 * k - 0.34,
        0.019,
        0.019,
        0.017,
      )
    }
  }
  box(c.steel, 3.702, -1.458, 0, 0.88, 0.129, 0.01)
  for (let i = 0; i < 35; i++)
    box(
      c.cavity,
      3.712,
      -1.461,
      (i - 17) * 0.023,
      i % 3 ? 0.009 : 0.017,
      0.081,
      0.009,
      0,
    )
  type('CABIN   /   01', -0.294, 0.005, 0.477, 0.071)
  type('MANUAL   •   PUSH', -1.046, 0, 0.47, 0.047)
  type('DANGER   —   PRESSURIZED', -1.26, 0, 1.23, 0.111, '#fff0d0', 3.716)
  type(code, -0.66, -0.54, 0.352, 0.204)
  type('紧急开启', -0.685, 0.497, 0.289, 0.096)
  type('PRESS', -0.58, 0.497, 0.225, 0.069)
  p = frame
  box(c.graphite, 3.64, 0.38, 1.54, 0.45, 0.83, 0.21, 0.057)
  box(c.armor, 3.748, 0.38, 1.54, 0.371, 0.746, 0.033)
  box(c.glass, 3.771, 0.502, 1.54, 0.285, 0.345, 0.022)
  for (let k = 0; k < 4; k++)
    box(
      k === 0 ? c.green : c.cabin,
      3.788,
      0.597 - 0.053 * k,
      1.55,
      0.169,
      0.021,
      0.012,
    )
  for (let k = 0; k < 3; k++)
    for (let l = 0; l < 3; l++)
      box(
        c.tile,
        3.77,
        0.253 - 0.068 * k,
        1.45 + 0.085 * l,
        0.065,
        0.048,
        0.024,
      )
  box(c.phosphor, 3.77, 0.044, 1.54, 0.174, 0.014, 0.011)
}

export function aft(p: Parts, g: T.Group, hull: Shell) {
  // Tapered pressure plug with an octagonal service hatch and hydraulic collar.
  p.add(
    new T.CylinderGeometry(2.36, 2.38, 0.2, 40),
    c.armor,
    [0, 0.38, 18.395],
    [Math.PI / 2, 0, 0],
    [1, 1, 0.831],
  )
  tube(p, c.cavity, 0, 0.33, 18.46, 18.67, 1.61, 1.61, 12)
  rim(p, c.titanium, 0, 0.33, 18.67, 1.447, 0.094)
  rim(p, c.red, 0, 0.33, 18.702, 1.32, 0.066)
  tube(p, c.armor, 0, 0.33, 18.622, 18.71, 1.22, 1.22, 12)
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24,
      x = Math.cos(a),
      y = Math.sin(a)
    p.box(
      j % 3 === 0 ? c.gold : c.steel,
      [x * 1.425, 0.33 + y * 1.425, 18.77],
      [0.203, 0.129, 0.076],
      [0, 0, a],
      0.015,
    )
    p.add(new T.SphereGeometry(0.045, 7, 5), c.cavity, [
      x * 1.422,
      0.33 + y * 1.422,
      18.814,
    ])
  }
  for (let j = 0; j < 12; j++)
    p.box(c.graphite, [0, -0.547 + 0.148 * j, 18.726], [1.53, 0.044, 0.049])
  for (const s of [-1, 1]) {
    const x = s * 1.852
    p.box(c.tile, [x, 0.402, 18.519], [0.55, 1.92, 0.19], [0, 0, 0], 0.07)
    for (const y of [-0.24, 0.47, 1.09]) {
      tube(p, c.titanium, x, y, 18.6, 18.87, 0.195, 0.223, 18)
      tube(p, c.cavity, x, y, 18.872, 18.881, 0.168, 0.168, 18)
      rim(p, c.chrome, x, y, 18.9, 0.195, 0.026)
    }
    p.box(c.red, [s * 1.2, 1.78, 18.5], [0.332, 0.127, 0.164])
    for (let i = 0; i < 7; i++) {
      const a = 1.232 + 0.124 * i
      hull.cage(
        i % 2 ? c.armor : c.titanium,
        10.6,
        18.35,
        a * s,
        a * s,
        0.092,
        0.058,
      )
    }
    if (s === 1)
      for (const z of [11.9, 13.6, 15.3, 17.2])
        hull.belt(c.graphite, z, z + 0.12, 0.117)
    for (let j = 0; j < 3; j++) {
      cord(
        p,
        j === 0 ? c.copper : c.steel,
        [
          [s * (2.35 + j * 0.18), 2.5, 7],
          [s * (2.73 + j * 0.18), 2.29, 9],
          [s * (2.84 + j * 0.18), 1.86, 11],
          [s * (2.63 + j * 0.18), 1.55, 15.7],
          [s * 2.11, 1.31, 17.9],
        ],
        0.073,
      )
    }
  }
  p.box(c.tile, [0, 0.28, 18.775], [1.18, 0.49, 0.082], [0, 0, 0], 0.032)
  stencil(g, '407', 0.834, 0.435, [0, 0.28, 18.821], [0, 0, 0], '#ebe2d5')
}

export function nose(p: Parts, g: T.Group, h: Shell, s: number) {
  // Recessed attitude thruster cluster on the upper chine.
  const panel = (
    mat: T.Material,
    start: number,
    end: number,
    a: number,
    b: number,
    depth: number,
  ) =>
    s > 0
      ? h.panel(mat, start, end, a, b, depth)
      : h.panel(mat, start, end, -b, -a, depth)
  panel(c.graphite, -19.43, -17.93, 0.424, 0.872, 0.072)
  panel(c.armor, -19.32, -18.02, 0.473, 0.828, 0.089)
  for (let i = 0; i < 3; i++) {
    const z = -19.083 + i * 0.39
    const center = new T.Vector3(...h.point(z, s * 0.643, 0.131)),
      axis = new T.Vector3(0.294 * s, 0.91, -0.37).normalize()
    const q = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      axis,
    )
    p.add(
      new T.TorusGeometry(0.137, 0.031, 8, 24),
      c.titanium,
      center.toArray(),
      q,
    )
    p.add(new T.CircleGeometry(0.132, 24), c.cavity, center.toArray(), q)
  }
  panel(c.red, -19.25, -17.76, 1.869, 1.966, 0.097)
  panel(c.red, -17.75, -17.05, 1.87, 1.955, 0.082)
  panel(c.tile, -19.49, -19.33, 1.21, 1.65, 0.088)
  panel(c.titanium, -18.92, -18.85, 0.91, 1.56, 0.126)
  panel(c.graphite, -12.25, -10.8, 0.54, 0.88, 0.136)
  for (let k = 0; k < 10; k++)
    panel(c.armor, -12.22 + k * 0.137, -12.15 + k * 0.137, 0.55, 0.866, 0.156)
  for (let j = 0; j < 5; j++)
    panel(c.steel, -11.93 + j * 0.225, -11.85 + j * 0.225, 0.92, 1.007, 0.144)
  h.cage(c.graphite, -16.16, -13.77, 1.398 * s, 1.274 * s, 0.135, 0.034)
  // Colour-coded emergency cut zones hugging the sloping nose.
  for (let j = 0; j < 10; j++)
    panel(c.gold, -15.68 + 0.222 * j, -15.56 + 0.222 * j, 1.367, 1.39, 0.121)
}

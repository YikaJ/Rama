import * as T from 'three'
import type { V } from '../parts'
import { stencil } from './finish'
import { Parts, tau } from '../parts'
import { paint as c } from './finish'
import { Shell, tube, rim, cord, plate } from './form'

export function engine(p: Parts, s: number, labels: T.Group) {
  const x = s * 7.16,
    y = -0.53
  const nacelle = new Shell(
    p,
    [
      [-1.84, 1.35, 1.28, y],
      [-1.72, 1.53, 1.45, y],
      [-1.3, 1.76, 1.68, y],
      [0.5, 1.98, 1.98, y],
      [3.8, 2.01, 2.08, y],
      [9.25, 1.99, 2.02, y],
      [11.14, 1.8, 1.87, y],
      [13.5, 1.75, 1.75, y],
      [15, 1.96, 1.96, y],
      [16.5, 1.78, 1.78, y],
    ],
    x,
    0.84,
  )
  nacelle.belt(c.cavity, -1.84, 16.5)
  for (let j = 0; j < 10; j++) {
    const a = (j * tau) / 10,
      b = a + tau / 10
    nacelle.panel(
      j % 5 === 0 ? c.armor : c.cream,
      -1.24,
      3.2,
      a + 0.011,
      b - 0.011,
      0.04,
    )
    nacelle.panel(
      j % 3 === 1 ? c.armor : c.bone,
      3.83,
      9.18,
      a + 0.013,
      b - 0.013,
      0.042,
    )
    nacelle.panel(c.titanium, 9.27, 10.58, a + 0.013, b - 0.013, 0.06)
    nacelle.panel(
      j % 2 ? c.graphite : c.armor,
      13.63,
      15.64,
      a + 0.022,
      b - 0.022,
      0.1,
    )
    nacelle.cage(c.steel, 10.23, 14.15, a, a + 0.09, 0.23, 0.064)
    nacelle.cage(c.copper, 10.6, 13.73, a + 0.13, a + 0.22, 0.12, 0.043)
    for (let l = 0; l < 4; l++)
      nacelle.panel(
        c.cavity,
        5.18 + l * 0.25,
        5.34 + l * 0.25,
        a + 0.123,
        b - 0.123,
        0.068,
      )
  }
  nacelle.belt(c.red, 0.56, 1.24, 0.065)
  nacelle.belt(c.bone, 1.24, 1.36, 0.069)
  nacelle.belt(c.graphite, 3.19, 3.81, 0.066)
  nacelle.belt(c.copper, 3.37, 3.54, 0.082)
  for (let i = 0; i < 9; i++)
    nacelle.belt(
      i % 3 ? c.titanium : c.chrome,
      10.9 + i * 0.26,
      10.99 + i * 0.26,
      0.076,
    )
  // Intake lips, guide vanes and recessed inlet core.
  tube(p, c.cavity, x, y, -1.85, -1.63, 1.36)
  rim(p, c.titanium, x, y, -1.86, 1.38, 0.123)
  rim(p, c.chrome, x, y, -1.97, 1.28, 0.034)
  rim(p, c.phosphor, x, y, -1.88, 1.03, 0.025)
  tube(p, c.armor, x, y, -2.23, -1.855, 0.24, 0.53)
  tube(p, c.tile, x, y, -2.27, -2.23, 0.19)
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32
    p.strut(
      c.steel,
      [x + 0.5 * Math.cos(a), y + 0.5 * Math.sin(a), -1.91],
      [x + 1.22 * Math.cos(a + 0.19), y + 1.22 * Math.sin(a + 0.19), -1.9],
      0.035,
      5,
    )
  }
  // Recess the nozzle. Avoid a cap over the glowing throat.
  tube(p, c.cavity, x, y, 16.28, 16.57, 1.78)
  for (let i = 0; i < 6; i++)
    rim(
      p,
      i === 2 || i === 5 ? c.phosphor : c.steel,
      x,
      y,
      16.63 + 0.05 * i,
      0.24 + 0.176 * i,
      0.056,
    )
  for (let i = 0; i < 28; i++) {
    const a = (i * tau) / 28,
      b = a + tau / 28
    const bell = new Shell(
      p,
      [
        [15.81, 1.89, 1.89, y],
        [16.33, 2.01, 2.01, y],
        [17.1, 1.62, 1.62, y],
        [18.24, 1.36, 1.36, y],
        [20.52, 1.89, 1.89, y],
        [20.94, 1.93, 1.93, y],
      ],
      x,
      1,
    )
    bell.panel(
      i % 2 ? c.titanium : c.armor,
      15.81,
      20.94,
      a + 0.003,
      b - 0.003,
      0,
    )
    bell.cage(c.graphite, 16.3, 20.85, a, a, 0.036, 0.044)
    p.strut(
      c.copper,
      bell.point(16.4, a, 0.04),
      bell.point(18.44, a, 0.18),
      0.051,
    )
    // Inner-facing faceted graphite liner.
    bell.panel(i % 3 === 0 ? c.armor : c.graphite, 16.62, 20.91, b, a, -0.115)
    bell.cage(c.titanium, 18.39, 20.88, a, a, -0.124, 0.022)
    bell.panel(c.steel, 20.51, 20.74, a + 0.014, b - 0.014, 0.026)
    const pos = bell.point(19.74, (a + b) / 2, 0.042)
    p.add(new T.SphereGeometry(0.044, 6, 4), c.chrome, pos)
    p.strut(
      c.chrome,
      bell.point(16.43, a, 0.123),
      bell.point(17.59, a, 0.176),
      0.058,
    )
  }
  for (const z of [16.1, 16.36, 17.85, 18.34, 20.86])
    rim(
      p,
      z === 18.34 ? c.copper : c.steel,
      x,
      y,
      z,
      z > 20 ? 1.93 : z > 17 ? 1.57 : 2.015,
      0.06,
    )
  rim(p, c.phosphor, x, y, 18.27, 1.16, 0.031)
  for (let i = 0; i < 8; i++) {
    const z = 18.45 + i * 0.273
    rim(
      p,
      i === 1 ? c.phosphor : c.titanium,
      x,
      y,
      z,
      1.249 + (z - 18.24) * 0.23,
      0.014,
    )
  }
  for (let i = 0; i < 20; i++) {
    const a = (tau * i) / 20
    const ax = Math.sin(a),
      ay = Math.cos(a)
    p.strut(
      c.steel,
      [x + ax * 1.19, y + ay * 1.19, 18.3],
      [x + ax * 1.77, y + ay * 1.77, 20.85],
      0.039,
    )
  }
  rim(p, c.chrome, x, y, 20.865, 1.792, 0.054)
  rim(p, c.steel, x, y, 20.94, 1.86, 0.06)
  for (let j = 0; j < 3; j++) {
    const t = j * 0.16
    cord(
      p,
      j === 2 ? c.copper : c.steel,
      [
        [x + s * 0.86, 1.3, 7],
        [x + s * 1.14, 1.38 + t, 9.38],
        [x + s * 1.33, 1.03 + t, 11.2],
        [x + s * 1.25, 1.02 + t, 13.66],
        [x + s * 1.12, 1.24, 14.37],
      ],
      0.058,
    )
  }
  for (const z of [2.5, 8.2]) {
    p.box(
      c.graphite,
      [x + s * 1.98, y, z],
      [0.24, 0.84, 1.33],
      [0, 0, 0],
      0.106,
    )
    p.box(c.steel, [x + s * 2.1, y, z], [0.05, 0.64, 1.17])
    for (let i = 0; i < 5; i++)
      p.box(
        c.cavity,
        [x + s * 2.14, y, z - 0.4 + i * 0.2],
        [0.075, 0.47, 0.11],
        [0.26, 0, 0],
      )
  }
  // Twin stabilisers on a faired root. All offsets below are local to
  // the fin so its markings remain attached when the cant is adjusted.
  const base = new T.Vector3(x, 1.0, 10.5)
  const tilt = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(0, 0, 1),
    -s * 0.255,
  )
  const rot: V = [
    ...new T.Euler()
      .setFromQuaternion(
        tilt
          .clone()
          .multiply(
            new T.Quaternion().setFromAxisAngle(
              new T.Vector3(0, 1, 0),
              Math.PI / 2,
            ),
          ),
      )
      .toArray()
      .slice(0, 3),
  ] as V
  const pos = (u: number, v: number, d: number): V =>
    new T.Vector3(d * s, v, -u).applyQuaternion(tilt).add(base).toArray()
  const fin = (
    mat: T.Material,
    pts: number[][],
    d: number,
    t = 0.035,
    edge = 0.022,
  ) => plate(p, mat, pts, t, pos(0, 0, d), rot, edge)
  fin(
    c.armor,
    [
      [3.6, -0.21],
      [-1.15, 4.97],
      [-4.19, 4.97],
      [-5.68, 3.06],
      [-6, -0.27],
    ],
    0,
    0.33,
    0.096,
  )
  fin(
    c.red,
    [
      [-0.22, 4.11],
      [-1.16, 5],
      [-4.18, 5],
      [-4.84, 4.11],
    ],
    0.265,
  )
  fin(
    c.bone,
    [
      [0.14, 3.7],
      [-0.15, 4.02],
      [-4.91, 4.02],
      [-5.12, 3.7],
    ],
    0.265,
  )
  fin(
    c.graphite,
    [
      [-4.01, 3.55],
      [-5.14, 3.55],
      [-5.66, 2.89],
      [-5.85, 0.7],
      [-4.54, 1.36],
    ],
    0.26,
  )
  fin(
    c.titanium,
    [
      [2.99, 0.24],
      [0.01, 3.49],
      [0.4, 2.31],
      [1.86, 0.24],
    ],
    0.26,
  )
  fin(
    c.cream,
    [
      [1.7, 1.1],
      [-4.6, 0.76],
      [-4.8, 0.4],
      [2.2, 0.4],
    ],
    0.275,
  )
  for (let k = 0; k < 6; k++) {
    p.strut(
      c.steel,
      pos(-4.87, 1.29 + k * 0.3, 0.272),
      pos(-5.49 + k * 0.047, 1.29 + k * 0.3, 0.272),
      0.031,
    )
  }
  for (const side of [-1, 1]) {
    p.box(
      c.armor,
      [x + side * 0.28, 1.35, 10.92],
      [0.51, 0.57, 6.27],
      [0, 0, 0],
      0.21,
    )
    p.box(
      c.graphite,
      [x + side * 0.37, 1.42, 10.43],
      [0.62, 0.23, 3.97],
      [0, 0, 0],
      0.082,
    )
  }
  const signRot = new T.Euler().setFromQuaternion(
    tilt
      .clone()
      .multiply(
        new T.Quaternion().setFromAxisAngle(
          new T.Vector3(0, 1, 0),
          (s * Math.PI) / 2,
        ),
      ),
  )
  const sr: V = [signRot.x, signRot.y, signRot.z]
  stencil(labels, '407', 2.52, 1.416, pos(-2.39, 2.705, 0.269), sr, '#e6e2d5')
  stencil(
    labels,
    'ORBITAL  /  07',
    1.93,
    0.31,
    pos(-2.39, 1.685, 0.269),
    sr,
    '#d6dadc',
  )
  p.box(c.signal, pos(-4, 5.08, 0.036), [0.17, 0.094, 0.29])
  p.box(
    s > 0 ? c.green : c.signal,
    [x + s * 2.09, y + 0.38, 2.5],
    [0.118, 0.078, 0.35],
  )
}

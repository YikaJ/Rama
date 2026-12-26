import { seats, crewEntry } from './seats'
import { instruments } from './instruments'
import * as T from 'three'
import { Parts, type V } from '../parts'
import { skins } from '../structure'
import { Shell, cord } from './form'
import { paint as c, stencil } from './finish'

const windscreen = new T.MeshPhysicalMaterial({
  color: 0x10202b,
  metalness: 0.27,
  roughness: 0.105,
  clearcoat: 0.65,
  clearcoatRoughness: 0.128,
  transparent: true,
  opacity: 0.43,
  depthWrite: false,
  envMapIntensity: 0.92,
})
skins.add(windscreen)
// The sill, windshield, entry leaves, lights and walkable geometry belong to
// the shell. Only the seats and instruments have an alternate distant view.
export function flightFittings() {
  const fittings = new Parts(),
    cabin = new T.Group()
  seats(fittings, cabin)
  instruments(fittings, cabin)
  cabin.name = 'flight deck fittings'
  cabin.add(fittings.build('seats and instruments'))
  return cabin
}
export function outline() {
  const p = new Parts()
  for (const s of [-1, 1]) {
    p.box(c.graphite, [s * 1.03, 0.433, -14.07], [0.85, 0.48, 0.926])
    p.box(
      c.armor,
      [s * 1.03, 1.144, -13.725],
      [0.806, 1.238, 0.284],
      [-0.085, 0, 0],
      0.065,
    )
    p.box(
      c.graphite,
      [s * 1.03, 1.944, -13.653],
      [0.455, 0.414, 0.278],
      [0.136, 0, 0],
      0.07,
    )
    for (const d of [-1, 1])
      p.box(
        c.gold,
        [s * 1.03 + d * 0.21, 1.24, -13.901],
        [0.057, 1.07, 0.036],
        [-0.085, 0, 0],
      )
  }
  p.box(c.tile, [0, 0.893, -15.46], [3.95, 0.773, 0.364], [-0.58, 0, 0])
  p.box(c.phosphor, [0, 1.206, -15.332], [3.534, 0.019, 0.028])
  return p.build('flight deck outline')
}
export function flightDeck(
  p: Parts,
  h: Shell,
  labels: T.Group,
  detailed = true,
) {
  // Separate pressure frame and transparent inserts, with seats and a lit control surface behind them.
  p.box(c.tile, [0, -0.05, -14.79], [5, 0.31, 3.91])
  // Hollow return walls accommodate the two crew-door leaves.
  for (const s of [-1, 1])
    for (const z of [-12.76, -12.46])
      p.box(c.graphite, [s * 1.515, 1.15, z], [1.9, 2.75, 0.04])
  p.box(c.graphite, [0, 2.36, -12.61], [1.13, 0.33, 0.33])
  p.box(c.tile, [0, 0.018, -12.61], [1.19, 0.174, 0.46])
  crewEntry(p, labels)
  labels.add(detailed ? flightFittings() : outline())
  for (const s of [-1, 1]) {
    const panel = (
      mat: T.Material,
      z: number,
      end: number,
      a: number,
      b: number,
      lift: number,
      a2 = a,
      b2 = b,
    ) =>
      s > 0
        ? h.panel(mat, z, end, a, b, lift, a2, b2)
        : h.panel(mat, z, end, -b, -a, lift, -b2, -a2)
    panel(c.graphite, -16.86, -16.58, 0, 1.43, 0.086)
    panel(c.graphite, -16.71, -12.37, 1.225, 1.446, 0.079, 1.091, 1.29)
    panel(c.graphite, -14.95, -12.43, 0, 0.693, 0.077, 0, 1.16)
    panel(c.graphite, -12.86, -12.36, 0.74, 1.237, 0.083)
    panel(c.graphite, -16.8, -14.74, 0, 0.029, 0.122)
    panel(windscreen, -16.68, -14.85, 0.025, 0.915, 0.104, 0.018, 0.67)
    panel(windscreen, -16.65, -14.83, 0.914, 1.282, 0.104, 0.666, 1.254)
    panel(windscreen, -14.91, -13.44, 0.675, 1.255, 0.104, 0.829, 1.183)
    panel(windscreen, -13.47, -12.77, 0.827, 1.185, 0.104, 0.992, 1.106)
    h.cage(c.graphite, -16.71, -14.8, s * 0.92, s * 0.672, 0.11, 0.104)
    h.cage(c.titanium, -16.68, -14.84, s * 0.92, s * 0.672, 0.183, 0.039)
    h.cage(c.armor, -16.69, -14.81, s * 0.02, s * 0.018, 0.133, 0.046)
    h.cage(c.graphite, -16.74, -12.58, s * 1.292, s * 1.182, 0.096, 0.087)
    h.cage(c.copper, -16.74, -12.58, s * 1.307, s * 1.197, 0.179, 0.016)
    for (const [z, t1, t2] of [
      [-16.65, 0, 1.285],
      [-14.85, 0, 1.266],
      [-13.46, 0.788, 1.21],
      [-12.81, 0.89, 1.21],
    ]) {
      for (let k = 0; k < 18; k++) {
        const a = t1 + ((t2 - t1) * k) / 18,
          b = t1 + ((t2 - t1) * (k + 1)) / 18
        p.strut(
          c.graphite,
          h.point(z, a * s, 0.126),
          h.point(z, b * s, 0.126),
          0.06,
          7,
        )
        if (k % 3 === 0)
          p.add(
            new T.SphereGeometry(0.017, 6, 5),
            c.chrome,
            h.point(z, a * s, 0.184),
          )
      }
    }
    panel(c.bone, -14.78, -12.37, 0, 0.619, 0.115, 0, 0.939)
    // A pair of maintenance panels with flush fasteners under the side windscreen.
    for (const z of [-13.995, -11.961]) {
      const x0 = z < -13 ? 3.208 : 3.37
      const ang = z < -13 ? 0.103 : 0.064
      const rot: V = [0, s * ang, 0]
      p.box(c.armor, [s * x0, -0.16, z], [0.15, 0.677, 1.57], rot, 0.07)
      p.box(
        c.cream,
        [s * (x0 + 0.058), -0.16, z],
        [0.116, 0.572, 1.475],
        rot,
        0.047,
      )
      for (const v of [-1, 1])
        for (const a of [-1, 1])
          p.add(new T.SphereGeometry(0.027, 6, 5), c.titanium, [
            s * (x0 + 0.112 + ang * v * 0.637),
            -0.16 + a * 0.194,
            z + v * 0.637,
          ])
      p.box(
        c.tile,
        [s * (x0 + 0.12), -0.082, z],
        [0.04, 0.132, 0.42],
        rot,
        0.017,
      )
      p.box(c.copper, [s * (x0 + 0.148), -0.082, z], [0.023, 0.056, 0.291], rot)
      // Use the same local panel normal for the latch and both markings.
      // The two sides mirror about the vessel axis, never across the text.
      const markOffset = 0.063
      stencil(
        labels,
        z < -13 ? 'NO STEP' : 'RESCUE',
        z < -13 ? 0.722 : 0.91,
        0.142,
        [
          s * (x0 + 0.058 + markOffset * Math.cos(ang)),
          -0.303,
          z - markOffset * Math.sin(ang),
        ],
        [0, s * (Math.PI / 2 + ang), 0],
      )
    }
    cord(
      p,
      c.armor,
      [
        [s * 2.5, -0.11, -17.41],
        [s * 2.72, -0.18, -17.09],
        [s * 2.9, -0.182, -16.08],
      ],
      0.033,
    )
    for (let k = 0; k < 4; k++) {
      panel(c.graphite, -16.71 + 0.21 * k, -16.56 + 0.21 * k, 1.53, 1.69, 0.12)
      panel(c.armor, -16.7 + 0.21 * k, -16.66 + 0.21 * k, 1.51, 1.71, 0.147)
    }
    // Roof-mounted optical trackers.
    p.box(
      c.graphite,
      [s * 0.84, 2.958, -12.96],
      [0.33, 0.21, 1.06],
      [0.18, 0, 0],
      0.062,
    )
    p.box(
      c.warm,
      [s * 0.84, 2.938, -13.496],
      [0.178, 0.053, 0.042],
      [0.18, 0, 0],
    )
  }
}

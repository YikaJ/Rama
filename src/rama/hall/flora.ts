import * as T from 'three'
import { random, tau } from '../plan'
import type { Vec } from '../../lighting/layout'
import type { HallKit } from './build'
import { planters, clockX, clockZ, seating } from './plan'

const level: Vec = [Math.PI / 2, 0, 0]
const brass = 0xbe9055

// Each leaf has a curved spine, a crease and two differently drooping
// edges. Backlit leaves and stems cast into the same solar depth field.
export function winterGarden(k: HallKit) {
  const { disk, bead, hoop, add, rod, box } = k
  const rng = random(13775)
  function frond(
    p: Vec,
    a: number,
    length: number,
    breadth: number,
    rise: number,
    curl: number,
    color: number,
  ) {
    const g = new T.PlaneGeometry(1, 1, 2, 6)
    const { position, uv } = g.attributes
    const ca = Math.cos(a),
      sa = Math.sin(a)
    const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
    const twist = (rng() - 0.5) * 2.37
    for (let i = 0; i < position.count; i++) {
      const t = uv.getY(i),
        u = uv.getX(i) * 2 - 1
      const radius = length * t
      const w =
        breadth * u * (0.018 + Math.pow(Math.sin(Math.PI * t), 0.62)) * (1 + 0.19 * Math.sin(i * 1.47))
      const v = w * Math.cos(twist * t)
      const y = t * rise - curl * t * t + w * Math.sin(twist * t) - Math.abs(w) * 0.31
      position.setXYZ(i, radius * ca - v * sa, y, radius * sa + v * ca)
      const green = 0.47 + t * 0.77 + (u === 0 ? 0.15 : 0)
      colors.setXYZ(i, green * (0.85 + 0.29 * t), green, green * 0.81)
    }
    g.setAttribute('color', colors)
    g.computeVertexNormals()
    add('leaves', g, p, color)
  }
  function rose(x: number, y: number, z: number, size: number) {
    const petalColor = [0xf9e4c8, 0xf4f3e0, 0xfff8e4, 0xdedac7]
    for (let j = 0; j < 12; j++) {
      const a = 2.4 * j,
        layer = j / 12
      const petal = new T.PlaneGeometry(1, 1, 3, 2)
      const { position, uv } = petal.attributes
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i) * 2 - 1,
          t = uv.getY(i)
        const width = (0.15 + 0.53 * layer) * (1 - 0.33 * (1 - t)) * size
        const r = (0.05 + 0.28 * layer + t * t * (0.14 + layer * 0.69) - u * u * 0.124) * size
        position.setXYZ(
          i,
          r,
          (t * (1 - 0.48 * layer) - t ** 3 * 0.26 * layer - u * u * 0.14) * size,
          u * width,
        )
      }
      petal.rotateY(a)
      petal.rotateZ(0.36 * Math.sin(j * 0.3))
      petal.computeVertexNormals()
      add('porcelain', petal, [x, y, z], petalColor[j % 4])
    }
  }
  for (const [i, [x, , z]] of planters.entries()) {
    const tall = i < 3 || i === 5
    const pot = new T.LatheGeometry(
      [
        [0.2, 0],
        [0.29, 0.055],
        [0.262, 0.163],
        [0.35, 0.47],
        [0.371, 0.723],
        [0.386, 0.776],
        [0.395, 0.807],
        [0.347, 0.818],
        [0.335, 0.74],
      ].map(([r, y]) => new T.Vector2(r, y)),
      36,
    )
    add('paint', pot, [x, 0, z], 0x42655c)
    for (const [y, r] of [
      [0.06, 0.299],
      [0.712, 0.375],
      [0.734, 0.38],
      [0.802, 0.391],
    ])
      hoop('brass', [x, y, z], r, 0.013, brass, level)
    disk('shadow', [x, 0.71, z], 0.346, 0.099, 0x493c27)
    for (let j = 0; j < 16; j++) {
      const a = j * 2.4
      rod(
        'bronze',
        [x + 0.277 * Math.sin(a), 0.242, z + 0.277 * Math.cos(a)],
        [x + 0.369 * Math.sin(a), 0.68, z + 0.369 * Math.cos(a)],
        0.006,
        brass,
      )
    }
    for (let j = 0; j < 48; j++) {
      const a = j * 2.39996
      const px = x + 0.136 * Math.cos(a),
        pz = z + 0.136 * Math.sin(a)
      const width = 0.23 + rng() * 0.45
      const h = tall ? 0.09 + rng() ** 1.38 * 1.54 : rng() * 0.61
      const color = [0x365522, 0x77923a, 0x607734, 0x517031, 0x3a682d][j % 5]
      const lean = (0.24 + rng() * 0.31) * width
      const tip: Vec = [px + lean * Math.cos(a), 0.78 + h, pz + lean * Math.sin(a)]
      rod('leaves', [px, 0.732, pz], tip, 0.008, color, 0.003, 5)
      frond(tip, a, width, 0.029 + rng() * 0.117, h * 0.4 + 0.35, 0.21 + rng() * 0.59, color)
      if (j % 3 === 0) {
        frond(tip, a + 1.31, width * 0.62, 0.066, 0.36, 0.23, color)
        if (i >= 3 || i === 0) rose(tip[0], tip[1], tip[2], 0.055 + 0.035 * rng())
      }
    }
  }
  for (const sign of [-1, 1]) {
    // Vines from the reading gallery and the upper window guard.
    for (let j = 0; j < 23; j++) {
      const x = sign > 0 ? 5.63 : -9.145
      const z = -8.69 + rng() * 14.8
      const y0 = sign > 0 ? 4.854 : 7.372
      const height = 0.27 + 1.76 * rng() ** 2
      for (let i = 0; i < 12; i++) {
        const t = i / 12
        frond(
          [x + 0.083 * Math.cos(t * 11 + j), y0 - height * t, z + 0.151 * Math.sin(t * 4.63 + j)],
          i * 2.391,
          0.108 + rng() * 0.204,
          0.049 + rng() * 0.047,
          0.07,
          0.116 + rng() * 0.27,
          i % 3 ? 0x677b3a : 0x516626,
        )
      }
    }
  }
  // The outer crowns are outside the glazing but intercept the same sun
  // seen by the player. Gaps break the hard, regular mullion pattern.
  for (const z of [-7.4, -2.3, 4.9]) {
    for (let j = 0; j < 13; j++) {
      const y = 0.68 + rng() * 4.31
      const u = z + rng() * 4.2 - 2.1
      const x = -11.48 - rng() * 1.08
      rod('timber', [-12.86, 0, z], [x, y, u], 0.037, 0x72563d, 0.014, 6)
      for (let i = 0; i < 16; i++) {
        const a = i * 2.413 + j * 0.13
        frond(
          [x, y, u],
          a,
          0.32 + rng() * 0.75,
          0.08 + rng() * 0.06,
          0.25 + rng() * 0.55,
          0.45 + rng() * 0.4,
          i % 3 ? 0x839d42 : 0x536a27,
        )
      }
    }
  }
  // A few fallen petals mark the route from the arrangements to the dial.
  for (let i = 0; i < 213; i++) {
    const angle = rng() * tau
    const distance = 2.57 + 0.55 * rng() ** 2
    const [bx, , bz] = planters[i % planters.length]
    const r = 0.29 + 1.08 * rng()
    const x = i < 117 ? bx + r * Math.cos(angle) : clockX + distance * Math.cos(angle)
    const z = i < 117 ? bz + r * Math.sin(angle) : clockZ + distance * Math.sin(angle)
    if (z < -9.47 || z > 7.01 || x < -9.2) continue
    const size = 0.013 + 0.019 * rng()
    const petal = new T.SphereGeometry(1, 5, 3).scale(size, 0.0037, size * 0.76)
    petal.rotateZ(rng() * 0.21)
    petal.rotateY(angle)
    add('porcelain', petal, [x, 0.004, z], rng() > 0.39 ? 0xe9dcc3 : 0xb17e50)
  }
  for (const z of seating) {
    for (let i = 0; i < 3; i++) {
      const q = z + (i - 1) * 0.92
      box('cloth', [-7.584, 0.529, q], [0.683, 0.166, 0.897], 0xac6534, 0.075)
      box('cloth', [-7.816, 0.823, q], [0.167, 0.594, 0.892], 0xab6137, 0.063, [0, 0, 0.1])
      for (const s of [-1, 1]) bead('bronze', [-7.727, 0.832, q + s * 0.203], 0.018)
      box('brass', [-7.201, 0.376, q], [0.019, 0.023, 0.916], brass)
    }
    for (const d of [-1.37, 1.37]) {
      rod('brass', [-7.265, 0.395, z + d], [-7.322, 0.731, z + d], 0.021)
      box('timber', [-7.577, 0.733, z + d], [0.711, 0.052, 0.086], 0xd19756, 0.019)
    }
  }
}

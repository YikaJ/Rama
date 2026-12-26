import * as T from 'three'
import { m, tau, type Params } from './parts'
import { band, windows, Yard } from './structure'
import { bearing, habitat } from './habitat'
import { interfaceRadius } from '../scene/habitatMotion'

// The quays and spokes load the slow collar. Only the magnetic bearings
// bridge the clearance to the pressure hull. No beam crosses this gap.
function stator(g: T.Group, b: Yard) {
  band(g, m.grey, 4300, 0, 100, 232, 12)
  band(g, m.alloy, 4313, 132, 28, 33, 4)
  band(g, m.dark, 4347, 123, 56, 24, 3)
  band(g, m.grey, interfaceRadius, 136, 23, 4.8, 1)
  band(g, m.black, interfaceRadius, 138.4, 14, 0.47)
  for (const sign of [-1, 1]) {
    band(g, m.alloy, interfaceRadius + sign * 5.2, 138.76, 1.28, 0.86, 0.16)
    band(g, m.copper, interfaceRadius + sign * 6.7, 138.75, 0.46, 0.31)
    band(g, m.alloy, interfaceRadius + sign * 10, 137.6, 2.8, 2.6, 0.38)
  }
  for (const s of [-1, 1]) {
    band(g, m.alloy, bearing.fixed - 17, 83 * s, 34, 15, 2)
    band(g, m.copper, bearing.fixed - 5, 91 * s, 9, 3)
    band(g, m.dark, 4253, 68 * s, 23, 26, 5)
    windows(g, 4249, 41 * s, 19, 4)
  }
  for (let i = 0; i < 96; i++) {
    b.at((i * tau) / 96)
    b.box(m.alloy, [0, 0, 4249], [27, 218, 24])
    b.box(m.grey, [0, 0, 4236], [19, 128, 7])
    b.box(m.orange, [0, -92, 4236], [24, 14, 8])
    for (const s of [-1, 1]) {
      b.box(m.ice, [s * 67, 70, 4240], [96, 1.3, 4])
      b.beam(m.alloy, [s * 11, -97, 4246], [s * 122, 92, 4247], 6)
      b.box(m.grey, [s * 66, 148, 4313], [124, 4, 21])
      b.box(m.dark, [s * 71, 149.7, 4316], [101, 1, 7.6])
      b.box(m.ice, [s * 74, 145, 4327], [96, 0.34, 0.58])
      for (let i = 0; i < 10; i++) {
        const x = s * (6.86 + i * 13.73)
        b.box(m.alloy, [x, 135, 4338], [13.48, 1, 21])
        b.box(m.dark, [x, 135.5, 4331], [11, 1, 4])
        b.box(m.orange, [x, 138.9, interfaceRadius - 10], [5.4, 0.36, 0.76])
        b.box(m.ice, [x, 138.9, interfaceRadius + 10], [2.7, 0.39, 0.28])
      }
    }
    // A concourse runs behind all 96 terminals. Every eighth stop has
    // a protected platform beside the independent acceleration track.
    if (i % 8 === 0) {
      b.box(m.grey, [0, 142, 4333], [76, 14, 16])
      b.box(m.white, [0, 149.1, 4332], [77, 1.9, 17.5])
      b.box(m.glass, [0, 144, 4341], [72, 5.2, 0.8])
      b.box(m.black, [0, 144, 4341.8], [10.2, 8, 1.4])
      b.box(m.ice, [0, 148.1, 4342], [8, 0.27, 0.6])
      for (const sign of [-1, 1]) {
        b.box(m.orange, [sign * 6.9, 148, 4336], [1.86, 5.1, 12])
        b.box(m.alloy, [sign * 5.47, 144, 4341.1], [0.96, 8.32, 1.69])
        b.box(m.warm, [sign * 5.47, 144, 4341.94], [0.27, 6, 0.15])
        b.box(m.alloy, [sign * 26, 150, 4332], [20, 2.7, 11])
        for (let v = 0; v < 8; v++) {
          b.box(m.grey, [sign * (17 + 2.47 * v), 151.4, 4332], [2, 1.26, 8.7])
          b.box(m.alloy, [sign * (9 + v * 3.7), 144, 4341.6], [0.47, 8, 0.97])
          b.box(
            m.ice,
            [sign * (10.85 + v * 3.7), 145.5, 4341.5],
            [3.3, 0.26, 0.27],
          )
        }
      }
    }
  }
}

// Axial service decks carry coolant, power and freight. Their repeating
// equipment bays are aligned with the radial load paths, below the docks.
function serviceRings(g: T.Group, b: Yard, sectors: number) {
  for (const [r, y, w, h] of [
    [3690, -456, 356, 196],
    [2900, -890, 182, 95],
  ]) {
    const outer = r + w / 2
    band(g, m.grey, r, y, w, h, 20)
    for (const s of [-1, 1]) {
      const edge = r + (s * w) / 2
      band(g, m.alloy, r, y + s * h * 0.45, w + 25, 33, 7)
      band(g, m.dark, r, y + s * (h * 0.5 + 10), w - 38, 15, 3)
      band(g, m.copper, r + s * w * 0.27, y + h * 0.5 + 17, 13, 9)
      band(g, m.alloy, edge, y, 26, h * 0.19, 4)
      windows(g, edge + 2 * s, y + h * 0.21, h * 0.16, Math.ceil(h / 30))
    }
    const n = sectors * 2,
      arc = (r * tau) / n
    for (let i = 0; i < n; i++) {
      b.at((tau * i) / n)
      const top = y + h * 0.5 + 16
      // Recessed heat exchangers, paired feed pipes and tie frames.
      b.box(m.white, [0, top + 5, r], [arc * 0.85, 12, w * 0.42])
      b.box(m.blue, [0, top + 12, r], [arc * 0.74, 4, w * 0.32])
      for (let k = -3; k <= 3; k++)
        b.box(m.alloy, [k * arc * 0.103, top + 15, r], [4, 6, w * 0.35])
      for (const side of [-1, 1]) {
        b.box(
          m.alloy,
          [0, top + 3, r + side * w * 0.383],
          [arc * 0.96, 15, w * 0.13],
        )
        b.box(
          m.grey,
          [0, top + 11, r + side * w * 0.383],
          [arc * 0.87, 5, w * 0.087],
        )
        b.box(m.ice, [0, top + 13, r + side * w * 0.414], [arc * 0.65, 2, 2.7])
        const z = r + side * (w / 2 + 7)
        b.box(m.alloy, [arc * 0.48, y, z], [21, h + 32, 27])
        b.box(m.grey, [0, y - h * 0.18, z], [arc * 0.75, h * 0.19, 9])
        b.box(m.warm, [0, y - h * 0.19, z + side * 5], [arc * 0.59, 2.6, 3])
        b.box(
          m.orange,
          [arc * 0.48, y + h * 0.31, z + side * 14],
          [16, h * 0.14, 4],
        )
        b.box(
          m.dark,
          [0, y - h * 0.5 - 18, r + side * w * 0.22],
          [arc * 0.93, 16, w * 0.34],
        )
      }
    }
    for (let j = 0; j < sectors; j++) {
      b.at((tau * j) / sectors)
      const from = r > 3000 ? [4258, -79] : [3532, -506]
      for (const x of [-31, 31]) {
        b.beam(m.grey, [x, from[1], from[0]], [x, y + 15, outer - 26], 17)
        b.beam(m.alloy, [x, from[1], from[0]], [-x, y + 15, outer - 26], 6)
      }
    }
  }
}

export function ring({ sectors, spokes, height }: Params) {
  const g = new T.Group(),
    b = new Yard()
  g.name = 'ring'
  stator(g, b)
  serviceRings(g, b, sectors)
  for (let i = 0; i < spokes; i++) {
    b.at((tau * (i + 0.5)) / spokes)
    for (const [y, end] of [
      [0, 4270],
      [-456, 3530],
      [-890, 2820],
    ]) {
      b.box(m.dark, [0, y, (end + 375) / 2], [122, 86, end - 375])
      for (const x of [-1, 1]) {
        for (const h of [-46, 46])
          b.box(m.alloy, [x * 76, y + h, (end + 370) / 2], [13, 13, end - 370])
        for (let j = 0; j < 36; j++) {
          const dz = (end - 375) / 36,
            z = 375 + dz * j
          b.beam(
            m.white,
            [x * 76, y + (-1) ** j * 45, z],
            [x * 76, y - (-1) ** j * 45, z + dz],
            8,
          )
          b.box(
            j % 6 ? m.grey : m.copper,
            [x * 38, y + 51, z + dz / 2],
            [54, 16, dz - 5],
          )
          b.box(m.ice, [x * 14, y + 61, z + dz / 2], [2, 1, dz * 0.71])
        }
      }
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k < 7; k++) {
        b.beam(
          m.grey,
          [s * 79, 70, 4200 - k * 39],
          [s * 178, (1780 - k * 152) * height, 276],
          4,
        )
        b.beam(
          m.grey,
          [s * 79, -90, 4220 - k * 65],
          [s * 232, (-1900 + k * 112) * height, 310],
          4,
        )
      }
      b.beam(m.white, [s * 80, 0, 4255], [s * 155, 740 * height, 472], 32)
    }
  }
  b.finish(g)
  const { rotor, cars } = habitat(sectors)
  g.add(rotor, cars)
  return g
}

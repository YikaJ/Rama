import * as T from 'three'
import { group } from '../kit'
import {
  materials,
  parts,
  label,
  emblem,
  stripe,
  type,
  gold,
  ivory,
  steel,
  graphite,
  ink,
  white,
  teal,
} from './palette'
import { entrance } from '../grounds'

// West concourse travelator entrance. Its footprint is shared with the
// walking camera, so it can be inspected from all four sides of the lawn.
export function parkStation(parent: T.Group) {
  const { x, z } = entrance
  const root = group(parent, x, 0.017, z)
  const m = materials(),
    b = parts(m),
    { shell, dark, glass, metal, lit, round } = b
  const front = label(1536, 260, (c) => {
    stripe(c, 0, 0, 1536, 260, '#102531')
    stripe(c, 0, 0, 268, 260, '#ffcf70')
    type(c, 'R04', 134, 139, 115, 740, '#091923', 'center')
    type(c, '中央公园站', 319, 104, 98, 650)
    type(c, 'CENTRAL PARK', 323, 201, 40, 600, '#bce9e6')
    type(c, 'A', 1100, 134, 151, 670, '#ffcc6c')
    type(c, '进站', 1274, 112, 69, 590, '#ffcc6c')
    type(c, 'ENTRY', 1278, 193, 36, 585, '#ffcc6c')
  })
  const logo = label(300, 460, (c) => {
    stripe(c, 0, 0, 300, 460, '#0d2a32')
    emblem(c, 150, 129, 211, '#fff5d8')
    type(c, 'R A M A', 150, 264, 48, 620, '#ffffff', 'center')
    stripe(c, 0, 328, 300, 132, '#e5ad57')
    type(c, 'R04', 150, 393, 85, 740, '#11212b', 'center')
  })
  shell.add(0, 0.042, 0, 6.92, 0.104, 3.92, 0xcad1cc)
  dark.add(0, 0.281, 0, 6.792, 0.384, 3.813, graphite)
  round.add(0, 3.59, 0, 7.47, 0.31, 4.433, ivory)
  dark.add(0, 3.401, 0, 7.248, 0.107, 4.25, ink)
  dark.add(0, 3.001, -1.87, 5.922, 0.861, 0.286, ink)
  front.install(root, 0, 3.018, -2.026, 5.492, 0.87, Math.PI)
  front.install(root, 0, 2.964, 1.931, 5.492, 0.87)
  dark.add(0, 2.967, 1.8, 5.92, 0.97, 0.24, ink)
  for (const d of [-1, 1]) {
    for (const f of [-1, 1]) {
      shell.add(3.26 * d, 1.812, f * 1.754, 0.331, 3.428, 0.339, ivory)
      metal.add(3.26 * d, 1.136, f * 1.754, 0.361, 0.26, 0.363, gold)
      dark.add(2.827 * d, 1.795, f * 1.754, 0.156, 3.451, 0.307, teal)
      lit.add(2.832 * d, 1.785, f * 1.923, 0.039, 3.174, 0.018, white)
    }
    glass.add(3.28 * d, 1.817, 0, 3.638, 3.051, 1, 0xb4e6e8, Math.PI / 2)
    lit.add(2.167 * d, 3.255, 0, 0.116, 0.027, 3.774, white)
    metal.add(0, 3.508, 2.21 * d, 7.34, 0.042, 0.058, gold)
    shell.add(3.275 * d, 3.609, 0, 0.32, 0.237, 4.22, ivory)
    for (let i = 0; i < 11; i++) {
      dark.add(3.36 * d, 1.924, -1.55 + 0.31 * i, 0.074, 2.933, 0.041, graphite)
    }
    for (let i = 0; i < 3; i++) {
      const px = d * (0.452 + 0.89 * i)
      dark.add(px, 1.555, -1.764, 0.868, 2.52, 0.079, ink)
      glass.add(px, 1.555, -1.813, 0.849, 2.51, 1, 0xc3e9eb)
      metal.add(px, 1.11, -1.831, 0.87, 0.044, 0.038, gold)
      lit.add(px, 2.388, -1.823, 0.563, 0.042, 0.018, 0x99ffcb)
    }
    logo.install(root, 3.402 * d, 1.98, 0, 1.085, 1.681, (d * Math.PI) / 2)
  }
  for (let i = 0; i < 28; i++) metal.add(-3.285 + i * 0.247, 3.756, 0, 0.088, 0.066, 3.933, steel)
  for (let i = 0; i < 8; i++) {
    shell.add(
      ((i % 4) - 1.5) * 1.581,
      0.008,
      -3.926 + 1.172 * Math.floor(i / 4),
      1.576,
      0.044,
      1.168,
      0xb1aea0,
    )
  }
  for (let i = -2; i <= 2; i++) metal.add(i * 0.062, 0.035, -3.49, 0.041, 0.017, 2.764, gold)
  b.build(root, true)
}

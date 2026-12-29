import * as T from 'three'
import { group } from '../kit'
import { ringHeight } from './network'
import { liftZ } from '../plan'
import { type Lift, openingHalfWidth } from './journey'
import {
  parts,
  type Palette,
  label,
  type,
  stripe,
  emblem,
  ivory,
  ink,
  graphite,
  steel,
  charcoal,
  white,
  gold,
} from './palette'

// Opposite landing doors. The car, its sill, handrails, lighting and line
// indicator all move on the same carriage as the standing passenger.
export function liftModel(parent: T.Object3D, palette: Palette, lift: Lift) {
  const tower = group(parent, lift.x, 0, liftZ)
  const frame = parts(palette)
  const cab = group(tower)
  const trim = parts(palette)
  const base = lift.bottom
  const levels = [base, ringHeight]
  const panel = label(1280, 210, (c) => {
    stripe(c, 0, 0, 1280, 210, '#10232c')
    stripe(c, 0, 0, 237, 210, '#fee0a0')
    type(c, 'R04', 117, 108, 85, 690, '#0e202e', 'center')
    type(c, lift.stop.name, 286, 82, 78, 645)
    type(c, lift.stop.en.toUpperCase(), 290, 156, 32, 490, '#afcede')
    type(c, '↑  站台', 995, 109, 62, 600, '#ffe6b5')
    emblem(c, 908, 103, 115, '#b8d5d6')
  })
  const exit = label(1280, 210, (c) => {
    stripe(c, 0, 0, 1280, 210, '#10232c')
    type(c, 'A', 114, 110, 120, 650, '#f7c56c', 'center')
    type(c, '↓  ' + lift.stop.name, 245, 87, 78, 600)
    type(c, 'ELEVATOR   /   ' + lift.stop.en.toUpperCase(), 250, 160, 32, 480, '#afcede')
    type(c, '出站', 1050, 108, 62, 630, '#fee0a0')
  })
  const floorLabel = label(512, 142, () => {}, 1.18)
  const threshold = openingHalfWidth
  for (const side of [-1, 1]) {
    const sx = side * 2.92
    for (const z of [-1.77, 1.77]) frame.shell.add(sx, 18.68, z, 0.33, 37.36, 0.63, ivory)
    frame.dark.add(side * 2.72, 18.69, 0, 0.13, 37.38, 0.4, ink)
    frame.metal.add(sx + side * 0.185, 18.66, 0, 0.052, 37.3, 0.244, gold)
    for (const d of [-1, 1]) {
      frame.metal.add(sx, 18.69, d * 1.987, 0.48, 37.38, 0.21, steel)
      frame.lit.add(side * 2.5, 18.69, d * 1.963, 0.025, 37.32, 0.116, white)
      frame.rods.add(side * 2.78, 18.6, d * 0.96, 0.075, 37.2, 0.075, gold)
      frame.dark.add(side * 2.66, 18.6, d * 0.588, 0.035, 37.2, 0.061, charcoal)
    }
    for (let i = 1; i <= 8; i++) {
      const y = (i * ringHeight) / 9
      frame.metal.add(sx, y, 0, 0.507, 0.171, 4.23, steel)
      for (const a of [-1, 1]) {
        frame.metal.add(side * 2.46, y, a * 1.94, 0.59, 0.212, 0.177, steel)
        frame.lit.add(side * 2.44, y + 0.021, a * 1.82, 0.269, 0.067, 0.084, white)
      }
    }
    // Side windows break the vertical cladding into recessed bands.
    for (let i = 0; i < 20; i++) {
      frame.glass.add(side * 2.96, 1 + i * 1.86, 0, 2.98, 1.82, 1, 0xb9dadb, (side * Math.PI) / 2)
      frame.metal.add(side * 2.99, 1.92 + i * 1.86, 0, 0.063, 0.064, 3.13, gold)
    }
    trim.glass.add(side * 2.24, 1.55, 0, 3.77, 3.12, 1, 0xabcad1, (side * Math.PI) / 2)
    for (const z of [-1.46, 0, 1.46])
      trim.dark.add(side * 2.23, 1.55, z, 0.14, 3.12, z === 0 ? 0.81 : 0.084, ink)
    trim.metal.add(side * 2.18, 1.05, 0, 0.058, 0.04, 3.72, gold)
    trim.lit.add(side * 2.155, 2.784, 0, 0.058, 0.048, 3.64, white)
    trim.rods.add(side * 2.032, 1.079, 0, 0.054, 3.54, 0.054, steel, 0, 0, Math.PI / 2)
    for (const d of [-1, 1]) {
      trim.rods.add(side * 2.108, 1.079, d * 1.5, 0.027, 0.168, 0.027, steel, 0, Math.PI / 2)
      trim.metal.add(side * 2.184, 1.56, d * 1.823, 0.107, 3.122, 0.135, steel)
      trim.glass.add(side * 1.877, 1.54, d * 1.84, 0.59, 2.96, 1, 0xa6dae4)
    }
    trim.dark.add(side * 2.12, 1.78, 0, 0.128, 1.549, 0.891, charcoal)
    floorLabel.install(cab, side * 2.049, 2.17, 0, 0.806, 0.218, -side * Math.PI * 0.5)
    for (const j of [-1, 1]) {
      trim.round.add(side * 2.039, 1.49, j * 0.14, 0.106, 0.197, 0.211, gold)
      trim.lit.add(side * 1.976, 1.49, j * 0.14, 0.027, 0.099, 0.103, j > 0 ? 0x81e3c1 : white)
    }
  }
  trim.shell.add(0, -0.097, 0, 4.67, 0.194, 3.982, ivory)
  trim.dark.add(0, -0.323, 0, 4.36, 0.27, 3.87, charcoal)
  trim.dark.add(0, 3.137, 0, 4.62, 0.189, 3.96, ink)
  for (let k = -3; k <= 3; k++) {
    trim.metal.add(k * 0.61, 0.003, 0, 0.006, 0.006, 3.92, steel)
    trim.lit.add(k * 0.61, 3.032, 0, 0.485, 0.023, 3.535, white)
  }
  frame.dark.add(0, 37.63, 0, 6.44, 0.4, 4.64, ink)
  frame.shell.add(0, 37.91, 0, 6.79, 0.199, 4.713, ivory)
  frame.dark.add(0, base - 0.215, -3.63, 6.18, 0.385, 3.27, charcoal)
  for (let i = 0; i < 5; i++)
    frame.shell.add(0, base - 0.046, -2.325 - i * 0.648, 6.09, 0.104, 0.639, ivory)
  for (const s of [-1, 1]) frame.metal.add(s * 1.353, base + 0.011, -3.632, 0.066, 0.018, 3.24, gold)
  const partsDoor: { leaf: T.Group; inner: T.Group; side: number; end: number }[] = []
  for (let index = 0; index < 2; index++) {
    const d = index === 0 ? -1 : 1,
      y = levels[index]
    frame.shell.add(0, y + 3.159, d * 2.034, 6.55, 0.826, 0.56, ivory)
    frame.dark.add(0, y + 3.172, d * 2.286, 5.95, 0.775, 0.171, charcoal)
    ;(index === 0 ? panel : exit).install(
      tower,
      0,
      y + 3.179,
      d * 2.396,
      5.73,
      0.746,
      index === 0 ? Math.PI : 0,
    )
    frame.lit.add(0, y + 2.726, d * 2.22, 4.89, 0.043, 0.074, white)
    for (const s of [-1, 1]) {
      frame.shell.add(s * 2.333, y + 1.44, d * 2.079, 1.469, 2.872, 0.228, ivory)
      frame.metal.add(s * 1.597, y + 1.393, d * 2.204, 0.089, 2.795, 0.122, gold)
      frame.dark.add(s * 1.93, y + 1.493, d * 2.25, 0.347, 0.675, 0.119, charcoal)
      frame.lit.add(s * 1.93, y + 1.651, d * 2.325, 0.201, 0.055, 0.045, white)
      frame.round.add(s * 1.93, y + 1.362, d * 2.327, 0.14, 0.137, 0.039, gold)
      // Glass pocket doors at the landing, with a centre seal and brass rail.
      const leaf = group(tower, 0, y, d * 1.996)
      const sheet = parts(palette)
      sheet.glass.add(0, 1.341, 0, threshold, 2.623, 1, 0xade6f3)
      sheet.dark.add(-s * 0.747, 1.348, 0, 0.051, 2.697, 0.085, graphite)
      sheet.metal.add(0, 1.065, 0, 1.535, 0.052, 0.094, gold)
      sheet.dark.add(0, 0.107, 0, 1.54, 0.211, 0.089, ink)
      sheet.dark.add(0, 2.58, 0, 1.54, 0.184, 0.089, ink)
      sheet.lit.add(-s * 0.67, 1.85, 0, 0.024, 0.31, 0.07, white)
      sheet.build(leaf, false)
      const inner = group(cab, 0, 0, d * 1.79)
      const glassDoor = parts(palette)
      glassDoor.glass.add(0, 1.54, 0, threshold, 3.06, 1, 0xb7dee2)
      glassDoor.metal.add(-s * 0.754, 1.54, 0, 0.031, 3.06, 0.038, steel)
      glassDoor.dark.add(0, 0.085, 0, 1.539, 0.17, 0.058, ink)
      glassDoor.metal.add(0, 0.955, 0, 1.534, 0.037, 0.051, gold)
      for (let i = 0; i < 9; i++)
        glassDoor.soft.add(s * (i - 4) * 0.168, 1.39, 0, 0.068, 0.016, 0.016, 0xc7e1dd)
      glassDoor.build(inner, false)
      partsDoor.push({ leaf, inner, side: s, end: index })
    }
  }
  frame.build(tower, false)
  trim.build(cab, false)
  let last = ''
  function update() {
    cab.position.y = lift.height
    const active = lift.phase !== 'riding'
    for (const { leaf, inner, side, end } of partsDoor) {
      const aperture = active && Number(lift.top) === end ? lift.door : 0
      leaf.position.x = inner.position.x = side * threshold * (0.5 + aperture)
    }
    const text = lift.phase === 'riding' ? Math.round(lift.height) + ' M' : lift.top ? 'R04' : 'G'
    if (last !== text) {
      last = text
      floorLabel.refresh((c) => {
        stripe(c, 0, 0, 512, 142, '#10232c')
        type(c, text, 256, 73, 82, 600, '#ffcb71', 'center')
      })
    }
  }
  update()
  return { tower, update }
}

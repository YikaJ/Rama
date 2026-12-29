import { random } from './plan.ts'
import { groundAt, plinthDistanceSq } from './grade.ts'
import { grove, trunkWidth } from './grove.ts'

export type Flower = {
  x: number
  y: number
  z: number
  kind: number
  size: number
  height: number
  tint: number
  yaw: number
}

// Follow the rise between the zelkova trunks to the east of the memorials.
export const flowerPath = (z: number) => 25.6 + 1.25 * Math.cos((z - 10) * 0.209)
const ivory = [0xfff8ce, 0xfff8ed, 0xffeac9, 0xffeec9]
const blush = [0xffb7b7, 0xff7894, 0xf58da9, 0xffcad6, 0xe55479, 0xff929c]
const blue = [0x9682de, 0xb9a1ff, 0x7f62bd, 0xc9b4fb, 0x756dca]
const lilac = [0xc697e7, 0xad9aff, 0xd9caff, 0x9476d6, 0xccabee]
export function flowerPlan() {
  const r = random(48071),
    result: Flower[] = []
  const trees = grove().trees.filter((t) => t.x > 17 && t.x < 36 && t.z > 0 && t.z < 48)
  const occupied = new Set<number>()
  function plant(x: number, z: number, depth: number, band: number, strength: number) {
    const grid = Math.floor((x + 50) * 11) * 4096 + Math.floor((z + 100) * 11)
    if (occupied.has(grid) || plinthDistanceSq(x, z) < 0.066) return
    if (x > 17 && trees.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (0.13 + trunkWidth(t) / 2) ** 2))
      return
    occupied.add(grid)
    const wave = Math.sin(x * 1.43 + z * 0.81) + 0.46 * Math.cos(z * 2.05 - 0.98 * x)
    const family = band + 0.24 * wave + 0.05 * (r() - 0.5)
    const kind = family < 0.24 ? 1 : family < 0.51 ? 0 : family < 0.83 ? 2 : 3
    const palette = [blush, blue, ivory, lilac][kind]
    const size = (0.68 + 0.56 * r()) * strength
    const height =
      (kind === 1 ? 1.12 : kind === 2 ? 0.86 : 1) * (0.74 + 0.43 * r()) * (0.77 + 0.36 * depth) * strength
    result.push({
      x,
      z,
      y: groundAt(x, z) - 0.014,
      kind,
      size,
      height,
      tint: palette[Math.floor(r() * palette.length)],
      yaw: r() * Math.PI * 2,
    })
  }
  for (const side of [-1, 1]) {
    // Keep the processional axis and the inlaid paths open. Intermittent
    // drifts leave the inscriptions and bouquets visible from the aisle.
    for (let i = 0; i < 1600; i++) {
      const z = 28.55 + r() * 10.19
      const near = 1.21 + 0.21 * Math.sin(z * 1.07 + side * 0.55)
      const span = 2.1 + 3.55 * (0.5 + 0.5 * Math.sin(z * 0.68 + side)) + 0.6 * Math.cos(z * 1.29)
      const a = near + r() * span
      if ((z > 38.22 && r() > 0.29) || (z < 29.21 && r() > 0.45)) continue
      plant(a * side, z, (a - near) / span, (a - near) * 0.51 + 0.19 * Math.cos(z * 1.1), 1.06)
    }
    for (let i = 0; i < 1900; i++) {
      const z = 31.2 - r() * 43.5
      const f = 0.5 + 0.5 * Math.sin(z * 0.47 + side)
      const a = 7.55 + 0.37 * Math.cos(z * 0.63) + r() * (1.12 + 1.81 * f)
      if (z < -10.98 && a < 8.9) continue
      plant(a * side, z, f, 0.22 + 0.31 * (a - 8) + 0.27 * Math.sin(z * 0.64), 1.13)
    }
    for (let i = 0; i < 610; i++) {
      const z = -5.9 + r() * 33.68
      const band = 0.5 + 0.5 * Math.cos(z * 1.06 + side)
      if (band < 0.28) continue
      plant(side * (1.21 + 0.48 * r()), z, band, 0.27 + 0.5 * Math.cos(z * 0.51), 0.49 + 0.21 * band)
    }
    // The glade is an unpaved route. Colour varies by swath, with a few
    // outliers at the edge of each colony.
    for (let i = 0; i < 3360; i++) {
      const z = 3.8 + 34.7 * r()
      const a = 1.05 + 0.26 * Math.sin(z * 0.83 + side)
      const width = 2.87 + 1.21 * Math.sin(z * 0.46 + side) + 0.59 * Math.cos(z * 0.98)
      const x = r() * width
      if (x > 0.88 * width && r() < 0.55) continue
      plant(flowerPath(z) + side * (a + x), z, x / width, x * 0.45 + 0.23 * Math.sin(z * 0.62), 1.16)
    }
  }
  return result
}

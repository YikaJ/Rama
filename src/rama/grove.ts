import { groundAt, islandGrade } from './grade.ts'
import { fountainZ, random, tau } from './plan.ts'

export type Tree = {
  x: number
  z: number
  h: number
  f: number
  bed: number
  species: number
  heading: number
  tint: number
  blossom: number
  onIsland: boolean
}

// One planting plan for rendering, shade, the indirect bake and collision.
// Deliberate clearings frame the water. Low asymmetric trees lean away from
// the service path, exposing the other bank between groups of crowns.
function planting() {
  const trees: Tree[] = [],
    r = random(50124)
  function plant(
    x: number,
    z: number,
    h: number,
    species: number,
    heading: number,
    spread = 1,
    blossom = 0,
  ) {
    const tint = r()
    // The council window, fountain and hall share a sight line. Keep the
    // lowest branches out of the crossing and the roof visible above it.
    if (x > 0 && x < 46 && Math.abs(z - fountainZ) < 10.8) {
      h = Math.min(h, 7.8)
      if (Math.abs(z - fountainZ) < 5.3) return
    }
    const f = h * spread
    if (trees.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (0.25 + 0.112 * (t.f + f)) ** 2)) return
    const onIsland = x > 118 && x < 238 && Math.abs(z - fountainZ) < 32
    const bed = onIsland ? islandGrade(x - 178, z - fountainZ) : groundAt(x, z)
    trees.push({ x, z, h, f, species, bed, heading, blossom, tint, onIsland })
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 24; k++) {
      const z = -107 + k * 8.04 + r() * 4
      if (Math.min(Math.abs(z - fountainZ), Math.abs(Math.abs(z) - 41)) < 5.8) continue
      if (z < 9 || z > 38) {
        if (r() > 0.14)
          plant(
            s * (18.6 + 3.42 * r()),
            z,
            6.66 + 5.86 * r(),
            k % 3 === 1 ? 1 : 0,
            s * 1.22 + r() * 0.86,
            0.85 + 0.19 * r(),
          )
      }
      const n = r() > 0.46 ? 3 : 1
      for (let j = 0; j < n; j++) {
        const u = z + 4.1 * r() - 2
        const type = j ? 1 : k % 3
        plant(
          s * (28.6 + 11 * r()),
          u,
          j ? 4.5 + r() * 4.2 : 11.2 + 6.6 * r(),
          type,
          tau * r(),
          0.81 + r() * 0.24,
          k % 7 === 1 && j === 0 ? 0.78 : 0,
        )
      }
    }
    for (let k = 0; k < 38; k++) {
      const z = -176 + k * 8.39 + r() * 3
      if (Math.abs(z - fountainZ) < 6) continue
      plant(
        s === 1 ? 319 + 5 * r() : -77 - 9 * r(),
        z,
        8.72 + 7.38 * r(),
        k % 3,
        tau * r(),
        0.89,
        k % 14 === 4 ? 0.67 : 0,
      )
    }
    for (let k = 0; k < 18; k++) {
      const x = s * (17 + 16.5 * k + 5 * r())
      plant(x, -277 + 6 * r(), 9 + 8 * r(), k % 2, tau * r())
      plant(x, 211 + 8 * r(), 11 + 5 * r(), k % 3, tau * r())
    }
  }
  // Entrance trees act as a canopy over the benches, leaving the centre open.
  plant(-19.51, 15.94, 15.44, 0, 0.22, 1.084)
  plant(-19.37, 27.65, 8.3, 1, -1.52, 1.13, 0.24)
  plant(-22.41, 34.88, 16.33, 0, 1.41, 0.96)
  plant(-24.78, 11.48, 7.1, 2, -2, 0.8)
  plant(19.31, 12.61, 13.95, 0, -0.97, 0.94)
  plant(21.34, 22.28, 13.39, 1, 0.86, 1.08, 0.58)
  plant(17.92, 32.51, 9.92, 0, 0.18, 0.77)
  plant(25.06, 9.38, 7.41, 2, 1.21, 0.91)
  // Plant the inside of the perimeter walk. No tall trunks in the arrivals.
  for (let i = 0; i < 41; i++) {
    const a = ((i + r() * 0.46) * tau) / 41
    if (Math.abs(Math.sin(a)) < 0.248) continue
    const shore = 46.38 + 3.7 * r()
    const kind = i % 5 === 1 ? 0 : i % 2 ? 2 : 1
    const bloom = i % 8 === 2 || i % 9 === 1
    plant(
      178 + Math.cos(a) * shore,
      fountainZ + 0.513 * Math.sin(a) * shore,
      kind === 0 ? 10.4 + 3.1 * r() : 6.3 + r() * 4.83,
      kind,
      -a - Math.PI * 0.5 + (r() - 0.5) * 1.26,
      0.82 + r() * 0.27,
      bloom ? 0.92 : 0,
    )
  }
  // Offset groups rather than an evenly spaced avenue of topiary.
  plant(136.4, -21.27, 10.38, 0, -2.55, 0.85, 0.87)
  plant(139.59, -34.28, 9.54, 1, 0.72, 1.19, 0.51)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const x = s * (19.64 + r() * 9.22),
        z = 59.83 - 12.48 * j + r() * 5.12
      if (Math.min(Math.abs(z + 28), Math.abs(Math.abs(z) - 41)) < 4.5) continue
      plant(
        x,
        z,
        3.9 + r() * 4.12,
        j % 2 === 1 ? 1 : 2,
        s * 0.51 + tau * r(),
        0.751 + 0.39 * r(),
        j % 7 === 1 ? 0.68 : 0,
      )
      if (j % 3 === 0) plant(x + 2.59 * s, z + 1.2, 3.28 + r() * 2, 1, tau * r(), 0.78)
    }
  }
  // Small groups on the opposite quay interrupt long bare stretches
  // between the elevated promenade and planted residential blocks.
  for (let i = 0; i < 31; i++) {
    const z = -168 + i * 9.3 + 3 * r()
    if (Math.abs(z - fountainZ) < 10) continue
    const x = 320.78 + 6.8 * r(),
      count = 1 + Math.floor(r() * 4)
    for (let j = 0; j < count; j++) {
      plant(
        x + 3.2 * r(),
        z + 4.7 * r(),
        2.63 + 4.98 * r(),
        j % 3,
        tau * r(),
        0.92 + r() * 0.24,
        i % 7 === 0 ? 0.65 : 0,
      )
    }
  }
  return { trees }
}
const plantingPlan = planting()
export function grove() {
  return plantingPlan
}
export function trunkWidth(t: Tree) {
  return t.f * [0.091, 0.071, 0.137][t.species]
}

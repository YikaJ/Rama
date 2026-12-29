import { groundAt, islandGrade } from './grade.ts'
import { fountainZ, random, tau } from './plan.ts'

// The foliage renderer and the offline canopy volumes share this planting plan.
export function grove() {
  const r = random(524),
    sides = [-1, 1],
    waterX = 178
  const trees: {
    x: number
    z: number
    h: number
    f: number
    color: number
    bed: number
    onIsland: boolean
    branches: {
      cx: number
      cy: number
      cz: number
      a: number
      rad: number
      l: number
      w: number
      leaves: number[][]
    }[]
  }[] = []
  const colors = [0x6f9c42, 0x618a37, 0x70a34c, 0x819842, 0x4e793a, 0x698444, 0x93ad53]
  function tree(x: number, z: number, h: number, pink = false) {
    const color = pink ? 0xeaa5a0 : colors[Math.floor(r() * colors.length)]
    const f = h * (0.78 + r() * 0.43)
    const onIsland = x > waterX - 60 && x < waterX + 60 && Math.abs(z - fountainZ) < 32
    const bed = onIsland ? islandGrade(x - waterX, z - fountainZ) : groundAt(x, z)
    const branches = []
    for (let i = 0; i < 6; i++) {
      const a = ((i + r()) * tau) / 6,
        rad = (i === 0 ? 0 : 0.14 + r() * 0.07) * f
      const cx = x + Math.cos(a) * rad,
        cz = z + Math.sin(a) * rad,
        cy = i === 0 ? h * 0.88 : h * (0.53 + r() * 0.24)
      const w = (0.34 + r() * 0.155) * f
      const l = Math.hypot(rad, cy - h * 0.34)
      const leaves = []
      for (let j = 0; j < 5; j++)
        leaves.push([w * (1.08 + r() * 0.3), a + j * 0.628, r() * 0.68, j >= 3 ? 1.15 : r() - 0.5])
      branches.push({ cx, cy, cz, a, rad, l, w, leaves })
    }
    trees.push({ x, z, h, f, color, bed, onIsland, branches })
  }
  for (const s of sides) {
    for (let j = 0; j < 19; j++) {
      const z = 78 - j * 10
      if (Math.abs(z - fountainZ) > 8) tree(s * (18 + r() * 3), z, 5 + r() * 6, j % 6 === 1)
      if (Math.abs(z - fountainZ) > 11) tree(s * (31 + r() * 6), z, 7 + r() * 7, j % 9 === 1)
    }
    for (let i = 0; i < 67; i++) {
      const x = r() * 816 - 370,
        z = s * (208 + r() * 100)
      if (z > 0 || (Math.abs(x) > 45 && Math.abs(x) < 59) || Math.abs(x) > 235)
        tree(x, z < 0 ? -277 + (z + 260) * 0.25 : z, 9 + r() * 14)
    }
    for (let i = 0; i < 42; i++) {
      const z = -165 + i * 8 + r() * 3
      if (Math.abs(z - fountainZ) > 8) tree(s === 1 ? 312 + r() * 12 : -78 - r() * 21, z, 6 + r() * 11)
    }
  }
  for (let i = 0; i < 49; i++) {
    const a = (i * tau) / 49
    if (Math.abs(Math.sin(a)) < 0.23) continue
    tree(
      waterX + Math.cos(a) * 51,
      fountainZ + Math.sin(a) * 24,
      5.1 + r() * 6.2,
      i % 4 === 1 || i % 7 === 0,
    )
  }
  // Overhanging trees shade the approach; their trunks sit beyond the side aisle.
  tree(-17.92, 20.25, 10.55)
  tree(18.8, 30.53, 11.4, true)
  tree(-18.4, 10.28, 13.1)
  tree(-19.52, 34.82, 11.85)
  tree(135.86, -22.27, 9.65, true)
  return { trees, r }
}

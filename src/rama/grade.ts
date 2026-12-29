// Metres in the park's tangent frame. Paths and the fountain plaza remain
// on the structural deck; raised soil beds drain towards their edges.
import { fountainZ, memorialGrid as grid, lakeLiftX, radius, quayEdge } from './plan.ts'
import { parkHalfAngle, railRadius, ringHeight } from './rail/network.ts'

const clamp = (v: number) => Math.max(0, Math.min(1, v))
function smooth(a: number, b: number, v: number) {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// The level public deck carries the lake and two lift landings. Outside
// its abutments the street foundations meet the actual cylindrical shell.
const axisY = ringHeight + railRadius * Math.cos(parkHalfAngle)
export function districtBed(x: number) {
  const edge = Math.max(-46 - x, x - 310)
  if (edge <= 0) return 0
  const rise = axisY - Math.sqrt(radius ** 2 - (x - lakeLiftX / 2) ** 2)
  return smooth(0, 115, edge) * rise
}

// Leave a level seat at each of the five grave columns and ten rows.
// Plinths, inlays and flowers are rigid pieces, never deformed by the terrain.
function shelf(n: number, r: number) {
  const i = Math.floor(n)
  return i + smooth(r, 1 - r, n - i)
}
export function gradeAt(x: number, z: number) {
  const a = Math.abs(x)
  if (a >= 45.5 || z <= -112 || z >= 102) return 0
  if (a < 12) {
    // The lawns beyond the formal garden rise between the paved walks.
    // Taper the south end behind the last row of platform footings.
    if (z < -42.55 || z > 69) {
      const ends =
        z < 0
          ? smooth(-111, -96, z) * (1 - smooth(-50, -42.95, z))
          : smooth(69, 79, z) * (1 - smooth(85, 101, z))
      const roll = 0.34 + 0.17 * Math.cos(0.224 * z + 0.19 * x) + 0.08 * Math.sin(0.37 * z - 0.42 * x)
      return roll * ends * smooth(z < 0 ? 2.92 : 0, 7.85, a) * (1 - smooth(8.1, 12, a))
    }
    const end = smooth(-17, -5, z) * (1 - smooth(30, 39.1, z))
    // Four garden beds frame the circular walk. Leave the transverse
    // paths and the line from the approach to the basin unobstructed.
    const dz = z - fountainZ
    const plaza =
      z < -11 && z > -39.1
        ? smooth(11.77, 13.9, Math.hypot(x, dz)) *
          smooth(2.4, 6, a) *
          (1 - smooth(10.7, 12, a)) *
          smooth(2.4, 5, Math.abs(dz)) *
          smooth(-39.1, -36.4, z) *
          (1 - smooth(-15, -11, z)) *
          (0.4 + 0.11 * Math.cos(x * 1.43 + z * 0.31) + 0.09 * Math.sin(z * 0.91 + x * 0.46))
        : 0
    if (!end) return plaza
    const column = Math.min(grid.columns - 1, Math.max(0, (a - grid.startX) / grid.columnPitch))
    const row = Math.min(grid.rows - 1, Math.max(0, (grid.startZ - z) / grid.rowPitch))
    const platform = 0.16 + 0.018 * shelf(column, 0.341) + 0.004 * shelf(row, 0.212)
    const edge = 1 - smooth(10.47, 12, a)
    // The memorial axis is one continuous lawn. Low swales outside
    // the stones frame it without interrupting the view to the endcap.
    const footfall = (1 - smooth(0.28, 1.44, a)) * (0.036 + 0.009 * Math.cos(z * 0.97))
    const bank = smooth(7.57, 10.42, a) * (0.64 + 0.082 * Math.sin(z * 0.274 + x * 0.071))
    const between = Math.abs(row - Math.round(row))
    const runOff = smooth(0.18, 0.48, between) * 0.039
    return (platform + bank - footfall - runOff) * edge * end + plaza
  }
  if (a < 17.4) return 0
  // Planted berms behind the side walks have gaps at all three crossings.
  const boundary = smooth(17.4, 22, a) * (1 - smooth(34, quayEdge - 0.83, x)) * (1 - smooth(39, 45.5, a))
  const path = smooth(2.4, 9.5, Math.abs(z - fountainZ)) * smooth(1.9, 9.8, Math.abs(Math.abs(z) - 41))
  const end = smooth(-112, -82, z) * (1 - smooth(78, 102, z))
  const crest =
    1.18 +
    0.87 * smooth(19, 29, a) * (1 - smooth(32, 41, a)) +
    0.54 * Math.cos(x * 0.32 + z * 0.113) +
    0.35 * Math.sin(z * 0.22 - x * 0.28) +
    0.17 * Math.sin(z * 0.5 + x * 0.21)
  return crest * boundary * path * end
}

// Piecewise density: the same elevation field under the eye-level shots and
// overhead views. Only the short strips near the entrance need a fine grid.
function samples(ranges: [number, number][], start: number) {
  const a = [start]
  for (const [end, step] of ranges) {
    const prev = a[a.length - 1],
      n = Math.ceil((end - prev) / step)
    for (let j = 1; j <= n; j++) a.push(j === n ? end : prev + (j * (end - prev)) / n)
  }
  return a
}
const half = samples(
  [
    [1.5, 0.21],
    [7.24, 0.125],
    [11.32, 0.24],
    [12, 0.12],
    [17.4, 1.8],
    [44, 0.82],
    [45.5, 0.5],
    [46, 0.5],
  ],
  0,
)
export const eastings = [
  ...half
    .slice(1)
    .reverse()
    .map((x) => -x),
  ...half,
]
export const northings = samples(
  [
    [-53, 2],
    [-42.9, 1.2],
    [-39.1, 1.9],
    [fountainZ - 2.4, 0.6],
    [fountainZ + 2.4, 2.4],
    [-17, 0.6],
    [-5, 0.52],
    [30, 0.26],
    [39.1, 0.38],
    [42.9, 1.9],
    [52, 1],
    [102, 1.8],
  ],
  -112,
)

// Instance roots and the control mesh must use the same triangle. Avoid
// evaluating the full earthworks plan three times per blade cluster.
const heights = northings.map((z) => eastings.map((x) => gradeAt(x, z)))

// Ground cover must touch the actual triangulated surface, including on a
// slope. This interpolates on the same diagonal used by PlaneGeometry.
function interval(samples: number[], n: number) {
  let lo = 0,
    hi = samples.length - 1
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1
    if (samples[mid] > n) hi = mid
    else lo = mid
  }
  return lo
}
export function groundAt(x: number, z: number) {
  if (Math.abs(x) >= 45.5 || z <= -112 || z >= 102) return 0
  const i = interval(eastings, x),
    j = interval(northings, z)
  const x0 = eastings[i],
    x1 = eastings[i + 1],
    z0 = northings[j],
    z1 = northings[j + 1]
  const a = (x - x0) / (x1 - x0),
    b = (z - z0) / (z1 - z0)
  const row = heights[j],
    next = heights[j + 1]
  if (a + b <= 1) return (1 - a - b) * row[i] + a * row[i + 1] + b * next[i]
  return (a + b - 1) * next[i + 1] + (1 - a) * next[i] + (1 - b) * row[i + 1]
}

export const walkHalf = 1.18
export const walkFront = 39.45
export const walkBack = fountainZ + 2.105
export const walkCount = 60
export const pitch = (walkFront - walkBack) / walkCount
export const pathHeight = (x: number) => 0.056 - 0.022 * Math.max(0, Math.abs(x) - 0.586)

// Local coordinates about the centre of the island. Both the rose walk
// and the paved perimeter need a level shoulder, including the landings.
export function islandGrade(x: number, z: number) {
  const r = Math.hypot(x, z / 0.52)
  const d = Math.abs(z)
  if (r <= 39 || r >= 53.7 || d <= 3.6) return 0
  const rim = smooth(39, 45, r) * (1 - smooth(50, 53.7, r)) * smooth(3.6, 10, d)
  const pool = Math.hypot((x - (x < 0 ? -27 : 36)) / 11.62, (d - 8.92) / 3.58)
  const knoll = 0.81 + 0.29 * Math.sin(x * 0.42 + 0.17 * z) + 0.25 * Math.cos(z * 0.64 - x * 0.23)
  return rim * knoll * smooth(1.19, 1.88, pool)
}
const bond = [
  [-walkHalf, -0.48, 0.48, walkHalf],
  [-walkHalf, 0.17, walkHalf],
  [-walkHalf, -0.55, 0.58, walkHalf],
  [-walkHalf, -0.19, walkHalf],
  [-walkHalf, -0.46, 0.42, walkHalf],
  [-walkHalf, 0, walkHalf],
] as const
export function joints(row: number) {
  return bond[row % bond.length]
}

// The closest marker is on a regular grid. A constant-time query keeps
// planting independent of the number of memorials and the grass density.
export function plinthDistanceSq(x: number, z: number) {
  const a = Math.abs(x)
  const column = Math.max(0, Math.min(grid.columns - 1, Math.round((a - grid.startX) / grid.columnPitch)))
  const row = Math.max(0, Math.min(grid.rows - 1, Math.round((grid.startZ - z) / grid.rowPitch)))
  const dx = Math.max(0, Math.abs(a - grid.startX - column * grid.columnPitch) - grid.halfWidth)
  const dz = Math.max(0, Math.abs(z - grid.startZ + row * grid.rowPitch) - grid.halfDepth)
  return dx * dx + dz * dz
}

import { fountainZ, sideWalk, quayEdge } from './plan.ts'
import { districtBed, groundAt, plinthDistanceSq, walkFront, walkBack, walkHalf } from './grade.ts'
import { lawnClear, parkBounds } from './grounds.ts'
import { flowerPath } from './flowerPlan.ts'

const falloff = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => x * x * (3 - 2 * x)

// Low frequencies are shared by the distant ground and individual roots.
// Sampling in metres keeps the patches continuous across streaming cells.
function value(x: number, z: number) {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function patch(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const u = ease(x - i),
    v = ease(z - j)
  return (
    ((1 - u) * value(i, j) + u * value(i + 1, j)) * (1 - v) +
    ((1 - u) * value(i, j + 1) + u * value(i + 1, j + 1)) * v
  )
}

export function soil(x: number, z: number) {
  return (
    0.61 * patch(x * 0.38 + 12, z * 0.38) +
    0.27 * patch(x * 1.37, z * 1.37) +
    0.12 * patch(z * 4.6, x * 4.6)
  )
}

// Positive means plantable soil. The same function selects the footstep
// sound, even on the low, almost level ground beyond the fountain.
export function lawnMargin(x: number, z: number) {
  const a = Math.abs(x),
    axis = Math.abs(z - fountainZ)
  if (x > 115) {
    const radius = Math.hypot(x - 178, axis / 0.52)
    if (radius >= 53.6 && radius < 57.25) return -1
    if (radius >= 57.25) return Math.min(58.96 - radius, radius - 57.25, axis - 2.19)
    if (x < 127 || x > 163 || axis > 3.05) return -1
    const lamp = 135 + 3.94 * Math.round((x - 135) / 3.94)
    return Math.min(axis - 2.16, Math.hypot(x - lamp, axis - 2.27) - 0.16, 3.05 - axis)
  }
  if (x >= parkBounds.east || x < -67 || z < -112 || z > 98) return -1
  const outer = x <= parkBounds.west || z < parkBounds.north || z > parkBounds.south
  if (outer && ((a > 45 && axis < 11) || (x < -46 && z < 50 && z > 44))) return -1
  const cross = Math.abs(Math.abs(z) - 41) - 1.55
  const side = Math.abs(a - sideWalk) - (z > walkBack && z < walkFront ? walkHalf + 0.3 : 1.32)
  const path = z < -42.55 ? a - 2.77 : Infinity
  const plaza = Math.hypot(x, axis) - 11.59
  const approach = z > 41.69 && z < 49.3 ? a - 3.16 : Infinity
  const edge = Math.min(cross, side, path, plaza, axis - 2.11, approach, quayEdge - x)
  if (edge <= 0 || (!outer && !lawnClear(x, z, 0.058))) return -1
  if (a < 8 && z > -3.8 && z < 29) return Math.min(edge, Math.sqrt(plinthDistanceSq(x, z)) - 0.068)
  return edge
}

// The moisture of each patch drives its height and tint. A short
// run of mown grass follows the memorial aisle and the winding flower walk.
export function grassRoot(x: number, z: number) {
  const edge = lawnMargin(x, z)
  if (edge < 0.018) return
  const a = Math.abs(x),
    island = x > 115
  const walk = x > 18 && z > 3 && z < 39 ? Math.abs(x - flowerPath(z)) : a
  const tread = island ? 0.82 : z > -17 && z < 39.45 ? ease(falloff((1.59 - walk) / 1.29)) : 0
  const formal = island || (a < 8 && z > -16.5 && z < 39.45)
  const damp = soil(x, z),
    tuft = patch(x * 3.29, z * 3.29)
  const summer = ease(falloff((0.49 - damp) * 2.75 + 0.4 * (0.5 - tuft)))
  const height =
    (0.73 + 0.65 * tuft + 0.8 * (damp - 0.5)) *
    (formal ? 0.084 : 0.134) *
    (1 - 0.57 * tread) *
    (0.52 + 0.48 * falloff(edge * 3.8))
  return {
    y: island ? 0 : x < -46 ? districtBed(x) : groundAt(x, z),
    height,
    damp,
    summer,
    tread,
    tuft,
  }
}

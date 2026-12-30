import type { CameraSpace } from '../scene/followCamera'
import { flowerPath } from './flowerPlan.ts'
import { parkBounds, lawnClear, islandPath } from './grounds.ts'
import { fountainZ, lakeLiftX, liftZ, sideWalk, quayEdge, quayWidth, quayTop } from './plan.ts'
import { groundAt, pathHeight, walkBack, walkFront, walkHalf } from './grade.ts'
import {
  clockRadius,
  clockX,
  clockZ,
  gateZ,
  hallBlocks,
  hallX,
  hallY,
  hallZ,
  planters,
} from './hall/plan.ts'
export const entranceStairs = { bottomX: 164.79, base: 0.088, steps: 4, stride: 0.53, rise: 0.118 }
export function stairAt(x: number, z = hallZ) {
  return x > 163.46 && x < 168.24 && Math.abs(z - hallZ) < 3.45 ? entranceStairs : undefined
}
const doorX = hallX - gateZ
export function floorAt(x: number, z: number) {
  if (x >= quayEdge && x < quayEdge + quayWidth) return quayTop
  if (z >= liftZ - 5.25 && z <= liftZ + 2) {
    if (Math.abs(x) < 3.05) return 0.074
    if (Math.abs(x - lakeLiftX) < 3.05) return 0.035
  }
  const lateral = Math.abs(z - hallZ)
  if (x > 117.22 && x < 240 && lateral > 2.15 && islandPath(x, z)) {
    const R = Math.hypot(x - 178, lateral / 0.52)
    return R >= 54 && R <= 57.06 ? 0.037 : 0
  }
  if (x > 230) return x > 238 ? -0.025 : 0.068
  if (x > entranceStairs.bottomX && lateral < 3.45) {
    const { bottomX, base, stride, steps, rise } = entranceStairs
    if (x < bottomX + steps * stride) return base + (rise * (x - bottomX)) / stride
    return hallY
  }
  if (x > doorX) return hallY
  if (x > 117.22) return 0.088
  if (x >= 46) return -0.025
  const margin = Math.abs(x) - sideWalk
  if (Math.abs(margin) < walkHalf && z > walkBack && z < walkFront) return pathHeight(margin)
  if (lateral < 2.105 && Math.abs(x) > 10) return 0.046
  if (Math.abs(Math.abs(z) - 41) < 1.55) return 0.04
  if (Math.abs(margin) < 1.32) return 0.036
  if (z < -42.55 && Math.abs(x) < 2.77) return 0.038
  if (Math.hypot(x, z - fountainZ) < 11.57) return 0.068
  return groundAt(x, z)
}
export const walks: Record<string, [number, number, number, number]> = {
  metro: [0, 42.26, Math.PI, -0.12],
  landing: [lakeLiftX, 40.9, 0, -0.13],
  hall: [175.64, hallZ - 0.16, -1.31, -0.035],
  back: [hallX + 5.54, hallZ - 2.06, 2.11, -0.068],
  desk: [hallX - 2.85, hallZ + 4.36, 1.61, 0.141],
  shade: [hallX + 2.89, hallZ + 4.16, -2.83, -0.052],
  door: [167.95, hallZ, -Math.PI / 2, 0.03],
  rose: [142.65, hallZ - 0.51, -Math.PI / 2, -0.034],
  park: [0, 34.8, 0, -0.289],
  flowers: [flowerPath(28), 28, -0.034, -0.255],
  plaza: [-10.93, -25.99, -1.382, -0.18],
  lake: [76, hallZ, -Math.PI / 2, 0.0],
  lawn: [7.6, -71.5, -0.073, 0.48],
  woodland: [-39.05, 23, 0.17, 0.39],
  viaduct: [9.45, 65, -0.16, 0.57],
}
const radius = 0.374
const hallSolids = hallBlocks.filter(
  (b) => b.solid && b.p[1] - b.size[1] / 2 < 1.78 && b.p[1] + b.size[1] / 2 > 0.13,
)
export function mayWalk(x: number, z: number, door: number, r = radius, eye?: number) {
  const dx = z - hallZ,
    dz = hallX - x,
    side = Math.abs(dx)
  if (eye !== undefined && eye < floorAt(x, z) + r) return false
  if (Math.abs(x - lakeLiftX) < 2.13 - r && z >= fountainZ && z < liftZ - 2 - r) return true
  if (x < parkBounds.east) return lawnClear(x, z, r, eye)
  if (x > 117.25 && x < 241 && islandPath(x, z, r, eye)) return true
  if (x <= 117.25 || x > 235) return x < 309.23 && side < (eye && eye > 1.46 ? 4.7 : 1.925 - r)
  if (x <= 164.9) return side < (eye && eye > 1.64 ? 3.47 : x > 157.43 ? 2.24 : 1.833)
  if (Math.abs(x - doorX) < r + 0.09 && side + r > 2.16 * door) return false
  if (x < doorX - 0.365) return side < 2.812
  if (dz > 7.26 && (side > 3.004 - r || (eye !== undefined && eye > 4.284 - r))) return false
  if (dz < -9.5 + r || side > 9.4 - r) return false
  const clockLimit = eye !== undefined && eye > hallY + 0.4 ? 2.05 : clockRadius
  if ((dx - clockX) ** 2 + (dz - clockZ) ** 2 < (clockLimit + r) ** 2) return false
  for (const [x, , z] of planters) if ((dx - x) ** 2 + (dz - z) ** 2 < (0.39 + r) ** 2) return false
  for (const b of hallSolids) {
    if (eye !== undefined && eye > b.p[1] + b.size[1] / 2 + r) continue
    if (Math.abs(dx - b.p[0]) < b.size[0] / 2 + r && Math.abs(dz - b.p[2]) < b.size[2] / 2 + r)
      return false
  }
  return true
}

// The boarding camera probes this same corridor with its own clearance.
// It can see over low furniture, but it cannot slip through a closed door.
export function parkSpace(open: () => number): CameraSpace {
  return {
    floorAt,
    minimumOrbit: 1.32,
    lensClearance: 0.79,
    openSky: (x, z) => x < 159 || x > 203 || Math.abs(z - hallZ) > 17,
    clearAt: (x, z, r, _gates, eye) => mayWalk(x, z, open(), r, eye),
  }
}

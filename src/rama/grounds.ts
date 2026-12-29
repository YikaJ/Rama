import { FootprintIndex } from '../scene/footprintIndex.ts'
import { groundAt } from './grade.ts'
import { grove, trunkWidth } from './grove.ts'
import { fountainZ, liftZ, liftHalfDepth, platformZ, memorialGrid, memorials } from './plan.ts'

export const parkBounds = { west: -45.4, east: 45.14, north: -103, south: 78 }
export const entrance = { x: 0, z: liftZ, w: 6.94, d: 2 * liftHalfDepth, h: 3.87 }
export function atStation(x: number, z: number) {
  return Math.abs(x - entrance.x) < 3.34 && z > 41.68 && z < entrance.z - 1.86
}
export const benches = [-1, 1].flatMap((side) =>
  Array.from({ length: 14 }, (_, i) => ({
    side,
    x: side * 12.8,
    z: 36 - 6.7 * i,
    lamp: i % 3 === 0,
    seat: i % 2 === 1,
  })).filter(({ z }) => Math.abs(z - fountainZ) >= 3.3 && Math.abs(z + 41) >= 3),
)
export const plantersByPath = [-1, 1].flatMap((side) =>
  Array.from({ length: 46 }, (_, i) => ({
    x: side * 12.28,
    z: 37 - i * 2.25,
  })).filter(({ z }) => Math.min(Math.abs(z + 41), Math.abs(z - fountainZ)) >= 3),
)

// Reuse the deck broad phase. Both the boom and the character can visit the
// entire clearing without scanning one hundred slabs or a whole tree line.
type Obstacle = { x: number; z: number; w: number; d: number; top: number }
const garden = new FootprintIndex<Obstacle>(3, 0.46)
function add(x: number, z: number, w: number, d: number, h: number) {
  const item = { x, z, w, d, top: groundAt(x, z) + h }
  garden.set(item, item)
}
add(entrance.x, entrance.z, entrance.w, entrance.d, entrance.h)
// Footings under the two sides of the platform and the offset track piers.
for (const x of [-42, -25.2, -8.4, 8.4, 25.2, 42]) {
  for (const z of [platformZ + 2.67 - 7.28, platformZ + 2.67 + 7.28]) add(x, z, 2.83, 2.91, 34)
}
for (const x of [-42, -14, 14, 42]) add(x, platformZ + 2.67, 1.18, 2.31, 34)
for (const { x, z } of memorials)
  add(x, z, 2 * memorialGrid.halfWidth, 2 * memorialGrid.halfDepth, memorialGrid.height)
for (const t of grove().trees) {
  const { x, z, h } = t
  if (Math.abs(x) < 46 && z > parkBounds.north - 1 && z < parkBounds.south + 1)
    add(x, z, trunkWidth(t), trunkWidth(t), h)
}
for (const { x, z, lamp, seat, side } of benches) {
  add(x, z, 0.151, 0.151, lamp ? 3.85 : 1.13)
  if (seat) add(side * 16.65, z, 0.73, 2.43, 0.9)
}
for (const { x, z } of plantersByPath) add(x, z, 0.56, 2.24, 0.82)

export function lawnClear(x: number, z: number, r: number, eye?: number) {
  const pad = eye === undefined ? r : 0
  if (x < parkBounds.west + pad || z < parkBounds.north + pad || z > parkBounds.south - pad) return false
  if ((eye === undefined || eye < 0.56 + r) && x * x + (z - fountainZ) ** 2 < (9.99 + r) ** 2)
    return false
  for (const obstacle of garden.cellAt(x, z)) {
    if (eye !== undefined && eye > obstacle.top + r) continue
    const dx = Math.max(0, Math.abs(x - obstacle.x) - obstacle.w * 0.5)
    const dz = Math.max(0, Math.abs(z - obstacle.z) - obstacle.d * 0.5)
    if (dx * dx + dz * dz < r * r) return false
  }
  return true
}

export function islandPath(x: number, z: number, r = 0, eye?: number) {
  const side = Math.abs(z - fountainZ)
  const radius = Math.hypot(x - 178, side / 0.52)
  if (radius < (eye === undefined ? 53.77 : 50.6) || radius > (eye === undefined ? 59.38 : 64.6))
    return false
  if (side < 3.21 + r && side > 2.76 - r) {
    const dx = 178 - Math.abs(x - 178)
    if ((dx > 118.62 - r && dx < 121.35 + r) || (dx > 124.09 - r && dx < 124.87 + r)) return false
  }
  return true
}

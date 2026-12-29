import type { Layout, Solid, Vec } from '../lighting/layout.ts'
import { grove } from './grove.ts'
import { entrance } from './grounds.ts'
import { groundAt } from './grade.ts'
import { fountainZ, memorials, sideWalk, memorialGrid, platformZ, lakeLiftX } from './plan.ts'
import { bayLength, deckX, parkHalfAngle, railRadius, ringHeight } from './rail/network.ts'

// The bake models the solid fraction of each crown, not each moving leaf.
// Low surfaces sample the deck atlas. Vertical details use directional probes.
export function parkPlan(): Layout {
  const solids: Solid[] = []
  const lawn: Vec = [0.124, 0.227, 0.066],
    paving: Vec = [0.44, 0.416, 0.358],
    leaf: Vec = [0.135, 0.253, 0.081]
  const add = (p: Vec, size: Vec, diffuse: Vec, faces = '') =>
    solids.push({ p, size, diffuse, faces, radiance: [0, 0, 0] })
  add([0, -0.25, 0], [92, 0.5, 112], lawn, 'Y')
  // Use the fixed shell of both elevators, leaving the moving cabin hollow.
  for (const x of [entrance.x, lakeLiftX]) {
    for (const s of [-1, 1]) add([x + 2.92 * s, 18.68, entrance.z], [0.33, 37.36, entrance.d], paving)
    add([x, 3.159, entrance.z - 2], [6.55, 0.826, 0.56], paving)
    add([x, ringHeight - 0.65, platformZ + 2.67], [92, 1.28, 26.3], [0.185, 0.232, 0.221])
    add([x, ringHeight + 5.23, platformZ + 2.67], [92, 0.196, 26.3], paving)
  }
  add([159, -0.25, fountainZ], [84, 0.5, 64], lawn, 'Y')
  add([80, -1, fountainZ], [68, 0.6, 180], [0.044, 0.132, 0.128])
  add([81.57, -0.22, fountainZ], [71, 0.38, 4.2], paving)
  for (const side of [-1, 1]) add([side * sideWalk, -0.22, 6.78], [2.36, 0.548, 65.34], paving, 'Y')
  add([142.43, -0.22, fountainZ], [50.4, 0.62, 4.12], paving, 'Y')
  for (const { x, z } of memorials) {
    const y = groundAt(x, z)
    const { height, halfWidth, halfDepth } = memorialGrid
    add([x, (y + height) * 0.5, z], [halfWidth * 2, height + y, halfDepth * 2], [0.762, 0.751, 0.721])
  }
  for (const side of [-1, 1]) {
    add([147, 0.57, fountainZ + side * 3.44], [19, 1.15, 1.44], leaf)
    add([side * sideWalk, 0.01, -56], [2.36, 0.035, 56], paving)
    add([side * 12.26, 0.305, 16], [0.533, 0.614, 44], leaf)
    add([side * 14.9, 0.021, fountainZ], [61, 0.05, 4.2], paving)
    add([side * 123, 74, -245], [45, 148, 57], [0.325, 0.395, 0.452])
  }
  add([0, 0.26, fountainZ], [17.6, 0.57, 17.6], [0.083, 0.249, 0.244])
  add([184, 4.84, fountainZ], [27, 9.7, 32], [0.38, 0.409, 0.39])
  add([184, 10.18, fountainZ], [31, 0.7, 37], paving)
  add([184, 5.13, fountainZ], [33.3, 0.67, 40], paving)
  add([183, 0.28, fountainZ], [31, 0.56, 37], paving)
  add([-56, 10.42, fountainZ], [15, 20.8, 30], paving)
  // Follow each bay of the occupied R04 deck when baking the park's sky
  // visibility. A train's shadow and position remain live.
  for (let i = -5; i <= 14; i++) {
    const arc = i * bayLength
    const rise = railRadius * (Math.cos(parkHalfAngle) - Math.cos(arc / railRadius - parkHalfAngle))
    add([deckX(arc), ringHeight + rise - 1.69, platformZ + 2.67], [bayLength, 1.08, 10.51], paving)
  }
  for (const { x, z, h, f, blossom, bed } of grove().trees) {
    if (z < -88 || z > 74 || x < -50 || x > 210) continue
    add([x, bed + 0.32 * h, z], [0.041 * f, 0.64 * h, 0.039 * f], [0.12, 0.064, 0.036])
    add(
      [x, bed + 0.721 * h, z],
      [f * 0.509, 0.471 * h, f * 0.496],
      blossom > 0.45 ? [0.45, 0.255, 0.162] : leaf,
    )
  }
  return {
    solids,
    sun: [-0.326, 0.517, -1],
    power: [3.12, 2.36, 1.64],
    sky: [0.54, 0.67, 0.79],
    origin: [-23, 0.031, -55],
    spacing: [2, 0.956, 2],
    count: [110, 10, 53],
    density: 7,
  }
}

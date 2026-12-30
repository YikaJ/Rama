import { FootprintIndex, type Footprint } from '../scene/footprintIndex.ts'
import type { CameraSpace } from '../scene/followCamera'
import type { Room } from './script'

export const anchors: Record<string, [number, number, number]> = {
  glass: [-3.63, 1.212, -3.776],
  call: [3.45, 1.35, -2.76],
  thermal: [-1.54, 1.13, -1.55],
  slot: [1.54, 1.13, -1.55],
  bag: [-2.1, 0.7, 0.15],
  meal: [0.4, 0.86, -0.6],
  archive: [-1.94, 1.41, 0.67],
  socket: [1.62, 1.32, -4.12],
  locker: [0, -3.42, -9.65],
}
// Flight around a 100 m shaft, tangent at the intermediate landing.
export const steps = 32,
  run = 0.375,
  rise = 0.15
export const stairs = { stride: run, steps, rise, bottomZ: 4 - steps * run, base: -rise * steps }
export const ramp = (z: number) => Math.max(0, Math.min(steps, (4 - z) / run))
// Navigation, gait and camera probes live on a straightened flight. Its
// tangent frame rolls both geometry and actors back onto the same helix.
export function spiral(z: number) {
  const d = ramp(z) * run,
    r = 17.2,
    a = d / r,
    b = 4 - d
  const sin = Math.sin(a),
    cos = Math.cos(a)
  return { x: r * (1 - cos) + b * sin, z: 4 - r * sin - b * cos, yaw: -a, sin, cos }
}
export function curve<T extends { x: number; z: number }>(p: T, s = spiral(p.z)) {
  const x = p.x
  p.x = s.x + x * s.cos - p.z * s.sin
  p.z = s.z + x * s.sin + p.z * s.cos
  return p
}
export const decks: Record<Room, [number, number, number, number]> = {
  // width / 2, front, back, entry
  window: [5.9, -4.48, 9, 4.3],
  lift: [1.4, -1.5, 1.5, 0],
  magnet: [4.1, -4.6, 7.6, 3.2],
  home: [3.3, -4, 5.2, 2.8],
  fault: [2.46, -4.55, 9, 5.7],
  coil: [1.65, -9.75, 9, 5.4],
  office: [4, -4, 4, 0],
}
export function deckSpace(room: Room) {
  const [width, front, back, start] = decks[room]
  let buddyZ = 3.42
  const index = new FootprintIndex<Footprint & { height: number }>(3, 0.5)
  const add = (x: number, z: number, w: number, d: number, height = 2) => {
    const f = { x, z, w, d, height }
    index.set(f, f)
  }
  if (room === 'window') {
    add(4.55, -3.92, 3.35, 2.15, 6)
    add(-3.21, -3.99, 2.22, 1.31, 2.02)
    for (const s of [-1, 1]) add(s * 4.75, 2.2, 1.24, 4.3, 0.9)
  } else if (room === 'magnet') {
    for (const s of [-1, 1]) add(1.54 * s, -1.84, 1.16, 0.88, 1.39)
    add(-2.62, -3, 0.65, 0.62)
  } else if (room === 'fault') {
    add(-2.16, 0.56, 0.72, 1.07)
    add(1.73, -4.3, 1.14, 0.56)
  } else if (room === 'home') {
    add(-2.11, -0.79, 1.57, 3.28, 1.45)
    add(0.43, -1.47, 1.8, 1.88, 1.05)
    add(2.7, -0.3, 1.19, 5.74, 2.28)
    add(-0.94, -1.56, 0.7, 0.75)
    add(1.65, -1.62, 0.73, 0.88)
  } else if (room === 'coil') add(0, -9.6, 3.65, 1.14)
  const floorAt = (_x: number, z: number) => (room === 'coil' ? -rise * ramp(z) : 0)
  const clearAt: CameraSpace['clearAt'] = (x, z, r, _, eye) => {
    if (z < front + r || z > back - r || Math.abs(x) > width - r) return false
    if (eye !== undefined && eye < floorAt(x, z) + r) return false
    if (room === 'coil' && Math.abs(x + 0.94) < 0.32 + r && Math.abs(z - buddyZ) < 0.32 + r) return false
    for (const a of index.cellAt(x, z)) {
      if (eye !== undefined && eye > a.height + r) continue
      if (Math.abs(a.x - x) < a.w / 2 + r && Math.abs(a.z - z) < a.d / 2 + r) return false
    }
    return true
  }
  return {
    start,
    floorAt,
    clearAt,
    track: (z: number) => {
      buddyZ = z
    },
  }
}

import * as T from 'three'
import { Batch, flat, group } from '../kit'
import { random } from '../plan'
import { streetGlass } from '../quarter'
import { level, type Leg } from './network'
import { trackFrame } from './track'
import { otherTrack } from './service'
import { softContacts } from '../landscape'
import type { Palette } from './palette'

// The transport easement in the city atlas is 198 m wide. Resolve it in
// metres under a passing carriage, down to the service lane and garden
// paths. No changes to the city origin or to the travel distance.
export function streets(root: T.Group, leg: Leg, m: Palette, leaves: T.Material) {
  const y = -level(leg.line),
    base = otherTrack / 2
  const side = 112,
    n = 20,
    period = n * side
  const road = new T.MeshLambertMaterial(),
    glass = streetGlass(),
    neon = flat(0xffecbc)
  const soft = softContacts()
  const pillar = new T.CylinderGeometry(0.7, 1, 1, 7)
  const stone = [0xd4d4c6, 0xbfc8be, 0xbcd1d1, 0xa9babe, 0xdfd7bc]
  const units = Array.from({ length: n }, (_, index) => {
    const r = random(1749 + index * 827 + leg.line.number * 27)
    const cell = group(root)
    const structures = new Batch(m.bar, road),
      steel = new Batch(m.bar, m.dark),
      light = new Batch(m.bar, neon),
      faces = new Batch(m.bar, glass),
      trees = new Batch(m.sheet, leaves),
      wood = new Batch(pillar, road)
    const center = index - n / 2
    const w = side + 0.11
    structures.add(0, y - 0.23, base, w, 0.43, 287, 0x849471)
    structures.add(0, y + 0.034, base, w, 0.085, 13.46, 0x415849)
    // Pedestrian walk, maintenance lanes, water recirculation channel.
    for (const s of [-1, 1]) {
      const z = (d: number) => base + d * s
      structures.add(0, y + 0.06, z(9.02), w, 0.13, 4.64, 0xb0b2a1)
      structures.add(0, y + 0.067, z(25.56), w, 0.18, 11.78, 0x384750)
      structures.add(0, y + 0.116, z(33.5), w, 0.28, 4, 0xb7b5aa)
      for (const d of [20.54, 30.56]) structures.add(0, y + 0.171, z(d), w, 0.023, 0.13, 0xf1cd78)
      for (let j = 0; j < 14; j++) {
        const x = -52 + j * 8
        structures.add(x, y + 0.164, z(25.56), 4.76, 0.022, 0.11, 0xe9faf2)
        if (j % 2 === 0) {
          steel.add(x, y + 3.81, z(19.4), 0.118, 7.65, 0.12, 0x60696a)
          steel.add(x, y + 7.45, z(20.683), 0.143, 0.18, 2.58, 0x455863)
          light.add(x, y + 7.35, z(21.6), 0.21, 0.18, 1.44, 0xffe2ab)
        }
      }
      if ((index + s * 2) % 5 === 0) {
        structures.add(0, y + 0.213, z(65), w, 0.412, 58, 0x547d71)
        for (let j = 0; j < 18; j++)
          structures.add(-51 + 6 * j, y + 0.56, z(65), 2.5, 0.223, 53, 0x729d73)
      } else {
        const height = 14 + 4.07 * Math.floor(4 * r())
        const front = 42 + r() * 5.44,
          depth = 25 + r() * 14,
          centerZ = z(front + 0.5 * depth)
        faces.add(-15, y + height * 0.5, centerZ, 68, height, depth, 0xc7d3c8)
        structures.add(-15, y + height, centerZ, 70, 0.61, depth + 2.3, 0xe4dbc3)
        for (let i = 1; i <= 4; i++) {
          const f = i / 4
          structures.add(-15, y + height * f - 0.5, z(front - 0.41), 69, 0.47, 1.527, 0xa8b5ab)
          steel.add(-15, y + height * f - 1.2, z(front - 0.12), 69, 0.24, 0.392, 0x476261)
          light.add(-15, y + height * f - 0.686, z(front - 0.94), 66, 0.058, 0.094, 0xe6edcd)
        }
        for (let j = 0; j <= 9; j++)
          structures.add(
            -48 + 7.5 * j,
            y + height / 2,
            z(front - 1),
            0.401,
            height + 0.49,
            0.773,
            0xc7cbc0,
          )
        for (let j = 0; j < 8; j++) {
          const x = -45 + j * 8
          structures.add(x, y + height + 0.6, centerZ, 6.773, 1.24, 9.41, 0x59686b)
          steel.add(x, y + height + 1.42, centerZ, 6.69, 0.53, 8.94, 0x355767, 0, 0.086)
        }
      }
      if (r() < 0.69) {
        const X = 32 + r() * 3,
          h = 28 + r() * 53
        const col = stone[Math.floor(r() * stone.length)]
        faces.add(X, y + h * 0.5, z(102), 34, h, 33, col)
        for (let k = 0; k < 4; k++) {
          structures.add(X, y + (k + 1) * h * 0.25, z(102), 36.3, 1.12, 35.5, col)
          steel.add(X, y + (k + 1) * h * 0.25 + 0.79, z(102), 33, 0.56, 34.44, 0x557860)
        }
        for (const q of [-1, 1]) {
          structures.add(X + q * 15, y + h * 0.5, z(84.3), 1.34, h + 2, 3.47, col)
          light.add(X + q * 15, y + h * 0.8, z(82.5), 0.18, h * 0.34, 0.342, 0xffdfbc)
        }
        faces.add(X + 3, y + h + 2.19, z(105), 18, 6.56, 17, 0x527273)
      }
      // Layer the verge with true branch cutouts across gaps in the skyline.
      for (let k = 0; k < 32; k++) {
        const x = (k % 16) * 7 + r() * 2 - 54,
          d = (k < 16 ? 15 : 38.26) + (r() - 0.5) * 2.68
        const h = 5.38 + r() * 7.65
        const tone = [0x64854b, 0x48684b, 0x667c39, 0x365d4b, 0x98a451][Math.floor(r() * 5)]
        wood.add(x, y + h * 0.263, z(d), 0.19, h * 0.58, 0.19, 0x473b29)
        wood.add(x, y + 0.092, z(d), h * 0.29, 0.104, h * 0.28, 0x4c673b)
        for (let j = 0; j < 4; j++)
          trees.add(
            x,
            y + h * 0.686,
            z(d),
            h * 0.992,
            h * 0.837,
            1,
            tone,
            0.83 * j + r() * 0.38,
            0.19 * (r() - 0.5),
            j === 3 ? 1.027 : 0.29,
          )
      }
      for (let j = 0; j < 4; j++) {
        const x = j * 28 - 42
        structures.add(x, y + 0.6, z(4), 7.29, 1.24, 2.88, 0x3a4f40)
        for (let k = 0; k < 3; k++)
          trees.add(x, y + 1.47, z(4), 9.16, 2.64, 1, 0x92a854, k * 0.366, 0.04, k * 0.49)
      }
    }
    for (const batch of [structures, steel, light, faces, trees, wood]) batch.build(cell)
    return { cell, center }
  })
  const shadows = group(root)
  for (let i = -30; i <= 30; i++) {
    soft.add(i * 28, y + 0.117, base, 8.18, 1, 7.13, 0xffffff)
  }
  soft.build(shadows)
  const movers = [-1, 1].map((s) => {
    const bus = group(root)
    const body = new Batch(m.bar, m.paint),
      panes = new Batch(m.bar, m.dark),
      lights = new Batch(m.bar, m.light)
    const r = random(s + 7781)
    for (let i = 0; i < 30; i++) {
      const x = -760 + 51.5 * i + 17 * r(),
        z = base + s * (23.43 + 4.1 * (i % 2)),
        len = i % 6 === 1 ? 13.52 : 4.6 + 1.42 * r()
      const color = i % 7 === 1 ? 0xd6994b : i % 5 === 2 ? 0x3f7465 : 0xeceadb
      body.add(x, y + 0.787, z, len, 1.034, 2.45, color)
      panes.add(x, y + 1.441, z, len - 0.42, 1.344, 2.41, 0x14393d)
      body.add(x, y + 2.012, z, len - 0.23, 0.324, 2.49, color)
      lights.add(x + s * 0.5 * len, y + 0.975, z, 0.105, 0.19, 1.86, 0xe5feff)
    }
    for (const batch of [body, panes, lights]) batch.build(bus)
    return { s, bus }
  })
  return (station: number, time: number) => {
    trackFrame(shadows, station % 28, leg.line.ring)
    for (const { cell, center } of units) {
      const dx =
        T.MathUtils.euclideanModulo(center * side + station + period * 0.5, period) - period * 0.5
      trackFrame(cell, dx, leg.line.ring)
    }
    for (const { s, bus } of movers) trackFrame(bus, (station + time * s * 13.17) % 154.5, leg.line.ring)
  }
}

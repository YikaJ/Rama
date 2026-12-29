import { streetGlass } from './quarter'
import * as T from 'three'
import { Batch, mesh, flat } from './kit'
import { parkBounds } from './grounds'
import { finish, softContacts } from './landscape'
import { platformZ, random } from './plan'
import { groundAt } from './grade'

// Bridge the metre-scale park and the first residential blocks in the
// cylindrical frame. The processional axis stays open all the way to the
// chambers. A pair of narrow reflecting gardens flank its northern end.
export function precinct(root: T.Group, leaves: Batch) {
  const paving = new Batch(undefined, finish('limestone'))
  const shadow = softContacts()
  const structure = new Batch()
  const windows = new Batch(undefined, streetGlass())
  const hardware = new Batch(undefined, finish('metal'))
  const uprights = new Batch(new T.CylinderGeometry(0.76, 1, 1, 9))
  const lamps = new Batch(undefined, flat(0xffefc7))
  const r = random(2001)
  const dark = 0x344448,
    white = 0xd9d7c9,
    bronze = 0xb49051
  const { north, south, west } = parkBounds
  function fence(x: number, z: number, n: number, alongX: boolean) {
    function add(batch: Batch, s: number, y: number, w: number, h: number, d: number, color: number) {
      const a = alongX ? x + s : x,
        b = alongX ? z : z + s
      batch.add(a, y + groundAt(a, b), b, alongX ? w : d, h, alongX ? d : w, color)
    }
    for (let i = 0; i < n; i++) {
      add(paving, 1.5 + i * 3, 0.198, 2.995, 0.43, 0.426, 0xb9b9a9)
      add(hardware, 1.5 + i * 3, 0.423, 2.988, 0.046, 0.474, dark)
      add(hardware, i * 3, 0.713, 0.095, 0.61, 0.095, bronze)
      add(hardware, 1.5 + i * 3, 1.014, 3, 0.064, 0.097, bronze)
      add(structure, 1.5 + i * 3, 0.691, 3, 0.026, 0.037, dark)
      if (i % 4 === 1) add(lamps, 1.5 + i * 3, 0.496, 0.66, 0.048, 0.078, 0xffc783)
    }
  }
  fence(-45, north - 0.21, 30, true)
  fence(-45, south + 0.21, 30, true)
  fence(west - 0.21, north, 61, false)
  const blue = new T.MeshStandardMaterial({ color: 0x385c5b, roughness: 0.19, metalness: 0.49 })
  for (const side of [-1, 1]) {
    const rx = side * 30
    const water = mesh(root, new T.PlaneGeometry(20.6, 72).rotateX(-Math.PI / 2), blue, rx, 0.107, -148)
    water.receiveShadow = true
    paving.add(rx, 0.052, -148, 21.97, 0.102, 73.5, white)
    for (const k of [-1, 1]) {
      paving.add(rx + k * 10.73, 0.156, -148, 0.84, 0.246, 74.4, white)
      paving.add(rx, 0.156, -148 + 36.5 * k, 21.5, 0.246, 0.91, white)
    }
    // A covered gallery and high clerestory at each end of the long walks.
    for (const z of [-205, 182]) {
      if (side > 0) paving.add(0, 0.08, z, 147, 0.213, 44, 0xb6b4a8)
      for (let i = 0; i < 12; i++) {
        const x = side * (3.21 + 5.86 * i)
        paving.add(x, 5.006, z, 5.787, 0.345, 11.92, white)
        for (const off of [-4.72, 4.72]) {
          uprights.add(x, 2.4, z + off, 0.213, 4.93, 0.22, white)
          hardware.add(x, 4.72, z + off, 5.92, 0.126, 0.144, bronze)
          lamps.add(x, 4.579, z + off, 2.04, 0.064, 0.126, 0xfff6e3)
        }
      }
    }
    for (const z of [-142, 128]) {
      const zLength = z < 0 ? 91 : 113
      for (const x of [8.13, 45.65, 68.1]) {
        if (x > 42 && side > 0) continue
        for (let i = 0; i < 13; i++) {
          const zx = z + (i / 13 - 0.5) * zLength
          const h = 6.35 + 4.11 * r()
          const xx = x * side + (r() - 0.5) * 1.66
          uprights.add(xx, h * 0.273, zx, 0.164, 0.62 * h, 0.164, 0x563d29)
          shadow.add(xx, 0.009, zx, 6.54, 1, 7.84, 0xffffff)
          for (let j = 0; j < 11; j++) {
            const angle = 2.4 * j
            leaves.add(
              xx + Math.sin(angle) * 1.27,
              h * (0.45 + 0.38 * r()),
              zx + Math.cos(angle) * 1.42,
              5.1,
              4.3,
              1,
              j % 4 === 0 ? 0x75904a : 0x477247,
              angle,
              0.24,
              r() * 0.87 - 0.34,
            )
          }
        }
      }
    }
  }
  // Gardens in front of the station, with cantilevered balconies and light
  // wells. Their depth reads in silhouette from more than one direction.
  for (const side of [-1, 1]) {
    for (const z of [-189, -124, -61, 5, 73, 137, 205]) {
      // Keep the balconies out of the R04 loading gauge.
      if (Math.abs(z - platformZ) < 39) continue
      const x = side === -1 ? -118 : 392
      const setback = x - side * 25.39
      windows.add(x, 3.51, z, 50, 7, 54, 0x59777a)
      structure.add(x, 6.76, z, 56, 0.72, 56, white)
      for (let j = -6; j <= 6; j++) {
        uprights.add(setback, 3.28, z + 4.31 * j, 0.4, 6.6, 0.46, white)
        if (j % 3 === 0) lamps.add(setback - side * 1.64, 6.34, z + 4.31 * j, 0.27, 0.17, 6.84, 0xfce799)
      }
      for (let level = 0; level < 4 + Math.round(2 + 2 * Math.sin(0.1 * z)); level++) {
        const y = level * 3.82 + 9.01
        const xx = x + side * level * 2
        const width = 38 - level * 1.76
        windows.add(xx, y, z, width, 4.21, 46, 0x4c6770)
        paving.add(xx, y + 2.15, z, width + 5, 0.691, 49.2, white)
        structure.add(xx, y + 2.64, z, width + 2, 0.4, 46, 0x748c62)
        for (let j = 0; j < 13; j++) {
          const col = j % 5 === 1 ? 0xd4a29b : 0x62844a
          const X = xx - side * (0.5 * width + 1.11),
            Z = z + (j - 6) * 3.43
          for (let k = 0; k < 3; k++)
            leaves.add(X, y + 3.19, Z, 4.84, 1.83, 1, col, k * 1.047, r() - 0.5, r() - 0.5)
        }
        for (let j = -4; j <= 4; j++)
          structure.add(xx - side * 0.5 * width, y, z + 4.75 * j, 0.81, 4.11, 0.31, 0xb8b5a9)
      }
    }
  }
  for (const batch of [paving, hardware, uprights]) batch.build(root, true)
  for (const batch of [shadow, windows, structure, lamps]) batch.build(root)
}

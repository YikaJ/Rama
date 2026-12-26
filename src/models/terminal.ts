import { hall, galleryX } from './gallery'
import { deck } from './ferry/layout'
import { berth07 } from './portLayout'
import { m, Parts } from './parts'
import { sign } from './sign'
import { Yard } from './structure'
import { Group } from 'three'

// Dock-local metres. The glazed gallery is the front wall of the departure
// hall. Its two existing end doors meet sealed vestibules at the same level.
export function terminal(p: Parts, b: Yard) {
  const floor = berth07.y + deck.apron
  const centre = galleryX + (hall.front + hall.back) / 2
  const span = hall.back - hall.front
  const labels = new Group()
  labels.name = 'passenger terminal'
  const low = -0.315
  for (const s of [-1, 1]) {
    b.box(m.black, [centre, low - 0.095, s * 2.86], [span, 0.19, 0.5])
    for (let i = 0; i <= 10; i++) {
      const x = galleryX + hall.front + i * 4
      b.box(
        m.alloy,
        [x, (floor + low - 0.19) / 2, s * 2.86],
        [0.86, low - 0.19 - floor, 0.78],
      )
      b.box(m.dark, [x, floor + 0.07, s * 2.86], [1.4, 0.14, 1.16])
      b.box(m.alloy, [x, 2.14, s * 3.43], [0.16, 4.7, 0.17])
    }
  }
  // The concourse sits behind the glass, leaving its view of the apron open.
  p.box(m.dark, [centre, 3.42, 13.9], [64, 9.05, 20.8], [0, 0, 0], 0.61)
  p.box(m.alloy, [centre, 7.86, 13.9], [64.3, 0.83, 21], [0, 0, 0], 0.24)
  for (let j = 0; j < 16; j++) {
    const x = centre + (j - 7.5) * 3.9
    b.box(m.grey, [x, 8.42, 14], [3.78, 0.39, 19.4])
    b.box(m.glass, [x, 6.06, 3.39], [3.74, 1.56, 0.35])
    b.box(m.ice, [x, 6.58, 3.16], [3.3, 0.056, 0.08])
    b.box(m.black, [x, 8.72, 18], [2.95, 0.34, 6.3])
    for (let k = 0; k < 8; k++)
      b.box(m.alloy, [x, 8.94, 15.45 + k * 0.7], [2.7, 0.13, 0.31])
  }
  for (const side of [-1, 1]) {
    const end = galleryX + (side < 0 ? hall.front : hall.back)
    const x = end + 6 * side
    p.box(m.white, [x, 3.24, 2.5], [11.98, 8.67, 14.6], [0, 0, 0], 0.48)
    p.box(m.grey, [x, 7.84, 2.45], [12.34, 0.76, 15.4], [0, 0, 0], 0.23)
    b.box(m.dark, [x, 8.46, 2.38], [9.4, 0.81, 11.9])
    for (const z of [-3, 3]) {
      b.box(m.black, [end, 2.1, z], [0.84, 5.2, 1.38])
      b.box(m.orange, [end, 2.08, z], [0.96, 4.51, 0.66])
    }
    b.box(m.alloy, [end, 4.54, 0], [0.94, 0.43, 7.74])
    b.box(m.black, [x, 3.51, -4.96], [11.13, 7.71, 0.55])
    b.box(m.glass, [x, 5.46, -5.29], [10.31, 2.91, 0.2])
    b.box(m.warm, [x, 3.38, -5.33], [7.3, 0.089, 0.15])
    for (const a of [-1, 1]) {
      b.box(m.grey, [x + a * 1.23, 1.51, -5.31], [2.42, 3.02, 0.19])
      b.box(m.ice, [x + a * 2.65, 1.85, -5.33], [0.071, 1.64, 0.13])
      b.box(m.alloy, [x + a * 4.56, 3.13, -5.29], [0.62, 8.21, 0.77])
      b.box(m.orange, [x + a * 4.56, 4.76, -5.72], [0.46, 2.07, 0.18])
      b.beam(
        m.grey,
        [x + a * 2.84, 1, -5.5],
        [x + a * 2.84, 0.01, -7.16],
        0.102,
      )
    }
    for (let i = 0; i < 6; i++) {
      const h = (-floor * (6 - i)) / 6
      b.box(m.alloy, [x, floor + h / 2, -5.52 - 0.31 * i], [5.65, h, 0.314])
    }
    sign(
      labels,
      side === -1 ? '07   /   GATE' : '08   /   GATE',
      8.7,
      1.82,
      [x, 5.47, -5.415],
      [0, Math.PI, 0],
    )
  }
  // The trunk meets the inner edge of the ring's transit bed at r=4302 m.
  const start = 24,
    end = 93
  b.box(m.grey, [centre, 3.16, (start + end) / 2], [10, 7.46, end - start])
  for (const s of [-1, 1]) {
    b.box(
      m.glass,
      [centre + s * 5, 3.26, (start + end) / 2],
      [0.24, 3, end - start],
    )
    b.box(
      m.ice,
      [centre + s * 5.16, 4.32, (start + end) / 2],
      [0.14, 0.16, end - start],
    )
    for (let i = 0; i < 11; i++) {
      const z = 26.6 + i * 6.15
      b.box(m.dark, [centre + s * 5.1, 3.12, z], [0.63, 7.96, 0.68])
      b.box(m.grey, [centre + s * 2.62, 7.13, z], [5.31, 0.56, 5.98])
      b.box(m.alloy, [centre + s * 3.8, -1.06, z], [0.95, 1.39, 2.2])
    }
  }
  // A protected pedestrian lane runs behind the parked craft, never beneath
  // them. At the median it turns toward the fixed 07 boarding gate.
  for (const s of [-1, 1]) {
    const pathZ = -8.73 + s * 1.16
    b.box(m.orange, [centre, floor + 0.022, pathZ], [52, 0.024, 0.095])
    b.box(m.orange, [s * 1.16, floor + 0.021, -24], [0.095, 0.024, 28.17])
    for (let i = 0; i < 9; i++)
      b.box(
        m.ice,
        [s * 1.33, floor + 0.01, -11.9 - i * 3.1],
        [0.066, 0.045, 0.69],
      )
  }
  for (let i = 0; i < 8; i++)
    b.box(m.white, [0, floor + 0.012, -32 - i * 0.49], [1.94, 0.021, 0.19])
  return labels
}

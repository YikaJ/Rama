import { sign } from './sign'
import { Parts, m, type Params } from './parts'
import { Yard } from './structure'
import { pairedBoardingLifts } from './boardingLift'
import { deck } from './ferry/layout'
import { berth07, berth08, harbor, landingPanel } from './portLayout'
import { MeshStandardMaterial } from 'three'
import { skins } from './structure'
import { buildBay } from './serviceBay'
import { hangar } from '../scene/bayCycle'
import { terminal } from './terminal'

export { berth07 }
const slabTop = -1.3
const landingAlloy = new MeshStandardMaterial({
  color: landingPanel,
  metalness: 0.42,
  roughness: 0.58,
})
skins.add(landingAlloy)

function landingStand(b: Yard, { x, y, z }: typeof berth07) {
  // The four feet sit 225 mm above the general deck. Extend the same surface
  // under the playable gangway and leave a break in the painted boundary.
  const top = y + deck.apron
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 8; j++) {
      b.box(
        landingAlloy,
        [x + 5.8 * i, top - 0.076, z + (j - 3.5) * 5.75],
        [5.755, 0.152, 5.705],
      )
    }
  for (const s of [-1, 1]) {
    const edge = (start: number, end: number) =>
      b.box(
        m.orange,
        [x + s * 13.85, top, z + (start + end) / 2],
        [0.15, 0.018, end - start],
      )
    const entrance = s * x < 0
    if (!entrance) edge(-22, 22)
    else {
      edge(-22, deck.z - 2.6)
      edge(deck.z + 2.6, 22)
    }
    b.box(m.orange, [x, top, z + s * 22], [27.7, 0.018, 0.15])
    for (let j = -4; j <= 4; j++) {
      const dz = j * 5
      if (entrance && Math.abs(dz - deck.z) < 2.9) continue
      b.box(m.ice, [x + s * 14.18, top, z + dz], [0.1, 0.026, 0.54])
      b.box(m.ivory, [x + s * 13.34, top, z + dz], [0.68, 0.035, 0.1])
    }
    for (const direction of [-1, 1]) {
      b.box(
        m.ivory,
        [x + s * 12.24, top + 0.022, z + direction * 19],
        [0.28, 0.034, 4.1],
      )
      b.box(
        m.ivory,
        [x + s * 10.3, top + 0.022, z + direction * 20.94],
        [3.88, 0.034, 0.28],
      )
    }
    const dz = hangar.lane - z
    b.box(m.alloy, [x + s * 4.54, top + 0.009, z + dz / 2], [0.23, 0.025, -dz])
    b.box(m.dark, [x + s * 4.54, top + 0.021, z + dz / 2], [0.091, 0.019, -dz])
  }
}

export function dock({ portLength }: Params) {
  const p = new Parts(),
    b = new Yard()
  // Local +Z faces the back of the quay, -Z opens onto the city.
  p.box(m.dark, [0, -12, 8], [harbor.width, 16, harbor.depth], [0, 0, 0], 3)
  p.box(m.alloy, [0, slabTop - 1.7, 5], [180, 3.4, 151])
  const top = berth07.y + deck.apron
  b.box(m.grey, [0, (top + slabTop) / 2 - 0.015, 0], [176, top - slabTop, 139])
  landingStand(b, berth07)
  landingStand(b, berth08)
  const bays = []
  for (const s of [-1, 1]) {
    bays.push(buildBay(p, b, s))
    const mid = (hangar.centre + berth08.x) / 2
    for (let k = 0; k < 8; k++) {
      const x = s * (34 + k * 4)
      for (const a of [-1, 1]) {
        b.beam(
          m.ivory,
          [x, top + 0.023, hangar.lane + a * 0.85],
          [x + s * 0.85, top + 0.023, hangar.lane],
          0.14,
        )
      }
    }
    for (const sign of [-1, 1]) {
      b.box(
        m.alloy,
        [s * mid, top + 0.012, hangar.lane + sign * 11],
        [52, 0.04, 0.29],
      )
      b.box(
        m.black,
        [s * mid, top + 0.035, hangar.lane + sign * 11],
        [52, 0.014, 0.09],
      )
      for (let i = 0; i < 13; i++)
        b.box(
          m.white,
          [s * (19 + 4 * i), top + 0.024, hangar.lane + sign * 12.25],
          [2.05, 0.023, 0.1],
        )
    }
    for (let j = 0; j < 3; j++) {
      const z = -10 + j * 30
      b.beam(m.alloy, [s * 49, -3, z], [s * 48, 31 * portLength, z + 7], 1.5)
      b.beam(m.grey, [s * 56, -3, z + 7], [s * 48, 31 * portLength, z + 7], 1.4)
      b.beam(
        m.white,
        [s * 48, 31 * portLength, z + 7],
        [s * 34, 37 * portLength, z + 7],
        2,
      )
      b.box(m.red, [s * 34, 37 * portLength, z + 7], [0.38, 0.45, 0.5])
    }
    for (let j = 0; j < 11; j++) {
      b.box(m.ice, [s * 27, top, 26 + j * 4], [0.21, 0.075, 1.48])
      b.box(m.orange, [s * 28, top, 26 + j * 4], [0.19, 0.06, 2.31])
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const z = 8 * j - 62
      b.box(m.orange, [s * 86.2, 0.65, z], [2.7, 3.2, 7.6])
      for (let k = 0; k < 9; k++)
        b.box(m.dark, [s * 86.2, 2.31, z - 3.2 + k * 0.8], [2.5, 0.1, 0.18])
    }
    for (let j = 0; j < 3; j++) {
      const z = -10 + j * 30,
        h = 31 * portLength
      for (let k = 0; k < 10; k++) {
        const t = k / 10
        b.beam(
          m.grey,
          [s * (49 - t), h * t - 2, z + t * 7],
          [s * 56, (t + 0.1) * h - 2, z + 7],
          0.33,
        )
        b.beam(
          m.alloy,
          [s * (48 - t * 14), h + 6 * t * portLength, z + 7],
          [
            s * (48 - (t + 0.1) * 14),
            h + 6 * (t + 0.1) * portLength + 2.8,
            z + 7,
          ],
          0.35,
        )
      }
      b.beam(
        m.grey,
        [48 * s, h + 2.8, z + 7],
        [34 * s, h + 2.8 + 6 * portLength, z + 7],
        0.65,
      )
      b.box(m.dark, [s * 48, h, z + 7], [6, 6, 5])
      b.box(m.orange, [s * 48, h, z + 7], [6.15, 1, 5.06])
      b.box(m.warm, [s * 48, h - 1, z + 4.42], [3, 0.58, 0.23])
      b.box(m.grey, [s * 49, 0.27, z], [8, 5, 7])
      b.box(m.lit, [s * 41, h - 2, z + 7], [3, 0.32, 1.8])
    }
    for (let j = 0; j < 12; j++) {
      const x = s * (4 + 7 * j)
      b.box(m.alloy, [x, -9, -70.98], [6.75, 10, 2.7])
      for (let i = 0; i < 4; i++)
        b.box(m.dark, [x, -6.4 - 1.47 * i, -72.39], [5.72, 0.91, 0.23])
      b.box(j % 3 ? m.ice : m.warm, [x, -5, -72.39], [2.5, 0.22, 0.35])
      b.beam(m.grey, [x, -18, -69], [x + 4, -4, -72], 0.57)
      b.box(m.grey, [x, -4.5, -72.65], [0.1, 2, 0.1])
      b.box(m.white, [x, -3.54, -72.65], [7, 0.1, 0.11])
    }
  }
  for (let j = -2; j <= 2; j++) {
    const x = j * 36
    b.beam(m.grey, [x, -17, -58], [x, -112, 54], 4.5)
    b.beam(m.alloy, [x, -18, 9], [x, -112, 52], 2.1)
    b.beam(m.alloy, [x, -17, -40], [x, -17, 61], 3.8)
    for (let k = 1; k < 8; k++) {
      const z = -58 + k * 14
      b.beam(m.grey, [x, -16, z], [x, -17 - k * 11.875, z], 1.6)
      b.beam(m.alloy, [x, -17, z - 14], [x, -17 - k * 11.875, z], 0.97)
    }
    b.box(m.grey, [x, -83, 48], [11, 63, 17])
    b.box(m.red, [x, -23, -50], [0.49, 0.5, 0.5])
  }
  const concourse = terminal(p, b)
  const g = p.build('dock')
  for (const pad of [berth07, berth08]) {
    sign(
      g,
      pad.x < 0 ? '07' : '08',
      22,
      4.6,
      [pad.x, top + 0.044, pad.z + 17.6],
      [-Math.PI / 2, 0, Math.PI],
      '#273d4d',
    )
  }
  g.add(...pairedBoardingLifts(), ...bays, concourse)
  b.finish(g)
  return g
}

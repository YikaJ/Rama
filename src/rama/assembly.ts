import * as T from 'three'
import { council } from './council'
import { Skin, curtainWall } from './facade'
import { Batch, flat, mesh } from './kit'
import { finish } from './landscape'
import { random, tau } from './plan'

// The low wings step back from the water. Glass, exterior colonnades,
// brass fascia, planter lips and promenade all follow the same frontage.
function face(u: number) {
  return -237.4 + 12.14 * Math.sin(1.3 + u * 4.21) - 4 * Math.cos(1.44 + u * 7.32)
}
export function assembly(root: T.Group, sky: T.CubeTexture, foliage: T.Material) {
  const glazing = curtainWall(sky)
  const lifts = council(root, glazing, foliage)
  const shade = new Skin(),
    gilt = new Skin(),
    panes = new Skin(),
    trim = new Skin()
  const stems = new Batch(new T.CylinderGeometry(0.665, 1, 1, 10))
  const steel = new Batch()
  const shrubs = new Batch(new T.PlaneGeometry(), foliage)
  const lights = new Batch(undefined, flat(0xffe7c6))
  const r = random(265)
  const h = 4.89
  const cream = 0xe4ded1,
    brass = 0xa77f4b
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = h * i
      function fascia(skin: Skin, v: number[][]) {
        for (let j = 1; j < v.length; j++) {
          skin.strip(108, (u, e) => {
            const [dz, dy] = v[j - 1 + e]
            return [side * (u * 305), y + dy, face(u) + dz - i * 1.43, u * 92, dy / h + i]
          })
        }
      }
      fascia(panes, [
        [6.12, 0],
        [6.12, h],
      ])
      fascia(panes, [
        [-12, 0],
        [-12, h],
      ])
      fascia(trim, [
        [5.9, h - 0.73],
        [10.86, h - 0.62],
        [11.2, h - 0.44],
        [11.12, h - 0.074],
        [9.92, h + 0.16],
        [-12.85, h + 0.16],
        [-12.85, h - 0.58],
        [-11.98, h - 0.72],
      ])
      fascia(shade, [
        [6.123, h - 0.916],
        [10.85, h - 0.685],
        [10.85, h - 0.57],
      ])
      fascia(gilt, [
        [11.21, h - 0.45],
        [11.21, h - 0.327],
      ])
      fascia(gilt, [
        [10.46, h + 0.69],
        [10.46, h + 0.736],
      ])
      fascia(trim, [
        [9.86, h + 0.145],
        [9.86, h + 0.55],
        [8.61, h + 0.55],
        [8.6, h + 0.17],
      ])
      for (let j = 0; j < 92; j++) {
        const a = j / 92
        const x = side * a * 305
        const z = face(a) - i * 1.43
        stems.add(x, y + 2.13, z + 6.47, 0.084, 4.34, 0.082, brass)
        if (j % 2 === 1) lights.add(x, y + 4.14, z + 8.87, 2.42, 0.05, 0.23, 0xffcb93)
        if (j % 3 === 1) stems.add(x, y + 1.92, z + 9.73, 0.377, 4.95, 0.386, cream, 0, 0, -0.272)
        for (let k = 0; k < 3; k++) {
          const px = x + k * side * 1.12
          steel.add(px, y + h + 0.386, z + 10.46, 0.042, 0.67, 0.048, 0x725840)
          for (let b = 0; b < 3; b++)
            shrubs.add(
              px + 0.28 * r(),
              y + h + 0.726,
              z + 9.36,
              1.64 + r(),
              0.87 + r(),
              1,
              r() < 0.48 ? 0x609244 : 0x7e9d59,
              b * 1.07,
              r(),
              r() - 0.42,
            )
        }
      }
    }
  }
  // Circular forum between the wings, with a clerestory and radial roof beams.
  const dz = -228
  const drum = new Batch(new T.CylinderGeometry(1, 1, 1, 96))
  for (let i = 0; i < 4; i++) {
    const R = 39 - i * 1.47
    const y = i * 5.27
    panes.strip(104, (t, e) => [
      R * Math.sin(t * tau),
      y + 5.27 * e,
      dz + R * 0.56 * Math.cos(t * tau),
      t * 52,
      i + 5 + e,
    ])
    drum.add(0, y + 5.15, dz, R + 2.65, 0.78, R * 0.56 + 2.1, cream)
    drum.add(0, y + 4.65, dz, R + 1.71, 0.286, R * 0.56 + 1.89, 0x6c726d)
    for (let j = 0; j < 52; j++) {
      const a = (j * tau) / 52
      stems.add(
        (R + 1.16) * Math.sin(a),
        y + 2.42,
        dz + (R * 0.56 + 1.03) * Math.cos(a),
        0.24,
        5.21,
        0.25,
        cream,
      )
    }
  }
  const roof = mesh(
    root,
    new T.SphereGeometry(1, 64, 24, 0, tau, 0, 0.5 * Math.PI),
    new T.MeshStandardMaterial({ color: 0x4b6d73, roughness: 0.28, metalness: 0.71 }),
    0,
    21.34,
    dz,
  )
  roof.scale.set(30, 5.11, 15)
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36
    trim.strip(14, (t, e) => {
      const b = a + 0.018 * (e - 0.5),
        p = t * Math.PI * 0.5
      return [
        30.3 * Math.cos(b) * Math.cos(p),
        21.4 + 5.24 * Math.sin(p),
        dz + 15.19 * Math.sin(b) * Math.cos(p),
        t,
        e,
      ]
    })
  }
  drum.add(0, 26.62, dz, 4.12, 0.521, 3.21, brass)
  const add = (g: Skin, m: T.Material) => {
    m.side = T.DoubleSide
    mesh(root, g.geometry(), m)
  }
  add(panes, glazing)
  add(trim, finish('limestone', 0xeee4d2))
  add(shade, finish('metal', 0x213334))
  add(gilt, finish('metal', 0xc99b59))
  for (const b of [drum, steel, lights, shrubs, stems]) b.build(root)
  return lifts
}

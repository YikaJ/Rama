import { m, Parts, tau, type Params } from './parts'
import { LatheGeometry, Vector2 } from 'three'
export function antenna({ dish: metres }: Params) {
  const r = metres / 24
  const p = new Parts()
  p.drum(m.dark, 0.23, 0.65, 0.47, 0.93)
  p.drum(m.white, 0.78, 0.34, 0.72, 0.56)
  p.drum(m.orange, 1.22, 0.35, 0.21)
  p.drum(m.alloy, 2.47, 0.09, 2.5)
  p.drum(m.copper, 4, 0.032, 1)
  p.drum(m.red, 4.52, 0.06, 0.13)
  for (let i = 0; i < 3; i++)
    p.frame((tau * i) / 3 + Math.PI / 3, () => {
      p.strut(m.grey, [0, 0.4, 0.64], [0, 2.21, 0.11], 0.039)
      p.strut(m.ivory, [0, 0.32, 0.79], [0, 2.65 + i * 0.28, 0.79], 0.042)
      p.box(m.ice, [0, 2.68 + i * 0.28, 0.79], [0.084, 0.12, 0.084])
    })
  p.strut(m.alloy, [0, 1.95, 0], [0.54, 2.32, 1.18], 0.16)
  for (let i = 0; i < 14; i++)
    p.frame((tau * i) / 14, () => {
      p.strut(m.alloy, [0, 0.24, 0.79], [0, 1.15, 0.23], 0.029)
      p.box(m.grey, [0, 0.34, 0.8], [0.2, 0.38, 0.15])
    })
  const g = p.build('antenna')
  const a = new Parts()
  const profile = []
  for (let j = 0; j < 13; j++)
    profile.push(new Vector2(j / 12, 0.38 * (j / 12) ** 2))
  profile.push(
    ...profile
      .slice()
      .reverse()
      .map((v) => new Vector2(v.x, v.y - 0.05)),
  )
  a.add(new LatheGeometry(profile.reverse(), 48), m.ivory, [0, 0, 0])
  a.torus(m.copper, 0.37, 1, 0.033)
  for (let j = 0; j < 3; j++)
    a.frame((tau * j) / 3, () =>
      a.strut(m.black, [0, 0.29, 0.87], [0, 0.84, 0], 0.015),
    )
  a.drum(m.orange, 0.85, 0.106, 0.21)
  for (let i = 0; i < 24; i++)
    a.frame((tau * i) / 24, () => {
      for (let j = 0; j < 5; j++)
        a.strut(
          m.grey,
          [0, 0.38 * (j / 5) ** 2 - 0.058, j / 5],
          [0, 0.38 * ((j + 1) / 5) ** 2 - 0.058, (j + 1) / 5],
          0.016,
        )
    })
  const dish = a.build('dish')
  dish.scale.setScalar(r)
  dish.position.set(0.54, 2.32, 1.18)
  dish.rotation.set(1.22, 0, -0.43)
  g.add(dish)
  g.scale.setScalar(24)
  return g
}

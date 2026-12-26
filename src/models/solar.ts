import { m, Parts, type Params } from './parts'
export function solar({ bays, tilt }: Params) {
  const p = new Parts(),
    end = 5 + bays * 3.02
  p.strut(m.alloy, [0, 0, 0], [end, 0, 0], 0.17, 16)
  for (let i = 0; i < 5; i++)
    p.strut(i === 4 ? m.alloy : m.grey, [i, 0, 0], [i + 0.87, 0, 0], 0.26, 12)
  for (const side of [-1, 1]) {
    for (let i = 0; i < bays; i++) {
      const x = 6.51 + i * 3.02,
        z = side * 1.53
      p.box(m.alloy, [x, 0, z], [2.96, 0.09, 2.49])
      p.box(m.blue, [x, 0, z], [2.81, 0.115, 2.39])
      for (let j = -5; j <= 5; j++)
        p.box(
          j ? m.glass : m.alloy,
          [x + j * 0.255, 0, z],
          [0.013, 0.135, 2.39],
        )
      for (let j = -5; j <= 5; j++)
        p.box(
          j % 3 ? m.glass : m.grey,
          [x, 0, z + j * 0.207],
          [2.82, 0.14, 0.011],
        )
      p.strut(m.white, [x - 1.5, 0, 0], [x - 1.5, 0, side * 2.78], 0.062)
      p.box(m.grey, [x, 0, side * 2.75], [3, 0.124, 0.09])
    }
    p.strut(m.white, [end, 0, 0], [end, 0, side * 2.8], 0.063)
    p.box(m.red, [end, 0, side * 2.81], [0.1, 0.12, 0.14])
  }
  for (let i = 0; i < 12; i++) {
    const a = 1 + i / 3
    for (const z of [-0.43, 0.43]) {
      p.box(m.grey, [a, 0, z], [0.38, 0.07, 0.068])
      p.strut(m.alloy, [a, 0, z], [a + 0.26, 0, 0], 0.038)
    }
  }
  const g = p.build('solar')
  g.rotation.x = (tilt * Math.PI) / 180
  g.scale.set(137, 48, 87)
  return g
}

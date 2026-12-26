import { Mesh } from 'three'
import { Parts, type V } from '../parts'
import { sign } from '../sign'
import { paint as c } from './finish'
import { cargo, deck } from './layout'
import { makeCases } from './flightCases'

const floor = deck.main
const flat: V = [0, 0, 0]
function load(
  p: Parts,
  pack: Exclude<(typeof cargo)[number], { kind: 'case' }>,
) {
  const { x, z, w, d, h, kind } = pack
  const wall = kind === 'container' ? c.red : c.cream
  const inward = -Math.sign(x)
  const y = floor + h / 2 + 0.05
  p.box(c.tile, [x, floor + 0.06, z], [w, 0.12, d])
  p.box(c.steel, [x, floor + 0.13, z], [w - 0.038, 0.059, d - 0.038])
  p.box(wall, [x, y, z], [w - 0.147, h - 0.23, d - 0.17], flat, 0.058)
  // Corner castings, recessed cargo locks and webbing across the lid.
  for (const s of [-1, 1]) {
    const u = x + s * (w / 2 - 0.066),
      v = z + s * (d / 2 - 0.072)
    for (const j of [-1, 1]) {
      const at = z + j * (d / 2 - 0.075)
      p.box(c.graphite, [u, y, at], [0.11, h - 0.137, 0.12], flat, 0.013)
      p.box(c.steel, [u, floor + h - 0.09, at], [0.125, 0.146, 0.132])
      p.box(c.gold, [u, floor + 0.187, at], [0.124, 0.125, 0.138])
      p.box(
        c.tile,
        [u + s * 0.063, floor + h - 0.077, at],
        [0.006, 0.059, 0.069],
      )
    }
    for (const level of [0.23, h - 0.137]) {
      p.box(c.graphite, [u, floor + level, z], [0.085, 0.104, d - 0.177])
      p.box(c.graphite, [x, floor + level, v], [w - 0.144, 0.116, 0.097])
    }
    const strap = z + s * d * 0.306
    p.box(c.gold, [x, floor + h - 0.043, strap], [w - 0.082, 0.045, 0.102])
    for (const j of [-1, 1]) {
      const side = x + j * (w / 2 - 0.048)
      p.box(c.gold, [side, y, strap], [0.026, h - 0.174, 0.102])
      p.box(c.tile, [side, y - 0.17, strap], [0.067, 0.204, 0.139], flat, 0.015)
      p.box(
        c.steel,
        [side + j * 0.037, y - 0.165, strap],
        [0.018, 0.122, 0.098],
      )
    }
    if (kind === 'container') {
      for (let k = -2; k <= 2; k++)
        p.box(c.titanium, [x + k * 0.196, y, v], [0.07, h - 0.48, 0.048])
    } else {
      p.box(c.tile, [x, y, v], [w * 0.64, h * 0.438, 0.048], flat, 0.023)
      for (let k = -3; k <= 3; k++)
        p.box(
          c.armor,
          [x, y + k * h * 0.052, v + s * 0.03],
          [w * 0.53, 0.037, 0.02],
        )
      p.box(
        c.phosphor,
        [x - w * 0.206, y + 0.14 * h, v + s * 0.042],
        [0.171, 0.021, 0.02],
      )
    }
  }
  const face = x + inward * (w / 2 - 0.054)
  for (let i = 0; i < 13; i++) {
    const v = z + ((i - 6) * (d - 0.46)) / 13
    p.box(
      kind === 'container' ? c.red : c.bone,
      [face, y, v],
      [0.042, h - 0.536, 0.063],
    )
  }
  p.box(
    c.graphite,
    [face + inward * 0.02, y + 0.095, z],
    [0.031, 0.407, 0.674],
    flat,
    0.01,
  )
  p.box(
    c.green,
    [face + inward * 0.039, y - 0.071, z - 0.207],
    [0.012, 0.015, 0.145],
  )
  for (const s of [-1, 1]) {
    p.box(c.titanium, [face, y + 0.083, z + s * 0.349], [0.046, 0.058, 0.042])
    p.box(
      c.gold,
      [face, floor + 0.049, z + s * d * 0.39],
      [0.106, 0.068, 0.121],
    )
  }
}

export function freightHold() {
  const p = new Parts()
  const half = deck.holdHalf,
    start = -7.79,
    length = deck.aft - start,
    mid = start + length * 0.5
  p.box(c.tile, [0, floor - 0.103, mid], [5.64, 0.16, length + 0.045])
  p.box(c.graphite, [0, 1.982, mid], [5.63, 0.177, length + 0.07])
  const span = length / 8
  // A continuous cargo roller lane, side tie-downs, overhead pipes and
  // regularly spaced ribs define the depth without dozens of light sources.
  for (const s of [-1, 1]) {
    p.box(
      c.graphite,
      [s * (half + 0.11), 0.119, mid],
      [0.174, 3.58, length + 0.052],
    )
    p.box(
      c.cream,
      [s * 2.483, 1.597, mid],
      [0.149, 0.969, length + 0.036],
      [0, 0, s * 0.777],
    )
    p.box(c.tile, [s * 1.385, 1.814, mid], [0.661, 0.178, length + 0.063])
    for (let k = 0; k < 3; k++) {
      const x = s * (1.168 + k * 0.187)
      p.strut(
        k === 0 ? c.copper : c.steel,
        [x, 1.69, start - 0.028],
        [x, 1.69, deck.aft + 0.028],
        0.075,
        12,
      )
    }
    p.box(c.phosphor, [s * 2.16, 1.772, mid], [0.055, 0.053, length - 0.028])
    p.box(c.gold, [s * 0.88, floor + 0.001, mid], [0.045, 0.003, length])
    for (const x of [0.495, 0.681])
      p.box(c.steel, [s * x, floor - 0.003, mid], [0.039, 0.016, length])
    for (let i = 0; i < 8; i++) {
      const z = start + span * (i + 0.5)
      p.box(
        i % 3 ? c.bone : c.cream,
        [s * (half + 0.038), -0.12, z],
        [0.068, 2.625, span - 0.05],
      )
      p.box(c.armor, [s * 2.644, -0.09, z - span * 0.5], [0.138, 2.965, 0.126])
      p.box(
        c.armor,
        [s * 2.384, 1.56, z - span * 0.5],
        [0.179, 1.069, 0.126],
        [0, 0, s * 0.798],
      )
      p.box(
        c.graphite,
        [s * 1.525, 1.788, z - span * 0.5],
        [1.387, 0.284, 0.142],
      )
      p.box(c.armor, [s * 1.86, 1.723, z], [0.216, 0.19, span - 0.092])
      p.box(
        i % 3 === 1 ? c.warm : c.white,
        [s * 1.862, 1.621, z],
        [0.124, 0.023, 1.544],
      )
      p.box(c.tile, [s * half, 0.496, z], [0.074, 0.395, span - 0.47])
      p.box(c.copper, [s * 2.647, 0.48, z], [0.047, 0.044, span - 0.51])
      p.box(c.armor, [s * 2.675, -1.2, z], [0.061, 0.61, span - 0.094])
      for (let k = 0; k < 3; k++) {
        const v = z + ((k - 1) * span) / 3
        p.box(
          c.armor,
          [s * 1.697, floor - 0.029, v],
          [2.0, 0.051, span / 3 - 0.014],
        )
        p.box(c.tile, [s * 1.02, floor - 0.001, v], [0.147, 0.014, 0.216])
        p.box(c.steel, [s * 1.02, floor + 0.005, v], [0.099, 0.005, 0.046])
      }
      for (let k = 0; k < 12; k++) {
        const v = z + ((k - 5.5) * span) / 12
        p.strut(
          c.titanium,
          [s * 0.51, floor - 0.044, v],
          [s * 0.676, floor - 0.044, v],
          0.047,
          8,
        )
      }
      p.box(c.phosphor, [s * 0.785, floor + 0.001, z], [0.027, 0.004, 0.318])
    }
  }
  for (let i = 0; i < 8; i++) {
    const z = start + span * (i + 0.5)
    p.box(c.tile, [0, 1.833, z], [1.88, 0.177, span - 0.071])
    p.box(c.armor, [0, 1.735, z], [1.645, 0.026, span - 0.206])
    p.box(c.graphite, [0, 1.705, z - span * 0.5], [4.231, 0.118, 0.076])
    for (const j of [-1, 1])
      p.box(c.cream, [j * 0.643, 1.702, z], [0.149, 0.04, span - 0.428])
    for (let j = 0; j < 4; j++) {
      const v = z + (j - 1.5) * span * 0.25
      p.box(c.armor, [0, floor - 0.022, v], [0.937, 0.044, span / 4 - 0.012])
      for (const s of [-1, 1])
        p.box(c.tile, [s * 0.389, floor + 0.001, v], [0.043, 0.002, 0.171])
    }
  }
  for (const pack of cargo) if (pack.kind !== 'case') load(p, pack)
  for (const s of [-1, 1]) {
    p.box(
      c.armor,
      [(s * (half + deck.portal)) / 2, 0.121, start],
      [half - deck.portal, 3.491, 0.233],
    )
    p.box(c.gold, [s * 1.157, -0.43, start + 0.119], [0.064, 1.941, 0.039])
    p.box(c.tile, [s * 1.36, 0.07, deck.aft + 0.113], [2.72, 3.5, 0.221])
    p.box(
      c.cream,
      [s * 1.025, -0.155, deck.aft - 0.036],
      [2.012, 2.86, 0.146],
      flat,
      0.055,
    )
    p.box(c.armor, [s * 1.037, -0.212, deck.aft - 0.126], [1.823, 2.547, 0.059])
    p.box(
      c.graphite,
      [s * 1.035, -0.222, deck.aft - 0.166],
      [1.63, 2.309, 0.029],
    )
    p.box(c.red, [s * 1.035, -0.87, deck.aft - 0.191], [1.592, 0.254, 0.026])
    p.box(c.warm, [s * 2.167, 0.016, deck.aft - 0.07], [0.058, 2.302, 0.05])
    for (let j = 0; j < 4; j++)
      p.box(
        c.steel,
        [s * 2.16, -1.386 + j * 0.818, deck.aft - 0.106],
        [0.205, 0.222, 0.196],
      )
  }
  p.box(c.white, [0, 1.354, deck.aft - 0.027], [2.8, 0.038, 0.043])
  const cases = makeCases()
  // The tubs never move. Bake them with the rest of the hold by material,
  // keeping the articulated parts and the case IDs independently accessible.
  for (const { root, body } of cases) {
    for (const mesh of body.children) {
      if (mesh instanceof Mesh)
        p.add(
          mesh.geometry,
          mesh.material,
          root.position.toArray(),
          root.quaternion,
        )
    }
    body.removeFromParent()
    body.clear()
  }
  const group = Object.assign(p.build('GM-407 cargo hold'), { cases })
  for (const shipper of group.cases) group.add(shipper.root)
  for (const { id, x, z, w, h } of cargo) {
    const s = Math.sign(x)
    sign(
      group,
      '407  /  ' + id,
      0.565,
      0.169,
      [x - s * (w / 2 - 0.009), floor + h / 2 + 0.173, z],
      [0, (-s * Math.PI) / 2, 0],
    )
  }
  const back: V = [0, Math.PI, 0]
  sign(
    group,
    '货物运输舱    /    CARGO',
    2.894,
    0.32,
    [0, 0.589, deck.aft - 0.195],
    back,
  )
  sign(
    group,
    '07',
    1.06,
    0.41,
    [1.028, -0.19, deck.aft - 0.195],
    back,
    '#d9dedb',
  )
  sign(
    group,
    'LOCKED',
    1.057,
    0.254,
    [-1.034, -0.212, deck.aft - 0.195],
    back,
    '#ffb556',
  )
  return group
}

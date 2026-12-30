import * as T from 'three'
import { Batch, group } from '../kit'
import {
  label,
  type,
  emblem,
  stripe,
  loft,
  parts,
  paint,
  type Palette,
  ivory,
  pearl,
  steel,
  graphite,
  ink,
  teal,
  gold,
  amber,
  white,
  charcoal,
  black,
} from './palette'
import { centers, doorSpacing, pitch, wall, portals, opening } from './service'
import { digits, type Leg, directionOf } from './network'

const both = [-1, 1]
const cabSpan = pitch * 2
const sideGlass = 0xedfcff

export function rollingStock(root: T.Group, m: Palette) {
  const car = group(root)
  car.name = 'Rama • observation train'
  const b = parts(m),
    { shell, dark, round, metal, glass, lit } = b
  const inside = group(car),
    cabin = parts(m)
  const chairs = new Batch(m.corner, paint(0.63, 0.11))
  const loops = new Batch(new T.TorusGeometry(0.095, 0.013, 6, 19), m.rubber)
  const signal = new T.MeshBasicMaterial({ color: 0x74ebbf })
  const lamps = [new T.MeshBasicMaterial(), new T.MeshBasicMaterial()]
  const roundLens = new T.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI * 0.5)
  const bezels = new Batch(roundLens, m.metal)
  const status = new Batch(m.bar, signal)
  const boarding = group(car),
    closing = group(car)
  const badge = label(384, 384, (c) => {
    emblem(c, 192, 140, 248, '#123e47')
    type(c, 'R A M A', 192, 315, 48, 750, '#0b3340', 'center')
  })
  const word = label(512, 102, (c) => {
    stripe(c, 0, 0, 512, 102, '#0c1a23')
    type(c, 'R A M A', 256, 54, 80, 700, '#fff9e4', 'center')
  })
  const destination = label(1024, 160, () => {}, 1.45)
  const inCar = label(1280, 192, () => {}, 1.35)
  const cabId = label(512, 130, () => {}, 1.35)
  const warning = label(512, 64, (c) => {
    stripe(c, 0, 0, 512, 64, '#1e3039')
    type(c, '请勿倚靠车门   DO NOT LEAN', 256, 33, 26, 600, '#eceedd', 'center')
  })
  const sign = centers.map((_, i) =>
    label(192, 160, (c) => {
      type(c, digits(i + 1), 96, 65, 105, 600, '#162f39', 'center')
      type(c, 'C A R', 96, 134, 22, 600, '#122834', 'center')
    }),
  )

  // Independent sliding leaves have no full-width glass wall behind them.
  for (const direction of both) {
    const half = direction < 0 ? boarding : closing,
      panel = parts(m)
    for (const x of portals) {
      const mid = x + direction * opening * 0.5
      panel.shell.add(mid, 0.312, wall + 0.03, opening - 0.012, 0.622, 0.073, ivory)
      panel.shell.add(mid, 2.142, wall + 0.03, opening - 0.012, 0.218, 0.073, pearl)
      panel.shell.add(mid, 0.156, wall + 0.074, opening - 0.012, 0.186, 0.022, teal)
      panel.glass.add(mid, 1.323, wall + 0.029, opening - 0.032, 1.494, 1, sideGlass)
      panel.dark.add(mid, 1.324, wall + 0.062, 0.86, 0.042, 0.021, charcoal)
      panel.metal.add(mid, 1.303, wall + 0.076, 0.9, 0.016, 0.021, amber)
      for (const s of both) {
        panel.dark.add(mid + s * (opening * 0.5 - 0.026), 1.114, wall + 0.034, 0.05, 2.223, 0.078, ink)
        panel.dark.add(mid, 1.33 + s * 0.71, wall + 0.04, opening - 0.058, 0.052, 0.079, ink)
      }
      panel.shell.add(mid + direction * 0.409, 1.33, wall + 0.03, 0.069, 1.46, 0.082, ivory)
      panel.metal.add(mid - direction * 0.405, 1.11, wall + 0.08, 0.019, 2.199, 0.012, gold)
      panel.lit.add(mid - direction * 0.314, 1.588, wall + 0.085, 0.06, 0.06, 0.006, 0xe8e3b7)
    }
    panel.build(half, false)
  }
  for (const [index, x] of centers.entries()) {
    const half = pitch * 0.5 - 0.18
    shell.add(x, -0.11, 0, 2 * half, 0.22, 3.26, 0x5b6a6f)
    dark.add(x, -0.423, 0, 2 * half - 0.18, 0.581, 2.94, graphite)
    dark.add(x, -0.696, 0, 2 * half - 0.33, 0.126, 2.34, ink)
    const roofMat = paint(0.31, 0.26)
    loft(car, roofMat, pearl, 20, 1, (u, v) => {
      const theta = (v - 0.5) * Math.PI
      return [x + (u - 0.5) * (pitch - 0.33), 2.57 + 0.423 * Math.cos(theta), 1.644 * Math.sin(theta)]
    })
    for (const s of both) {
      const side = s * wall
      shell.add(x, 2.402, side * 0.96, half * 2, 0.346, 0.144, pearl)
      dark.add(x, 2.38, side + s * 0.014, half * 2, 0.055, 0.023, graphite)
      metal.add(x, 2.616, side - s * 0.006, half * 2, 0.04, 0.04, gold)
      dark.add(x, -0.289, side - s * 0.072, 2 * half, 0.25, 0.138, steel)
      shell.add(x, -0.088, side - s * 0.013, 2 * half, 0.145, 0.076, ivory)
      metal.add(x, -0.188, side, 2 * half, 0.038, 0.042, gold)
      for (const j of [-1, 0, 1]) {
        let l = j === 0 ? -doorSpacing + opening : j === -1 ? -half : doorSpacing + opening
        let r = j === 0 ? doorSpacing - opening : j === -1 ? -doorSpacing - opening : half
        if (j === -1 && index === 0) l += 0.85
        if (j === 1 && index === 3) r -= 0.85
        const w = r - l,
          mid = x + (l + r) * 0.5
        shell.add(mid, 0.294, side - s * 0.059, w, 0.612, 0.14, ivory)
        shell.add(mid, 0.177, side + s * 0.016, w, 0.224, 0.022, teal)
        metal.add(mid, 0.317, side + s * 0.028, w, 0.019, 0.017, gold)
        dark.add(mid, 2.166, side - s * 0.033, w, 0.191, 0.116, ink)
        dark.add(mid, 0.653, side - s * 0.034, w, 0.124, 0.106, ink)
        glass.add(mid, 1.402, side - s * 0.016, w - 0.12, 1.48, 1, sideGlass)
        metal.add(mid, 0.59, side + s * 0.021, w - 0.026, 0.025, 0.014, steel)
        for (const sideX of both) {
          const end = mid + sideX * (w / 2 - 0.084)
          dark.add(end, 1.404, side - s * 0.064, 0.17, 1.616, 0.152, graphite)
          shell.add(end, 1.34, side + s * 0.013, 0.105, 1.767, 0.037, ivory)
        }
        if (!j)
          for (const n of [-1, 0, 1]) {
            dark.add(mid + n * 1.748, 1.37, side - s * 0.068, 0.058, 1.421, 0.141, ink)
            metal.add(mid + n * 1.748, 1.37, side + s * 0.009, 0.027, 1.421, 0.023, steel)
          }
        for (let j = 0; j < Math.ceil(w / 0.104) - 1; j++)
          if (j < 10 || j > Math.ceil(w / 0.104) - 13)
            dark.add(mid - w / 2 + 0.104 * j + 0.079, 0.426, side + s * 0.02, 0.043, 0.057, 0.016, steel)
      }
      // On the far side there is another closed set of doors.
      for (const k of both) {
        const center = x + k * doorSpacing
        dark.add(center, 2.267, side, 0.212 + opening * 2, 0.074, 0.06, charcoal)
        status.add(center, 2.337, side + s * 0.038, 1.26, 0.042, 0.015, 0xffffff)
        if (s < 0) {
          shell.add(center, 0.319, side + 0.03, opening * 2, 0.623, 0.092, ivory)
          shell.add(center, 0.156, side - 0.027, opening * 2, 0.186, 0.032, teal)
          glass.add(center, 1.411, side, opening * 2, 1.5, 1, 0xeefbff)
          for (const j of [-1, 0, 1]) dark.add(center + j * opening, 1.12, side, 0.044, 2.24, 0.067, ink)
          dark.add(center, 2.133, side, 1.91, 0.209, 0.084, ink)
        }
        cabin.dark.add(center, 0.006, side * 0.843, 1.89, 0.012, 0.421, 0x3b484b)
        cabin.shell.add(center, 0.012, side * 0.938, 1.89, 0.014, 0.055, amber)
        for (const dx of both) {
          cabin.rods.add(center + dx * 1.173, 1.224, s * 1.125, 0.023, 2.409, 0.023, 0xcba35c)
          cabin.round.add(center + dx * 1.173, 0.869, s * 1.29, 0.097, 1.21, 0.53, 0x78959a)
          cabin.metal.add(center + dx * 1.173, 1.459, s * 1.297, 0.065, 0.043, 0.52, gold)
        }
        cabin.dark.add(center, 2.344, s * 1.29, 2.41, 0.342, 0.135, graphite)
        inCar.install(inside, center, 2.346, s * 1.215, 2.34, 0.304, s > 0 ? Math.PI : 0)
        metal.add(center, 0.027, side + s * 0.018, 1.94, 0.041, 0.065, 0xb6b7b1)
        for (let j = -1; j <= 1; j++)
          round.add(center + j * 0.662, -0.303, s * 1.529, 0.55, 0.097, 0.065, charcoal)
      }
      const flip = s > 0 ? 0 : Math.PI
      for (const dx of both) {
        shell.add(x + dx * 6.52, 1.329, side + s * 0.024, 0.505, 1.823, 0.048, ivory)
        if (dx < 0) badge.install(car, x + dx * 6.52, 1.342, side + s * 0.056, 0.436, 0.436, flip)
        else sign[index].install(car, x + dx * 6.52, 1.312, side + s * 0.056, 0.372, 0.31, flip)
      }
      destination.install(car, x, 2.337, side + s * 0.037, 2.21, 0.313, flip)
      warning.install(car, x, 0.17, side + s * 0.033, 1.01, 0.14, flip)
      dark.add(x, 2.348, side, 0.85 * 2.7, 0.334, 0.041, ink)
      // Suspended longitudinal benches and recessed cove lighting.
      for (let n = -13; n <= 13; n++) {
        const offset = n * 0.526
        if (Math.abs(Math.abs(offset) - doorSpacing) < 1.54) continue
        const shade = n % 6 === 2 ? 0x199ead : n % 5 === 1 ? 0x157786 : 0x167780
        chairs.add(x + offset, 0.473, s * 1.19, 0.511, 0.163, 0.586, shade)
        chairs.add(x + offset, 0.753, s * 1.453, 0.51, 0.627, 0.171, shade, 0, 0, s * 0.116)
        chairs.add(x + offset, 1.056, s * 1.481, 0.514, 0.176, 0.153, 0x54b8ae, 0, 0, s * 0.116)
        cabin.metal.add(x + offset, 0.378, s * 1.217, 0.52, 0.074, 0.58, steel)
        cabin.dark.add(x + offset, 0.204, s * 1.346, 0.493, 0.368, 0.32, charcoal)
      }
      // Keep the suspended handrail over the seats, clear of the two
      // overhead destination displays and of the standing door pockets.
      for (const j of [-1, 0, 1]) {
        const end = j !== 0
        const width = end ? half - doorSpacing - 1.42 : 2 * doorSpacing - 2.44
        const mid = end ? j * (half - 0.225 - width / 2) : 0
        cabin.rods.add(x + mid, 2.166, s * 0.777, 0.026, width, 0.026, 0xc09858, 0, Math.PI / 2)
        for (const side of both)
          cabin.rods.add(x + mid + side * (width / 2 - 0.08), 2.353, s * 0.777, 0.018, 0.39, 0.018, steel)
      }
      cabin.lit.add(x, 2.511, s * 0.522, half * 2 - 0.46, 0.041, 0.115, 0xffeacf)
      cabin.metal.add(x, 2.463, s * 0.92, half * 2 - 0.14, 0.07, 0.052, steel)
      cabin.soft.add(x, 0.014, s * 0.768, half * 2 - 0.07, 0.009, 0.033, 0xffd788)
      for (let i = -10; i <= 10; i++) {
        const px = x + i * 0.745
        if (Math.abs(Math.abs(px - x) - doorSpacing) < 1.22) continue
        if (i % 3 === 0) {
          cabin.rods.add(px, 2.353, s * 0.777, 0.018, 0.39, 0.018, steel)
        } else {
          cabin.dark.add(px, 2.052, s * 0.777, 0.037, 0.224, 0.034, 0x96572d)
          loops.add(px, 1.86, s * 0.777, 0.83, 1, 0.95, 0xf7a735, s * 0.46)
        }
      }
      for (const bogie of both) {
        const bx = x + bogie * 5.72
        dark.add(bx, -0.76, s * 1.16, 2.69, 0.379, 0.41, ink)
        round.add(bx, -0.57, s * 1.426, 2.21, 0.233, 0.174, 0x50646e)
        for (const j of both) metal.add(bx + j * 0.864, -0.829, s * 1.321, 0.39, 0.226, 0.166, steel)
      }
    }
    cabin.shell.add(x, 2.624, 0, half * 2, 0.17, 2.96, ivory)
    for (let j = -9; j <= 9; j++) cabin.dark.add(x + j * 0.838, 2.533, 0, 0.01, 0.009, 2.36, steel)
    dark.add(x, 2.977, 0, half * 1.56, 0.067, 1.14, steel)
    round.add(x, 3.073, 0, 6.62, 0.193, 1.3, 0xbfc8c4)
    for (let j = -9; j <= 9; j++) metal.add(x + j * 0.299, 3.173, 0, 0.059, 0.026, 1.03, charcoal)
    if (index < 3) {
      const joint = x + pitch / 2
      for (const dir of both) {
        dark.add(joint, 1.263, dir * 1.378, 0.368, 2.698, 0.398, ink)
        for (let j = -2; j <= 2; j++)
          metal.add(joint + j * 0.069, 1.28, dir * 1.566, 0.036, 2.537, 0.087, steel)
        cabin.shell.add(joint, 1.226, dir * 1.136, 0.281, 2.5, 0.231, ivory)
      }
      dark.add(joint, -0.096, 0, 0.446, 0.213, 2.499, black)
      dark.add(joint, 2.671, 0, 0.442, 0.44, 3.18, black)
    }
  }

  // The raked wraparound windscreens share a perimeter with the body,
  // including the corner returns. Drivers are not needed on this line.
  for (const signX of both) {
    const lights = new Batch(roundLens, lamps[signX > 0 ? 1 : 0])
    const nose = (v: number, y: number, extra = 0): [number, number, number] => {
      const phi = (v - 0.5) * Math.PI
      const slope = 1.98 - 0.944 * Math.pow(Math.max(0, (y - 0.58) / 2.26), 1.21)
      return [
        signX * (cabSpan - 1.03 + (slope + extra) * Math.cos(phi)),
        y,
        (1.632 + extra) * Math.sin(phi),
      ]
    }
    const strip = (low: number, high: number, mat: T.Material, color: number, pad = 0, segments = 1) =>
      loft(car, mat, color, segments, 44, (u, v) => nose(u, low + v * (high - low), pad))
    const shade = m.glass.clone()
    shade.opacity = 0.47
    shade.envMapIntensity = 1.62
    strip(-0.48, -0.37, m.rubber, ink, -0.15)
    strip(-0.37, -0.22, m.dark, graphite, -0.06)
    strip(-0.22, 0.464, m.paint, pearl)
    strip(0.464, 0.51, m.metal, gold, 0.008)
    strip(0.51, 0.688, m.dark, ink, 0.004)
    strip(0.688, 2.528, shade, 0x23576b, 0, 13)
    strip(2.528, 2.611, m.dark, graphite, 0)
    strip(2.611, 2.788, m.paint, pearl, -0.01)
    loft(car, m.paint, pearl, 9, 44, (u, v) => {
      const [x, , z] = nose(u, 2.788, -0.01)
      return [x * (1 - 0.041 * v), 2.788 + Math.sin(v * Math.PI * 0.5) * 0.195, z * (1 - 0.12 * v)]
    })
    const visor = paint(0.25, 0.45)
    for (const d of [-0.85, -0.63, 0.63, 0.85]) {
      loft(car, visor, ink, 8, 2, (u, v) =>
        nose(0.5 + d * 0.5 + (u - 0.5) * 0.021, 0.687 + v * 1.899, 0.011),
      )
    }
    const a = (signX * Math.PI) / 2
    dark.add(signX * 33.56, 0.642, 0, 1.35, 0.122, 2.37, graphite)
    cabin.round.add(signX * 32.69, 0.579, 0, 0.51, 0.219, 2.31, 0x1a6667)
    cabin.metal.add(signX * 32.78, 0.88, 0, 0.045, 0.048, 2.92, steel)
    dark.add(signX * 33.331, 2.371, 0, 0.33, 0.358, 1.946, ink)
    cabId.install(car, signX * 33.521, 2.355, 0, 1.806, 0.317, a)
    word.install(car, signX * 34.568, 0.17, 0, 0.874, 0.171, a)
    dark.add(signX * 34.495, 0.18, 0, 0.116, 0.292, 1.0, ink)
    round.add(signX * 34.315, -0.359, 0, 0.22, 0.234, 1.98, 0x364654)
    round.add(signX * 34.372, -0.436, 0, 0.36, 0.198, 0.47, 0x48565b)
    for (const side of both) {
      loft(car, m.dark, ink, 6, 16, (u, v) => {
        const corner = Math.max(0, Math.abs(u - 0.5) - 0.376) / 0.124
        const h = 0.323 * (0.42 + 0.58 * Math.sqrt(1 - corner * corner))
        return nose(0.5 + side * (0.092 + 0.158 * u), 0.133 + (v - 0.5) * h, 0.041)
      })
      for (const j of [-1, 0, 1]) {
        const t = 0.5 + side * (0.17 + j * 0.047)
        const phi = (t - 0.5) * Math.PI
        const yaw = -signX * Math.atan2(1.98 * Math.sin(phi), 1.63 * Math.cos(phi))
        bezels.add(...nose(t, 0.128, 0.069), 0.056, 0.094, 0.094, 0x8f9c9e, yaw)
        lights.add(...nose(t, 0.128, 0.099), 0.022, 0.071, 0.071, 0xffffff, yaw)
      }
      const s = side * 1.646
      dark.add(signX * 31.569, 0.424, s, 0.784, 0.14, 0.052, charcoal)
      lit.add(signX * 31.569, 0.424, s + side * 0.034, 0.694, 0.062, 0.018, white)
      metal.add(signX * 32.736, 2.235, side * 1.63, 0.17, 0.8, 0.075, steel)
    }
    lights.build(car)
  }
  bezels.build(car)
  b.build(car)
  status.build(car)
  cabin.build(inside, false)
  chairs.build(inside)
  loops.build(inside)
  let prior = ''
  return {
    car,
    inside,
    update(leg: Leg, x: number, door: number, warningSoon: boolean, direction = 1) {
      lamps[direction > 0 ? 0 : 1].color.setRGB(3.2, 4.1, 4.28)
      lamps[direction > 0 ? 1 : 0].color.setRGB(2.68, 0.034, 0.008)
      car.position.x = x
      closing.position.x = door * (opening + 0.04)
      boarding.position.x = -closing.position.x
      inside.visible = Math.abs(x) < 108
      signal.color.setHex(door > 0.97 && !warningSoon ? 0x66ffaf : warningSoon ? 0xff521b : 0xf9ba48)
      const id = leg.line.id + leg.end.id + directionOf(leg)
      if (prior === id) return
      prior = id
      const draw = (c: CanvasRenderingContext2D, w: number, h: number) => {
        stripe(c, 0, 0, w, h, '#061a23')
        type(c, leg.line.id, 38, h * 0.51, h * 0.56, 700, leg.line.tint)
        type(c, leg.end.name, w * 0.57, h * 0.5, h * 0.532, 650, '#eafffa', 'center', w * 0.524)
        type(c, directionOf(leg), w - 28, h * 0.54, h * 0.28, 550, leg.line.tint, 'right')
      }
      destination.refresh((c) => draw(c, 1024, 160))
      inCar.refresh((c) => draw(c, 1280, 192))
      cabId.refresh((c) => {
        stripe(c, 0, 0, 512, 130, '#041521')
        type(c, leg.line.id, 16, 67, 68, 750, leg.line.tint)
        type(c, leg.end.name, 328, 65, 55, 600, '#e4ffff', 'center', 304)
      })
    },
  }
}

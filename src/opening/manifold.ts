import * as T from 'three'
import { Kit, mat as m } from './fabric'
import { random } from '../models/structure'
import { sign } from '../models/sign'

// A 57 m wide riser on the centre shaft. Fastener spacing is in metres.
// Each six-metre service bay has a ceramic cover, recessed cooling stack
// and two expansion joints. The pressure vessel continues past the set.
export function heatExchange() {
  const k = new Kit(),
    duct = new Kit(),
    rand = random(49107)
  const banks = new T.Group()
  const length = 156
  k.box(m.deep, [0, 0, -7.43], [56.92, length, 3.6])
  for (const s of [-1, 1]) {
    k.box(m.steel, [s * 2.85, 0, -3.16], [1.84, length, 3.59])
    for (const [x, w, z, d] of [
      [0.62, 1, -2.07, 3],
      [1.47, 0.58, -1.78, 3.25],
      [2, 0.65, -1.88, 2.16],
      [3.8, 0.88, -3.95, 4],
      [9.25, 2.4, -3.72, 4],
      [16.5, 5.35, -5.78, 3],
      [24.8, 7.32, -5.311, 3.95],
    ]) {
      k.box(m.deep, [s * x, 0, z], [w, length, d])
    }
    // Recessed return path behind the row of fins.
    for (let j = 0; j < 6; j++) {
      const x = s * (4.48 + j * 0.55)
      k.strut(j === 2 || j === 4 ? m.bronze : m.metallic, [x, -78, -1.856], [x, 78, -1.856], 0.189, 12)
      k.strut(m.black, [x + 0.205 * s, -78, -1.806], [x + 0.205 * s, 78, -1.806], 0.027, 8)
    }
    for (const x of [3.65, 7.46]) {
      k.box(m.charcoal, [s * x, 0, -1.609], [0.257, length, 1.33])
      k.box(m.metallic, [s * x, 0, -0.937], [0.089, length, 0.053])
    }
    // Upper plates repeat less often than the coolant hardware.
    for (let i = -11; i <= 11; i++) {
      const y = i * 6.62
      for (const [j, x] of [8.42, 10.23, 12.11, 15.26, 20.59, 25.81].entries()) {
        const z = [-1.52, -1.56, -2.21, -3.78, -4.04, -3.05][j]
        const width = [1.58, 1.931, 1.752, 4.42, 6.14, 4.21][j]
        const yy = y + (j % 2 ? 1.011 : 0)
        const trim = j === 3 || j === 5
        k.box(trim ? m.steel : m.ivory, [x * s, yy, z - 0.414], [width, 6.59, 0.826])
        for (const dir of [-1, 1]) {
          k.box(m.metallic, [x * s + dir * width * 0.467, yy, z], [0.04, 6.47, 0.041])
          if (j < 3) k.box(m.charcoal, [x * s + dir * width * 0.44, yy + 1.22, z], [0.097, 0.18, 0.04])
        }
        const band = yy + 1.51
        k.box(m.deep, [s * x, band, z - 0.117], [width * 0.85, 0.417, 0.272])
        const color = rand() > 0.78 ? m.heat : m.metallic
        for (let n = 0; n < 4; n++) {
          k.box(
            n === 2 ? color : m.metallic,
            [s * x, band + (n - 1.5) * 0.092, z + 0.037],
            [width * 0.73, 0.037, 0.046],
          )
        }
        if ((i + 2) % 4 === 0 && !trim)
          k.box(m.maroon, [s * x, yy - 0.6, z + 0.002], [width - 0.014, 0.319, 0.027])
      }
      for (let j = 0; j < 3; j++) {
        const x = s * (1.001 + j * 0.378)
        if (y < -15 || y > 15) k.box(m.ivory, [x, y, -0.287], [0.36, 6.6, 0.404])
      }
      if ((i + 3) % 4 === 0) {
        k.box(m.deep, [s * 4.61, y, -1.64], [1.35, 2.088, 1.25])
        for (let p = 0; p < 12; p++)
          k.box(
            p === 2 ? m.cyan : m.metallic,
            [s * 4.61, y + (p - 5.5) * 0.134, -0.991],
            [1.088, 0.052, 0.089],
          )
      }
    }
  }
  for (let j = 0; j < 6; j++) {
    const x = 4.48 + j * 0.55
    duct.strut(m.steel, [x, -2.32, -1.856], [x, -1.92, -1.856], 0.236, 12)
    for (const y of [-2.36, -1.951])
      duct.strut(m.metallic, [x, y, -1.856], [x, y + 0.067, -1.856], 0.247, 16)
  }
  for (const dir of [-1, 1]) {
    const x = 5.55 + dir * 1.855
    duct.box(m.deep, [x, -2.861, -1.14], [0.386, 0.606, 0.935])
    duct.box(m.steel, [x, -2.851, -0.685], [0.342, 0.504, 0.054])
    duct.bolt([x, -2.845, -0.646], 0.089, 0.056, m.metallic)
  }
  duct.box(m.metallic, [5.531, -2.81, -0.973], [3.938, 0.21, 0.217])
  duct.box(m.deep, [5.531, -2.74, -0.86], [3.8, 0.03, 0.066])
  duct.strut(m.steel, [3.81, -2.641, -1.13], [7.301, 2.161, -1.131], 0.092, 8)
  duct.strut(m.steel, [3.81, 2.1, -1.16], [7.301, -2.641, -1.16], 0.092, 8)
  for (let j = 0; j < 9; j++) duct.box(m.steel, [5.57, 2.385 + j * 0.072, -1.021], [3.47, 0.035, 0.39])
  for (let j = 0; j < 14; j++)
    duct.box(j % 5 ? m.metallic : m.worn, [3.93 + 0.241 * j, -2.649, -0.931], [0.037, 0.146, 0.225])
  const unit = duct.build('heat exchanger bay')
  const placement = new T.Matrix4()
  for (const mesh of unit.children as T.Mesh[]) {
    const repeat = new T.InstancedMesh(mesh.geometry, mesh.material, 46)
    let i = 0
    repeat.userData.rowPitch = 6.62
    for (let j = 0; j <= 11; j++)
      for (const sign of j ? [1, -1] : [1])
        for (const x of [-11.1, 0])
          repeat.setMatrixAt(i++, placement.makeTranslation(x, sign * j * 6.62, 0))
    banks.add(repeat)
  }
  for (const s of [-1, 1]) {
    sign(banks, s === 1 ? '03' : '02', 1.038, 1.438, [s * 8.429, 0.675, -1.503], undefined, '#1b2526')
    sign(banks, 'THERMAL', 1.05, 0.163, [s * 8.429, -0.341, -1.502], undefined, '#18201c')
  }
  const shell = k.build('wing-root heat exchange')
  for (const mesh of shell.children) mesh.castShadow = mesh.receiveShadow = false
  banks.name = 'industrial I / coolant manifold'
  banks.add(shell)
  return banks
}

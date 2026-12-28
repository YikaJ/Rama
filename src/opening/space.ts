import * as T from 'three'
import { instance, defaults, terminalCount } from '../models'
import { shutdownPlume, cladding } from './shaft'
import { driveHabitat } from '../models/habitat'
import { stationDetail } from '../scene/stationDetail'
import { Kit, mat, up } from './fabric'
import { ease } from './sequence'

export const workAngle = (Math.PI * 5) / 11
export const localRadius = 517.32
export const workHeight = -2265

// Rebase around a real white rib above the solar root. World Y still
// follows the shaft. The inside of the bell is a kilometre across.
export function industrialOne() {
  const city = instance('station', defaults)
  const frame = new T.Group()
  frame.position.set(0, -workHeight, -localRadius)
  frame.rotation.y = -workAngle
  const fx = shutdownPlume()
  frame.add(city, fx.group)
  const wheel = driveHabitat(city)
  const shaft = city.getObjectByName('hub')!
  const metals = new Map<T.Mesh, T.Material>()
  shaft.traverse((o) => {
    if (o instanceof T.Mesh && o.material.isMeshStandardMaterial) metals.set(o, o.material)
  })
  const detail = stationDetail(city, terminalCount, 1)
  for (const [part, original] of metals) part.material = original
  for (const bank of shaft.children) {
    if (bank instanceof T.InstancedMesh && bank.material.isMeshBasicMaterial && bank.count === 22) {
      bank.material = bank.material.clone()
      bank.material.color.multiplyScalar(0.265)
    }
  }
  const shell = cladding(shaft, workAngle)
  shaft.add(shell)
  const macro = new T.PerspectiveCamera()
  const inverse = new T.Quaternion().setFromAxisAngle(up, workAngle)
  const drive = city.getObjectByName('axial drive')!
  const electrodes: { m: T.MeshBasicMaterial; color: T.Color }[] = []
  drive.traverse((o) => {
    if (o instanceof T.Mesh && o.material.isMeshBasicMaterial && o.material.color.b > 1.7) {
      o.material = o.material.clone()
      electrodes.push({ m: o.material, color: o.material.color.clone() })
    }
  })
  const sun = new T.DirectionalLight(0xffe6c4, 3.84)
  sun.position.set(-4, 6, 3.6)
  const fill = new T.DirectionalLight(0x7fb7ff, 0.88)
  fill.position.set(4, 2, 1.4)
  const kicker = new T.DirectionalLight(0xbcd9ff, 3.92)
  kicker.position.set(4.6, 1.3, -3.45)
  const ambient = new T.HemisphereLight(0x95b5d1, 0x665e57, 0.16)
  const lights = [sun, sun.target, fill, kicker, ambient]
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -2.86,
    right: 2.86,
    top: 2.86,
    bottom: -2.86,
    near: 0.35,
    far: 18,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00012
  sun.shadow.normalBias = 0.00315
  sun.shadow.radius = 2
  // Restrict the story shadow pass to the nearby, moving service site.
  city.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = false
  })
  const head = new T.PointLight(0x8cdcff, 0, 2500, 2)
  head.position.set(0, -4240, 0)
  frame.add(head)

  function update(c: T.PerspectiveCamera, t: number, real: number, height: number, shadowY: number) {
    frame.visible = t < 7 || (t >= 10 && t < 11.17) || (t >= 22 && t < 24)
    const ignition = 1 - ease(t, 1.63, 3.65)
    fx.update(real, ignition)
    shell.visible = t >= 4 && t < 7
    for (const { m, color } of electrodes) m.color.copy(color).multiplyScalar(ignition)
    head.intensity = 7.68e5 * ignition
    // Stop at the station frame after the short time ellipsis. No relative
    // angular movement between an anchored worker and their attachment bolt.
    const dt = real + (t >= 4 ? 75 : 0)
    if (frame.visible) {
      wheel.set(dt)
      macro.position.copy(c.position).sub(frame.position).applyQuaternion(inverse)
      macro.quaternion.copy(inverse).multiply(c.quaternion)
      macro.fov = c.fov
      macro.near = 26
      macro.far = 22000
      macro.aspect = c.aspect
      macro.updateProjectionMatrix()
      detail.update(macro, height, dt)
      shaft.visible = t < 7
    }
    const macroOnly = t < 7
    const target = macroOnly ? 0 : shadowY
    sun.target.position.set(0, target, 0.4)
    sun.position.set(-6.25, 4.5 + target, 2.67)
    const reverse = t >= 29 && t < 33
    const last = t >= 49
    if (reverse) sun.position.set(-4.7, 2.74, 4.8)
    if (last) sun.position.set(4.1, 5.71, 3.75)
    if (macroOnly) sun.position.set(-6.72, 4.42, 2.913)
    sun.intensity = macroOnly ? 4.32 : reverse ? 6.39 : last ? 5.6 : 3.71
    kicker.intensity = macroOnly ? 2.72 : reverse ? 0.498 : last ? 5.63 : 2.94
    fill.intensity = macroOnly ? 0.31 : reverse ? 1.36 : 0.61
    sun.shadow.needsUpdate = !macroOnly
    return ignition
  }
  return { frame, lights, sun, update }
}

// Secondary cooling pipes, safety cages and the wing-root radiator feet.
// These features only exist within the authored action radius.
export function interlock() {
  const k = new Kit()
  for (const s of [-1, 1]) {
    const x = s * 3
    k.box(mat.deep, [x, 0, -2.1], [1.18, 23, 2.37])
    k.box(mat.steel, [x, 0, -1.13], [0.84, 23, 0.85])
    k.strut(mat.metallic, [x, -11, -0.71], [x, 11, -0.71], 0.17, 24)
    k.strut(mat.copper, [x + s * 0.29, -11, -0.71], [x + s * 0.29, 11, -0.71], 0.083, 16)
    for (let i = -10; i <= 10; i++) {
      const y = i * 1.02
      k.box(mat.charcoal, [x, y, -0.68], [1.04, 0.091, 0.64])
      k.bolt([x - 0.302, y, -0.366], 0.043, 0.084)
      k.bolt([x + 0.302, y, -0.366], 0.043, 0.084)
      k.box(mat.deep, [s * 2.017, y, -0.283], [0.23, 0.61, 0.33])
      for (let j = 0; j < 5; j++) {
        k.box(mat.bronze, [s * 2.017, y + 0.111 * (j - 2), -0.132], [0.16, 0.094, 0.031])
        k.box(mat.heat, [s * 2.017, y + 0.111 * (j - 2), -0.107], [0.073, 0.063, 0.019])
      }
    }
  }
  const base = -5.25
  k.pill(mat.steel, [1.72, base - 0.25, 1.65], [6.22, 0.5, 3.5], 0.063)
  for (let j = 0; j < 6; j++) {
    k.box(mat.deep, [j - 0.78, base - 0.19, 3.41], [0.978, 0.318, 0.034])
    k.box(mat.metallic, [j - 1.27, base - 0.18, 3.437], [0.034, 0.411, 0.052])
    k.box(mat.orange, [j - 0.81, base + 0.013, 3.28], [0.58, 0.034, 0.095])
  }
  for (let j = 0; j < 5; j++) {
    const z = 0.47 + j * 0.62
    k.box(mat.metallic, [8.55, base - 0.29, z], [7.47, 0.17, 0.59])
    k.box(mat.glass, [8.55, base - 0.2, z], [7.36, 0.021, 0.52])
    for (let i = 0; i < 19; i++) k.box(mat.steel, [5.15 + i * 0.38, base - 0.16, z], [0.01, 0.12, 0.58])
  }
  for (let i = 0; i < 4; i++)
    k.box(mat.copper, [2.7, base - 0.369, 0.48 + i * 0.69], [10.64, 0.15, 0.061])
  for (const s of [-1, 1])
    k.strut(mat.metallic, [s * 0.98, base - 1.8, -0.09], [s * 0.98, base - 0.389, 2.97], 0.134)
  return k.build('local cooling manifold')
}

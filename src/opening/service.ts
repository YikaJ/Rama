import * as T from 'three'
import { Kit, mat, vec } from './fabric'
import { ease, type OpeningClock } from './sequence'
import { sign } from '../models/sign'

const centre = vec(0.819, -2.018, 0.145)
export function maintenance() {
  const group = new T.Group(),
    k = new Kit()
  group.name = '冷却管 / 扭力检查'
  group.position.copy(centre)
  const brass = mat.bronze.clone(),
    dark = mat.steel.clone()
  const highlight = [brass, dark]
  const lamp = new T.MeshBasicMaterial({ color: 0xff681e })
  const metal = mat.metallic
  const testLamp = new T.MeshBasicMaterial({ color: 0x9be3ff })
  const key = new Kit()
  key.strut(metal, [0, 0, -0.018], [0, 0, 0.005], 0.033, 24)
  key.strut(mat.deep, [0, 0, 0.005], [0, 0, 0.008], 0.028, 24)
  key.ring(testLamp, [0, 0, 0.009], 0.019, 0.0024, [0, 0, 0], 22)
  key.box(testLamp, [0, 0, 0.009], [0.012, 0.003, 0.001])
  const probe = key.build('C03 pressure test')
  probe.position.set(0.266, -0.133, 0.172)
  group.add(probe)
  k.pill(mat.deep, [0.111, 0, -0.113], [0.63, 2.29, 0.158], 0.021)
  for (let n = 0; n < 2; n++) {
    const x = n * 0.286
    k.strut(n ? mat.steel : metal, [x, -1.27, 0], [x, 1.27, 0], 0.09, 36)
    for (const y of [-1.063, -0.582, 0, 0.578, 1.076]) {
      if (!n && y === 0) continue
      k.pill(mat.black, [x, y, -0.032], [0.245, 0.125, 0.211], 0.016)
      k.strut(mat.rubber, [x, y - 0.061, 0], [x, y + 0.061, 0], 0.104, 24)
      k.strut(y > 0 ? metal : mat.steel, [x, y - 0.038, 0], [x, y + 0.038, 0], 0.112, 24)
      for (const i of [-1, 1]) k.ring(mat.copper, [x, y + i * 0.042, 0], 0.105, 0.007)
    }
    for (const y of [-0.734, 0.799]) {
      k.strut(mat.ivory, [x, y - 0.067, 0], [x, y + 0.067, 0], 0.092, 32)
      k.strut(mat.rail, [x, y - 0.018, 0], [x, y + 0.018, 0], 0.094, 32)
    }
  }
  // Three linked parts: back saddle, live hinge and a short lever. The
  // actuator target is on the rotating part for the entire stroke.
  k.pill(mat.deep, [0, 0, 0.025], [0.268, 0.184, 0.119], 0.026)
  k.strut(mat.copper, [0, -0.089, 0], [0, 0.089, 0], 0.106, 32)
  for (const s of [-1, 1]) {
    k.pill(metal, [s * 0.116, 0, 0.083], [0.045, 0.172, 0.047], 0.005)
    k.strut(mat.black, [s * 0.115, -0.098, 0.113], [s * 0.115, 0.098, 0.113], 0.018, 14)
    for (const y of [-0.079, 0.079]) k.bolt([s * 0.115, y, 0.114], 0.014, 0.025)
    for (let j = -3; j <= 3; j++)
      k.box(mat.steel, [s * 0.421, j * 0.176, -0.081], [0.095, 0.088, 0.127])
  }
  k.pill(mat.rubber, [0.266, 0.086, 0.115], [0.211, 0.283, 0.063], 0.012)
  k.pill(mat.steel, [0.266, 0.086, 0.147], [0.19, 0.258, 0.018], 0.009)
  k.pill(mat.black, [0.266, 0.098, 0.159], [0.166, 0.21, 0.009], 0.004)
  for (let i = 0; i < 6; i++)
    k.pill(lamp, [0.207 + i * 0.024, 0.034, 0.166], [0.017, 0.012, 0.004], 0.002)
  k.pill(mat.black, [0.266, -0.133, 0.119], [0.112, 0.117, 0.069], 0.017)
  k.bolt([0.266, -0.133, 0.156], 0.042, 0.017, mat.charcoal)
  k.ring(metal, [0.266, -0.133, 0.165], 0.04, 0.004, [0, 0, 0])
  k.ring(testLamp, [0.266, -0.133, 0.165], 0.047, 0.0019, [0, 0, 0])
  sign(group, 'TEST', 0.052, 0.016, [0.266, -0.069, 0.159], undefined, '#eae3cd')
  k.pill(lamp, [0.266, 0.181, 0.164], [0.138, 0.011, 0.005], 0.002)
  for (const s of [-1, 1])
    for (const j of [-1, 1]) k.bolt([0.266 + 0.086 * s, 0.086 + 0.117 * j, 0.157], 0.006, 0.008)
  sign(group, 'C  /  03', 0.129, 0.046, [0.266, 0.119, 0.166], undefined, '#f3f4e5')
  sign(group, 'COOLANT', 0.124, 0.025, [0.266, 0.072, 0.166], undefined, '#9eb5c2')
  const band = new Kit()
  band.pill(dark, [0, 0, 0], [0.207, 0.137, 0.048], 0.014)
  band.pill(brass, [0, 0, 0.031], [0.187, 0.094, 0.04], 0.014)
  band.pill(mat.black, [0, 0, 0.054], [0.13, 0.058, 0.013], 0.005)
  for (let j = -3; j <= 3; j++) band.box(brass, [j * 0.016, 0, 0.066], [0.009, 0.052, 0.012])
  for (const s of [-1, 1]) band.bolt([s * 0.084, 0.004, 0.049], 0.013, 0.015, metal)
  const clamp = band.build('over-centre latch')
  clamp.position.set(-0.115, 0, 0.009)
  const hinge = new T.Group()
  hinge.position.set(0.115, 0, 0.115)
  hinge.add(clamp)
  const body = k.build('pipe coupling')
  group.add(body, hinge)
  const handle = vec(),
    detector = vec(),
    palm = vec()
  function update(clock: OpeningClock) {
    const on = clock.focus
    const inspect = clock.serviced(1, 0.79)
    const fixed = clock.serviced(2, 0.637)
    const spring =
      ease(clock.serviced(1, 0.264), 0.66, 0.99) * (1 - ease(clock.serviced(1, 0.643), 0.53, 1))
    probe.position.z = 0.173 - 0.009 * spring
    testLamp.color
      .setHex(inspect > 0.22 ? 0x70ffbb : 0xa6e9ff)
      .multiplyScalar(inspect > 0.22 ? 0.69 : 0.88 + 2.35 * on)
    const jiggle = 0.014 * Math.sin(clock.world * 34.24) + 0.012 * Math.cos(clock.world * 59.3)
    hinge.rotation.y = (0.72 + 0.063 * inspect + jiggle) * (1 - fixed)
    const locked = fixed > 0.973
    lamp.color
      .setHex(locked ? 0x55ffc3 : 0xff7027)
      .multiplyScalar(locked ? 2.15 : 1.74 + 0.8 * Math.sin(clock.world * 9))
    for (const m of highlight) {
      m.emissive.setHex(locked ? 0x55ffc3 : 0xffae2c)
      m.emissiveIntensity = on * (0.097 + 0.61 * inspect + 0.061 * Math.sin(clock.real * 6.1))
    }
    handle.set(-0.115, 0, 0.082).applyQuaternion(hinge.quaternion).add(hinge.position).add(centre)
    detector.copy(probe.position).add(centre)
    detector.z += 0.009
    palm.copy(handle).add(vec(-0.001, -0.016, 0.002))
  }
  return { group, handle, detector, palm, update }
}

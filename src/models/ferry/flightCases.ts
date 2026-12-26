import * as T from 'three'
import { Parts, type V } from '../parts'
import { paint as c } from './finish'
import { tube } from './form'
import { deck, cargo } from './layout'
import { CaseCycle, lidRadians } from './caseMotion'
import { focusRim, ventMist } from './caseEffects'
import { harvestLibrary, type CasePack } from './harvest'

const zero: V = [0, 0, 0]
const Y = new T.Vector3(0, 1, 0)
const signal = new T.Color(0xff9e2b)
const amber = new T.Color(0xffdf8c)

// Local +Z always faces the aisle; rotating the complete assembly keeps the
// hinge, valve jets and the left/right service fasteners registered.
function shipper(pack: CasePack, crops: ReturnType<typeof harvestLibrary>) {
  const root = new T.Group(),
    lid = new T.Group(),
    frame = new Parts(),
    cover = new Parts(),
    clasp = new Parts()
  const { x, z, id, w, d, h } = pack
  const inward = -Math.sign(x),
    side = d / 2,
    front = w / 2,
    hinge = -front + 0.191,
    lip = h - 0.166
  const length = front - hinge - 0.026
  root.position.set(x, deck.main, z)
  root.rotation.y = (inward * Math.PI) / 2
  root.name = 'case ' + id
  root.userData.caseId = id
  lid.name = id + ' hinged lid'
  lid.position.set(0, lip, hinge)
  const cycle = new CaseCycle()
  const tray = crops(pack, lip, hinge, front - 0.17)
  const concealed = new T.Group()
  concealed.name = id + ' internal hardware'
  concealed.add(tray)
  // Open-topped tub with separate inner liner, insulated walls and pallet.
  frame.box(c.tile, [0, 0.059, 0], [d, 0.118, w], zero, 0.022)
  frame.box(c.steel, [0, 0.134, 0], [d - 0.038, 0.038, w - 0.038])
  frame.box(c.graphite, [0, 0.183, 0], [d - 0.13, 0.08, w - 0.124])
  const wallH = lip - 0.186
  for (const s of [-1, 1]) {
    frame.box(
      c.armor,
      [0, 0.16 + wallH / 2, s * (front - 0.137)],
      [d - 0.122, wallH, 0.11],
      zero,
      0.02,
    )
    frame.box(
      c.tile,
      [s * (side - 0.105), 0.16 + wallH / 2, 0],
      [0.055, wallH, w - 0.18],
    )
    frame.box(
      c.armor,
      [s * (side - 0.067), 0.16 + wallH / 2, 0],
      [0.045, wallH, w - 0.192],
    )
    for (let j = -3; j <= 3; j++)
      frame.box(
        c.graphite,
        [s * (side - 0.04), lip * 0.54 + j * 0.059, 0],
        [0.019, 0.026, w * 0.57],
      )
    frame.box(
      c.tile,
      [s * (side - 0.083), lip - 0.057, 0],
      [0.133, 0.098, w - 0.06],
      zero,
      0.011,
    )
    for (const k of [-1, 1]) {
      frame.box(
        c.graphite,
        [s * (side - 0.07), 0.155 + wallH / 2, k * (front - 0.067)],
        [0.126, wallH, 0.127],
        zero,
        0.019,
      )
      frame.box(
        c.gold,
        [s * (side - 0.071), 0.192, k * (front - 0.069)],
        [0.126, 0.11, 0.136],
      )
    }
    frame.box(
      c.graphite,
      [0, 0.226, s * (front - 0.068)],
      [d - 0.18, 0.113, 0.089],
    )
    frame.box(
      c.graphite,
      [0, lip - 0.057, s * (front - 0.073)],
      [d - 0.132, 0.096, 0.112],
    )
    frame.box(
      c.steel,
      [0, lip - 0.01, s * (front - 0.084)],
      [d - 0.162, 0.019, 0.082],
    )
    frame.box(
      c.steel,
      [s * (side - 0.069), lip - 0.01, 0],
      [0.098, 0.019, w - 0.17],
    )
    frame.box(
      c.tile,
      [0, lip - 0.001, s === 1 ? front - 0.113 : hinge + 0.026],
      [d - 0.24, 0.012, 0.032],
    )
    frame.box(
      c.tile,
      [s * (side - 0.141), lip - 0.003, (hinge + front - 0.113) / 2],
      [0.034, 0.014, length - 0.063],
    )
    frame.box(
      c.gold,
      [s * d * 0.39, 0.048, front - 0.045],
      [0.121, 0.072, 0.09],
    )
  }
  // Rear ledge and alternating hinge barrels on the same fixed shaft.
  frame.box(c.armor, [0, lip - 0.08, -front + 0.115], [d - 0.133, 0.146, 0.148])
  for (const s of [-1, 1]) {
    const a = s * d * 0.306
    frame.strut(
      c.steel,
      [a - 0.125, lip, hinge],
      [a + 0.125, lip, hinge],
      0.029,
      12,
    )
    frame.box(c.titanium, [a, lip - 0.022, hinge - 0.04], [0.155, 0.093, 0.054])
    // Split ribs: the fixed section ends at the latch, the upper follows the lid.
    frame.box(
      c.gold,
      [a, lip * 0.5 + 0.043, front - 0.064],
      [0.102, lip - 0.233, 0.04],
    )
    frame.box(
      c.tile,
      [a, lip - 0.248, front - 0.047],
      [0.159, 0.337, 0.055],
      zero,
      0.012,
    )
    frame.box(c.steel, [a, lip - 0.358, front - 0.016], [0.129, 0.067, 0.028])
    clasp.box(
      c.steel,
      [a, lip - 0.032, front - 0.012],
      [0.122, 0.218, 0.024],
      zero,
      0.008,
    )
    clasp.box(c.titanium, [a, lip - 0.032, front - 0.001], [0.082, 0.09, 0.011])
    clasp.box(c.gold, [a, lip - 0.005, front + 0.005], [0.061, 0.012, 0.006])
    cover.box(
      c.gold,
      [a, 0.147, length * 0.5],
      [0.102, 0.035, length - 0.018],
      zero,
      0.006,
    )
    cover.box(c.gold, [a, 0.079, length - 0.012], [0.102, 0.128, 0.024])
    cover.box(c.armor, [a, 0.035, 0.037], [0.139, 0.063, 0.073])
    for (const k of [-1, 1]) {
      cover.box(
        c.steel,
        [s * (side - 0.071), 0.09, k < 0 ? 0.078 : length - 0.077],
        [0.125, 0.117, 0.132],
        zero,
        0.015,
      )
      frame.box(
        c.titanium,
        [s * 0.458, lip * 0.5 + 0.049 * k, front - 0.048],
        [0.135, 0.112, 0.059],
        zero,
        0.014,
      )
    }
    // Twin relief nozzles seated in the tub just beneath the lid.
    const port = d * 0.411 * s
    tube(
      frame,
      c.tile,
      port,
      lip - 0.153,
      front - 0.102,
      front - 0.031,
      0.076,
      0.076,
      12,
    )
    tube(
      frame,
      c.steel,
      port,
      lip - 0.153,
      front - 0.033,
      front - 0.014,
      0.061,
      0.061,
      12,
    )
    tube(
      frame,
      c.cavity,
      port,
      lip - 0.153,
      front - 0.013,
      front - 0.009,
      0.044,
      0.044,
      14,
    )
  }
  const valveParts = new Parts()
  for (const s of [-1, 1])
    tube(
      valveParts,
      c.titanium,
      s * d * 0.411,
      lip - 0.153,
      front - 0.019,
      front - 0.005,
      0.029,
      0.031,
      12,
    )
  const valves = valveParts.build(id + ' vents')
  const lock = clasp.build(id + ' locks')
  const y = h / 2 + 0.05
  frame.box(c.tile, [0, y, front - 0.066], [d - 0.158, 0.072, 0.035])
  frame.box(
    c.graphite,
    [0, y + 0.095, front - 0.033],
    [0.674, 0.407, 0.039],
    zero,
    0.014,
  )
  frame.box(c.steel, [0, y - 0.063, front - 0.013], [0.54, 0.012, 0.007])
  frame.box(c.tile, [0, y - 0.088, front - 0.012], [0.438, 0.025, 0.009])
  const display = new T.MeshBasicMaterial()
  display.userData.ownedMaterial = true
  const led = new T.Mesh(new T.BoxGeometry(0.354, 0.014, 0.008), display)
  led.position.set(0, y - 0.088, front - 0.007)
  // The top plate, gasket, reinforcing ribs and recessed lamp move as one.
  cover.box(
    c.graphite,
    [0, 0.042, length * 0.5],
    [d - 0.04, 0.076, length - 0.038],
    zero,
    0.018,
  )
  cover.box(
    c.armor,
    [0, 0.099, length * 0.5],
    [d - 0.076, 0.07, length - 0.066],
    zero,
    0.022,
  )
  cover.box(
    c.tile,
    [0, 0.005, length * 0.5],
    [d - 0.19, 0.014, length - 0.137],
    zero,
    0.006,
  )
  cover.box(
    c.graphite,
    [0, -0.001, length * 0.5],
    [d - 0.29, 0.017, length - 0.209],
    zero,
    0.006,
  )
  for (const s of [-1, 1]) {
    cover.box(
      c.titanium,
      [s * (side - 0.082), 0.093, length * 0.5],
      [0.078, 0.074, length - 0.169],
    )
    cover.box(
      c.armor,
      [s * (side - 0.195), -0.009, length * 0.5],
      [0.047, 0.027, length - 0.337],
    )
    cover.box(
      c.steel,
      [0, -0.009, length * 0.5 + s * (length / 2 - 0.17)],
      [d - 0.406, 0.023, 0.039],
    )
  }
  for (let j = -4; j <= 4; j++) {
    cover.box(
      c.tile,
      [(j * (d - 0.65)) / 9, -0.015, length * 0.5],
      [(d - 0.78) / 9, 0.017, length - 0.487],
      zero,
      0.007,
    )
  }
  cover.box(c.cream, [0, -0.018, 0.232], [d - 0.584, 0.018, 0.052])
  cover.box(c.phosphor, [0, -0.024, 0.231], [d - 0.73, 0.01, 0.019])
  const mist = ventMist(d * 0.411, lip - 0.153, front + 0.022)
  const rim = focusRim(d - 0.014, lip - 0.006, w - 0.019, true),
    topRim = focusRim(d - 0.032, 0.137, length - 0.018)
  rim.position.y = lip / 2
  topRim.position.set(0, 0.071, length * 0.5)
  lid.add(topRim)
  root.add(lid, concealed, led, lock, valves, mist, rim)
  // Two pinned gas stays. Each sleeve aims at its moving eye; the rod
  // extends inside that sleeve rather than scaling the entire assembly.
  const stays = [-1, 1].map((s) => {
    const fixed = new T.Vector3(s * (side - 0.188), lip - 0.411, hinge + 0.037)
    const pin = new T.Vector3(s * (side - 0.188), -0.037, length * 0.286)
    const arm = new T.Group(),
      base = new Parts(),
      rod = new Parts(),
      bracket = new Parts()
    arm.name = id + ' gas stay ' + s
    arm.position.copy(fixed)
    base.strut(c.graphite, [0, 0, 0], [0, 0.424, 0], 0.022, 12)
    base.strut(c.titanium, [0, 0.39, 0], [0, 0.437, 0], 0.026, 12)
    rod.strut(c.chrome, [0, 0, 0], [0, 0.405, 0], 0.013, 10)
    const piston = rod.build('piston')
    arm.add(base.build('sleeve'), piston)
    bracket.strut(
      c.steel,
      [s * (side - 0.104), fixed.y, fixed.z],
      fixed.toArray(),
      0.031,
    )
    bracket.add(new T.SphereGeometry(0.032, 10, 6), c.steel, fixed.toArray())
    cover.add(new T.SphereGeometry(0.026, 10, 6), c.titanium, pin.toArray())
    cover.box(c.titanium, [pin.x, -0.018, pin.z], [0.036, 0.049, 0.058])
    concealed.add(arm, bracket.build('stationary socket'))
    const axis = new T.Vector3()
    return (angle: number) => {
      axis.copy(pin).applyAxisAngle(X, -angle).add(lid.position).sub(fixed)
      piston.position.y = axis.length() - 0.405
      arm.quaternion.setFromUnitVectors(Y, axis.normalize())
    }
  })
  frame.box(
    c.graphite,
    [0, 0.223 + (lip - 0.498) / 2, (hinge + front - 0.17) / 2],
    [d - 0.33, lip - 0.498, length - 0.26],
  )
  const body = frame.build(id + ' insulated tub')
  root.add(body)
  lid.add(cover.build(id + ' lid panels'))
  function apply() {
    const { pose } = cycle
    const angle = pose.lift * lidRadians
    lid.rotation.x = -angle
    tray.illuminate(angle)
    lock.position.y = -0.183 * pose.latch
    valves.position.z = 0.02 * pose.valve
    led.scale.x = 0.04 + 0.96 * pose.pressure
    led.position.x = -0.177 * (1 - led.scale.x)
    display.color.copy(
      pose.phase === 'sealed'
        ? c.green.color
        : pose.lift > 0
          ? c.phosphor.color
          : c.warm.color,
    )
    mist.visible = pose.ventTime >= 0 && pose.ventTime < 1.9
    mist.material.uniforms.age.value = pose.ventTime
    concealed.visible = tray.visible = pose.lift > 0.00001
    for (const place of stays) place(angle)
  }
  function highlight(intensity: number, target: boolean) {
    for (const m of [rim, topRim]) {
      m.visible = intensity > 0.005
      m.material.uniforms.intensity.value = intensity
      m.material.uniforms.colour.value.copy(target ? amber : signal)
    }
  }
  function reset() {
    cycle.reset()
    apply()
    highlight(0, false)
  }
  reset()
  return {
    root,
    body,
    pack,
    lid,
    cycle,
    apply,
    highlight,
    reset,
    tray,
    mist,
    led,
  }
}
const X = new T.Vector3(1, 0, 0)
export type FlightCase = ReturnType<typeof shipper>
export function makeCases() {
  const crops = harvestLibrary()
  return cargo
    .filter((pack): pack is CasePack => pack.kind === 'case')
    .map((pack) => shipper(pack, crops))
}

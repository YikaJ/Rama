import * as T from 'three'
import { deck, skid } from './ferry/layout'
import { Parts, m } from './parts'
import { berth07, berth08 } from './portLayout'
import { bakeParts, lights, metal } from './trafficGeometry'
import { Yard } from './structure'

const pins = skid.rows.flatMap((z) =>
  [-1, 1].flatMap((s) =>
    [-1, 1].map((end) => ({
      x: s * skid.offset(z),
      z,
      end,
    })),
  ),
)
const ease = T.MathUtils.smootherstep
export const jawsPerPad = pins.length
export function mooringPose(write: (frame: T.Matrix4, index: number) => void) {
  const frame = new T.Matrix4()
  return (stroke: number) => {
    // Rise clear of the recess, slide over the projecting lip without
    // clipping the upper boot, then lower the hook onto the 230 mm ledge.
    const y =
      -0.55 + 0.64 * ease(stroke, 0, 0.39) - 0.09 * ease(stroke, 0.79, 1)
    const z = skid.halfLength + 0.42 * (1 - ease(stroke, 0.39, 0.79))
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i]
      frame
        .makeRotationY(pin.end > 0 ? 0 : Math.PI)
        .setPosition(pin.x, y, pin.z + pin.end * z)
      write(frame, i)
    }
  }
}
export function mooringRig(group: T.Object3D) {
  const jaws = group.children as T.InstancedMesh[]
  const pose = mooringPose((frame, i) => {
    for (const mesh of jaws) mesh.setMatrixAt(i, frame)
  })
  let previous = -1
  return (stroke: number) => {
    if (stroke === previous) return
    previous = stroke
    group.visible = stroke > 0
    pose(stroke)
    for (const mesh of jaws) mesh.instanceMatrix.needsUpdate = true
  }
}

export function moorings(b: Yard, side: number, bayX: number) {
  const pad = side < 0 ? berth07 : berth08
  const floor = pad.y + deck.apron
  const group = new T.Group(),
    p = new Parts()
  group.name = 'mooring dogs'
  group.position.set(pad.x - bayX, floor, pad.z)
  for (const { x, z, end } of pins) {
    const at = pad.z + z + end * (skid.halfLength + 0.443)
    b.box(m.grey, [pad.x + x, floor - 0.018, at], [1.37, 0.05, 1.09])
    b.box(m.dark, [pad.x + x, floor + 0.008, at], [1.053, 0.027, 0.95])
    for (const s of [-1, 1]) {
      b.box(
        m.alloy,
        [pad.x + x + s * 0.58, floor + 0.01, at],
        [0.071, 0.028, 0.92],
      )
      b.box(
        m.orange,
        [pad.x + x + s * 0.627, floor + 0.015, at],
        [0.049, 0.022, 0.68],
      )
    }
  }
  const h = skid.lipHeight
  p.box(m.grey, [0, 0.079, 0.23], [0.87, 0.524, 0.405])
  p.box(m.orange, [0, h + 0.104, 0.138], [0.97, 0.201, 0.56], [0, 0, 0], 0.035)
  p.box(m.alloy, [0, h + 0.013, 0.024], [0.78, 0.026, 0.322])
  p.box(m.dark, [0, h + 0.205, 0.16], [0.68, 0.034, 0.23])
  for (const x of [-0.33, 0.33])
    p.box(m.alloy, [x, 0.088, 0.438], [0.094, 0.473, 0.08])
  p.box(m.ice, [0, h + 0.118, 0.419], [0.36, 0.044, 0.014])
  const prototype = bakeParts(p)
  for (const [geometry, material] of [
    [prototype.solid, metal],
    [prototype.lamps!, lights],
  ] as const) {
    const jaws = new T.InstancedMesh(geometry, material, pins.length)
    jaws.instanceMatrix.setUsage(T.DynamicDrawUsage)
    jaws.boundingSphere = new T.Sphere(new T.Vector3(), 14.4)
    group.add(jaws)
  }
  mooringRig(group)(side < 0 ? 1 : 0)
  return group
}

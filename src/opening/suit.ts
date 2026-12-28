import { sign } from '../models/sign'
import { upper, fore, pressureSleeve } from './sleeve'
import * as T from 'three'
import { digits } from './fingers'
import { Kit, mat as m, vec, up, stock } from './fabric'
import { clamp } from './sequence'
import { rigSuit, type SuitSource } from './evaRig'

const darkCloth = stock(0x383838, 'fabric', 0.14, 0.69)
function coupling(white: boolean) {
  const p = new Kit()
  const textile = white ? m.white : darkCloth
  p.ball(textile, [0, -0.002, 0], [0.062, 0.069, 0.062])
  p.strut(m.lining, [0, -0.093, 0], [0, -0.014, 0], 0.068, 32)
  p.drum(m.rubber, -0.061, 0.076, 0.047, 0.078, 36)
  for (const [j, material] of [m.lining, m.steel, m.bronze, m.black, textile, m.lining].entries()) {
    p.drum(material, -0.017 - j * 0.012, j === 2 ? 0.077 : 0.074, 0.0125, j === 2 ? 0.077 : 0.074, 36)
  }
  p.ring(m.metallic, [0, -0.069, 0], 0.0754, 0.0028)
  p.ring(m.rubber, [0, -0.026, 0], 0.074, 0.0038)
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6
    p.frame(angle, () => {
      p.box(m.charcoal, [0, -0.061, 0.074], [0.015, 0.015, 0.004])
      p.bolt([0, -0.061, 0.077], 0.004, 0.003)
    })
  }
  return p.build('rotating wrist seal')
}
function suitHardware(white: boolean, head: T.Bone, trunk: T.Group) {
  const lamp = new Kit()
  lamp.pill(m.rubber, [0, 0, 0.018], [0.114, 0.05, 0.053], 0.012)
  lamp.pill(m.metallic, [0, 0.001, -0.011], [0.098, 0.036, 0.026], 0.006)
  lamp.pill(m.black, [0, 0.001, -0.022], [0.081, 0.027, 0.009], 0.003)
  for (const j of [-1, 0, 1]) lamp.pill(m.lit, [j * 0.023, 0.001, -0.027], [0.017, 0.016, 0.004], 0.002)
  for (const s of [-1, 1]) lamp.bolt([s * 0.047, 0, -0.023], 0.004, 0.005, m.charcoal)
  const work = lamp.build('helmet · strip lamp')
  work.position.set(0.002, 0.257, -0.135)
  work.rotation.x = 0.18
  head.add(work)
  // Flat service plaque and integral rescue strap on the rigid pack.
  const pack = new Kit(),
    body = white ? m.ivory : m.orange
  pack.pill(m.charcoal, [0, 0.457, 0.387], [0.239, 0.072, 0.027], 0.008)
  pack.pill(m.deep, [0, 0.456, 0.399], [0.222, 0.061, 0.008], 0.004)
  pack.pill(m.steel, [0.095, 0.456, 0.403], [0.03, 0.046, 0.005], 0.002)
  pack.pill(m.cyan, [0.095, 0.46, 0.406], [0.018, 0.005, 0.002], 0.001)
  for (const s of [-1, 1]) {
    pack.bolt([s * 0.103, 0.473, 0.405], 0.003, 0.006)
    pack.bolt([s * 0.103, 0.438, 0.405], 0.003, 0.006)
    pack.pill(body, [s * 0.148, 0.306, 0.351], [0.044, 0.053, 0.061], 0.008)
    pack.strut(m.charcoal, [s * 0.146, 0.306, 0.353], [s * 0.146, 0.306, 0.412], 0.012, 12)
  }
  pack.strut(m.lining, [-0.146, 0.306, 0.408], [0.146, 0.306, 0.408], 0.014, 14)
  for (let i = 0; i < 14; i++)
    pack.strut(
      m.worn,
      [-0.097 + i * 0.014, 0.306, 0.408],
      [-0.094 + i * 0.014, 0.306, 0.408],
      0.0144,
      10,
    )
  const panel = pack.build('life support')
  sign(
    panel,
    white ? 'EVA   01' : 'EVA   02',
    0.138,
    0.033,
    [-0.014, 0.456, 0.404],
    undefined,
    '#d8dfdf',
  )
  trunk.add(panel)
  return panel
}
function glove(white: boolean, side: number) {
  const g = new T.Group(),
    k = new Kit()
  const cloth = white ? m.white : darkCloth,
    grip = white ? m.worn : m.rubber
  k.ball(cloth, [0, -0.026, 0.059], [0.071, 0.081, 0.038])
  k.pill(cloth, [0, -0.018, 0.069], [0.124, 0.091, 0.051], 0.026)
  k.ball(grip, [-side * 0.041, -0.037, 0.054], [0.037, 0.041, 0.03])
  k.ball(cloth, [0, -0.076, 0.052], [0.062, 0.063, 0.057])
  k.pill(grip, [0, -0.038, 0.095], [0.094, 0.032, 0.009], 0.004)
  for (const s of [-1, 1]) {
    k.pipe(
      grip,
      [
        [s * 0.043, -0.078, 0.084],
        [s * 0.057, -0.039, 0.087],
        [s * 0.051, -0.013, 0.092],
        [s * 0.047, 0.018, 0.085],
      ],
      0.0025,
      6,
    )
    for (let i = 0; i < 14; i++)
      k.box(cloth, [(i - 6.5) * 0.0064, -0.037 + s * 0.012, 0.1], [0.003, 0.0009, 0.001])
  }
  for (let j = 0; j < 4; j++) {
    k.pill(cloth, [(j - 1.5) * 0.028, -0.002, 0.091], [0.023, 0.039, 0.007], 0.005, [
      0,
      0,
      (j - 1.5) * -0.066,
    ])
    k.pill(grip, [(j - 1.5) * 0.027, 0.012, 0.093], [0.016, 0.004, 0.005], 0.003)
  }
  g.add(k.build('pressure glove'))
  const fingers = digits(white, side)
  g.add(fingers.mesh)
  return { g, close: fingers.close, tip: fingers.tip }
}

export type Target = {
  p: T.Vector3
  q: T.Quaternion
  curl: number
  point: number
  wrap: number
  meet: number
  clasp: number
}
export function target(): Target {
  return { p: vec(), q: new T.Quaternion(), curl: 0, point: 0, wrap: 0, meet: 0, clasp: 0 }
}
export function poseTarget(
  v: Target,
  x: number,
  y: number,
  z: number,
  curl: number,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  v.p.set(x, y, z)
  v.curl = curl
  v.point = v.wrap = v.meet = v.clasp = 0
  v.q.setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
  return v
}

// Costume clearance limits. In the glove frame X spans the knuckles, Y
// follows the metacarpals and Z is the back of the hand. Restrict bending
// and side deviation independently, preserving the actor's forearm roll.
export const wristLimits = { flex: 22, side: 12 }
const bend = Math.tan(T.MathUtils.degToRad(wristLimits.flex))
const deviate = Math.tan(T.MathUtils.degToRad(wristLimits.side))
const wristPivot = vec(0, -0.113, 0.052)
// The pickup has one common reference frame. The black hand closes on
// the textile 18 cm behind the white wrist pivot, clear of the hard bearing.
export function pickupFrame() {
  const W = vec(),
    site = vec(),
    palm = vec(),
    reach = vec()
  const axis = vec(-0.28, 0.83, -0.52).normalize()
  const normal = vec(0, 0.55, 0.83)
  normal.addScaledVector(axis, -axis.dot(normal)).normalize()
  const across = vec().crossVectors(axis, normal)
  const offer = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(across, axis, normal),
  )
  const catchHand = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(axis.clone().negate(), across, normal),
  )
  function place(lift: number) {
    W.set(0.058 - 0.065 * lift, 0.977 + 0.055 * lift, 0.824 - 0.041 * lift)
    site.copy(W).addScaledVector(axis, -0.18)
    palm.copy(site).addScaledVector(normal, 0.078)
    reach.copy(W).sub(vec().copy(wristPivot).applyQuaternion(offer))
  }
  return { place, site, axis, palm, reach, W, normal, offer, catchHand }
}
const gripVector = vec(),
  localAxis = vec(),
  foreDir = vec()
const align = new T.Quaternion(),
  preferredInverse = new T.Quaternion()
// Solve elbow → grip as a compound link. Once the bend is limited in
// hand space, its length is fixed. This avoids oscillating wrist solutions
// when a nearly folded arm changes sides of the pole.
function socket(toward: T.Vector3, preferred: T.Quaternion) {
  localAxis.copy(toward).applyQuaternion(preferredInverse.copy(preferred).invert())
  localAxis.add(wristPivot).normalize()
  const { x, y, z } = localAxis
  const denominator = Math.max(y, Math.hypot(x / deviate, z / bend), 0.08)
  foreDir.set(x, denominator, z).normalize()
  return gripVector.copy(foreDir).multiplyScalar(fore).sub(wristPivot).applyQuaternion(preferred)
}
function orient(q: T.Quaternion, preferred: T.Quaternion, toward: T.Vector3) {
  align.setFromUnitVectors(gripVector.normalize(), toward.normalize())
  q.multiplyQuaternions(align, preferred)
}

export function astronaut(white: boolean, source: SuitSource) {
  const root = new T.Group(),
    trunk = new T.Group(),
    rig = rigSuit(source, white)
  root.name = white ? '祝影' : '搭档'
  const head = rig.head
  const panel = suitHardware(white, head, trunk)
  root.add(trunk)
  const harness = new Kit()
  const loop = white ? vec(0.157, 0.23, -0.173) : vec(-0.204, 0.158, -0.122)
  harness.pill(m.rubber, [loop.x, loop.y, loop.z + 0.065], [0.103, 0.107, 0.125], 0.014)
  harness.pill(m.steel, [loop.x, loop.y, loop.z + 0.013], [0.077, 0.079, 0.028], 0.009)
  harness.ring(m.metallic, [loop.x, loop.y, loop.z], 0.029, 0.007, [0, 0, 0], 14)
  harness.bolt([loop.x, loop.y, loop.z], 0.018, 0.038, m.maroon)
  for (const s of [-1, 1]) {
    const textile = white ? m.white : m.teal
    harness.ball(textile, [s * 0.209, 0.425, 0.012], [0.097, 0.148, 0.123], 22, 14)
    harness.ball(textile, [s * 0.243, 0.462, 0.007], [0.085, 0.104, 0.096], 24, 12)
  }
  const coupler = harness.build('EVA · belay')
  trunk.add(coupler)
  trunk.add(rig.mesh)
  const local = (x: number, y: number, z: number) =>
    vec(x, y, z).applyQuaternion(trunk.quaternion).add(trunk.position)
  const toLocal = (p: T.Vector3) =>
    p.clone().sub(trunk.position).applyQuaternion(inverse.copy(trunk.quaternion).invert())
  const inverse = new T.Quaternion(),
    orientation = new T.Quaternion()
  const hands = [-1, 1].map((side) => {
    const hand = glove(white, side)
    const seal = coupling(white),
      sleeve = pressureSleeve(white, side)
    root.add(hand.g, seal, sleeve.mesh)
    return {
      ...hand,
      seal,
      sleeve,
      wrap: 0,
      meet: 0,
      pressure: 0,
      touchWeight: 0,
      touchPoint: vec(),
      preferred: new T.Quaternion(),
      contact: vec(),
    }
  })
  const joints = Array.from({ length: 4 }, () => ({ pivot: vec(), joint: vec(), end: vec(), error: 0 }))
  const limb = vec(),
    pole = vec()
  function chain(i: number, goal: T.Vector3, lower: number, authored?: T.Vector3, weight = 0) {
    const leg = i >= 2,
      s = i % 2 === 0 ? -1 : 1
    const { pivot: a, joint, end } = joints[i]
    if (leg) a.set(0.123 * s, -0.021, 0.015)
    else a.set(0.239 * s, 0.459, 0)
    const v = limb.copy(goal).sub(a)
    const L = leg ? 0.438 : upper,
      R = lower
    if (!leg) {
      const reach = v.length()
      const amount = clamp(reach - 0.34, -0.093, 0) + clamp(reach - (L + R - 0.012), 0, 0.094)
      a.addScaledVector(v, amount / Math.max(reach, 0.001))
      v.setLength(reach - amount)
      if (authored && weight) {
        const offset = pole.subVectors(a, authored)
        offset.setLength(L).add(authored).sub(a).clampLength(0, 0.061)
        a.addScaledVector(offset, weight)
        v.subVectors(goal, a)
      }
    }
    const raw = v.length(),
      d = clamp(raw, 0.168, L + R - 0.0006)
    joints[i].error = raw - d
    v.normalize()
    end.copy(a).addScaledVector(v, d)
    if (leg) pole.set(0.095 * s, -0.18, -1)
    else {
      pole.set(0.78 * s, -1, 0.32)
      if (authored && weight) pole.lerp(authored.clone().sub(a).normalize(), weight)
    }
    const along = (d * d + L * L - R * R) / (2 * d)
    joint.copy(a).addScaledVector(v, along)
    pole.addScaledVector(v, -pole.dot(v)).normalize()
    joint.addScaledVector(pole, Math.sqrt(Math.max(0, L * L - along * along)))
  }
  function showSuit(visible: boolean, wide = false) {
    rig.setBody(visible, wide)
    coupler.visible = panel.visible = visible
  }
  const direction = vec(),
    shoulder = vec(),
    elbow = vec(),
    wrist = vec()
  function arm(i: number, v: Target, show = true) {
    const hand = hands[i]
    hand.sleeve.mesh.visible = hand.seal.visible = hand.g.visible = show
    hand.preferred.copy(v.q)
    hand.contact.copy(v.p)
    hand.wrap = v.wrap
    hand.meet = v.meet
    hand.close(v.curl, v.point, v.wrap, v.clasp)
    if (!show || !rig.mesh.visible) return
    const { pivot, joint, end } = joints[i]
    const contact = toLocal(v.p)
    const preferredJoint = v.meet
      ? toLocal(
          vec(0, -0.113 - fore, 0.052)
            .applyQuaternion(v.q)
            .add(v.p),
        )
      : undefined
    chain(i, contact, 0.433, preferredJoint, v.meet)
    direction.subVectors(end, joint).applyQuaternion(trunk.quaternion)
    const compoundLength = socket(direction, v.q).length()
    chain(i, contact, compoundLength, preferredJoint, v.meet)
    shoulder.copy(pivot).applyQuaternion(trunk.quaternion).add(trunk.position)
    elbow.copy(joint).applyQuaternion(trunk.quaternion).add(trunk.position)
    hand.g.position.copy(end).applyQuaternion(trunk.quaternion).add(trunk.position)
    direction.subVectors(hand.g.position, elbow)
    orient(hand.g.quaternion, v.q, direction)
    wrist.copy(wristPivot).applyQuaternion(hand.g.quaternion).add(hand.g.position)
    end.copy(wrist).sub(trunk.position).applyQuaternion(inverse)
    orientation.copy(inverse).multiply(hand.g.quaternion)
    rig.arms[i](joint, end, orientation, pivot)
    hand.seal.position.copy(wrist)
    hand.seal.quaternion.setFromUnitVectors(up, direction.subVectors(wrist, elbow).normalize())
    hand.sleeve.fit(shoulder, elbow, wrist)
  }
  // First-person inserts retain the exact contact and glove pose. Rebase
  // only the shoulder sockets at the lower edge of the visor and solve the
  // elbow pole in that space, so there is no torso inside the near plane.
  const forearm = vec(),
    start = vec(),
    w = vec(),
    axis = vec(),
    p = vec()
  function frameArms(cam: T.PerspectiveCamera) {
    if (rig.mesh.visible) return
    for (const [i, { seal, g, sleeve, contact, preferred, wrap, meet, pressure }] of hands.entries()) {
      if (!g.visible) continue
      const side = i === 0 ? -1 : 1
      p.copy(contact).applyMatrix4(cam.matrixWorldInverse)
      // Elbows approach their own side of the frame below the eye,
      // regardless of which contact translates across the centre line.
      start.set(side * 0.291, -0.421, 0.104).applyMatrix4(cam.matrixWorld)
      forearm.set(
        p.x * 0.32 + side * 0.295,
        Math.min(-0.306, p.y - 0.283),
        Math.max(p.z + 0.296, -0.108),
      )
      forearm.applyMatrix4(cam.matrixWorld)
      if (wrap > 0) {
        // Both fists take an overhand grip on the loaded line. Rotate
        // the forearm into place before the fingers make contact so the
        // row of knuckles follows the cable all the way through the pull.
        const elbow = w.copy(wristPivot).applyQuaternion(preferred).add(contact)
        axis
          .set(side * 0.152, 1, 0.234)
          .normalize()
          .applyQuaternion(preferred)
        elbow.addScaledVector(axis, -fore)
        forearm.lerp(elbow, wrap)
      }
      if (meet)
        forearm.lerp(
          w
            .set(0, -0.113 - fore, 0.052)
            .applyQuaternion(preferred)
            .add(contact),
          meet,
        )
      direction.subVectors(contact, forearm)
      const length = socket(direction, preferred).length()
      orient(g.quaternion, preferred, direction)
      if (hands[i].touchWeight > 0) {
        // The camera can rack or change its offset during a test. Resolve
        // the actual fingertip to the moving face of the spring switch.
        const tip = hands[i].tip
        p.copy(tip).applyQuaternion(g.quaternion)
        contact.lerp(w.copy(hands[i].touchPoint).sub(p), hands[i].touchWeight)
      }
      forearm.copy(contact).addScaledVector(direction, -length)
      w.copy(wristPivot).applyQuaternion(g.quaternion).add(contact)
      g.position.copy(contact)
      seal.position.copy(w)
      seal.quaternion.setFromUnitVectors(up, axis.subVectors(w, forearm).normalize())
      sleeve.fit(start, forearm, w, pressure)
    }
  }
  function leg(i: number, ankle: T.Vector3, q: T.Quaternion) {
    const pos = toLocal(ankle)
    chain(i + 2, pos, 0.438)
    const { joint, end } = joints[i + 2]
    rig.legs[i](joint, end, orientation.copy(inverse).multiply(q))
  }
  return { root, trunk, head, loop, local, arm, leg, frameArms, showSuit, rig, hands, joints }
}
export type Suit = ReturnType<typeof astronaut>

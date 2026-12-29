import { Group, Object3D, Vector3, Quaternion, MathUtils } from 'three'
import type { StairPose } from './stairMotion'
import { companionway, deck, gangway, gaitAt } from './ferry/layout'

const { clamp, smoothstep } = MathUtils
const axis = new Vector3(),
  across = new Vector3(),
  lateralFoot = new Vector3(),
  centre = new Vector3(),
  relative = new Vector3(),
  perp = new Vector3(),
  side = new Vector3(),
  forward = new Vector3()
const hip = new Vector3(),
  knee = new Vector3(),
  ankle = new Vector3()
const dir = new Vector3(),
  pole = new Vector3(),
  from = new Vector3(),
  to = new Vector3()
const rotate = new Quaternion(),
  world = new Quaternion(),
  parent = new Quaternion()

export function pointBone(
  bone: Object3D,
  child: Object3D,
  origin: Vector3,
  target: Vector3,
) {
  from.setFromMatrixPosition(child.matrixWorld).sub(origin).normalize()
  to.copy(target).sub(origin).normalize()
  rotate.setFromUnitVectors(from, to)
  bone.getWorldQuaternion(world)
  bone.parent!.getWorldQuaternion(parent)
  bone.quaternion.copy(parent.invert()).multiply(rotate).multiply(world)
  bone.updateWorldMatrix(false, true)
}

// Two-link leg solve for the two short stair flights. Never accumulate an
// adjustment in the clip: restore its local transforms before the next tick.
export function footing(body: Group, root: Group) {
  body.updateMatrixWorld(true)
  const legs = ['l', 'r'].map((s) => {
    const thigh = body.getObjectByName('thigh_' + s)!,
      calf = body.getObjectByName('calf_' + s)!
    const foot = body.getObjectByName('foot_' + s)!,
      ball = body.getObjectByName('ball_' + s)!
    const rest = foot.getWorldQuaternion(new Quaternion())
    return {
      thigh,
      calf,
      foot,
      ball,
      rest,
      toe: ball.quaternion.clone(),
      upper: calf.position.length() * body.scale.y,
      lower: foot.position.length() * body.scale.y,
      save: [thigh, calf, foot, ball].map((bone) => ({
        bone,
        q: new Quaternion(),
      })),
    }
  })
  let applied = false
  function reset() {
    if (!applied) return
    body.position.set(0, 0, 0)
    for (const leg of legs)
      for (const { bone, q } of leg.save) bone.quaternion.copy(q)
    applied = false
  }
  function plant(moving = 1, motion?: StairPose) {
    const p = root.position
    const {
      exterior: outside,
      weight,
      stride: run,
      index,
    } = motion ?? gaitAt(p.x, p.z)
    const cross = motion?.crossBlend ?? 0,
      sideIndex = motion?.crossIndex ?? 0
    const flight=motion?.flight
    const { steps } = flight ?? (outside ? gangway : companionway)
    if (!weight) return
    applied = true
    const base = flight?.base ?? (outside ? deck.apron : deck.main)
    const rise = flight?.rise ?? ((outside ? deck.main : deck.flight) - base) / steps
    if(flight && 'bottomX' in flight)axis.set(1,0,0)
    else axis.set(outside ? -1 : 0, 0, flight ? 1 : outside ? 0 : -1)
    across.set(Math.abs(axis.z),0,Math.abs(axis.x))
    forward.set(0, 0, -1).applyQuaternion(root.quaternion)
    side.set(-forward.z, 0, forward.x)
    // Plant alternate feet on even and odd treads. The swing clears the lip
    // before moving forward. Reversing direction retraces the same arc.
    const level = clamp(motion?.support ?? Math.round(index), 0, steps)
    const sideFloor = base + level * rise
    const ordinary = -(0.088 + 0.011 * Math.cos(2 * Math.PI * index))
    const sideHeight =
      sideFloor -
      p.y -
      0.054 -
      0.006 * Math.cos(2 * Math.PI * sideIndex) * moving
    body.position.y = weight * MathUtils.lerp(ordinary, sideHeight, cross)
    // When traversing one tread, put the visible pelvis over its centre.
    // Root navigation and the camera keep following the continuous grade.
    const offsetAxis = (level - index) * run * cross * weight
    centre.copy(p).addScaledVector(axis, offsetAxis)
    body.position.x = offsetAxis * axis.dot(side)
    body.position.z = -offsetAxis * axis.dot(forward)
    const facing = forward.dot(axis),
      lateral = side.dot(axis)
    const toeReach =
      Math.max(0.245 * facing, -0.064 * facing) + 0.068 * Math.abs(lateral)
    // The flight's tangent parent may still hold the previous rendered
    // transform. Read the hip only after refreshing its full ancestor chain.
    root.updateWorldMatrix(true,true)
    for (let i = 0; i < 2; i++) {
      const { save } = legs[i]
      for (const { bone, q } of save) q.copy(bone.quaternion)
      const sign = i === 0 ? -1 : 1
      const step = 2 * Math.floor((index - i) / 2) + i
      const swing = clamp(index - step - 0.5, 0, 1)
      const t = MathUtils.lerp(Math.round(swing), swing, moving)
      const a = clamp(step, 0, steps),
        b = clamp(step + 2, 0, steps)
      const along = (step + 2 * smoothstep(t, 0.273, 0.906) - index) * run
      const mid = clamp(step + 1, 0, steps)
      const elevation =
        a +
        (mid - a) * smoothstep(t, 0, 0.29) +
        (b - mid) * smoothstep(t, 0.28, 0.59)
      const lift = 0.043 * Math.sin(t * Math.PI)
      ankle
        .copy(p)
        .addScaledVector(side, sign * 0.105)
        .addScaledVector(forward, -0.086)
      ankle.addScaledVector(
        axis,
        along - (outside ? 0.031 : 0.066) - side.dot(axis) * sign * 0.105,
      )
      // Along an oblique approach, keep the planted foot at its lateral
      // coordinate on the tread while the pelvis travels diagonally.
      if (motion?.diagonal)
        ankle.addScaledVector(across, along * motion.diagonal)
      ankle.y = base + elevation * rise + 0.109 + lift
      if (cross > 0 && motion) {
        const previous = 2 * Math.floor((sideIndex - i) * 0.5) + i
        const u = clamp(sideIndex - previous - 0.5, 0, 1)
        const stepOffset =
          (previous + 2 * smoothstep(u, 0, 1) - sideIndex) * run
        const forwardSlope = forward.dot(axis)
        // Leave room for both the rotated toe and the outer edge of the sole.
        const stance =
          (outside ? 0.087 : 0.049) * sign * side.dot(axis) -
          0.086 * forwardSlope
        const offset = Math.min(stance, run * 0.5 - 0.005 - toeReach)
        lateralFoot
          .copy(p)
          .addScaledVector(axis, (level - index) * run + offset)
          .addScaledVector(across, stepOffset - 0.086 * forward.dot(across))
        lateralFoot.y =
          sideFloor +
          0.109 +
          0.061 * moving * motion.swingWeight * Math.sin(u * Math.PI) ** 2
        // Lift before shifting to a higher tread. On the way down move the
        // foot clear of the riser before lowering it into contact.
        const up = lateralFoot.y > ankle.y
        const y = MathUtils.lerp(
          ankle.y,
          lateralFoot.y,
          up ? smoothstep(cross, 0, 0.35) : smoothstep(cross, 0.69, 1),
        )
        ankle.lerp(lateralFoot, smoothstep(cross, 0.28, 0.7))
        ankle.y = y
      }
      // Targets generated on the stair axes can swap legs when the torso
      // turns. Project into the current pelvis frame before solving IK.
      relative.subVectors(ankle, centre)
      const desired = sign * relative.dot(side)
      const minimum = 0.084 - cross * (outside ? 0 : 0.035)
      const stance = clamp(desired, minimum, 0.124) * sign
      let distance = relative.dot(forward)
      // Keep the original support level wherever the slope allows it.
      if (Math.abs(facing) > 0.58) {
        const aligned = (relative.dot(axis) - lateral * stance) / facing
        distance = MathUtils.lerp(
          distance,
          aligned,
          smoothstep(Math.abs(facing), 0.58, 0.84),
        )
      }
      distance = clamp(distance, -0.445, 0.33)
      const targetY = ankle.y
      const floorIndex = clamp(
        Math.floor((targetY - base - 0.103) / rise),
        0,
        steps,
      )
      if (floorIndex < steps && Math.abs(facing) > 0.05) {
        const limit = (floorIndex - index + 0.5) * run - toeReach - 0.003
        const excess = offsetAxis + distance * facing + stance * lateral - limit
        if (excess > 0)
          distance = clamp(distance - excess / facing, -0.45, 0.33)
      }
      ankle
        .copy(centre)
        .addScaledVector(side, stance)
        .addScaledVector(forward, distance)
      let reach = relative.subVectors(ankle, p).dot(axis) + toeReach
      // Near a side-on turn, adjusting along the toe would involve a
      // division by almost zero. Draw back within the width of the shoe.
      const over = reach - (floorIndex - index + 0.5) * run + 0.003
      if (over > 0 && floorIndex < steps && Math.abs(facing) < 0.32) {
        const correction = Math.min(over, Math.max(0, Math.abs(stance) - 0.028))
        ankle.addScaledVector(axis, -correction)
        reach -= correction
      }
      const high = clamp(Math.round(index + reach / run), 0, steps)
      ankle.y = Math.max(targetY, base + high * rise + 0.108)
      solveLeg(legs[i], sign, weight)
    }
  }
  // The target has a feasible side and support level. Solve the bend
  // independently so a knee constraint never drags a planted foot.
  function solveLeg(leg: (typeof legs)[number], sign: number, weight: number) {
    const { thigh, calf, foot, ball, upper, lower, rest, toe, save } = leg
    hip.setFromMatrixPosition(thigh.matrixWorld)
    const reach = upper + lower - 0.002
    // Protect the tread coordinate when the lowering foot is beyond
    // full extension. Clamping the diagonal distance would pull its
    // toe forward into the next vertical riser.
    const horizontal = (hip.x - ankle.x) ** 2 + (hip.z - ankle.z) ** 2
    ankle.y = Math.max(
      ankle.y,
      hip.y - Math.sqrt(Math.max(0, reach * reach - horizontal)),
    )
    dir.subVectors(ankle, hip)
    const d = clamp(dir.length(), 0.11, reach)
    dir.normalize()
    const projection = (upper * upper - lower * lower + d * d) / (2 * d)
    pole.copy(forward).addScaledVector(side, 0.09 * sign)
    pole.addScaledVector(dir, -pole.dot(dir)).normalize()
    const bend = Math.sqrt(Math.max(0, upper * upper - projection * projection))
    knee.copy(hip).addScaledVector(dir, projection)
    if (bend > 0.0001) {
      // Restrict the knee on its analytic bend circle. Sliding the joint
      // sideways after solving would break the thigh and shin lengths.
      perp.copy(side).multiplyScalar(sign)
      const halfSpace = relative.subVectors(knee, centre).dot(perp)
      perp.addScaledVector(dir, -perp.dot(dir))
      const width = perp.length()
      if (width > 0.0001) {
        perp.multiplyScalar(1 / width)
        const minimum = clamp((0.077 - halfSpace) / (bend * width), -0.95, 0.95)
        const actual = pole.dot(perp)
        if (actual < minimum) {
          pole.addScaledVector(perp, -actual).normalize()
          pole
            .multiplyScalar(Math.sqrt(1 - minimum * minimum))
            .addScaledVector(perp, minimum)
        }
      }
    }
    knee.addScaledVector(pole, bend)
    pointBone(thigh, calf, hip, knee)
    pointBone(calf, foot, knee, ankle)
    calf.getWorldQuaternion(parent)
    foot.quaternion
      .copy(parent.invert())
      .multiply(root.quaternion)
      .multiply(rest)
    ball.quaternion.copy(toe)
    if (weight < 1)
      for (const { bone, q } of save) bone.quaternion.slerp(q, 1 - weight)
  }
  return { plant, reset }
}

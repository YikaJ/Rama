import { acting } from './performance'
import { maintenance } from './service'
import type { SuitSource } from './evaRig'
import * as T from 'three'
import { vec } from './fabric'
import { astronaut, pickupFrame, target, poseTarget, type Target } from './suit'
import { serviceRib, tether, grip, leadAnchor, safetyAnchor, pitch } from './worksite'
import { clamp, ease, type OpeningClock } from './sequence'

const settleGaze = (s: number) => ease(s, 89.63, 90.56) * (1 - ease(s, 93, 93.6))
const mix = T.MathUtils.lerp
const rot = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
function at(goal: Target, p: T.Vector3, grasp: number, rx = 0, ry = 0, rz = 0) {
  return poseTarget(goal, p.x, p.y, p.z, grasp, rx, ry, rz)
}
function blend(goal: Target, p: T.Vector3, alpha: number, q: T.Quaternion, curl: number) {
  goal.p.lerp(p, alpha)
  goal.q.slerp(q, alpha)
  goal.curl = mix(goal.curl, curl, alpha)
}
const arch = (amount: number) => Math.sin(clamp(amount) * Math.PI)
function climb(goal: Target, s: number, from: number, to: number, v: number) {
  const step = ease(v, 0.05, 0.96),
    swing = arch(step)
  const p = grip(s, from + (to - from) * step)
  p.z += swing * 0.126
  p.x += s * 0.028 * swing
  at(goal, p, 1 - 0.89 * arch(v), -0.05 - swing * 0.21, s * 0.048, -s * 0.135)
}
// At an integer rung the upper hand and opposite upper foot are
// planted. Only the trailing pair changes sockets on the next stroke.
function gait(level: number, lead: boolean, i: number) {
  const k = Math.floor(level),
    phase = level - k
  const high = (k % 2 === 0) === (lead ? i === 0 : i === 1)
  const hand = target()
  const s = i ? 1 : -1
  climb(hand, s, k + (high ? 3 : 2), k + (high ? 3 : 4), high ? 0 : ease(phase, 0, 0.88))
  const step = high ? ease(phase, 0.08, 1) : 0
  const ankle = vec(
    s * 0.235,
    (k + (high ? -3 + 2 * step : -2)) * pitch + (i ? (lead ? 0.182 : 0.177) : lead ? 0.204 : 0.199),
    0.351 + 0.128 * arch(step),
  )
  return { hand, ankle, step }
}
function copyHand(v: Target, p: Target) {
  v.p.copy(p.p)
  v.q.copy(p.q)
  v.curl = p.curl
  v.point = p.point
  v.wrap = p.wrap
  v.meet = p.meet
  v.clasp = p.clasp
}
export function cast(source: SuitSource) {
  const stage = new T.Group()
  const hero = astronaut(true, source),
    partner = astronaut(false, source),
    rib = serviceRib()
  const service = maintenance()
  stage.add(service.group)
  const rope = tether('Zhu · lifeline', 0.0125),
    line = tether('partner · lifeline', 0.01)
  const left = target(),
    right = target(),
    black = target(),
    other = target()
  const hip = hero.trunk.position,
    lead = partner.trunk.position
  const safety = vec(),
    buddy = vec(),
    boot = vec(),
    pack = vec()
  const guide = vec(),
    pickup = pickupFrame()
  stage.add(rib.g, hero.root, partner.root, line.mesh, rope.mesh)
  const stepPoint = vec(),
    anchor = grip(-1, 6)
  const light = new T.PointLight(0xff9c46, 1.1, 4.8, 2)
  light.position.set(1.38, 0.4, 0.42)
  stage.add(light)
  function animate(clock: OpeningClock) {
    const t = clock.time,
      f = clock.real,
      shot = clock.shot
    stage.visible = t >= 7 && t < 53 && !(t >= 33 && t < 41)
    if (!stage.visible) return
    partner.root.visible = rib.g.visible = line.mesh.visible = true
    const detach = rib.update(t)
    service.group.visible = true
    service.update(clock)
    const breath = 0.009 * Math.sin(f * 2.33) + 0.004 * Math.cos(f * 4.79)
    const push = clock.action(3, 0.71)
    const assist =
      0.226 * ease(clock.action(3, 1.1), 0.23, 1) +
      0.774 * ease(t, 22.65, 23.746) * clock.action(3, 1.264)
    const recovery = t >= 41
    const sec = clock.timecode
    const play = acting(clock)
    const afterHit = Math.max(0, (t >= 41 ? 77 : sec) - 66)
    const recoveryReady = ease(t, 41, 42.14)
    // Once the black glove catches the next rung, the whole body sweeps
    // about the loaded shoulder. Both boots remain passive in body space.
    const caught = ease(t, 23.26, 24.09)
    const swing = ease(sec, 63.72, 67.14)
    const settle = ease(sec, 66.59, 69.52)
    const reachBack = ease(sec, 67.38, 71.29)
    const contact = ease(sec, 65.945, 66.21)
    const climbSteps = clock.climbing
    const h =
      -11 +
      ease(sec, 17.34, 19.58) +
      ease(sec, 20.05, 22.34) +
      ease(t, 10.46, 11.15) +
      climbSteps +
      3 * ease(t, 17.82, 21.79)
    // The lead clears each next rung before the waiting player can reach it.
    // If the player lingers the partner stops at the next safe station.
    const leadStrokes = clock.action(0, 1.21) + clock.action(1, 1.21) + clock.action(2, 1.21)
    const u =
      -4 + ease(sec, 16.93, 18.66) + ease(sec, 19.03, 20.96) + ease(t, 10.55, 12.04) + leadStrokes
    const sway = 0.026 * Math.sin(Math.PI * h)
    const away = ease(t, 20.82, 22.22) * (1 - assist)

    const crewPOV = (t >= 11.17 && shot <= 10) || shot >= 17
    hero.hands[1].pressure = ease(t, 50.27, 50.422)
    hero.showSuit(!crewPOV, (shot === 3 && sec >= 17.36) || (shot === 14 && t > 31.1))
    partner.showSuit(
      true,
      (shot === 3 && sec >= 17.36) || shot === 5 || shot === 14 || shot === 18 || shot === 17,
    )
    // The lead stops to inspect the bracket, so the player closes the
    // distance only after the cut into the helmet. Separate lateral lanes
    // and depth offsets keep the boots outside the second worker's visor.
    const side = ease(t, 17.49, 20.96)
    const reachUp = ease(t, 20.82, 22.19)
    const windUp = ease(t, 20.85, 22.28)
    lead.set(
      -0.07 + 0.026 * Math.sin(u * Math.PI) - 0.074 * side - 0.128 * windUp,
      pitch * u - 0.012 - 0.044 * away + 0.241 * assist,
      0.661 + 0.015 * Math.sin(u * 2.8) + 0.144 * away + breath * 0.32,
    )
    partner.trunk.rotation.set(
      -0.328 + 0.31 * away + 0.129 * assist + 0.134 * play.shoulders - 0.046 * play.testLoad,
      -0.049 + 0.131 * away - 0.284 * play.shoulders,
      0.022 - 0.13 * windUp - 0.08 * assist,
      'YXZ',
    )
    // Keep the shoulder below the new grip. Momentum from the boost is
    // arrested there first. Hips follow, and the boots last.
    const pendulum = rot(
      -0.053 - 0.14 * swing + 0.105 * settle,
      -0.065 - 0.041 * swing + 0.253 * settle,
      -0.374 + 1.041 * swing - 0.871 * settle,
    )
    const shoulder = anchor
      .clone()
      .add(
        vec(
          -0.117 - 0.174 * swing + 0.241 * settle,
          -0.502 - 0.144 * swing + 0.077 * settle,
          0.404 + 0.04 * swing - 0.093 * settle,
        ),
      )
    const hanging = vec(0.239, -0.459, 0).applyQuaternion(pendulum).add(shoulder)
    lead.lerp(hanging, caught)
    partner.trunk.quaternion.slerp(pendulum, caught)
    partner.head.rotation.set(
      -0.103 +
        0.14 * away -
        0.54 * reachBack -
        0.403 * play.partnerGlance -
        0.209 * play.lampDip +
        0.191 * play.testLoad,
      0.163 - 0.942 * reachBack - 1.27 * play.partnerGlance - 0.322 * play.testLoad,
      -0.052 - 0.126 * play.partnerGlance - 0.18 * play.hesitation + 0.16 * play.testLoad,
    )
    const strain = ease(sec, 59.67, 62.12) * (1 - ease(sec, 65.61, 66.92))
    partner.head.rotation.x += 0.423 * strain
    partner.head.rotation.y += 0.376 * strain
    if (recovery) {
      const turnBack = ease(t, 34.87, 41.436)
      lead.lerp(vec(-0.387, 0.955, 0.547), turnBack)
      partner.trunk.quaternion.slerp(rot(-0.015, -1.56, -0.749), turnBack)
      partner.head.rotation.set(
        -0.48 - 0.176 * play.relief + 0.119 * play.reprise,
        -0.522 + 0.132 * play.reprise,
        -0.034 + 0.15 * play.reprise,
      )
    }
    const catching = clock.action(4, 0.43)
    const rescue = ease(t, 50.43, 52.41)
    const reached = ease(t, 49.67, 50.23)
    // Before the strike the right hand carries the load while the left
    // reaches for the pack. Only the lower worker departs after contact.
    hip.set(
      0.059 + sway + 0.238 * side + 0.089 * reachUp - 0.087 * push,
      pitch * h - 0.012 + 0.354 * reachUp + 0.256 * push,
      0.635 + 0.013 * side + breath + 0.172 * reachUp + 0.026 * push,
    )
    hero.trunk.rotation.set(
      -0.312 + 0.12 * side + 0.115 * reachUp,
      0.137 * side,
      0.025 * sway - 0.109 * side + 0.079 * push,
      'YXZ',
    )
    const lean = ease(t, 23.9, 24.93)
    hero.trunk.rotation.x += 0.221 * lean
    hero.head.rotation.set(
      0.11 * reachUp - 0.08 * lean + 0.39 * play.query - 0.316 * play.toPipe,
      0.27 * reachUp + 0.945 * play.query - 0.637 * play.toPipe,
      -0.13 * play.query + 0.084 * play.toPipe,
    )
    const check = ease(t, 10.92, 11.54) * (1 - ease(t, 12.67, 12.97))
    hip.x += 0.219 * check
    hero.trunk.rotation.z -= 0.114 * check
    hero.trunk.rotation.y += 0.183 * play.query - 0.114 * play.toPipe
    if (t >= 26) {
      // 3.24 m of free movement, a short damped arrest and a small recoil.
      // The camera can continue travelling for as long as the shot requires.
      const coast = Math.min(afterHit, 2.63)
      const braking = clamp((afterHit - 2.63) / 0.68)
      const recoil = Math.max(0, afterHit - 3.31)
      const travel = (coast + 0.68 * (braking - 0.5 * braking * braking)) / 2.97
      const stop = 0.058 * (1 - Math.exp(-2.4 * recoil) * Math.cos(4.7 * recoil))
      const still = ease(afterHit, 2.72, 9.8)
      const slide = ease(afterHit, 0, 3.51)
      const sway = ease(afterHit, 0, 9.4)
      hip.set(
        0.299 + 0.624 * travel - 0.21 * still,
        -0.03 - 0.398 * travel + 0.108 * still,
        0.846 + breath * (1 - slide) + 3.23 * travel - stop,
      )
      hero.trunk.rotation.set(
        0.144 + 0.233 * slide - 0.316 * still,
        0.137 + 0.98 * slide - 0.462 * still,
        -0.03 - 0.559 * slide + 0.721 * still,
        'YXZ',
      )
      hero.head.rotation.set(
        0.03 - 0.242 * contact + 0.19 * play.recoil,
        0.27 + 0.28 * sway,
        -0.119 * slide - 0.146 * play.recoil,
      )
    }
    if (recovery) {
      const pulling = clock.pulling / 4
      const pullingEase = 1 - (1 - pulling) ** 1.08
      hip.set(
        0.713 - 0.409 * pullingEase + 0.014 * Math.sin(f * 0.76) - 0.115 * rescue,
        -0.32 + 0.375 * pullingEase + 0.011 * Math.sin(f * 1.12) - 0.194 * rescue,
        4.018 - 0.066 * catching - 2.945 * pullingEase + 0.01 * Math.cos(f * 0.94) - 0.256 * rescue,
      )
      hero.trunk.rotation.set(
        0.061 - 0.197 * recoveryReady,
        0.654 * (1 - recoveryReady) - 0.11 + 0.137 * clock.aim,
        0.132 * (1 - rescue),
        'YXZ',
      )
    }
    if (recovery) {
      // After the blackout he has had time to turn around on his planted
      // glove. Keep his visor directed at Zhu until the handoff.
      const gaze = hero
        .local(0.04, 0.752, 0.015)
        .sub(partner.local(0, 0.65, 0.012))
        .applyQuaternion(partner.trunk.quaternion.clone().invert())
        .normalize()
      const down = settleGaze(sec)
      const look = rot(
        clamp(Math.asin(gaze.y) - 0.19 * down, -0.78, 0.59),
        clamp(Math.atan2(-gaze.x, -gaze.z), -1.128, 1.128),
        -0.047 - 0.087 * down + 0.03 * Math.sin(f * 1.55),
      )
      partner.head.quaternion.slerp(look, 1 - ease(sec, 105.35, 107.2))
    }
    safety.copy(hero.local(...hero.loop.toArray()))
    buddy.copy(partner.local(...partner.loop.toArray()))
    line.update(leadAnchor, buddy, 0.126 + 0.039 * away, f * 0.74)
    pack.copy(partner.local(0.064, 0.306, 0.408))
    const slack = recovery ? 0.022 + 0.043 * (1 - catching) : 0.16 * (1 - ease(afterHit, 0, 3)) + 0.011
    rope.update(safetyAnchor, safety, slack, f * 0.95)
    if (t < 17) {
      for (const i of [0, 1]) {
        copyHand(i ? other : black, gait(u, true, i).hand)
        copyHand(i ? right : left, gait(h, false, i).hand)
      }
    } else {
      const take = ease(sec, 48.45, 49.87)
      climb(other, 1, 4, 5, take)
      other.q.multiply(rot(-0.146 * play.hesitation, 0, 0.115 * play.testLoad))
      other.curl -= 0.21 * play.hesitation
      if (t >= 19.7) {
        other.p.copy(detach)
        other.q.copy(rib.loose.quaternion)
        other.curl = 1 - 0.89 * ease(t, 21.58, 21.82)
        blend(
          other,
          partner.local(0.376, 0.47, -0.249),
          ease(t, 21.76, 22.51),
          rot(-0.44, 0.38, -0.57),
          0.32,
        )
      }
      // Alternate yellow handle. The palm falls short until the white glove
      // transfers momentum. Lock the contact before the swing starts.
      const reaching = ease(t, 21.089, 22.483)
      at(black, grip(-1, 5), 1)
      blend(
        black,
        anchor.clone().add(vec(0.044, -0.182 + 0.019 * Math.sin(sec * 4.13), 0.209)),
        reaching,
        rot(-0.25, 0, 0.09),
        0.12,
      )
      blend(black, anchor, caught, rot(0, 0, 0.058), ease(t, 23.83, 24.51))
      copyHand(right, gait(h, false, 1).hand)
      copyHand(left, gait(h, false, 0).hand)
      blend(right, grip(1, 2), ease(t, 22.27, 23.41), rot(-0.041, 0.072, -0.09), 1)
      const open = ease(t, 20.05, 21.71)
      blend(left, hero.local(-0.386, 0.834, -0.34), open, rot(-0.23, 0.11, -0.23), 0.14)
      blend(
        left,
        pack.clone().add(vec(-0.064, -0.211, 0.029)),
        ease(t, 21.57, 22.2),
        rot(-0.18, 0.21, -0.27),
        0.12,
      )
      blend(left, pack, push, partner.trunk.quaternion.clone().multiply(rot(0.05, 0, -0.042)), 0.685)
      blend(left, hero.local(-0.563, 0.518, 0.094), ease(t, 23.81, 24.58), rot(-0.12, 0.16, 0.41), 0.14)
      // Zhu continues to grip the rail until the involuntary contact.
      const search = ease(sec, 63.19, 64.847) * (1 - ease(sec, 65.92, 67.039))
      const flinch = ease(sec, 65.47, 65.99) * (1 - ease(sec, 66.118, 66.74))
      blend(
        other,
        partner.local(
          0.436 + 0.171 * search,
          0.473 + 0.231 * search - 0.139 * flinch,
          -0.218 + 0.172 * flinch,
        ),
        caught,
        rot(-0.4 + 0.291 * search, 0.15, -0.72 + 0.42 * flinch),
        0.27 - 0.21 * search,
      )
      blend(other, partner.local(0.58, 0.047, 0.137), reachBack, rot(-1.57, 0.16, -1.91), 0.24)
    }

    hero.hands[1].touchWeight = 0
    // The left hand remains planted while the right checks the coupling.
    if (t >= 10.87 && t < 13.21) {
      // Hover below the indicated hardware. The index touches the spring
      // switch on the first E edge. The palm moves only on the second.
      const standby = ease(t, 10.87, 11.17) * (1 - ease(t, 12.68, 12.993))
      const reachButton = ease(t, 11.39, 11.615) * (1 - ease(t, 11.98, 12.26))
      const test = clock.serviced(1, 0.245) * (1 - ease(t, 11.967, 12.165))
      const secure = clock.serviced(2, 0.291) * (1 - ease(t, 12.66, 12.91))
      const approach = service.detector.clone().add(vec(0.073, -0.229, 0.14))
      approach.lerp(service.detector.clone().add(vec(0.0555, -0.094, 0.1185)), test)
      blend(right, hero.local(0.512, 0.11, -0.158), standby, rot(-0.612, 0.098, 0.41), 0.329)
      blend(right, approach, reachButton, rot(-0.724, 0.043, 0.07), 0.218)
      right.point = reachButton
      hero.hands[1].touchWeight = ease(test, 0.72, 1) * reachButton
      hero.hands[1].touchPoint.copy(service.detector)
      blend(right, service.palm, secure, rot(-0.518, 0.14, 0.636), 0.386)
      const checking = ease(t, 11.12, 11.43) * (1 - ease(t, 12.47, 12.91))
      blend(
        other,
        partner.local(0.503, 0.443 + 0.106 * Math.sin(clock.world * 0.87), -0.325),
        checking,
        rot(-0.25, -0.21, -0.89),
        0.28,
      )
      partner.head.rotation.y += checking * 0.36
    }
    for (const i of [0, 1]) {
      const s = i ? 1 : -1
      const pose = gait(u, true, i)
      const a = pose.ankle
      const brace = ease(t, 17.47, 19.69)
      a.x -= brace * (i ? 0.353 : 0.171)
      a.z += 0.094 * arch(brace)
      const ankleRot = rot(-0.034 - 0.089 * arch(pose.step), s * 0.094, -s * 0.075)
      const free = ease(t, 20.85, 23.68)
      // No world-space boot target or kick key. A bent knee and the same
      // body rotation drive both soles; contact makes the trailing leg fold.
      const relaxed = vec(
        i ? 0.119 : -0.243,
        i ? -0.652 + 0.036 * contact : -0.57,
        i ? -0.155 - 0.071 * contact : -0.286,
      )
      if (recovery)
        relaxed.lerp(vec(i ? 0.123 : -0.18, i ? -0.65 : -0.76, i ? -0.201 : -0.18), ease(t, 41.4, 47.7))
      const foot = relaxed.applyQuaternion(partner.trunk.quaternion).add(lead)
      a.lerp(foot, free)
      ankleRot.slerp(
        partner.trunk.quaternion.clone().multiply(rot(-0.094 - 0.124 * contact, s * 0.106, 0.06 * s)),
        free,
      )
      if (i) boot.copy(a)
      partner.leg(i, a, ankleRot)
    }
    if (t < 26) {
      for (const i of [0, 1]) {
        const foot = gait(h, false, i)
        foot.ankle.x += side * 0.168
        foot.ankle.lerp(hero.local((i ? 1 : -1) * 0.27, -0.691, -0.254), ease(reachUp, 0, 0.61))
        hero.leg(i, foot.ankle, rot(-0.03 - 0.093 * arch(foot.step), 0.087 * (i ? 1 : -1), 0))
      }
    } else if (!recovery) {
      const fly = ease(afterHit, 0, 1.45)
      const coast = ease(afterHit, 0.65, 4.22)
      const react = ease(afterHit, 0, 0.22)
      const float = ease(afterHit, 2.11, 10.28)
      blend(
        left,
        hero.local(
          -0.563 - 0.056 * fly + 0.152 * coast + 0.176 * float,
          0.518 + 0.311 * fly - 0.172 * coast - 0.2 * float,
          0.094 - 0.344 * fly - 0.173 * coast - 0.178 * float,
        ),
        react,
        hero.trunk.quaternion.clone().multiply(rot(-0.22, -0.322, 0.44 + fly * 0.68)),
        0.172 + 0.277 * coast,
      )
      blend(
        right,
        hero.local(
          0.144 + 0.353 * fly + 0.097 * float,
          0.521 + 0.298 * fly - 0.562 * coast - 0.298 * float,
          -0.583 + 0.271 * fly + 0.141 * float,
        ),
        react,
        hero.trunk.quaternion.clone().multiply(rot(-0.25, 0.15, -0.06 - 0.86 * fly)),
        0.13 + 0.312 * coast,
      )
      for (const i of [0, 1]) {
        const s = i ? 1 : -1
        const p = hero.local(
          s * (0.27 + 0.077 * fly - 0.172 * coast),
          -0.691 + 0.062 * fly * s - 0.039 * coast + 0.048 * s * float,
          -0.254 + 0.215 * fly + 0.165 * s * fly - 0.155 * coast + 0.148 * float,
        )
        hero.leg(
          i,
          p,
          hero.trunk.quaternion
            .clone()
            .multiply(
              rot(-0.03 - 0.22 * fly - 0.271 * s * float, 0.087 * s + 0.14 * s * fly, -0.112 * s * fly),
            ),
        )
      }
    }
    if (recovery) {
      // One live cable with a real reel, fixed anchor and sewn attachment.
      // The grip follows arc-length stations. Only the unloaded hand sweeps
      // outwards as the other draws in, so the two wrists never cross.
      const handStretch = ease(t, 41.91, 43.18)
      const phase =
        clock.action(5, 1.12) - clock.action(6, 1.12) + clock.action(7, 1.12) - clock.action(8, 1.12)
      const direction = vec().subVectors(safety, safetyAnchor).normalize()
      const L = rope.fromBelt(0.437 - 0.25 * phase)
      const R = rope.fromBelt(0.19 + 0.247 * phase)
      for (const [i, hand] of [left, right].entries()) {
        const s = i ? 1 : -1
        const moving = i
          ? clock.progress === 6 || clock.progress === 8
          : clock.progress === 7 || clock.progress === 9
        const open = moving ? arch(phase) : 0
        const target = i ? R : L
        const off = (i ? 0.018 : -0.013) * (1 - catching)
        const finger = vec(-s, 0.391, -0.447)
        finger.addScaledVector(direction, -direction.dot(finger)).normalize()
        const knuckles = direction.clone().multiplyScalar(-s)
        const normal = vec().crossVectors(knuckles, finger).normalize()
        const turn = new T.Quaternion().setFromRotationMatrix(
          new T.Matrix4().makeBasis(knuckles, finger, normal),
        )
        const p = target.clone().add(vec(s * 0.285 * open, open * 0.079, open * 0.072))
        if (!i) p.x += 0.451 * clock.offset - 0.12 * clock.missed + off
        at(hand, hero.local(s * 0.434, 0.215, -0.118), 0.28, -0.67, 0.11, 0.025)
        const amount = i ? ease(t, 44.73, 45.15) : handStretch
        blend(hand, p, amount, turn, (i ? 1 : mix(0.121, 1, catching)) - 0.812 * open)
        hand.wrap = amount * (1 - 0.44 * open)
      }
      guide.copy(clock.progress >= 5 && clock.progress % 2 === 1 ? R : L)
      const reachIn = ease(t, 49.02, 50.122)
      pickup.place(rescue)
      blend(right, pickup.reach, reachIn, pickup.offer, 0.389 + 0.346 * ease(t, 50.21, 50.94))
      right.wrap *= 1 - reachIn
      right.meet = reachIn
      // Wait for Zhu's hand to pass, make palm contact, then close fingers.
      const offer = ease(sec, 86.6, 88.41) * (1 - ease(sec, 96.9, 99.21))
      const signal = ease(sec, 89.56, 90.321) * (1 - ease(sec, 91.15, 91.626))
      blend(
        other,
        vec(0.077 + 0.112 * signal, 1.116 - 0.308 * signal, 1.369 - 0.104 * signal),
        offer,
        rot(-1.98, -0.184, -0.616),
        0.183 + 0.13 * Math.sin(f * 3.87),
      )
      const ready = ease(t, 45.46, 48.67)
      blend(other, vec(-0.047, 0.987, 1.087), ready, pickup.catchHand, 0.146)
      const land = pickup.palm
        .clone()
        .addScaledVector(pickup.normal, 0.107 * (1 - ease(t, 50.099, 50.439)))
      blend(other, land, reached, pickup.catchHand, 0.061)
      other.meet = ease(t, 49.46, 50.22)
      other.clasp = ease(t, 49.872, 50.427)
      const freeLeft = ease(t, 48.43, 49.24)
      const wall = ease(t, 49.38, 51.33)
      left.wrap *= 1 - freeLeft
      blend(left, hero.local(-0.515, 0.234, -0.31), freeLeft, rot(-0.22, -0.29, 0.18), 0.24)
      blend(left, grip(-1, 0), wall, rot(0, 0, 0.18), ease(t, 50.89, 51.27))
    }
    partner.arm(0, black)
    partner.arm(1, other)
    const insert = shot >= 6 && shot <= 8
    hero.arm(0, left, !insert)
    hero.arm(1, right, !insert)
    const hint = clock.cue
    if (hint?.kind === 'focus' || hint?.kind === 'secure') stepPoint.copy(service.handle)
    else if (hint?.kind === 'inspect') stepPoint.copy(service.detector)
    else if (hint?.kind === 'climb') {
      stepPoint.copy(grip(hint.step === 1 ? 1 : -1, -4 + hint.step))
    } else if (hint?.kind === 'support') stepPoint.copy(pack)
    else if (hint?.kind === 'haul') rope.fromBelt(0.312, stepPoint)
    else stepPoint.copy(guide)
  }
  return {
    stage,
    hero,
    partner,
    service,
    rib,
    rope,
    line,
    pickup,
    stepPoint,
    pack,
    guide,
    boot,
    hip,
    lead,
    safety,
    animate,
    anchor,
    left,
    right,
    black,
    other,
  }
}
export type Cast = ReturnType<typeof cast>

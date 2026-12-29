import * as T from 'three'
import { pointBone } from '../models/footing'
import { spiral, stairs, ramp } from './floor'
import type { Stage } from './sets'
import { mannequin } from '../models/mannequin'
import { mat as m, Kit } from '../opening/fabric'
import { sign } from '../models/sign'
import { group } from '../rama/kit'

// Keep the boarding rig and all three original clips. Hard accessories
// follow rigid sockets; they never pull on or rescale a skinned limb.
export async function crewmate(parent: T.Group, index: number) {
  const rig = mannequin()
  const frame = group(parent)
  await rig.mount(frame)
  const base = rig.root,
    accent = [0xd8d8cf, 0x598289, 0xc28857, 0x8b5852][index]
  const stripe = index === 0 ? m.orange : m.ivory
  base.traverse((o) => {
    if (!(o instanceof T.SkinnedMesh)) return
    o.castShadow = true
    const mat = o.material as T.MeshStandardMaterial
    mat.transparent = false
    if (mat.name !== 'M_Main') return
    const coords = o.geometry.attributes.position,
      colors = new Float32Array(coords.count * 3)
    const shade = new T.Color()
    for (let i = 0; i < coords.count; i++) {
      const y = coords.getY(i),
        x = Math.abs(coords.getX(i))
      const c =
        y < 0.19 || x > 0.76 ? 0x293442 : y < 1.04 ? 0x465668 : y > 1.47 && x < 0.16 ? 0xd0d0c8 : accent
      shade.set(c).toArray(colors, i * 3)
    }
    o.geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    mat.vertexColors = true
    mat.color.set(0xffffff)
    mat.roughness = 0.69
  })
  const gear = new Kit()
  gear.pill(m.deep, [0, 1.213, 0.191], [0.354, 0.465, 0.177], 0.04)
  gear.pill(stripe, [0, 1.22, 0.275], [0.289, 0.378, 0.051], 0.02)
  gear.pill(m.rubber, [0, 1.245, 0.303], [0.237, 0.18, 0.014])
  gear.pill(m.steel, [0, 1.145, 0.315], [0.26, 0.092, 0.034])
  gear.box(m.cyan, [0, 1.119, 0.337], [0.078, 0.009, 0.005])
  for (const s of [-1, 1]) {
    gear.box(m.metallic, [s * 0.166, 1.17, 0.254], [0.024, 0.198, 0.051])
    gear.pipe(
      m.black,
      [
        [s * 0.127, 1.084, 0.131],
        [s * 0.161, 1.194, -0.057],
        [s * 0.156, 1.337, -0.106],
        [s * 0.129, 1.446, -0.039],
        [s * 0.127, 1.45, 0.091],
        [s * 0.126, 1.34, 0.192],
      ],
      0.029,
    )
    gear.pill(m.metallic, [s * 0.151, 1.32, -0.119], [0.069, 0.049, 0.037], 0.005)
  }
  const pack = gear.build('B')
  sign(pack, 'B / 0' + (index + 1), 0.159, 0.046, [0, 1.264, 0.313])
  const helm = new Kit()
  helm.ball(index === 0 ? m.ivory : m.steel, [0, 1.61, 0], [0.157, 0.184, 0.166], 30, 19)
  helm.ball(m.glass, [0, 1.619, -0.088], [0.156, 0.138, 0.134], 30, 19)
  helm.ring(m.steel, [0, 1.467, 0], 0.115, 0.024)
  for (const s of [-1, 1]) {
    helm.pill(stripe, [s * 0.146, 1.582, 0.014], [0.048, 0.16, 0.151], 0.017)
    helm.box(m.cyan, [s * 0.148, 1.603, -0.066], [0.033, 0.044, 0.008])
  }
  helm.ring(m.rubber, [0, 1.45, 0], 0.138, 0.034)
  helm.ring(m.metallic, [0, 1.479, 0], 0.133, 0.019)
  const mask = helm.build('work helmet')
  base.add(pack, mask)
  base.updateMatrixWorld(true)
  base.getObjectByName('Head')!.attach(mask)
  base.getObjectByName('spine_03')!.attach(pack)
  const legs = ['l', 'r'].map((side) =>
    ['thigh_', 'calf_', 'foot_', 'ball_'].map((j) => base.getObjectByName(j + side)!),
  )
  const from = new T.Vector3(),
    to = new T.Vector3()
  function sit() {
    base.updateMatrixWorld(true)
    // IK runs after the idle clip. Keep the thighs clear of the seat and
    // let the weight of each leg drop vertically from the knee.
    for (const [thigh, calf, foot, ball] of legs) {
      for (const [bone, child, y, z] of [
        [thigh, calf, -0.05, -1],
        [calf, foot, -1, -0.03],
        [foot, ball, -0.32, -1],
      ] as const) {
        bone.getWorldPosition(from)
        to.set(0, y, z).applyQuaternion(base.quaternion).add(from)
        pointBone(bone, child, from, to)
      }
    }
  }
  const head = base.getObjectByName('Head')!
  function bend(on: boolean) {
    const a = spiral(on ? base.position.z : 4)
    frame.position.set(a.x, 0, a.z)
    frame.rotation.y = a.yaw
  }
  return { rig, mask, pack, base, sit, head, bend }
}
export async function crew(scene: T.Scene) {
  const root = group(scene)
  const [hero, partner, brown, fu] = await Promise.all([0, 1, 2, 3].map((i) => crewmate(root, i)))
  const book = new Kit()
  book.pill(m.teal, [0, 0.93, -3.465], [0.305, 0.382, 0.075], 0.011)
  book.box(m.worn, [0, 0.931, -3.51], [0.271, 0.344, 0.016])
  book.ball(m.steel, [0, 0.896, -3.522], [0.091, 0.091, 0.015])
  const guide = book.build('地球百科指南')
  sign(guide, '地球百科指南', 0.231, 0.048, [0, 1.018, -3.524], [0, Math.PI, 0], '#243445')
  root.add(guide)
  const [arm, forearm, hand] = ['upperarm_r', 'lowerarm_r', 'hand_r'].map(
    (n) => hero.base.getObjectByName(n)!,
  )
  const from = new T.Vector3(),
    joint = from.clone(),
    goal = from.clone(),
    pole = from.clone(),
    axis = from.clone()
  function handhold(weight: number) {
    hero.base.updateMatrixWorld(true)
    arm.getWorldPosition(from)
    hand.getWorldPosition(goal).lerp(pole.set(0.295, 1.083, -1.253), weight)
    const upper = forearm.position.length() * arm.getWorldScale(pole).x
    const lower = hand.position.length() * forearm.getWorldScale(pole).x
    const d = Math.min(upper + lower - 0.001, from.distanceTo(goal))
    axis.subVectors(goal, from).normalize()
    pole.set(1, -1, 0.26)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    const a = (upper * upper - lower * lower + d * d) / (2 * d)
    joint
      .copy(from)
      .addScaledVector(axis, a)
      .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - a * a)))
    pointBone(arm, forearm, from, joint)
    pointBone(forearm, hand, joint, goal)
  }
  function place(room: string, shot: string) {
    root.visible = room !== 'office'
    const patrol = shot === 'patrol',
      home = room === 'home',
      past = shot === 'child' || shot === 'book'
    guide.visible = past
    hero.base.visible =
      !shot || shot === 'arch' || shot === 'track' || shot === 'rings' || room === 'lift'
    hero.pack.visible = !home
    hero.mask.visible = room === 'magnet' || room === 'coil'
    partner.base.visible = room === 'magnet' || room === 'coil'
    if (room !== 'coil') partner.base.position.set(-2.62, 0, -3)
    else if (
      !shot ||
      shot === 'pulse' ||
      shot === 'lock' ||
      (shot === 'rings' && hero.base.position.z > 4)
    )
      partner.base.position.set(-0.94, -0.232, 3.42)
    if (room !== 'coil') {
      partner.bend(false)
      hero.bend(false)
    }
    partner.base.rotation.y = room === 'coil' ? -2.83 : -2.31
    for (const [i, npc] of [brown, fu].entries()) {
      npc.base.visible = home || patrol || past
      npc.pack.visible = npc.mask.visible = patrol
      npc.base.position.set(
        patrol ? (i ? 0.61 : -0.62) : i ? 1.65 : -0.94,
        home ? -0.31 : 0,
        patrol ? -4.02 : -1.61,
      )
      npc.base.rotation.y = patrol ? Math.PI : i ? 1.56 : -1.58
      npc.base.scale.setScalar(past ? (i ? 0.925 : 0.74) : 1)
      if (past) {
        npc.base.position.set(i ? -0.49 : 0, 0, -3.3)
        npc.base.rotation.y = i ? -1.04 : 0
      }
    }
  }
  return {
    hero,
    place,
    partner,
    idle(dt: number, s: Stage, onCoil: boolean) {
      if (['cabin', 'rise', 'bar', 'grip', 'tumble'].includes(s.shot)) {
        const free = s.shot === 'tumble' ? T.MathUtils.smoothstep(s.u, 0, 0.79) : 0
        const caught = s.shot === 'grip' ? T.MathUtils.smootherstep(s.u, 0, 0.27) : 0
        hero.base.position.set(-0.09 - 0.24 * free, free * 0.56, -0.858 + free * 0.89)
        hero.base.rotation.z = free * 0.34
        hero.rig.shadow.visible = !free
        if (caught) handhold(caught)
      } else {
        hero.base.rotation.z = 0
        hero.rig.shadow.visible = true
      }

      const onStairs = onCoil
      hero.bend(onStairs)
      for (const npc of [partner, brown, fu])
        if (npc.base.visible) {
          if (npc === partner && onStairs && !s.shot) {
            const q = npc.base.position,
              player = hero.base.position
            const last = q.z
            if (Math.abs(player.x - q.x) > 0.73) {
              q.z = T.MathUtils.damp(q.z, Math.min(3.42, player.z + 3), 2.9, dt)
            }
            q.y = -ramp(q.z) * stairs.rise
            if (player.z < 1.8) npc.base.rotation.y = T.MathUtils.damp(npc.base.rotation.y, 0, 3.1, dt)
            npc.bend(false)
            npc.rig.update(dt, dt ? Math.abs(q.z - last) / dt : 0, {
              dx: 0,
              dz: q.z - last,
              flight: stairs,
            })
          } else npc.rig.update(dt, 0)
          if (npc === partner) npc.bend(onStairs)
          if (!npc.mask.visible && !guide.visible) npc.sit()
          if (guide.visible) {
            for (const side of ['l', 'r']) {
              const sign = side === 'l' ? -1 : 1
              const upper = npc.base.getObjectByName('upperarm_' + side)!,
                lower = npc.base.getObjectByName('lowerarm_' + side)!,
                hand = npc.base.getObjectByName('hand_' + side)!
              npc.base.updateMatrixWorld(true)
              const mother = npc === fu
              upper.getWorldPosition(from)
              goal.set(
                mother ? -0.225 : sign * 0.138,
                mother ? 1.17 : 0.821,
                mother ? -3.31 + sign * 0.198 : -3.349,
              )
              pointBone(upper, lower, from, goal)
              lower.getWorldPosition(from)
              goal.set(
                mother ? -0.12 : sign * 0.133,
                mother ? 1.014 : 0.902,
                mother ? -3.31 + sign * 0.162 : -3.474,
              )
              pointBone(lower, hand, from, goal)
            }
          }
          npc.head.rotateY(Math.sin(s.t * 1.36) * 0.086)
          npc.head.rotateX(Math.cos(s.t * 1.61) * 0.044)
        }
    },
  }
}

// Store the same pressure suits seen in the prologue, in a neutral pose.
// The scene prewarms them before the locker becomes reachable.
export async function reserveRack() {
  const [{ loadSuit }, { astronaut, poseTarget, target }] = await Promise.all([
    import('../opening/evaRig'),
    import('../opening/suit'),
  ])
  const source = await loadSuit()
  const rack = new T.Group()
  for (const side of [-1, 1]) {
    const suit = astronaut(side === 1, source)
    suit.root.position.set(side * 0.51, -3.632, -9.573)
    suit.root.rotation.y = Math.PI
    for (const i of [0, 1]) {
      const sign = i ? 1 : -1
      suit.leg(i, new T.Vector3(0.143 * sign, -0.874, 0), new T.Quaternion())
      suit.arm(i, poseTarget(target(), 0.299 * sign, -0.215, -0.159, 0.4, Math.PI, 0, -sign * 0.2))
    }
    suit.showSuit(true, true)
    rack.add(suit.root)
  }
  rack.visible = false
  return rack
}

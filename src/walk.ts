import * as T from 'three'
import type { Protagonist } from './models/mannequin'
import { hall, galleryX, logStation, shutterX } from './models/gallery'
import { quay } from './models/structure'
import { DoorActuator } from './models/ferry/passageDoors'
import {
  radius,
  runSpeed,
  walkSpeed,
  type Clearances,
} from './models/ferry/layout'
import { focusClock, focusRate } from './models/ferry/focus'
import { focusRim } from './models/ferry/caseEffects'
import { boardingHud } from './boardingHud'
import { caseAudio } from './caseAudio'
import { framePlan } from './scene/framePlan'
import { cinematic } from './scene/cinematic'
import { thirdPerson } from './scene/thirdPerson'
import type { CameraSpace } from './scene/followCamera'

const { clamp, smoothstep, smootherstep } = T.MathUtils
const orientation = new T.Quaternion().setFromAxisAngle(
  new T.Vector3(0, 1, 0),
  Math.PI / 2,
)
const yard = (x: number, y: number, z: number) =>
  new T.Vector3(z + galleryX, quay.floor + y, quay.radius - x)
const plane = () => 0.01
const doorZone = (z: number) => Math.abs(z) <= 0.43 + radius
export const gallerySpace: CameraSpace<Clearances> = {
  floorAt: plane,
  clearAt(x, z, r, gates, eye) {
    if (
      Math.abs(x) > hall.half - 0.23 - r ||
      z < hall.front + 0.42 + r ||
      z > hall.back - 0.42 - r
    )
      return false
    if (eye !== undefined && (eye < r || eye > 3.58 - r)) return false
    if (
      Math.abs(z) < 0.43 + r &&
      (!gates.inner ||
        Math.abs(x) > hall.portal - r ||
        (eye !== undefined && eye > quay.doorHeight - r))
    )
      return false
    return !(
      x < logStation.x + r &&
      Math.abs(z - logStation.z) < logStation.width / 2 + r
    )
  },
}
export function bridge(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  actor: Protagonist,
  tour: () => void,
) {
  const frame = new T.Group()
  frame.position.copy(yard(0, 0, 0))
  frame.rotation.y = Math.PI / 2
  scene.add(frame)
  frame.visible = false
  const local = camera.clone()
  local.up.set(0, 1, 0)
  local.fov = 62
  const p = actor.root.position
  const clearance: Clearances = { outer: true, inner: false, cockpit: true }
  const gate = new DoorActuator(
    'gallery',
    { name: '廊桥舱门', label: '07', open: 1.04, close: 1.04 },
    (p) => doorZone(p.z),
  )
  const audio = caseAudio()
  const field = focusClock()
  const record = document.getElementById('record')!
  const actions = Array.from(record.querySelectorAll('button'))
  let choice: ReturnType<typeof cinematic> | undefined
  let enabled = false,
    suspended = false
  let panels: T.Object3D[] = []
  let hud: ReturnType<typeof boardingHud>
  let screenSpace = false
  let actorOpacity = 1
  const visual = {
    amount: 0,
    viewToDeck: local.matrixWorld,
    min: Array.from({ length: 3 }, () => new T.Vector3()),
    max: Array.from({ length: 3 }, () => new T.Vector3()),
    count: 0,
  }
  const outlines = Array.from({ length: 3 }, () => {
    const outline = focusRim(1, 1, 1, true)
    outline.material.uniforms.colour.value.set(0xffc15b)
    outline.visible = false
    frame.add(outline)
    return outline
  })
  const doorHint = {
    marker: new T.Vector3(),
    point: new T.Vector3(),
    caption: '07 舱门',
    symbol: '#hatchSymbol',
    reachable: false,
    action: '开启廊桥舱门',
    progress: undefined as number | undefined,
  }
  const terminal = {
    marker: new T.Vector3(logStation.x, 1.55, logStation.z),
    point: new T.Vector3(logStation.x, 1.32, logStation.z),
    caption: '航班记录',
    symbol: '#logSymbol',
    reachable: false,
    action: '查看航班记录',
  }
  let selected: typeof doorHint | typeof terminal | undefined
  const spot = new T.SpotLight(0xffeedb, 23, 9, Math.PI / 3.1, 0.84)
  const cool = new T.PointLight(0x8ddfff, 9, 7),
    amber = new T.PointLight(0xff853f, 6.6, 7)
  frame.add(spot, spot.target, cool, amber)
  const player = thirdPerson(local, actor, canvas, {
    space: gallerySpace,
    gates: () => clearance,
    floor: plane,
    pace: (fast) => (fast ? runSpeed : walkSpeed),
    advance(vx, vz, distance) {
      if (
        Math.abs(vx) < 0.25 &&
        Math.abs(p.x) < 1.15 &&
        Math.abs(p.z) < 1.6 &&
        p.z * vz < 0
      ) {
        vx = clamp(-p.x * 1.63, -0.72, 0.72)
        vz = Math.sign(vz) * Math.sqrt(1 - vx * vx)
      }
      const n = Math.ceil(distance / 0.045)
      for (let i = 0; i < n; i++) {
        const x = p.x + (vx * distance) / n,
          z = p.z + (vz * distance) / n
        if (gallerySpace.clearAt(x, p.z, radius, clearance)) p.x = x
        if (gallerySpace.clearAt(p.x, z, radius, clearance)) p.z = z
      }
    },
    action(code) {
      if (code === 'KeyQ') {
        field.toggle()
        hud.focusing(field.active())
      } else if (selected?.reachable) {
        if (selected === doorHint) {
          if (gate.start(p)) audio.enable(gate)
        } else inspect()
      }
    },
    escape() {
      if (!field.active()) return false
      field.toggle()
      hud.focusing(false)
      return true
    },
    tour,
  })
  function resetAttention() {
    field.reset()
    visual.amount = visual.count = 0
    selected = undefined
    for (const m of outlines) m.visible = false
    hud.reset()
  }
  function endRecord() {
    choice = undefined
    record.hidden = true
    document.body.classList.remove('inspecting')
    player.take()
    actor.fade(actorOpacity)
  }
  function inspect() {
    resetAttention()
    player.release()
    choice = cinematic(
      { kind: 'choice', options: actions.map((a) => a.textContent ?? '') },
      (result) => {
        endRecord()
        if (result.kind === 'choice' && result.index === 1) tour()
      },
    )
    player.take(choice.input)
    record.hidden = false
    document.body.classList.add('inspecting')
  }
  for (const [index, action] of actions.entries())
    action.onclick = () => choice?.choose(index)
  function publish() {
    clearance.inner = gate.open
    const w = smootherstep(gate.amount, 0, 1)
    panels.forEach((leaf, i) => {
      const x = (leaf.position.x = shutterX(i ? 1 : -1, w))
      visual.min[i].set(x - 0.666, -0.01, -0.162)
      visual.max[i].set(x + 0.666, 2.516, 0.162)
    })
    visual.min[2].set(-2.868, -0.01, -9.977)
    visual.max[2].set(-2.294, 1.64, -8.023)
  }
  function driveDoor(dt: number) {
    const previous = gate.progress
    gate.step(dt)
    audio.doorCue(gate, previous)
    publish()
  }
  const terminalSight = () => {
    if (local.position.z <= -0.42) return true
    if (!gate.open) return false
    const u = local.position.z / (local.position.z - logStation.z)
    return (
      Math.abs(T.MathUtils.lerp(local.position.x, logStation.x, u)) <
      hall.portal
    )
  }
  function project() {
    if (choice || suspended) return
    const dz = Math.abs(p.z),
      d = Math.hypot(p.x - logStation.x, p.z - logStation.z)
    const side = local.position.z < 0 ? -1 : 1
    const towards = p.z >= 0 ? 1 : -1
    const leaf = panels[side < 0 ? 0 : 1]
    const offset = clamp(leaf.position.x, -1.23, 1.23)
    doorHint.point.set(
      gate.open ? side * 1.65 : offset,
      1.44,
      towards * (gate.open ? 0.39 : 0.15),
    )
    doorHint.marker.copy(doorHint.point).setY(1.94)
    doorHint.reachable = dz <= 2.48 && !doorZone(p.z) && Math.abs(p.x) < 2.3
    doorHint.action = gate.busy ? gate.status : gate.status + gate.spec.name
    doorHint.progress = gate.busy ? gate.progress : undefined
    terminal.reachable = d < 2.86 && p.z < -0.84
    const discover = field.active() || field.amount > 0
    const hasLog = d < 13 && terminalSight()
    selected = terminal.reachable
      ? terminal
      : doorHint.reachable
        ? doorHint
        : hasLog && (p.z < -2.48 || (!gate.open && p.z < 0))
          ? terminal
          : dz < 9 && !doorZone(p.z)
            ? doorHint
            : undefined
    visual.count = discover ? (hasLog ? 3 : 2) : 0
    for (let i = 0; i < outlines.length; i++) {
      const mesh = outlines[i]
      mesh.visible = !screenSpace && visual.amount > 0 && i < visual.count
      if (!mesh.visible) continue
      mesh.position.addVectors(visual.min[i], visual.max[i]).multiplyScalar(0.5)
      mesh.scale.subVectors(visual.max[i], visual.min[i])
      mesh.material.uniforms.intensity.value = visual.amount
    }
    hud.surface(selected, p, actorOpacity > 0.3)
  }
  const logPos = new T.Vector3(-0.65, 1.55, -7.54),
    logLook = new T.Vector3(-2.4, 1.22, -8.53)
  const closeLens = new T.PerspectiveCamera()
  closeLens.position.copy(logPos)
  closeLens.lookAt(logLook)
  function compose() {
    camera.position.copy(local.position)
    camera.quaternion.copy(local.quaternion)
    let fov = local.fov
    if (choice) {
      const blend = smootherstep(choice.elapsed, 0, 0.55)
      camera.position.lerp(logPos, blend)
      camera.quaternion.slerp(closeLens.quaternion, blend)
      fov = T.MathUtils.lerp(fov, 46, blend)
      actor.fade(actorOpacity * (1 - smoothstep(blend, 0, 0.47)))
      for (let i = 0; i < actions.length; i++) {
        const value = String(i === choice.selected)
        if (actions[i].getAttribute('aria-pressed') !== value)
          actions[i].setAttribute('aria-pressed', value)
      }
    }
    camera.position.applyQuaternion(orientation).add(frameOrigin)
    camera.quaternion.premultiply(orientation)
    camera.up.set(0, 1, 0)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
  }
  const frameOrigin = yard(0, 0, 0)
  function lighting() {
    spot.position.set(p.x + 0.44, 3.48, p.z + 0.86)
    spot.target.position.copy(p)
    cool.position.set(2.15, 2.78, p.z - 1.88)
    amber.position.set(-2, 2.45, p.z - 3.64)
  }
  const plan = framePlan([
    { id: 'input', run: (dt) => player.input(dt) },
    { id: 'door', after: ['input'], when: () => gate.busy, run: driveDoor },
    { id: 'movement', after: ['door'], clock: 'simulation', run: player.move },
    {
      id: 'skeleton',
      after: ['movement'],
      clock: 'simulation',
      run: (dt) => {
        player.animate(dt)
        actor.shadow.visible = true
      },
    },
    {
      id: 'camera',
      after: ['movement'],
      run: (dt) => {
        if (local.aspect !== camera.aspect) {
          local.aspect = camera.aspect
          local.updateProjectionMatrix()
        }
        if (!choice) actorOpacity = player.cameraStep(dt, field.amount)
        compose()
      },
    },
    { id: 'lighting', after: ['camera'], run: lighting },
    { id: 'prompts', after: ['camera', 'skeleton'], run: project },
  ])
  function step(dt: number) {
    if (!enabled) return
    if (suspended) {
      compose()
      return
    }
    if (!actor.ready()) dt = 0
    const rate = field.tick(dt)
    visual.amount = field.amount
    plan.run(dt, rate)
  }
  function set(on: boolean, city: T.Group, hdr: boolean) {
    frame.visible = enabled = on
    suspended = false
    player.enable(on)
    if (!on) {
      if (choice) endRecord()
      hud?.reset()
      field.reset()
      visual.amount = 0
      audio.stop()
      actor.fade(1)
      return
    }
    screenSpace = hdr
    hud = boardingHud(local, hdr, [])
    resetAttention()
    panels = [-1, 1].map(
      (side) => city.getObjectByName('gallery shutter ' + side)!,
    )
    gate.reset()
    publish()
    local.aspect = camera.aspect
    local.near = camera.near
    local.far = camera.far
    local.updateProjectionMatrix()
    p.set(-0.45, plane(), 5.9)
    player.reset(0)
    step(0)
  }
  function suspend(on: boolean) {
    if (!enabled || on === suspended) return
    suspended = on
    if (on) resetAttention()
    player.take(
      on
        ? {
            handle: (code) => {
              if (code === 'Escape' || code === 'KeyG') tour()
            },
          }
        : undefined,
    )
  }
  return {
    frame,
    set,
    step,
    suspend,
    visual,
    compose,
    project,
    get scale() {
      return 1 - (1 - focusRate) * field.amount
    },
    isInspecting: () => !!choice,
    worldPosition: () => yard(p.x, 1.42, p.z),
    get mode() {
      return player.mode
    },
    get open() {
      return gate.open
    },
  }
}

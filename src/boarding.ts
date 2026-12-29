import { framePlan } from './scene/framePlan'
import { touchGame } from './scene/phone'
import { boardingInteraction } from './caseInteraction'
import { passageDoors, type PassageDoor } from './models/ferry/passageDoors'
import type { GateId } from './models/ferry/layout'
import { stepControls } from './stepControls'
import * as T from 'three'
import { releaseOwned, geometryBudget } from './scene/resources'
import { thirdPerson } from './scene/thirdPerson'
import { radians } from './boardingCamera'
import {
  boardingStairs,
  cabinDoors,
  passage,
} from './models/ferry/boardingDeck'
import { freightHold } from './models/ferry/cargo'
import {
  approach,
  advance,
  floorAt,
  deck,
  location,
  paceAt,
  gangway,
} from './models/ferry/layout'
import { actions, pose, type Pose } from './models/ferry/sequence'
import { updateInstruments } from './models/ferry/instruments'
import type { Protagonist } from './models/mannequin'

const { clamp, smoothstep } = T.MathUtils
// The inspector and the playable route operate the same exterior plug and
// flight deck. Only navigation volumes and unreachable interior detail are local.
export function boarding(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  actor: Protagonist,
  display: (state: Pose, seconds: number, distance: number) => void,
  screenSpace = false,
) {
  const frame = new T.Group()
  frame.name = '07 / boarding'
  frame.visible = false
  scene.add(frame)
  const p = actor.root.position
  let hatches: ReturnType<typeof cabinDoors>
  let fittings: T.Object3D
  const walls = passage(),
    hold = freightHold(),
    stairs = boardingStairs()
  frame.add(walls, hold, stairs)
  // When the entire view looks into the enclosed cargo bay, one camera
  // layer omits the hull and hangar, keeping the same lights and materials.
  hold.traverse((o) => o.layers.enable(1))
  const overhead = new T.PointLight(0xd4f1ff, 6.5, 5.95)
  const warm = new T.PointLight(0xffd096, 7.6, 6.4)
  const cool = new T.PointLight(0xb0dfff, 6.9, 6.6)
  const threshold = new T.PointLight(0xffd2a1, 3.25, 4.3)
  threshold.position.set(0.24, 1.88, -11.21)
  frame.add(overhead, warm, cool, threshold)
  const label = document.querySelector('#walking .location strong')!
  const hint = document.getElementById('nearby')!
  let playing = false
  const gates = passageDoors()
  const { outer, inner, cockpit } = gates
  const interaction = boardingInteraction(
    hold.cases,
    camera,
    gates,
    screenSpace,
    frame,
  )
  const ownedBytes = geometryBudget(frame).bytes
  const frustum = new T.Frustum(),
    projectionView = new T.Matrix4()
  const portal = new T.Box3(
    new T.Vector3(-deck.portal - 0.09, deck.main - 0.07, -7.94),
    new T.Vector3(deck.portal + 0.09, 1.96, -7.56),
  )
  const player = thirdPerson(camera, actor, canvas, {
    gates: () => hatches.clear,
    floor: (p) => floorAt(p.x, p.z),
    pace: (fast) => paceAt(p.x, p.z, fast, test >= 0 ? undefined : pace.rates),
    steer(vx, vz, aim) {
      const near = Math.abs(p.z - deck.z) < 0.76 && p.x < 1.04
      if (
        near &&
        Math.abs(vz) > 0.87 &&
        (Math.abs(Math.sin(aim)) > 0.8 || (p.z - deck.z) * vz > 0.316)
      )
        return vz < 0 ? 0 : Math.PI
      if (near && vx > 0.87) return -Math.PI / 2
      if (p.x > 2.6 && vx < -0.87) return Math.PI / 2
      return aim
    },
    advance: moveThroughHatches,
    action(code) {
      if (code === 'KeyQ') interaction.toggleFocus()
      else interaction.interact(p)
    },
    escape() {
      if (pace.opened()) {
        pace.setOpen(false)
        cancelTrial()
        return true
      }
      if (!interaction.scanning()) return false
      cancelTest()
      interaction.toggleFocus()
      return true
    },
    interrupt(code) {
      cancelTrial()
      if (code !== 'ShiftLeft' && code !== 'ShiftRight') cancelTest()
    },
  })
  const { keys, release } = player
  let trial: 'walk' | 'run' | undefined
  const pace = stepControls((fast) => {
    if (!playing || test >= 0) return
    release()
    interaction.reset(false)
    camera.fov = 62
    camera.updateProjectionMatrix()
    p.set(gangway.bottom + 0.53, deck.apron, deck.z)
    player.reset(Math.PI / 2)
    trial = fast ? 'run' : 'walk'
    step(0)
  })
  function cancelTrial() {
    if (!trial) return
    trial = undefined
    release()
  }
  function stepTrial() {
    if (!trial) return
    if (p.x <= gangway.top - 0.28) {
      cancelTrial()
      return
    }
    keys.add('KeyW')
    if (trial === 'run') keys.add('ShiftLeft')
  }
  let source: 'player' | 'stair-trial' | 'benchmark' = 'player'
  let test = -1,
    elapsed = 0
  type Cue = {
    code?: string
    reached: () => boolean
    area?: string
    opens?: PassageDoor[]
  }
  const route: Cue[] = [
    { code: 'KeyW', reached: () => p.x < -0.44, opens: [outer, inner] },
    { code: 'KeyD', reached: () => p.z < -13.22, opens: [cockpit] },
    { code: 'KeyS', reached: () => p.z > 10.56 },
    { code: 'KeyS', reached: () => Math.abs(p.z - deck.z) < 0.33 },
    { code: 'KeyA', reached: () => p.x > gangway.bottom + 0.45 },
  ]
  // Follow the real aisle and use the same proximity/lock logic as E.
  // Open each case in turn, pass all three raised lids and reseal the first.
  const runCases: Cue[] = hold.cases.flatMap((item) => [
    {
      area: '聚焦移动',
      code: 'KeyW',
      reached: () => p.z >= item.pack.z - 0.06,
    },
    {
      area: '开箱 ' + item.pack.id,
      reached: () => {
        if (item.cycle.opened) return true
        if (!item.cycle.busy) interaction.interact(p, item)
        return false
      },
    },
  ])
  const first = hold.cases[0]
  runCases.push(
    {
      area: '三箱全开',
      code: 'KeyS',
      reached: () => p.z <= first.pack.z + 0.05,
    },
    {
      area: '合箱复压',
      reached: () => {
        if (first.cycle.pose.phase === 'sealed') return true
        if (first.cycle.opened) interaction.interact(p, first)
        return false
      },
    },
  )
  let cues = route,
    sampleArea: string | undefined
  function startTest(ship: T.Group, freight = false) {
    set(ship, true, null, freight)
    if (freight) cues = runCases
    test = 0
    source = 'benchmark'
    sampleArea = cues[0]?.area
    elapsed = 0
  }
  function cancelTest() {
    if (test < 0) return
    test = -1
    release()
    document.dispatchEvent(new Event('boardcancel'))
  }
  function sampleRoute(dt: number) {
    if (test < 0 || !actor.ready()) return
    elapsed += dt
    if (elapsed > 27) {
      cancelTest()
      return
    }
    if (elapsed < 0.45) return
    const cue = cues[test]
    if (cue.reached()) {
      release()
      elapsed = 0
      if (++test === cues.length) {
        test = -1
        document.dispatchEvent(new Event('ferryend'))
      }
    } else if (cue.code) {
      // Only the explicit P benchmark sends virtual E inputs. It goes
      // through the same target and close interlock as the real keyboard.
      if (cue.opens)
        for (const door of cue.opens)
          if (!door.open && !door.busy) interaction.interact(p, door)
      keys.add('ShiftLeft')
      keys.add(cue.code)
    }
  }
  let initializing = true,
    outerChanged = false
  function stepDoors(dt: number) {
    outerChanged = initializing || (interaction.movingDoors > 0 && outer.busy)
    return interaction.stepDoors(dt) || initializing
  }
  function syncDoors() {
    if (outerChanged) {
      const closing = !initializing && !outer.opening
      const action = closing ? 'closing' : 'boarding'
      const progress = initializing ? outer.amount : outer.progress
      const state = pose(action, progress, 'starboard')
      const time = progress * actions[action].seconds
      display(state, time, 0)
      if (!outer.busy) updateInstruments(action, 0, 0, time, state.slide, state)
    }
    hatches.publish(gates)
    initializing = false
  }

  function moveThroughHatches(vx: number, vz: number, distance: number) {
    // Bias an axial approach into the narrow hatch instead of catching the
    // shoulder on a jamb. Sideways inputs keep full manual control.
    if (
      Math.abs(vx) < 0.28 &&
      Math.abs(p.x) < 0.96 &&
      ((p.z < deck.z + 0.43 && vz < 0) ||
        (p.z > deck.z - 0.43 && p.z < -6.8 && vz > 0))
    ) {
      vx = clamp(-p.x * 2.8, -0.9, 0.9)
      vz = Math.sign(vz) * Math.sqrt(1 - vx * vx)
    }
    if (
      Math.abs(vz) < 0.25 &&
      Math.abs(p.z - deck.z) < 0.79 &&
      (p.x > 0.28 || vx > 0.8)
    ) {
      vz = clamp((deck.z - p.z) * 1.6, -0.68, 0.68)
      vx = Math.sign(vx) * Math.sqrt(1 - vz * vz)
    }
    advance(p, vx * distance, vz * distance, hatches.clear)
  }
  function animate(dt: number) {
    player.animate(dt)
    actor.shadow.visible =
      p.y === deck.main || p.y === deck.apron || p.y === deck.flight
  }

  function input(dt: number) {
    player.input(dt, test >= 0 || interaction.movingDoors > 0)
    // Record the owner before a finishing cue releases control.
    source = test >= 0 ? 'benchmark' : trial ? 'stair-trial' : 'player'
    stepTrial()
    sampleArea = cues[test]?.area
    sampleRoute(dt)
  }
  let opacity = 1
  function updateCamera(dt: number) {
    opacity = player.cameraStep(dt, interaction.focus.amount)
  }
  function lighting() {
    const holdLight = smoothstep(p.z, -7.75, -5.9)
    const outside = smoothstep(p.x, 2.7, 5.2)
    overhead.intensity = 1.25 + holdLight * 3.1 + outside * 3.9
    overhead.position.set(
      clamp(p.x, 0.92, 11.5),
      p.y + 2.4 + holdLight * 0.55,
      p.z + 0.46,
    )
    cool.position.set(-0.53, 1.49, clamp(p.z - 1.8, -5.94, 7.24))
    warm.position.set(1.24, 1.4, clamp(p.z + 3.4, -1.74, 10.32))
  }
  function visibility() {
    // The partition is the only sightline out of the hold. Test the
    // complete aperture even when focus changes the field of view.
    frustum.setFromProjectionMatrix(
      projectionView.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    )
    let enclosed = false
    if (
      camera.position.z > -7.48 &&
      Math.abs(camera.position.x) < deck.holdHalf
    ) {
      enclosed = !frustum.intersectsBox(portal)
    }
    camera.layers.set(enclosed ? 1 : 0)
    // A narrow view through 01R can already see the cargo portal while
    // the camera is still outside. Only a sealed partition may occlude it.
    // Closing the inner door from a branch must never cull that occupied
    // branch. The split leaves also close the sightline from the airlock.
    const beyond = p.x < deck.holdHalf && Math.abs(p.z - deck.z) > 1
    hold.visible = inner.amount > 0 || beyond
    fittings.visible = inner.amount > 0 || beyond
    stairs.visible =
      camera.position.x > 1.43 || Math.abs(camera.position.z - deck.z) < 2.6
  }
  function prompts() {
    const yaw = player.heading()
    interaction.project(p, yaw, opacity > 0.3, frustum, hold.visible)
    const region = location(p)
    if (label.textContent !== region) label.textContent = region
    const junction =
      Math.abs(p.z - deck.z) < 0.61 && p.x < 0.91 && hatches.clear.inner
    let message = ''
    if (junction && Math.abs(radians(yaw - Math.PI / 2)) < 0.37)
      message = touchGame()
        ? '← 货舱　　驾驶舱 →'
        : 'A　前往货舱　　 D　进入驾驶舱'
    else if (junction && Math.abs(Math.sin(yaw)) < 0.34)
      message =
        (Math.cos(yaw) > 0
          ? touchGame()
            ? '→'
            : 'D'
          : touchGame()
            ? '←'
            : 'A') + '　返回登船梯'
    else if (!player.close && region === '驾驶舱')
      message = touchGame() ? '点上方视角切换近过肩' : 'V　切换近过肩'
    if (interaction.hasPrompt()) message = ''
    if (hint.textContent !== message) hint.textContent = message
    if (hint.hidden !== !message) hint.hidden = !message
  }

  // Only independent systems compete on priority. A consumer can never
  // overtake its inputs. P reports the compiled order and its live counters.
  const plan = framePlan([
    { id: 'input', label: '输入', run: input },
    {
      id: 'doors',
      label: '舱门行程',
      after: ['input'],
      priority: 30,
      when: () => initializing || interaction.movingDoors > 0,
      run: stepDoors,
    },
    {
      id: 'passage',
      label: '门板与通行',
      changedBy: ['doors'],
      priority: 30,
      run: syncDoors,
    },
    {
      id: 'cases',
      label: '箱盖与净空',
      after: ['input'],
      priority: 20,
      when: () => interaction.movingCases > 0,
      run: interaction.stepCases,
    },
    {
      id: 'movement',
      label: '人物位移',
      after: ['passage'],
      priority: 20,
      clock: 'simulation',
      run: player.move,
    },
    {
      id: 'skeleton',
      label: '骨骼与落脚',
      after: ['movement'],
      priority: 15,
      clock: 'simulation',
      run: animate,
    },
    {
      id: 'camera',
      label: '跟随镜头',
      after: ['movement', 'cases'],
      priority: 10,
      run: updateCamera,
    },
    { id: 'lights', label: '舱内照明', after: ['movement'], run: lighting },
    { id: 'visibility', label: '可见区域', after: ['camera'], run: visibility },
    {
      id: 'interaction',
      label: '目标与提示',
      after: ['visibility', 'skeleton'],
      run: prompts,
    },
  ])
  function step(dt: number) {
    if (!playing) return
    if (!actor.ready()) dt = 0
    plan.run(dt, interaction.sampleTime(dt))
  }

  function set(
    ship: T.Group,
    on: boolean,
    requested: string | null = null,
    focusPreview = false,
    doorPreview: string | null = null,
  ) {
    player.enable(on)
    interaction.reset()
    test = -1
    cues = route
    trial = undefined
    pace.enable(on)
    frame.visible = playing = on
    hint.hidden = true
    if (!on) {
      hatches.apply(0, 0, 0)
      fittings.visible = true
      camera.layers.set(0)
      actor.fade(1)
      return
    }
    scene.traverse((o) => {
      if (o instanceof T.Light) o.layers.enable(1)
    })
    fittings = ship.getObjectByName('flight deck fittings')!
    hatches = cabinDoors(ship, walls)
    hatches.clear.raised = interaction.raised
    camera.fov = 62
    camera.updateProjectionMatrix()
    const start = approach()
    p.set(start.x, deck.apron, start.z)
    let aim = Math.PI / 2,
      tilt = 0
    const preview = hold.cases.find((item) => item.pack.id === requested)
    const previewGate: GateId | undefined =
      doorPreview === 'outer' ||
      doorPreview === 'inner' ||
      doorPreview === 'cockpit'
        ? doorPreview
        : undefined
    initializing = true
    plan.resetCounters()
    gates.reset(focusPreview || preview ? 'cargo' : previewGate)
    if (focusPreview) {
      // Stand just off the centreline so the nearest shoulder does not hide B3.
      p.set(0.5, deck.main, first.pack.z - 2)
      aim = Math.PI
      interaction.toggleFocus()
    } else if (preview) {
      const side = Math.sign(preview.pack.x)
      p.set(0, deck.main, preview.pack.z + side * 0.88)
      aim = (side > 0 ? 0 : Math.PI) - 0.31
      tilt = 0.255
    } else if (previewGate) {
      if (previewGate === 'cockpit') {
        p.set(0, floorAt(0, -11.03), -11.03)
        aim = 0
      } else p.set(previewGate === 'outer' ? 5.05 : 1.96, deck.main, deck.z)
    }
    player.reset(aim, tilt)
    step(0)
  }
  function dispose() {
    player.enable(false)
    if (playing) interaction.reset()
    interaction.dispose()
    pace.dispose()
    frame.remove(actor.root)
    releaseOwned(frame)
  }
  // Submit the hidden interiors once at loading time. The first walk past
  // the door then does not have to allocate their vertex buffers.
  function prime(render: (eye: T.Vector3, look: T.Vector3) => void) {
    const oldHold = hold.visible,
      oldFittings = fittings.visible
    hold.visible = fittings.visible = true
    const hidden: T.Object3D[] = []
    for (const item of hold.cases)
      item.root.traverse((o) => {
        if (!o.visible) {
          hidden.push(o)
          o.visible = true
        }
      })
    try {
      render(new T.Vector3(0, 1.47, -13.05), new T.Vector3(0, 0.87, -15.51))
      render(new T.Vector3(0, 0.12, -7.17), new T.Vector3(0, 0.14, 6.7))
    } finally {
      for (const o of hidden) o.visible = false
      hold.visible = oldHold
      fittings.visible = oldFittings
    }
  }
  return {
    frame,
    set,
    step,
    startTest,
    cancelTest,
    dispose,
    prime,
    ownedBytes,
    focus: interaction.focus,
    motionStats: () => ({
      ...interaction.stats(),
      ...plan.snapshot(),
      source,
      clear: {
        outer: hatches.clear.outer,
        inner: hatches.clear.inner,
        cockpit: hatches.clear.cockpit,
      },
    }),
    needsFrame: () => player.awake || test >= 0 || interaction.needsFrame(),
    region: () => sampleArea ?? location(p),
  }
}

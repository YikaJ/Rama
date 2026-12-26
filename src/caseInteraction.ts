import type * as T from 'three'
import { activeMotions } from './scene/activeMotions'
import { caseAudio } from './caseAudio'
import { focusField } from './models/ferry/focus'
import { boardingHud } from './boardingHud'
import type { Walker } from './models/ferry/layout'
import {
  doorSelector,
  type PassageDoors,
  type DoorTarget,
  type PassageDoor,
} from './models/ferry/passageDoors'
import type { FlightCase } from './models/ferry/flightCases'

import { caseQuery } from './models/ferry/caseQuery'
export { caseInReach } from './models/ferry/caseQuery'

export function boardingInteraction(
  items: FlightCase[],
  camera: T.PerspectiveCamera,
  gates: PassageDoors,
  screenSpace = false,
  parent?: T.Group,
) {
  const selectDoor = doorSelector(gates)
  const query = caseQuery(items)
  let gate: DoorTarget | undefined
  const hud = boardingHud(camera, screenSpace, items)
  const raised = new Set<string>()
  const audio = caseAudio()
  const field = focusField(items, screenSpace, parent)
  const doors = activeMotions<PassageDoor>((door, dt) => {
    const previous = door.progress
    door.step(dt)
    audio.doorCue(door, previous)
    return door.busy
  })
  const cases = activeMotions<FlightCase>((item, dt) => {
    const before = item.cycle.time
    item.cycle.step(dt)
    item.apply()
    if (item.cycle.pose.lift > 0) raised.add(item.pack.id)
    else raised.delete(item.pack.id)
    audio.step(item.cycle, before)
    return item.cycle.busy
  })
  let target: FlightCase | undefined
  let peak = 0,
    scale = 1
  function accepted() {
    peak = Math.max(peak, doors.size + cases.size)
    return true
  }
  function toggleFocus() {
    field.toggle()
    hud.focusing(field.active())
  }
  // Each actuator controls its own movement, never the lens or player.
  function interact(p: Walker, expected?: FlightCase | PassageDoor) {
    if (gate?.reachable) {
      if (expected && gate.door !== expected) return false
      if (!gate.door.start(p)) return false
      doors.wake(gate.door)
      if (!expected) audio.enable(gate.door)
      return accepted()
    }
    if (!target || (expected && target !== expected) || !target.cycle.start())
      return false
    cases.wake(target)
    if (!expected) audio.enable(target.cycle)
    return accepted()
  }
  function project(
    p: Walker,
    yaw: number,
    showPlayer: boolean,
    frustum: T.Frustum,
    holdVisible: boolean,
  ) {
    gate = selectDoor(p, yaw)
    target = query.choose(p, yaw, !holdVisible || gate?.reachable)
    query.discover(
      p,
      field.active() || field.visual.amount > 0,
      target,
      screenSpace ? frustum : undefined,
      holdVisible,
    )
    field.update(target, gate, query.slots, query.extra)
    hud.project(target, p, showPlayer, gate, query.slots)
  }
  function reset(clearCases = true) {
    audio.stop()
    target = undefined
    gate = undefined
    query.reset()
    field.reset()
    scale = 1
    hud.reset()
    if (clearCases) {
      peak = 0
      doors.reset()
      cases.reset()
      raised.clear()
      for (const item of items) item.reset()
    }
  }
  return {
    hasPrompt: () => !!target || !!gate?.reachable,
    toggleFocus,
    interact,
    stepDoors: doors.step,
    stepCases: cases.step,
    sampleTime: (dt: number) => (scale = field.tick(dt)),
    get movingCases() {
      return cases.size
    },
    get movingDoors() {
      return doors.size
    },
    stats: () => ({
      doors: doors.stats((door) => 'door/' + door.id),
      cases: cases.stats((item) => 'case/' + item.pack.id),
      registered: gates.all.length + items.length,
      target: gate?.reachable
        ? 'door/' + gate.door.id
        : target
          ? 'case/' + target.pack.id
          : null,
      active: doors.size + cases.size,
      peak,
      scale,
      query: query.stats(),
    }),
    project,
    reset,
    raised,
    dispose: () => {
      audio.dispose()
      hud.dispose()
    },
    scanning: field.active,
    focus: field.visual,
    needsFrame: () => field.changing() || doors.size > 0 || cases.size > 0,
  }
}

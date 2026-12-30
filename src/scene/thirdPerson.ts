import { touchGame, movementPad } from './phone'
import { MathUtils, type PerspectiveCamera, type Vector3 } from 'three'
import { followCamera, radians, type CameraSpace } from '../boardingCamera'
import type { Protagonist } from '../models/mannequin'
import type { Clearances } from '../models/ferry/layout'
import type { DeckTravel, Flight } from '../models/stairMotion'

type Route = {
  space?: CameraSpace
  stairs?: () => Flight | undefined
  gates: () => Clearances
  pace: (fast: boolean) => number
  floor: (p: Vector3) => number
  steer?: (vx: number, vz: number, yaw: number) => number
  // A short assisted walk (e.g. through a train threshold) uses the same
  // collision, pace and gait as direct movement. Manual input takes priority.
  waypoint?: () => { x: number; z: number } | undefined
  advance: (vx: number, vz: number, distance: number) => void
  action: (code: 'KeyQ' | 'KeyE') => void
  escape: () => boolean
  tour?: () => void
  interrupt?: (code: string) => void
}
const { clamp, damp } = MathUtils
export type CinemaInput = {
  handle: (code: string) => void
  tick?: (realSeconds: number) => void
}

// The route owns the floor and its interactables. This is the only owner
// of player intent, heading, acceleration and the shoulder camera.
export function thirdPerson(
  camera: PerspectiveCamera,
  actor: Protagonist,
  canvas: HTMLCanvasElement,
  route: Route,
) {
  const lens = followCamera(camera, route.space)
  const p = actor.root.position
  const keys = new Set<string>()
  const view = document.getElementById('eyes')!
  const eyeName = document.getElementById('eyeName')!
  const focus = document.getElementById('activateFocus')!
  let events: AbortController | undefined, cinema: CinemaInput | undefined
  let drag = false,
    steering = false,
    pointerLook = false,
    close = false,
    awake = 3,
    manual = 0,
    aim = 0,
    moveYaw = 0,
    tilt = 0,
    speed = 0,
    previous = ''
  const travel: DeckTravel = { dx: 0, dz: 0 }
  let actual = 0
  let lookId: number | undefined,
    lastX = 0,
    lastY = 0
  const pad = touchGame()
    ? movementPad(
        canvas,
        () => activate('KeyE'),
        () => {
          route.interrupt?.('stick')
          awake = 3
        },
      )
    : undefined
  function release() {
    keys.clear()
    lookId = undefined
    pad?.reset()
    previous = ''
    drag = pointerLook = false
    steering = false
  }
  function take(next?: CinemaInput) {
    release()
    speed = actual = manual = 0
    awake = 3
    cinema = next
    pad?.show(!!events && !next)
  }
  function toggleDistance(on: boolean) {
    awake = 3
    close = on
    eyeName.textContent = on ? '远过肩' : '近过肩'
    view.title = '切换到' + eyeName.textContent
    view.setAttribute('aria-label', eyeName.textContent + ' V')
    view.setAttribute('aria-pressed', String(on))
    view.blur()
  }
  function reset(yaw: number, pitch = 0) {
    take()
    aim = moveYaw = actor.root.rotation.y = yaw
    tilt = pitch
    lens.reset(yaw, pitch)
    toggleDistance(false)
  }
  function look(x: number, y: number, pointer = false) {
    pointerLook = pointer
    awake = 3
    aim -= x
    if (x) steering = true
    const sky = route.space?.openSky?.(p.x, p.z)
    tilt = clamp(tilt + y, sky ? -1.352 : -0.56, sky ? 1.164 : 0.81)
    manual = 1.1
  }
  function activate(code: 'KeyQ' | 'KeyE') {
    if (cinema) return
    route.interrupt?.(code)
    awake = 3
    if (code === 'KeyQ' || actor.ready()) route.action(code)
  }
  function enable(on: boolean) {
    const bound = !!events
    events?.abort()
    events = undefined
    take()
    if (!on) {
      if (bound) view.onclick = focus.onclick = null
      return
    }
    events = new AbortController()
    pad?.show(true)
    const signal = events.signal
    focus.onclick = () => {
      focus.blur()
      activate('KeyQ')
    }
    view.onclick = () => {
      if (!cinema) {
        route.interrupt?.('KeyV')
        toggleDistance(!close)
      }
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.altKey || e.metaKey || e.ctrlKey) return
        if (cinema) {
          if (e.code !== 'KeyP') {
            e.preventDefault()
            e.stopImmediatePropagation()
            if (!e.repeat) cinema.handle(e.code)
          }
          return
        }
        if (e.code === 'Escape') {
          if (e.repeat || route.escape()) {
            e.preventDefault()
            e.stopImmediatePropagation()
            awake = 3
          }
          return
        }
        if (
          e.target instanceof Object &&
          'tagName' in e.target &&
          (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') &&
          e.code.startsWith('Arrow')
        )
          return
        if (e.code === 'KeyG' && route.tour) {
          e.preventDefault()
          if (!e.repeat) route.tour()
          return
        }
        if (e.code === 'KeyE' || e.code === 'KeyQ') {
          e.preventDefault()
          if (!e.repeat) activate(e.code)
          return
        }
        if (e.code === 'KeyP') return
        if (e.repeat && !keys.has(e.code)) return
        route.interrupt?.(e.code)
        if (e.code === 'KeyV' && !e.repeat) toggleDistance(!close)
        if (e.code.startsWith('Arrow')) e.preventDefault()
        awake = 3
        keys.add(e.code)
      },
      { signal, capture: true },
    )
    window.addEventListener('keyup', (e) => keys.delete(e.code), { signal })
    window.addEventListener(
      'blur',
      () => {
        route.interrupt?.('blur')
        release()
      },
      { signal },
    )
    document.addEventListener('visibilitychange', release, { signal })
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (cinema || drag || e.button !== 0) return
        lookId = e.pointerId
        lastX = e.clientX
        lastY = e.clientY
        route.interrupt?.('pointer')
        awake = 3
        drag = true
        canvas.setPointerCapture(e.pointerId)
      },
      { signal },
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (
          cinema ||
          !drag ||
          (e.pointerId !== undefined && e.pointerId !== lookId)
        )
          return
        if (e.pointerType === 'touch') {
          const gain = 2.51 / Math.max(360, innerHeight)
          look((e.clientX - lastX) * gain, (e.clientY - lastY) * gain * 0.78, true)
          lastX = e.clientX
          lastY = e.clientY
        } else look(e.movementX * 0.005, e.movementY * 0.0038, true)
      },
      { signal },
    )
    const stopLook = (e: PointerEvent) => {
      if (e.pointerId !== undefined && e.pointerId !== lookId) return
      lookId = undefined
      drag = false
    }
    for (const kind of [
      'pointerup',
      'pointercancel',
      'lostpointercapture',
    ] as const)
      canvas.addEventListener(kind, stopLook, { signal })
  }
  const down = (code: string) => Number(keys.has(code))
  function input(dt: number, busy = false) {
    if (cinema) {
      cinema.tick?.(dt)
      return
    }
    manual = Math.max(0, manual - dt)
    const ax = down('ArrowRight') - down('ArrowLeft')
    const ay = down('ArrowDown') - down('ArrowUp')
    if (ax || ay) look(ax * dt * 1.84, ay * dt * 1.48)
    awake =
      busy || keys.size || drag || pad?.state.x || pad?.state.z
        ? 3
        : Math.max(0, awake - dt)
  }
  function move(dt: number) {
    const stick = pad?.state
    const usingStick = stick && (stick.x !== 0 || stick.z !== 0)
    const side = usingStick ? stick.x : down('KeyD') - down('KeyA'),
      forward = usingStick ? stick.z : down('KeyW') - down('KeyS')
    const command = usingStick ? 'stick' : side + ',' + forward
    // A drag changes the camera's destination immediately. Steer against
    // the visible, damped heading instead of snapping to that destination.
    if (steering) {
      moveYaw = lens.heading()
      if (Math.abs(radians(aim - moveYaw)) < 0.001) {
        moveYaw = aim
        steering = false
      }
    }
    if (command !== previous) {
      if (!steering) moveYaw = aim
      previous = command
    }
    const x = p.x,
      z = p.z
    const goal = !cinema && !side && !forward ? route.waypoint?.() : undefined
    const norm = goal
      ? Math.hypot(goal.x - x, goal.z - z)
      : Math.hypot(side, forward)
    const fast = usingStick
      ? stick.fast
      : keys.has('ShiftLeft') || keys.has('ShiftRight')
    const step = norm && !cinema ? route.pace(fast && !goal) : 0
    speed = damp(speed, step, norm ? 14 : 25, dt)
    if (norm && !cinema) {
      const sin = Math.sin(moveYaw),
        cos = Math.cos(moveYaw)
      const vx = (goal ? goal.x - x : side * cos - forward * sin) / norm,
        vz = (goal ? goal.z - z : -side * sin - forward * cos) / norm
      // Automatic framing never steers a held input. Only pace and actual
      // contact with the world may reduce ground speed during a turn.
      if (!manual && !drag && !steering && route.steer)
        aim = route.steer(vx, vz, aim)
      route.advance(
        vx,
        vz,
        Math.min(goal ? norm : Infinity, dt * Math.min(speed, step)),
      )
      const heading =
        Math.hypot(p.x - x, p.z - z) > 0.0001
          ? Math.atan2(x - p.x, z - p.z)
          : Math.atan2(-vx, -vz)
      actor.root.rotation.y +=
        radians(heading - actor.root.rotation.y) * (1 - Math.exp(-15 * dt))
    }
    travel.dx = p.x - x
    travel.dz = p.z - z
    travel.flight = route.stairs?.()
    actual = dt ? Math.hypot(travel.dx, travel.dz) / dt : 0
    if (actual < 0.05) speed = 0
    p.y = route.floor(p)
  }
  function cameraStep(dt: number, amount: number) {
    const sky = route.space?.openSky?.(p.x, p.z)
    if (sky === false) tilt = clamp(tilt, -0.56, 0.81)
    const opacity = lens.frame(
      p,
      route.gates(),
      aim,
      tilt,
      close,
      dt,
      !!sky && pointerLook && manual > 0,
    )
    actor.fade(opacity)
    const fov = 62 - 5 * amount
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    return opacity
  }
  return {
    keys,
    carry(dx: number, dy: number) {
      p.x += dx
      p.y += dy
      lens.carry(dx, dy)
    },
    release,
    enable,
    reset,
    take,
    input,
    move,
    cameraStep,
    animate: (dt: number) =>
      actor.update(
        dt,
        actual,
        route.space && !travel.flight ? undefined : travel,
      ),
    heading: lens.heading,
    get mode() {
      return cinema ? 'cinematic' : 'thirdPerson'
    },
    get close() {
      return close
    },
    get awake() {
      return (
        awake > 0 ||
        keys.size > 0 ||
        !!cinema ||
        !!pad?.state.x ||
        !!pad?.state.z
      )
    },
    wake: () => {
      awake = 3
    },
  }
}

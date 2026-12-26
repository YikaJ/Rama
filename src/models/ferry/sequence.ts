import type { DoorSide } from './doors'
// Times are story beats, in seconds. Durations retime an authored manoeuvre,
// not the simulated mass or exhaust velocity of a real spacecraft.
export const actions = {
  parked: { name: '停泊', seconds: 2 },
  boarding: { name: '开舱', seconds: 3.4 },
  closing: { name: '关舱', seconds: 2.8 },
  ignition: { name: '点火', seconds: 4 },
  takeoff: { name: '起飞', seconds: 6.5 },
  maneuver: { name: '低速', seconds: 5 },
  boost: { name: '高速', seconds: 9 },
  cruise: { name: '滑行', seconds: 5 },
  charge: { name: '蓄能', seconds: 4 },
  warp: { name: '光速', seconds: 6 },
  exit: { name: '脱跃', seconds: 4 },
  approach: { name: '反推', seconds: 12 },
  landing: { name: '降落', seconds: 7 },
}
export type Action = keyof typeof actions
export const isAction = (s: string | null): s is Action =>
  !!s && Object.hasOwn(actions, s)
export type Cue = {
  action: Action
  duration?: number
  hold?: number
  side?: DoorSide
}
export function doorStroke(amount: number) {
  return { unlock: ramp(amount, 0, 0.26), slide: ramp(amount, 0.26, 1) }
}
export const voyage: Cue[] = [
  { action: 'parked' },
  { action: 'boarding', hold: 1.7 },
  { action: 'closing', hold: 0.4 },
  { action: 'ignition' },
  { action: 'takeoff' },
  { action: 'maneuver' },
  { action: 'boost' },
  { action: 'cruise' },

  { action: 'approach' },
  { action: 'landing', hold: 1.2 },
  { action: 'boarding', hold: 1 },
]
const clamp = (n: number) => Math.max(0, Math.min(1, n))
function ramp(t: number, a: number, b: number) {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const smooth = (t: number) => t * t * t * (10 + t * (-15 + 6 * t))
const thrust = (t: number) => 16 * t * t * (1 - t) * (1 - t)
const integral = (t: number) => t ** 4 * (2.5 + t * (-3 + t))
export function pose(
  action: Action,
  t: number,
  side: DoorSide = 'starboard',
  other = 0,
) {
  const time = clamp(t)
  const launch = action === 'takeoff' || action === 'landing'
  const flight = [
    'maneuver',
    'boost',
    'cruise',
    'charge',
    'warp',
    'exit',
    'approach',
  ].includes(action)
  const phase = launch
    ? action === 'takeoff'
      ? time
      : 1 - time
    : flight
      ? 1
      : 0
  const open =
    action === 'boarding' ? time : action === 'closing' ? 1 - time : 0
  const idle = action === 'boarding' || action === 'closing' ? clamp(other) : 0
  const v = clamp((phase - 0.17) / 0.64)
  const altitude = 11 * smooth(v)
  // Apparent gravity in the berth is a design assumption (6 m/s²). Match
  // vertical thrust to gravity and d²h/dt², then hand over at the bay boundary.
  const accel =
    (11 * 60 * v * (1 - v) * (1 - 2 * v)) /
    (0.64 * actions[action].seconds) ** 2
  const lift = launch
    ? clamp((6 + accel) / 11) *
      ramp(phase, 0, 0.17) *
      (1 - ramp(phase, 0.81, 0.93))
    : 0
  const speed =
    action === 'maneuver'
      ? 0.1 * smooth(time)
      : action === 'boost'
        ? 0.1 + 0.9 * smooth(time)
        : action === 'approach'
          ? 1 - smooth(time)
          : flight
            ? 1
            : 0
  // A restrained engine test is the only horizontal burn permitted on the deck.
  const power =
    action === 'ignition'
      ? 0.245 * ramp(time, 0.08, 0.32) * (1 - ramp(time, 0.69, 0.98))
      : action === 'maneuver'
        ? 0.2 * thrust(time)
        : action === 'boost'
          ? thrust(time)
          : 0
  const brake = action === 'approach' ? (thrust(time) * 5) / 6 : 0
  // Slipstream visuals are fictional and independent of conventional thrust.
  const warp =
    action === 'warp'
      ? smooth(clamp(time * 2.25))
      : action === 'exit'
        ? 1 - smooth(time)
        : 0
  const charge =
    action === 'charge'
      ? smooth(time)
      : action === 'warp'
        ? 1
        : action === 'exit'
          ? warp
          : 0
  return {
    action,
    time,
    space: phase >= 0.87,
    speed,
    warp,
    charge,
    power,
    gear: 1 - ramp(phase, 0.37, 0.78),
    altitude,
    flash: ramp(phase, 0.8, 0.87) * (1 - ramp(phase, 0.87, 0.94)),
    brake,
    lift,
    side,
    port: side === 'port' ? open : idle,
    starboard: side === 'starboard' ? open : idle,
    ...doorStroke(open),
    pitch: 0,
    roll: 0,
    travel: 0,
  }
}
export type Pose = ReturnType<typeof pose>
// Integrated visual flow for reproducible seeks (28 m/s of parallax at cruise).
function flow(action: Action, t: number) {
  const speed =
    action === 'maneuver'
      ? integral(t) * 0.1
      : action === 'boost'
        ? t * 0.1 + 0.9 * integral(t)
        : action === 'approach'
          ? t - integral(t)
          : ['cruise', 'charge', 'warp', 'exit'].includes(action)
            ? t
            : 0
  const field =
    action === 'warp'
      ? integral(clamp(t * 2.25)) / 2.25 + Math.max(t - 1 / 2.25, 0)
      : action === 'exit'
        ? t - integral(t)
        : 0
  return 28 * speed + 136 * field
}
export function timeline(
  script: readonly Cue[],
  initial = { port: 0, starboard: 0 },
) {
  // Preserve the untouched door in adjacent door cues, including during seeks.
  let previous = initial
  let total = 0,
    travel = 0
  const entries = script.map((c) => {
    if (!isAction(c.action)) throw new Error('Unknown GM-407 action')
    if (c.side !== undefined && c.side !== 'port' && c.side !== 'starboard')
      throw new Error('Unknown GM-407 door side')
    const duration = c.duration ?? actions[c.action].seconds
    const hold = c.hold ?? 0
    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      !Number.isFinite(hold) ||
      hold < 0
    )
      throw new RangeError('Invalid GM-407 cue duration')
    const start = total,
      offset = travel,
      side = c.side ?? 'starboard',
      other = previous[side === 'port' ? 'starboard' : 'port'],
      end = pose(c.action, 1, side, other)
    previous = end
    total += duration + hold
    travel +=
      duration * flow(c.action, 1) + hold * (end.speed * 28 + end.warp * 136)
    return {
      action: c.action,
      duration,
      start,
      end: total,
      offset,
      side,
      other,
    }
  })
  if (!entries.length) throw new Error('Empty GM-407 sequence')
  return {
    total,
    entries,
    sample(seconds: number) {
      const time = Math.min(total, Math.max(0, seconds))
      const index = entries.findIndex(
        (e, i) => time < e.end || i === entries.length - 1,
      )
      const cue = entries[index],
        relative = time - cue.start
      const state = pose(
        cue.action,
        relative / cue.duration,
        cue.side,
        cue.other,
      )
      const distance =
        cue.offset +
        cue.duration * flow(cue.action, state.time) +
        Math.max(0, time - cue.start - cue.duration) *
          (state.speed * 28 + state.warp * 136)
      return { index, pose: state, distance }
    },
  }
}

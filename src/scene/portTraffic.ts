import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { berth08, harbor, spinRate } from '../models/portLayout.ts'
import { bayCycle, serviceDuration, scheduledForService } from './bayCycle.ts'

const tau = 2 * Math.PI
const step = 2
const clearance = 68
const height = harbor.floor + berth08.y
const r = harbor.radius + berth08.z
const smooth = MathUtils.smoothstep
const lift = (t: number, duration: number) => {
  if (t <= 0) return 0
  if (t >= duration) return t - 0.5 * duration
  const u = t / duration
  return duration * u ** 3 * (1 - 0.5 * u)
}

export type Flight = {
  id: number
  port: number
  bearing: number
  land: number
  launch: number
  start: number
  end: number
  vertical: number
  coast: number
  turnIn: number
  turnOut: number
  grade: number
  samples: Float64Array
}

export function vesselPose() {
  return {
    position: new Vector3(),
    rotation: new Quaternion(),
    angles: new Euler(),
    power: 0,
    lift: 0,
    brake: 0,
    gear: 1,
    fade: 1,
    altitude: 0,
  }
}
export type VesselPose = ReturnType<typeof vesselPose>

// Poses are expressed in the non-spinning frame moving with the convoy.
// At the pad the velocity equals the velocity of the deck. Away from it
// the ship keeps its tangential velocity instead of swinging around the hub.
export function sampleFlight(f: Flight, now: number, pose: VesselPose) {
  const inbound = now < f.land
  const side = inbound ? -1 : 1
  const t = Math.max(0, inbound ? f.land - now : now - f.launch)
  const burn = lift(t - f.coast, 2.8)
  const drift = side * lift(t - 7, 5)
  const az = f.bearing + (now - drift) * spinRate
  const c = Math.cos(az),
    s = Math.sin(az)
  const turn = inbound ? f.turnIn : f.turnOut
  const run = inbound ? 1.46 + 0.045 * burn : 1.62 + 0.016 * burn
  const climb = f.grade + 0.04 * burn
  const distance = burn * burn
  const service =
    t === 0 && scheduledForService(f.launch - f.land)
      ? bayCycle(now - f.land, f.launch - f.land, 1)
      : undefined
  const x = (service?.x ?? berth08.x) + r * spinRate * drift + turn * distance
  const z =
    (service ? harbor.radius + service.z : r) -
    berth08.x * spinRate * drift -
    side * run * distance
  pose.altitude = f.vertical * lift(t, 3.8) + climb * distance
  pose.position.set(
    x * c + z * s,
    (service ? harbor.floor + service.y : height) + pose.altitude,
    z * c - x * s,
  )

  // Gimballed lift first. Blend into a banked turn once clear of the cranes.
  const blend = smooth(burn, 0, 9)
  const forward = 2 * run + burn * (inbound ? 0.045 : 0.016)
  const vertical = 2 * climb + 0.04 * burn + f.vertical / Math.max(1, burn)
  const yaw = az - side * Math.atan2(2 * turn, forward) * blend
  const pitch =
    side * Math.atan2(vertical, Math.hypot(forward, 2 * turn)) * blend
  const bank = -turn * 0.64 * smooth(burn, 0, 5) * (1 - smooth(burn, 5, 21))
  pose.rotation.setFromEuler(pose.angles.set(pitch, yaw, bank, 'YXZ'))
  pose.gear = 1 - smooth(t, 3.8, 7.1)
  const ready = Math.max(f.land - now, now - f.launch)
  pose.lift = smooth(ready, -1.7, 0.6) * (1 - smooth(burn, 0, 8))
  pose.brake = inbound ? smooth(burn, 0, 3) * (1 - smooth(burn, 17, 47)) : 0
  pose.power = inbound
    ? 0
    : smooth(burn, 0, 4) * (1 - 0.66 * smooth(burn, 22, 38))
  pose.fade = smooth(Math.min(now - f.start, f.end - now), 0, 5)
  return pose
}

// Reserve the entire flight, including its approach to the rotating pad.
// Compare simultaneous swept segments, not just the two-second endpoints.
function conflict(a: Flight, b: Flight) {
  const from = Math.max(a.start, b.start)
  const end = Math.min(a.end, b.end)
  const p = a.samples,
    q = b.samples
  for (let time = from; time < end; time += step) {
    const i = ((time - a.start) / step) * 3,
      j = ((time - b.start) / step) * 3
    const x = p[i] - q[j],
      y = p[i + 1] - q[j + 1],
      z = p[i + 2] - q[j + 2]
    const dx = p[i + 3] - q[j + 3] - x,
      dy = p[i + 4] - q[j + 4] - y,
      dz = p[i + 5] - q[j + 5] - z
    const v2 = dx * dx + dy * dy + dz * dz
    const w = v2 ? MathUtils.clamp(-(x * dx + y * dy + z * dz) / v2, 0, 1) : 0
    if (
      (x + w * dx) ** 2 + (y + w * dy) ** 2 + (z + w * dz) ** 2 <
      clearance ** 2
    )
      return true
  }
  return false
}

export function portTraffic(count: number, seed = 407) {
  let serial = 0,
    time = 0,
    reroutes = 0,
    holds = 0
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const booked = new Float64Array(count).fill(-Infinity)
  const flights: Flight[] = []
  const probe = vesselPose()
  const requests = Array.from({ length: count }, (_, port) => ({
    port,
    home: port,
    eta: port === 0 ? 3 - serviceDuration : -209 + 105 * rand(),
  }))
  function plan(port: number, land: number) {
    const launch = land + (port === 0 ? serviceDuration : 29 + rand() * 94)
    const start = Math.floor((land - 59 - 7 * rand()) / step) * step
    const end = Math.ceil((launch + 61 + 8 * rand()) / step) * step
    const f: Flight = {
      id: serial,
      port,
      bearing: (tau * port) / count,
      land,
      launch,
      start,
      end,
      vertical: 9.4 + rand() * 2.6,
      coast: 4.8 + rand() * 1.5,
      turnIn: rand() * 0.85 - 0.425,
      turnOut: rand() * 1.18 - 0.59,
      grade: 1.18 + rand() * 0.34,
      samples: new Float64Array(((end - start) / step + 1) * 3),
    }
    for (let t = start, i = 0; t <= end; t += step, i += 3)
      sampleFlight(f, t, probe).position.toArray(f.samples, i)
    return f
  }
  function schedule() {
    for (;;) {
      let req = requests[0]
      for (const job of requests) if (job.eta < req.eta) req = job
      if (req.eta > time + 68) break
      let accepted: Flight | undefined
      // Prefer the requested terminal, then adjacent free slots. The story
      // terminal has its own service schedule. Never divert onto berth 07.
      for (const delta of [0, 1, -1, 2, -2]) {
        const port = (req.port + count + delta) % count
        if ((port === 0) !== (req.port === 0) || booked[port] > req.eta)
          continue
        const candidate = plan(port, req.eta)
        if (flights.some((other) => conflict(candidate, other))) continue
        accepted = candidate
        if (delta) reroutes++
        break
      }
      if (!accepted) {
        req.eta += 4
        holds++
        continue
      }
      serial++
      flights.push(accepted)
      booked[accepted.port] = accepted.launch + 20
      req.eta =
        accepted.launch + (req.port === 0 ? 22 + rand() * 3 : 24 + rand() * 36)
      // A diversion is a single request, never a permanent loss of the
      // original terminal's service. Idle ports retain their next window.
      req.port =
        req.home && rand() < 0.35
          ? 1 + Math.floor(rand() * (count - 1))
          : req.home
    }
  }
  function advance(dt: number) {
    time += dt
    schedule()
    for (let i = flights.length - 1; i >= 0; i--)
      if (flights[i].end < time) flights.splice(i, 1)
  }
  advance(0)
  return {
    advance,
    flights,
    get now() {
      return time
    },
    get angle() {
      return (time * spinRate) % tau
    },
    get stats() {
      return { planned: serial, reroutes, holds }
    },
  }
}

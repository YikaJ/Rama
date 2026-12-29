import { MathUtils } from 'three'
import { gaitAt } from './ferry/layout'

// Local flights specify the coordinate increasing towards the top landing.
export type Flight = ({ bottomZ:number } | { bottomX:number }) & { base:number; steps:number; stride:number; rise:number }
export type DeckTravel = { dx: number; dz: number; flight?:Flight }
export type StairPose = ReturnType<typeof gaitAt> & {
  flight?:Flight
  crossBlend: number
  crossIndex: number
  crossDirection: number
  swingWeight: number
  support: number
  diagonal: number
}

// A pair of distance coordinates, one up the flight and one across a tread.
// No input keys, time-based foot cycling or estimates from the camera yaw.
// Keeping the signed coordinate lets a reversal retrace a planted step.
export function stairMotion() {
  let blend = 0,
    across = false,
    outer = false,
    phase = 0.5,
    direction = 1,
    diagonal = 0,
    support = 0
  function reset() {
    blend = diagonal = 0
    across = false
    phase = 0.5
    direction = 1
  }
  function sample(
    dt: number,
    x: number,
    z: number,
    travel: DeckTravel,
  ): StairPose {
    const flight=travel.flight
    const alongX=flight && 'bottomX' in flight
    const run=flight ? (alongX ? x-flight.bottomX : z-flight.bottomZ):0
    const gait = flight ? {
      stride:flight.stride,index:run/flight.stride,
      exterior:false,weight:MathUtils.smoothstep(Math.min(run,flight.steps*flight.stride-run),-flight.stride*2.5,0)
    } : gaitAt(x, z)
    if (!gait.weight || outer !== gait.exterior) reset()
    outer = gait.exterior
    const rise = alongX ? travel.dx : flight ? travel.dz : outer ? -travel.dx : -travel.dz
    const lateral = outer||alongX ? travel.dz : travel.dx
    const length = Math.hypot(rise, lateral)
    if (gait.weight && length > 1e-6) {
      const fraction = Math.abs(lateral) / length
      const sideways = fraction > (across ? 0.82 : 0.93)
      if (sideways && !across && blend === 0)
        phase = Math.round(gait.index) - 0.5 * Math.sign(lateral)
      across = sideways
      if (across) {
        support = Math.round(gait.index)
        phase += lateral / gait.stride
        direction = Math.sign(lateral)
      } else {
        diagonal = MathUtils.clamp(lateral / rise, -1, 1)
      }
    }
    blend = MathUtils.clamp(blend + ((across ? 1 : -1) * dt) / 0.16, 0, 1)
    return {
      ...gait,
      flight,
      crossBlend: MathUtils.smoothstep(blend, 0, 1),
      crossIndex: phase,
      crossDirection: direction,
      diagonal,
      support,
      swingWeight: across ? 1 : MathUtils.smoothstep(blend, 0.55, 1),
    }
  }
  return { sample, reset }
}

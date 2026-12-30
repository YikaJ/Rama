import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import {
  clearAt as ferryClear,
  deck,
  floorAt as ferryFloor,
  type Clearances,
} from './models/ferry/layout'

export type CameraSpace = {
  floorAt: typeof ferryFloor
  clearAt: typeof ferryClear
  // A room can allow a lateral orbit when a wall closes the whole boom.
  minimumOrbit?: number
  // Soft planting may be walkable while still filling a low camera.
  lensClearance?: number
  // An open sky can be above the player. Keep the boom short and on
  // the shoulder side when orbiting towards the floor or the zenith.
  openSky?: (x: number, z: number) => boolean
}

const { clamp, damp, lerp, smoothstep } = MathUtils
export const radians = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle))

// Keep the camera independent of the skeleton and individual stair treads.
// Predict the arc before a doorway instead of snapping from shoulder to centre.
export function followCamera(camera: PerspectiveCamera, space?: CameraSpace) {
  const clearAt = space?.clearAt ?? ferryClear
  const floorAt = space?.floorAt ?? ferryFloor
  let shoulder = 0.48,
    yaw = 0,
    omega = 0,
    angle = 0,
    range = 0,
    nearMix = 0,
    slope = 0
  const focus = new Vector3(),
    last = new Vector3(),
    goal = new Vector3(),
    travel = new Vector3()
  let orbitSide = 0
  function reset(start: number, tilt = 0) {
    yaw = start
    omega = slope = 0
    angle = tilt
    nearMix = 0
    range = 2.25
    orbitSide = 0
    shoulder = 0.48
  }
  function frame(
    p: Vector3,
    gates: Clearances,
    aim: number,
    tilt: number,
    close: boolean,
    dt: number,
    pointer = false,
  ) {
    let error = radians(aim - yaw)
    // Route half-turns through the opening on the right, away from the
    // closed port bulkhead. Either direction is equivalent at exactly pi.
    if (
      !space &&
      Math.abs(error) > 2.68 &&
      Math.abs(p.z - deck.z) < 1.16 &&
      Math.abs(Math.cos(aim)) > 0.9
    )
      error = Math.abs(error) * (Math.cos(aim) < 0 ? 1 : -1)
    // A free outdoor drag is already a position command. Following it
    // with the assisted dolly's acceleration and speed limits builds up
    // seconds of queued turn. Use a short, non-overshooting response.
    const startYaw = yaw
    if (pointer) {
      const delta = clamp(damp(0, error, 29, dt), -14 * dt, 14 * dt)
      yaw += delta
      omega = dt ? delta / dt : 0
    } else {
      const maxRate = 3.42 - 2.38 * smoothstep(range, 1.32, 2.29)
      const rate = clamp(error * 6, -maxRate, maxRate)
      omega = damp(omega, rate, 14, dt)
      if (Math.abs(error) < 0.0005) omega = 0
      yaw += Math.sign(omega) * Math.min(Math.abs(omega * dt), Math.abs(error))
    }
    const s = Math.sin(yaw),
      c = Math.cos(yaw)
    const front = space ? 0 : smoothstep(-p.z, 9.45, 12.52)
    const inside = 1 - smoothstep(p.x, 2.84, 5.17)
    const lobby = space
      ? 0
      : inside * (1 - smoothstep(Math.abs(p.z - deck.z), 0.55, 2.55))
    const lintel = space
      ? 0
      : smoothstep(-p.z, 10.32, 11.34) * (1 - smoothstep(-p.z, 12.03, 13.21))
    nearMix = damp(nearMix, close ? 1 : 0, 12, dt)
    const boom = 2.79 - 0.86 * front - 0.51 * lobby - 0.795 * lintel
    const normalLength = lerp(boom, Math.min(1.53, boom * 0.74), nearMix)
    const turn = pointer ? 0 : smoothstep(Math.abs(omega), 0.18, 2.52)
    shoulder = damp(
      shoulder,
      (0.48 - 0.185 * front - 0.12 * lobby) * (1 - 0.61 * turn),
      5,
      dt,
    )
    // A continuous grade and damped pitch ignore all tread-to-tread motion.
    const at = (d: number) => floorAt(p.x + s * d, p.z + c * d)
    slope = damp(
      slope,
      clamp((at(-0.94) - at(0.94)) / 1.88, -0.56, 0.56),
      5,
      dt,
    )
    angle = damp(angle, tilt, pointer ? 29 : 13, dt)
    const pitch = angle + 0.128 - 0.44 * slope
    const orbit = space?.openSky ? smoothstep(Math.abs(pitch), 0.37, 1.18) : 0
    const clearance = space?.lensClearance && space.openSky?.(p.x, p.z) ? space.lensClearance : 0
    const rising = clearance && pitch < 0 ? orbit : 0
    const arm = pitch < 0 ? 0.89 - 0.18 * nearMix : 0.63 - 0.12 * nearMix
    const length = lerp(normalLength, rising ? 0.68 : arm, orbit)
    const h = 1.226 + 0.14 * front + 0.136 * nearMix
    const offset = lerp(shoulder, rising ? 0.5 : 0.61, orbit)
    const dx = s + (c * offset) / length,
      dz = c - (s * offset) / length
    const lift = pitch < 0 ? 0.299 - h + 0.13 * nearMix : normalLength
    let dy = lerp(Math.sin(pitch), lift / length, orbit)
    // Follow rising flower beds before the collision sweep. At large
    // upward angles, shorten the arm and keep the head inside the frame.
    if (clearance && pitch < 0) {
      const ground = floorAt(p.x + dx * length, p.z + dz * length)
      dy = Math.max(dy, (ground + clearance - p.y - h) / length)
    }

    // Probe a tapered volume, including a soft margin *before* a corner.
    // The margin influences only the lens. It never changes player collision.
    let limit = length,
      hard = length
    for (let i = 1; i <= 40; i++) {
      const d = (i * length) / 40

      const x = p.x + dx * d,
        z = p.z + dz * d,
        y = p.y + h + d * dy
      if (!clearAt(x, z, 0.085, gates, y)) {
        let safe = d - length / 40,
          unsafe = d
        for (let j = 0; j < 6; j++) {
          const mid = (safe + unsafe) * 0.5
          if (
            clearAt(
              p.x + dx * mid,
              p.z + dz * mid,
              0.085,
              gates,
              p.y + h + mid * dy,
            )
          )
            safe = mid
          else unsafe = mid
        }
        hard = Math.max(0, safe)
        limit = Math.min(limit, hard)
        break
      }
      if (d > 0.57 && d < limit && !clearAt(x, z, 0.42, gates, y)) {
        let lo = 0.085,
          hi = 0.42
        for (let j = 0; j < 6; j++) {
          const m = (lo + hi) * 0.5
          if (clearAt(x, z, m, gates, y)) lo = m
          else hi = m
        }
        limit = Math.min(limit, d + (lo - 0.085) * 4.2)
      }
    }
    // A parallel wall can suddenly become a corner between frames. Predict
    // where the same boom would meet it during a strafe or drag so that
    // the camera decelerates *before* losing line of sight.
    const vx = dt ? clamp((p.x - last.x) / dt, -3.7, 3.7) : 0
    const vz = dt ? clamp((p.z - last.z) / dt, -3.7, 3.7) : 0
    last.copy(p)
    if (Math.abs(omega) > 0.14 || Math.abs(vx * c - vz * s) > 0.15) {
      for (let i = 1; i <= 5; i++) {
        const ahead = i * 0.089
        const px = p.x + vx * ahead,
          pz = p.z + vz * ahead
        if (!clearAt(px, pz, 0.27, gates)) break
        const ang =
          yaw +
          Math.sign(omega) * Math.min(Math.abs(error), Math.abs(omega) * ahead)
        const sx = Math.sin(ang),
          cz = Math.cos(ang)
        const nx = sx + (cz * offset) / length,
          nz = cz - (sx * offset) / length
        const startY = floorAt(px, pz) + h
        for (let d = 0.16; d < limit; d += 0.092) {
          if (
            !clearAt(px + nx * d, pz + nz * d, 0.15, gates, startY + d * dy)
          ) {
            limit = Math.min(limit, d + Math.max(0, ahead - 0.135) * 2.8)
            break
          }
        }
      }
    }
    const arc =
      1 -
      smoothstep(Math.max(Math.abs(error), Math.abs(omega) * 0.29), 0.04, 0.83)
    const target = Math.min(limit, pointer ? length : lerp(0.98, length, arc))
    const desired = damp(range, target, target < range ? 10 : 4.6, dt)
    range = Math.min(hard, range + clamp(desired - range, -dt * 3.78, dt * 3.2))
    const span = range
    const y = p.y + h + dy * span
    goal.set(p.x + dx * span, y, p.z + dz * span)
    // A sudden strafe at a crate can shorten the ray faster than the
    // camera can travel. Let the camera lag behind the shoulder while its
    // sightline stays clear. Never interpolate through solid geometry.
    travel.subVectors(goal, camera.position)
    // The boom sweep has already passed the clearance probes above.
    // Allow that arc in addition to the normal linear follow speed.
    const step = dt * 5.95 + (pointer ? Math.abs(yaw - startYaw) * Math.hypot(span, offset) : 0)
    if (dt > 0 && travel.lengthSq() > step * step) {
      travel.setLength(step)
      const start = camera.position
      const clearSight = (x: number, z: number) => {
        for (let i = 1; i <= 20; i++) {
          const a = i / 20
          if (
            !clearAt(
              lerp(p.x, x, a),
              lerp(p.z, z, a),
              0.048,
              gates,
              lerp(p.y + 1.41, start.y + travel.y, a),
            )
          )
            return false
        }
        return true
      }
      const x = start.x + travel.x,
        z = start.z + travel.z
      if (clearSight(x, z)) goal.set(x, start.y + travel.y, z)
      else if (clearSight(start.x, z)) goal.set(start.x, start.y + travel.y, z)
      else if (clearSight(x, start.z)) goal.set(x, start.y + travel.y, start.z)
    }
    // A fully contracted boom points through the head. Try adjacent angles
    // on the same collision-tested arc, starting on the previous clear side.
    // Keep yaw as the player's intent so walking clear restores the shoulder.
    const radius = lerp(space?.minimumOrbit ?? 0,.816,orbit)
    let lookYaw = yaw, lookPitch = pitch
    if(radius>0){
      const arm=Math.hypot(goal.x-p.x,goal.z-p.z)
      if(arm<radius){
        const baseAngle=yaw+Math.atan2(offset,length)
        const facing = orbitSide || 1
        function place(angle:number,dist:number) {
          const x=dist*Math.sin(angle),z=dist*Math.cos(angle)
          for(let j=1;j<=14;j++){
            const f=j/14
            if(!clearAt(p.x+f*x,p.z+f*z,.094,gates,p.y+h+f*dy*dist))return false
          }
          goal.set(p.x+x,p.y+h+dy*dist,p.z+z)
          return true
        }
        search: for(const dist of [radius,radius*.82,radius*.65]){
          for(let j=0;j<=24;j++){
            for(const sign of [facing,-facing]){
              const offset=j*Math.PI/24
              const angle=baseAngle+sign*offset
              if(!place(angle,dist))continue
              let lo=Math.max(0,offset-Math.PI/24),hi=offset
              for(let k=0;k<4;k++){
                const mid=(lo+hi)*.5
                if(place(baseAngle+sign*mid,dist))hi=mid
                else lo=mid
              }
              if(j)orbitSide=sign
              break search
            }
          }
        }
      }else if(arm>radius+.20)orbitSide=0
      if (clearance) {
        const floor = floorAt(goal.x, goal.z) + clearance
        if (goal.y < floor && clearAt(goal.x, goal.z, 0.085, gates, floor)) goal.y = floor
      }
      const bearing = radians(Math.atan2(goal.x-p.x,goal.z-p.z)-yaw)
      const margin=.285+.12*orbit
      lookYaw+=bearing-clamp(bearing,-margin,margin)
      const distance=Math.hypot(goal.x-p.x,goal.z-p.z)
      const toBody = Math.atan2(goal.y - p.y - (1.24 + 0.25 * rising), distance)
      lookPitch=clamp(pitch,toBody-.35-.104*orbit,toBody+.35)
    }
    camera.position.copy(goal)
    focus.set(-Math.sin(lookYaw), -Math.tan(lookPitch), -Math.cos(lookYaw)).add(camera.position)
    camera.lookAt(focus)
    // Tight corners can bring the lens close. Preserve the over-shoulder
    // silhouette and never hand control to a first-person camera.
    return (
      0.35 +
      0.65 *
        smoothstep(
          Math.hypot(p.x - camera.position.x, p.z - camera.position.z),
          0.25,
          0.74,
        )
    )
  }
  // Translate the orbit and its velocity history in the moving floor frame.
  function carry(dx: number,dy: number) {
    camera.position.x+=dx
    camera.position.y+=dy
    last.x+=dx
    last.y+=dy
  }
  return { frame, reset, carry, heading: () => yaw }
}

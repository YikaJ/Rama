import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { homeRadius } from './habitatMotion.ts'

const axis = new Vector3(0, 1, 0)
// Preserve the workshop's single OrbitControls input binding. The orbit is
// solved in metres on the promenade, where +Y is headroom, then projected
// onto the same moving cylinder as the floor and its transit lanes.
export function residentialCamera(
  camera: PerspectiveCamera,
  controls: OrbitControls,
) {
  const local = new PerspectiveCamera()
  const aim = new Vector3()
  let previous:
    | {
        maxDistance: number
        minDistance: number
        minPolarAngle: number
        maxPolarAngle: number
      }
    | undefined
  function place(out: Vector3, p: Vector3, angle: number) {
    const az = angle - p.z / homeRadius
    const across = MathUtils.clamp(p.x, -15.4, 15.4)
    const elevation = MathUtils.clamp(p.y, 5.2, 60)
    out.set(0, across, homeRadius - elevation).applyAxisAngle(axis, az)
    return az
  }
  return {
    enter() {
      if (previous) return
      const { minDistance, maxDistance, minPolarAngle, maxPolarAngle } =
        controls
      previous = { minDistance, maxDistance, minPolarAngle, maxPolarAngle }
      local.copy(camera, false)
      local.up.set(0, 1, 0)
      local.position.set(-12, 12, 0)
      controls.target.set(-10.355, 12.39, -13)
      controls.cursor.copy(controls.target)
      controls.maxTargetRadius = 3.85
      controls.minDistance = 0.55
      controls.maxDistance = 31
      controls.minPolarAngle = 0.14
      controls.maxPolarAngle = Math.PI - 0.14
      controls.object = local
      controls.update()
    },
    update(angle: number) {
      if (!previous) return
      const az = place(camera.position, local.position, angle)
      place(aim, controls.target, angle)
      camera.up.set(0, 0, -1).applyAxisAngle(axis, az)
      camera.lookAt(aim)
    },
    leave() {
      if (!previous) return
      controls.object = camera
      controls.target.copy(aim)
      controls.cursor.set(0, 0, 0)
      controls.maxTargetRadius = Infinity
      Object.assign(controls, previous)
      previous = undefined
    },
  }
}

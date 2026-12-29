import { Euler, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'

// A continuous crane move, in the same tangent frame as the player. No
// rescaling of the park, the ship or the person. The operator takes the
// camera only; the game retains the body, pose, input mode and save state.
//                 t    x     y      z   pan° tilt° bank° vertical lens°
const path = [
  [0, 0, 3.5, 37, 0, 9, 0, 54],
  [3, 0, 3.6, 34, 0, 10, 0, 54],
  [6, -0.8, 5.2, 21, 1, 8, 0.1, 52],
  [9, -3.9, 10.8, -7, 3, 6, 0.47, 55],
  [11, -5.7, 18.3, -23, 6, 8, 0.8, 59],
  [14, -12.8, 39.8, -54, 12, 16, 1.1, 63],
  [17, -26.6, 75.4, -78, 28, 29, 2.2, 69],
  [21, -35.2, 118.8, -77, 67, 34, 4, 76],
  [25, -27.7, 124.2, -52, 88, 46, 2, 77],
  [29, -8.3, 101.7, -17, 68, 57, -2, 72],
  [33, 1.7, 64.3, 15, 24, 42, -3, 66],
  [37, 2.3, 19.7, 39, 3, 22, -0.6, 62],
  [40, 0.4, 5.1, 39, 0, 12, 0, 55],
  [42, 0, 3.5, 37, 0, 9, 0, 54],
  [45, 0, 3.5, 37, 0, 9, 0, 54],
]
export const duration = path[path.length - 1][0]

// Time-aware cubic interpolation limits velocities near a change of
// direction. No stop at each key and no overshoot through the fountains.
function slope(i: number, dim: number) {
  if (!i || i === path.length - 1) return 0
  const a = path[i - 1],
    b = path[i],
    c = path[i + 1]
  const l = (b[dim] - a[dim]) / (b[0] - a[0])
  const r = (c[dim] - b[dim]) / (c[0] - b[0])
  return l * r <= 0 ? 0 : (2 * l * r) / (l + r)
}
function channel(i: number, t: number, dim: number) {
  const a = path[i],
    b = path[i + 1],
    step = b[0] - a[0]
  const u = (t - a[0]) / step,
    v = 1 - u
  return (
    a[dim] * v * v * (1 + 2 * u) +
    b[dim] * u * u * (3 - 2 * u) +
    step * u * v * (v * slope(i, dim) - u * slope(i + 1, dim))
  )
}
export function parkReveal(camera: PerspectiveCamera) {
  const home = new Vector3(),
    q = new Quaternion(),
    rotation = new Euler(0, 0, 0, 'YXZ')
  let fov = 0,
    near = 0,
    at = 0,
    playing = false,
    paused = false
  const { smootherstep, clamp, lerp, DEG2RAD } = MathUtils
  function seek(time: number) {
    at = clamp(time, 0, duration)
    const i = Math.max(
      0,
      path.findIndex((p, j) => j < path.length - 1 && at <= path[j + 1][0]),
    )
    const n = (d: number) => channel(i, at, d)
    const margin = Math.min(at, duration - at)
    const blend = smootherstep(margin, 0, 3.5)
    const slide = smootherstep(margin, 1.74, 4.45)
    camera.position.set(
      lerp(home.x, n(1), slide),
      lerp(home.y, n(2), smootherstep(margin, 0, 2.7)),
      lerp(home.z, n(3), slide),
    )
    rotation.set(n(5) * DEG2RAD, -n(4) * DEG2RAD, n(6) * DEG2RAD)
    camera.quaternion.setFromEuler(rotation).slerp(q, 1 - blend)
    camera.fov = lerp(fov, n(7), blend)
    camera.near = lerp(near, 0.41, smootherstep(camera.position.y, 5, 36) * blend)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function start() {
    if (playing) return
    home.copy(camera.position)
    q.copy(camera.quaternion)
    fov = camera.fov
    near = camera.near
    at = 0
    paused = false
    playing = true
  }
  function stop() {
    if (!playing) return
    seek(duration)
    playing = paused = false
  }
  function tick(dt: number) {
    if (!playing || paused) return
    seek(at + dt)
    if (at >= duration) stop()
  }
  function handle(code: string) {
    if (code === 'Space') paused = !paused
    if (['Escape', 'KeyE', 'KeyT'].includes(code)) stop()
    if (code === 'ArrowLeft' || code === 'ArrowRight') seek(at + (code === 'ArrowLeft' ? -1 : 1) * 3)
  }
  return {
    start,
    stop,
    handle,
    tick,
    seek,
    get at() {
      return at
    },
    get playing() {
      return playing
    },
    get paused() {
      return paused
    },
  }
}

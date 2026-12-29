import * as T from 'three'
import type { V } from '../models/parts'
import { curve, spiral } from './floor.ts'
import type { Stage } from './sets'
import type { Shot } from './script'

// Dolly endpoints in the same room as the player. An action can hold the
// endpoint indefinitely without making the camera jump or timing out dialogue.
type Lens = [V, V, V, number]
// Optional reverse coverage for the two Rama conversations. Do not mutate
// the script or invalidate existing rehearsal drafts just to add a lens.
export const hallAngles: Record<string, Lens> = {
  meridian: [[176.98, 1.99, -26.21],[178.18,2.23,-26.72],[184.7,2.94,-29.94],66],
  forecourt: [[190.88,2.29,-32.43],[190.74,2.11,-30.97],[184.15,2.82,-28.61],68],
}
export const shots: Record<string, Lens> = {
  arch: [[-3.68, 1.11, 7.81], [-2.54, 1.45, 6.12], [0.3, 2.3, -4.3], 59],
  view: [[0.52, 1.82, 3.77], [0.61, 1.75, 2.44], [-0.64, 2, -8.2], 47],
  probe: [[-4.57, 2.54, -1.52], [-3.49, 2.91, -2.02], [-3.21, 2.74, -4.19], 41],
  ticket: [[-2.08, 1.83, -1.17], [-2.79, 1.53, -2.09], [-3.28, 1.287, -3.77], 46],
  ration: [[-2.79, 1.53, -2.09], [-2.49, 1.25, -2.31], [-3.19, 1.155, -3.62], 42],
  echo: [[-0.84, 1.83, -1.75], [-0.42, 1.91, -2.83], [0.1, 2.6, -12], 50],
  child: [[2.9, 1.29, 0.82], [2.31, 1.4, -0.47], [0.11, 1.21, -3.2], 46],
  book: [[-0.89, 1.36, -4.41], [-0.63, 1.2, -4.1], [-0.145, 0.96, -3.36], 36],
  leaving: [[-1.4, 1.79, -2.79], [0.25, 1.62, 1.08], [0.04, 1.6, -15], 46],
  cabin: [[1.26, 1.1, 1.21], [1.06, 1.43, 0.93], [-0.58, 1.65, -1.12], 68],
  rise: [[-1.12, 0.87, 0.98], [-0.44, 1.81, 0.85], [0.45, 0.48, -1.93], 68],
  bar: [[1.23, 1.59, 0.75], [1.1, 1.51, 0.32], [0.19, 1.2, -1.1], 56],
  grip: [[1.1, 1.51, 0.32], [0.88, 1.42, -0.36], [0.24, 1.13, -1.19], 45],
  tumble: [[1.1, 1.51, 0.32], [1.21, 2.21, 1.27], [0, 1.42, -0.58], 69],
  track: [[3.52, 1.05, 5.62], [2.58, 1.44, 4.72], [-2.52, 1.48, -4.9], 55],
  friend: [[-0.46, 1.66, -2.17], [-0.89, 1.6, -2.31], [-2.77, 1.45, -3.34], 37],
  heat: [[-1, 1.49, -0.42], [-1.24, 1.32, -0.53], [-1.54, 1.11, -1.54], 38],
  extend: [[0.46, 1.26, -2.48], [0.04, 1.47, -5.8], [0, 0.57, -13.55], 60],
  coil: [[0.22, 1.47, -5.72], [-1.15, 1.38, -10.3], [-14, -0.1, -38], 68],
  patrol: [[1.46, 1.61, -1.97], [1.31, 1.54, -2.18], [0.55, 1.36, -4], 53],
  table: [[-0.78, 1.75, 1.92], [-0.38, 1.58, 1.54], [0.46, 1.08, -1.63], 54],
  drink: [[0.19, 1.29, -0.18], [0.46, 1.17, -0.37], [0.746, 1.02, -1.08], 42],
  bag: [[-1.38, 1.24, 1.11], [-1.56, 1.19, 1.01], [-2.11, 0.86, 0.17], 45],
  candies: [[0.31, 1.21, -1.962], [0.392, 1.122, -2.097], [0.34, 0.882, -2.218], 38],
  paper: [[0.33, 1.6, -1.82], [0.36, 1.52, -1.96], [0.37, 0.86, -2], 40],
  door: [[-1.27, 1.43, 3.72], [-0.54, 1.29, 1.22], [0, 1.49, -4.8], 51],
  gear: [[0.77, 0.63, -1.61], [1.21, 1.18, -1.59], [0.7, 1.26, -4.89], 59],
  log: [[-1.34, 1.72, 1.8], [-1.69, 1.52, 1.65], [-1.94, 1.4, 0.67], 40],
  socket: [[1.01, 1.46, -3.1], [1.43, 1.43, -3.16], [1.62, 1.32, -4.12], 43],
  rings: [[-4.17, 3.36, 8.68], [-3.26, 2.48, 6.15], [0.27, -1.08, -7.5], 67],
  lock: [[-0.13, 1.64, 5.38], [0.21, 1.51, 5.01], [-1.95, 1.03, -0.16], 59],
  pulse: [[0.93, 1.75, 5.71], [0.26, 1.62, 5.13], [-0.85, 1.5, 3.42], 46],
  locker: [[-1.1, -3.02, -6.55], [-0.57, -3.25, -6.84], [0, -3.33, -9.34], 47],
  // Tilt up from the flowers to the vanishing point on the stern.
  express: [[1.64, 0.68, 30.89], [0, 1.69, 33.42], [0, 11.36, -28], 54],
  dial: [[-18.9, 1.84, -17.75], [-17.7, 2.78, -21.42], [0, 6.71, -28], 46],
  crown: [[153, 24, 2], [159, 15.7, -4.8], [186, 12.83, -28], 37],
  villa: [[85, 19.4, 14], [111, 12.8, -2], [178, 4.6, -28], 38],
  roses: [[140.7, 1.32, -30.28], [143.65, 1.63, -29.71], [179, 4.1, -28], 48],
  office: [[-50.14, 17.91, -28.57], [-49.89, 17.48, -27.8], [0, 6.13, -26], 47],
  morning: [[104, 4.22, -76], [124, 6.26, -73], [186, 8.25, -28], 33],
  name: [[-51.12, 17.64, -28], [-51.06, 17.48, -28], [-51, 16.916, -28], 50],
  take: [[-0.57, -3.25, -6.84], [0.17, -3.23, -7.12], [0, -3.34, -9.34], 61],
}
export function shotDuration(line: Shot) {
  return line[3] ?? Math.max(2.65, 1.07 + line[2].length * 0.147)
}
export function lens(camera: T.PerspectiveCamera, s: Stage, angle = s.shot, progress = s.u) {
  const [from, to, target, fov] = shots[angle] ?? hallAngles[angle]
  const t = T.MathUtils.smootherstep(progress, 0, 1)
  camera.position.set(...from).lerp(new T.Vector3(...to), t)
  camera.position.y += 0.006 * Math.sin(s.t * 1.8)
  const aim = new T.Vector3(...target)
  if (angle === 'express') aim.y = T.MathUtils.lerp(0.15, aim.y, t)
  if (angle === 'locker' || angle === 'take') {
    const end = spiral(-8)
    curve(camera.position, end)
    curve(aim, end)
  }
  camera.lookAt(aim)
  if (angle === 'tumble') camera.rotateZ(t * 0.91)
  if (angle === 'grip') camera.rotateZ(0.037 * Math.sin(Math.PI * t))
  if (angle === 'rings') camera.rotateZ(-0.16 + t * 0.14)
  camera.fov = fov
  camera.updateProjectionMatrix()
}

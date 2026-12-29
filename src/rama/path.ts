import { mayWalk } from './walk.ts'
import type { Position } from './rail/service.ts'

// Search only on a request for directions. The character then follows
// the resulting corner points using the same controller and capsule as WASD.
export function walkingPath(start: Position, end: Position) {
  const clear = (x: number, z: number) => mayWalk(x, z, 1, 0.405)
  function visible(a: Position, b: Position) {
    const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.16)
    for (let i = 1; i <= n; i++) {
      if (!clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false
    }
    return true
  }
  if (visible(start, end)) return [end]
  const stride = 800,
    step = 0.5
  const id = (p: Position) => Math.round((p.z + 110) / step) * stride + Math.round((p.x + 50) / step)
  const point = (index: number) => ({
    x: (index % stride) * step - 50,
    z: Math.floor(index / stride) * step - 110,
  })
  const origin = id(start),
    target = id(end)
  const before = new Int32Array(stride * 390)
  const fringe = new Int32Array(before.length)
  fringe[0] = origin
  before[origin] = -1
  let first = 0,
    last = 1
  while (first < last && !before[target]) {
    const k = fringe[first++]
    for (const d of [1, -1, stride, -stride]) {
      const key = k + d
      if (before[key]) continue
      const p = point(key)
      if (!clear(p.x, p.z)) {
        before[key] = -2
        continue
      }
      before[key] = k
      fringe[last++] = key
      if (key === target) break
    }
  }
  if (before[target] <= 0) return []
  const raw: Position[] = [end]
  for (let i = target; i !== origin; i = before[i]) raw.push(point(i))
  const path: Position[] = []
  let current = start
  for (let j = raw.length - 1; j >= 0; ) {
    let k = j
    while (k > 0 && visible(current, raw[k - 1])) k--
    path.push((current = raw[k]))
    j = k - 1
  }
  return path
}

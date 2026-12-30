import * as T from 'three'
import { atArc, circumference, point, radius } from '../plan'
import { branches, connections } from './grid'

// Reserve the same right of way on the surface that the express mesh uses.
// The bins stop the atlas builder from scanning every turnout per building.
const pitch = circumference / 1024
const key = (s: number, a: number) => Math.floor(a / pitch) * 1024 + Math.floor(atArc(s) / pitch)
const reserved = new Set<number>()
for (const run of connections)
  for (const p of run.points) {
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) reserved.add(key(p.s + pitch * i, p.a + pitch * j))
  }
export const onApproach = (s: number, a: number) => reserved.has(key(s, a))

export function plotLinks(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.beginPath()
  for (const run of connections) {
    let last = run.points[0].s
    ctx.moveTo(last, run.points[0].a)
    for (const { s, a } of run.points) {
      if (Math.abs(s - last) > circumference / 2) {
        // A line through the fold leaves one edge and re-enters the other.
        ctx.lineTo(last + atArc(s - last), a)
        ctx.moveTo(s - atArc(s - last), a)
      }
      ctx.lineTo(s, a)
      last = s
    }
  }
  ctx.lineWidth = 50
  ctx.strokeStyle = '#364c50'
  ctx.stroke()
  ctx.lineWidth = 19
  ctx.strokeStyle = '#a4b5b0'
  ctx.stroke()
  for (const k of branches) {
    ctx.fillStyle = '#ffe4a8'
    ctx.fillRect(k.s - 105, k.a - 61, 210, 122)
  }
  ctx.restore()
}

// Distant guideways share one indexed sweep. Full track hardware is local
// to the passenger, so the number of draw calls does not depend on stops.
export function linkGeometry(distant = false) {
  const pos: number[] = [],
    rgb: number[] = [],
    indices: number[] = []
  const profile = [
    [-5.24, 2.13],
    [-5.24, 1.07],
    [-4.76, 1.07],
    [0, 1.52],
    [4.76, 1.07],
    [5.24, 1.07],
    [5.24, 2.13],
  ]
  const colors = [0x314851, 0xefce99, 0xadbcbb, 0x192e3d, 0xadbcbb, 0xefce99, 0x314851].map(
    (t) => new T.Color(t),
  )
  const edges = distant ? [0, 1, 3, 5, 6] : profile.map((_, i) => i)
  const row = edges.length
  for (const run of connections) {
    let prev: (typeof run.points)[number] | undefined
    for (const p of run.points) {
      if (
        prev &&
        p !== run.points.at(-1) &&
        p.d - prev.d < (distant ? 141 : 79) &&
        Math.abs(p.yaw - prev.yaw) < (distant ? 0.09 : 0.056)
      )
        continue
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw)
      for (const [j, key] of edges.entries()) {
        const [side, drop] = profile[key]
        const i = pos.length / 3
        pos.push(...point(p.s - (side * s * radius) / (radius - p.h), p.a + side * c, p.h - drop))
        colors[key].toArray(rgb, rgb.length)
        if (prev && j) indices.push(i - row - 1, i - 1, i, i - row - 1, i, i - row)
      }
      prev = p
    }
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  mesh.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  mesh.setIndex(indices)
  return mesh
}

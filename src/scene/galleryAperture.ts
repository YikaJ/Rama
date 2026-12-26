import * as T from 'three'
import { galleryX, hall, shutterX } from '../models/gallery'
import { harbor } from '../models/portLayout'

// The glass faces -Z in port coordinates. A camera inside the closed shell
// can only see the exterior through it. Clip the window polygon BEFORE
// dividing by w, including when the eye looks along the wall. Never narrow
// the real render projection or the frustum used for the player and HUD.
export function galleryAperture() {
  const polygon = () => Array.from({ length: 12 }, () => new T.Vector4())
  let input = polygon(),
    output = polygon()
  const clip = new T.Matrix4()
  function distance(v: T.Vector4, plane: number) {
    if (plane === 0) return v.w - 0.001
    if (plane === 1) return v.w + v.x
    if (plane === 2) return v.w - v.x
    if (plane === 3) return v.w + v.y
    return v.w - v.y
  }
  return (eye: T.Vector3, vp: T.Matrix4, shutter: number) => {
    const { x } = eye,
      y = eye.y - harbor.floor,
      z = eye.z - harbor.radius
    let left = galleryX + hall.front,
      right = galleryX + hall.back
    if (
      x < left + 0.48 ||
      x > right - 0.48 ||
      Math.abs(z) > hall.half - 0.2 ||
      y < 0.2 ||
      y > hall.ceiling - 0.2
    )
      return undefined
    // Only trim a fully closed half. Even a narrow opening restores the
    // entire window before a sight line can emerge through the doorway.
    if (shutter <= shutterX(1, 0) + 1e-6) {
      if (x > galleryX + 0.4) left = galleryX - 0.1
      if (x < galleryX - 0.4) right = galleryX + 0.1
    }
    for (let i = 0; i < 4; i++) {
      const px = i === 1 || i === 2 ? right + 0.1 : left - 0.1
      input[i]
        .set(px, harbor.floor + (i < 2 ? 0.62 : 3.59), harbor.radius - 3.16, 1)
        .applyMatrix4(vp)
    }
    let n = 4
    for (let plane = 0; plane < 5; plane++) {
      let m = 0,
        a = input[n - 1],
        da = distance(a, plane)
      for (let i = 0; i < n; i++) {
        const b = input[i],
          db = distance(b, plane)
        if (da < 0 !== db < 0) output[m++].lerpVectors(a, b, da / (da - db))
        if (db >= 0) output[m++].copy(b)
        a = b
        da = db
      }
      if (!m) return null
      const temp = input
      input = output
      output = temp
      n = m
    }
    let x0 = 1,
      y0 = 1,
      x1 = -1,
      y1 = -1
    for (let i = 0; i < n; i++) {
      const p = input[i],
        a = p.x / p.w,
        b = p.y / p.w
      x0 = Math.min(x0, a)
      x1 = Math.max(x1, a)
      y0 = Math.min(y0, b)
      y1 = Math.max(y1, b)
    }
    // Guard strip covers the finite thickness of the glass and antialiasing.
    x0 = Math.max(-1, x0 - 0.031)
    x1 = Math.min(1, x1 + 0.031)
    y0 = Math.max(-1, y0 - 0.031)
    y1 = Math.min(1, y1 + 0.031)
    const dx = x1 - x0,
      dy = y1 - y0
    return clip.set(
      2 / dx,
      0,
      0,
      -(x1 + x0) / dx,
      0,
      2 / dy,
      0,
      -(y1 + y0) / dy,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
    )
  }
}

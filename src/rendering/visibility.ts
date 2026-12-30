import * as T from 'three'

// One retained view for each local frame. The caller owns the bounds and
// the choice of detail. Project sizes in logical pixels, even when the
// internal image or a secondary pass is rendered at a lower resolution.
export class SceneView {
  readonly eye = new T.Vector3()
  readonly frustum = new T.Frustum()
  readonly clip = new T.Matrix4()
  private next = new T.Matrix4()
  private inverse = new T.Matrix4()
  private valid = false
  height = 0
  focal = 0
  changed = false

  update(camera: T.PerspectiveCamera, height = 0, localToWorld?: T.Matrix4, crop?: T.Matrix4) {
    camera.updateWorldMatrix(true, false)
    this.next.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (localToWorld) this.next.multiply(localToWorld)
    if (crop) this.next.premultiply(crop)
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    if (localToWorld) this.eye.applyMatrix4(this.inverse.copy(localToWorld).invert())
    return this.commit(height, height * camera.projectionMatrix.elements[5] * 0.5)
  }

  // Compose an already cropped parent view with a moving child, without
  // applying a second optical projection or losing the aperture.
  relativeTo(parentClip: T.Matrix4, parentEye: T.Vector3, localToParent: T.Matrix4, focal = 0) {
    this.next.multiplyMatrices(parentClip, localToParent)
    this.eye.copy(parentEye).applyMatrix4(this.inverse.copy(localToParent).invert())
    return this.commit(0, focal)
  }

  // A portal may depend on the full view. Applying the crop here makes
  // it part of the comparison so the next full view restores all planes.
  narrow(crop: T.Matrix4) {
    this.next.multiplyMatrices(crop, this.clip)
    return this.commit(this.height, this.focal)
  }

  private commit(height: number, focal: number) {
    this.changed =
      !this.valid || this.height !== height || this.focal !== focal || !this.clip.equals(this.next)
    if (this.changed) {
      this.clip.copy(this.next)
      this.frustum.setFromProjectionMatrix(this.clip)
      this.height = height
      this.focal = focal
      this.valid = true
    }
    return this
  }
}

// Hysteresis suppresses detail swaps when a view hovers at a threshold.
export function tierFor(old: number, distance: number, levels: readonly number[]) {
  let level = old
  while (level > 0 && distance < levels[level] * (old < 0 ? 1 : 0.88)) level--
  while (level + 1 < levels.length && distance >= levels[level + 1] * (old < 0 ? 1 : 1.12)) level++
  return level
}

// Test all four rays, not just the optical axis. A fast reversal can leave
// a corner uncovered even though the centre still lies in the capture.
export function coverageTest() {
  const corners = new T.Matrix4(),
    v = new T.Vector4()
  return (clip: T.Matrix4, camera: T.PerspectiveCamera) => {
    corners.multiplyMatrices(clip, camera.matrixWorld).multiply(camera.projectionMatrixInverse)
    for (let x = -1; x <= 1; x += 2)
      for (let y = -1; y <= 1; y += 2) {
        v.set(x, y, 1, 1).applyMatrix4(corners)
        if (v.w <= 0 || Math.max(Math.abs(v.x), Math.abs(v.y)) > v.w * 0.988) return false
      }
    return true
  }
}

// The previous view ray, expressed in current camera space, tells us
// which side a turn is exposing. Keep a guaranteed margin on both sides.
// Reflection flips screen X because its virtual camera reverses handedness.
export class ViewPadding {
  private ray = new T.Vector3()
  private pan = new T.Vector3()
  track(camera: T.PerspectiveCamera) {
    this.pan.copy(this.ray).transformDirection(camera.matrixWorldInverse)
    this.ray.setFromMatrixColumn(camera.matrixWorld, 2).negate()
  }
  project(
    source: T.PerspectiveCamera,
    target: T.PerspectiveCamera,
    scale: number,
    mirror = false,
    lead = true,
  ) {
    const p = target.projectionMatrix.elements,
      src = source.projectionMatrix.elements
    p[0] = src[0] * scale
    p[5] = src[5] * scale
    p[8] = src[8] * scale
    p[9] = src[9] * scale
    if (lead && this.pan.z < -0.9) {
      const limit = Math.min(0.104, (1 - scale) * 0.75)
      p[8] += T.MathUtils.clamp(-this.pan.x * p[0] * 3.5, -limit, limit)
      p[9] += T.MathUtils.clamp(-this.pan.y * p[5] * 3.5, -limit, limit)
    }
    if (mirror) p[8] = -p[8]
    target.projectionMatrixInverse.copy(target.projectionMatrix).invert()
  }
}

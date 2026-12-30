import * as T from 'three'
import type { Reflector } from 'three/addons/objects/Reflector.js'
import { SceneView, ViewPadding } from './visibility.ts'

// A reflector lies in local XY. Intersect its rectangle with the current
// six planes. A rectangle cut by six half-spaces has at most ten corners.
// Only exposed points have to fit inside the previous reflection texture.
function footprintTest(bounds: T.Box3) {
  const buffer = () => Array.from({ length: 10 }, () => new T.Vector2())
  let points = buffer(),
    scratch = buffer()
  return (frustum: T.Frustum, clip: T.Matrix4) => {
    const { min, max } = bounds
    points[0].set(min.x, min.y)
    points[1].set(max.x, min.y)
    points[2].set(max.x, max.y)
    points[3].set(min.x, max.y)
    let n = 4
    for (const { normal, constant } of frustum.planes) {
      let count = 0,
        a = points[n - 1]
      let prev = normal.x * a.x + normal.y * a.y + constant
      for (let i = 0; i < n; i++) {
        const b = points[i]
        const next = normal.x * b.x + normal.y * b.y + constant
        if (prev < 0 !== next < 0) scratch[count++].lerpVectors(a, b, prev / (prev - next))
        if (next >= 0) scratch[count++].copy(b)
        a = b
        prev = next
      }
      if (!count) return true
      const swap = points
      points = scratch
      scratch = swap
      n = count
    }
    // Keep a two-percent texture margin for the normal-map distortion.
    const p = clip.elements
    for (let i = 0; i < n; i++) {
      const { x, y } = points[i]
      const w = p[3] * x + p[7] * y + p[15]
      if (
        w <= 0 ||
        Math.abs(p[0] * x + p[4] * y + p[12]) > 0.96 * w ||
        Math.abs(p[1] * x + p[5] * y + p[13]) > 0.96 * w
      )
        return false
    }
    return true
  }
}

// Own the reflector's update, without changing its material or layers.
// Call once after placement and before the main pass. A reflection must
// never start another capture or consume the main view's shadow refresh.
export function planarCapture(surface: Reflector) {
  const draw = surface.onBeforeRender
  surface.onBeforeRender = () => {}
  const view = new SceneView(),
    padding = new ViewPadding()
  const eye = new T.PerspectiveCamera(),
    rotation = new T.Quaternion(),
    atEye = new T.Vector3()
  const clip = new T.Matrix4(),
    previous = new T.Matrix4(),
    placement = new T.Matrix4()
  let at = -Infinity,
    width = 0,
    height = 0,
    layers = -1
  surface.geometry.computeBoundingBox()
  const covered = footprintTest(surface.geometry.boundingBox!)
  return (
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    t: number,
    near = true,
    mask?: T.Object3D,
  ) => {
    if (scene.overrideMaterial || !surface.layers.test(camera.layers)) return false
    for (let parent: T.Object3D | null = surface; parent; parent = parent.parent)
      if (!parent.visible) return false
    surface.updateWorldMatrix(true, false)
    view.update(camera, 0, surface.matrixWorld)
    padding.track(camera)
    if (
      (view.eye.z < 0 && !surface.forceUpdate) ||
      !view.frustum.intersectsBox(surface.geometry.boundingBox!)
    )
      return false
    const target = surface.getRenderTarget()
    const elapsed = t - at
    atEye.setFromMatrixPosition(camera.matrixWorld)
    camera.getWorldQuaternion(rotation)
    const shift = eye.position.distanceToSquared(atEye)
    const cadence = shift < 0.00001 ? (near ? 1 / 16 : 0.34) : near ? 1 / 30 : 1 / 8
    if (
      !surface.forceUpdate &&
      elapsed >= 0 &&
      elapsed < cadence &&
      width === target.width &&
      height === target.height &&
      layers === surface.camera.layers.mask &&
      placement.equals(surface.matrixWorld) &&
      previous.equals(camera.projectionMatrix) &&
      shift < (near ? 0.018 : 0.78) &&
      eye.quaternion.angleTo(rotation) < 0.16 &&
      covered(view.frustum, clip)
    )
      return false

    at = -Infinity
    eye.position.copy(atEye)
    eye.quaternion.copy(rotation)
    eye.near = camera.near
    eye.far = camera.far
    eye.updateMatrixWorld()
    eye.projectionMatrix.copy(camera.projectionMatrix)
    padding.project(camera, eye, 0.83, true)
    const shadows = renderer.shadowMap
    const { needsUpdate, autoUpdate } = shadows
    const shown = mask?.visible,
      xr = renderer.xr.enabled
    const active = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace?.() ?? 0,
      level = renderer.getActiveMipmapLevel?.() ?? 0
    try {
      if (mask) mask.visible = false
      shadows.needsUpdate = false
      draw.call(surface, renderer, scene, eye, surface.geometry, surface.material as T.Material, null!)
      clip
        .multiplyMatrices(surface.camera.projectionMatrix, surface.camera.matrixWorldInverse)
        .multiply(surface.matrixWorld)
      previous.copy(camera.projectionMatrix)
      placement.copy(surface.matrixWorld)
      width = target.width
      height = target.height
      layers = surface.camera.layers.mask
      at = t
      return true
    } finally {
      if (mask) mask.visible = shown!
      surface.visible = true
      renderer.xr.enabled = xr
      shadows.needsUpdate = needsUpdate
      shadows.autoUpdate = autoUpdate
      if (renderer.getRenderTarget() !== active || face || level)
        renderer.setRenderTarget(active, face, level)
    }
  }
}

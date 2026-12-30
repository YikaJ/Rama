import * as T from 'three'
import type { Reflector } from 'three/addons/objects/Reflector.js'

// The projected texture stays registered to the water in world space.
// Capture a slightly wider view before the HDR pass rather than switching
// framebuffer in the middle of a multisampled park render.
export function planarCapture(surface: Reflector) {
  const draw = surface.onBeforeRender
  surface.onBeforeRender = () => {}
  const eye = new T.PerspectiveCamera()
  const clip = new T.Matrix4(),
    frustum = new T.Frustum()
  const previous = new T.Matrix4(),
    placement = new T.Matrix4()
  let at = -Infinity
  surface.geometry.computeBoundingBox()
  return (
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    t: number,
    near: boolean,
    mask?: T.Object3D,
  ) => {
    if (!surface.visible || scene.overrideMaterial) return
    surface.updateWorldMatrix(true, false)
    clip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(surface.matrixWorld)
    if (!frustum.setFromProjectionMatrix(clip).intersectsBox(surface.geometry.boundingBox!)) return
    const elapsed = Math.abs(t - at)
    const shift = eye.position.distanceToSquared(camera.position)
    // In the middle of the park the lake starts tens of metres away.
    // Reproject through small head turns, but invalidate on a fast pan,
    // a lens change, a close approach or a moving rail camera.
    if (
      !surface.forceUpdate &&
      placement.equals(surface.matrixWorld) &&
      previous.equals(camera.projectionMatrix) &&
      eye.quaternion.angleTo(camera.quaternion) < 0.095 &&
      shift < (near ? 0.018 : 0.78) &&
      elapsed < (shift < 0.00001 ? (near ? 1 / 16 : 0.34) : near ? 1 / 30 : 1 / 8)
    )
      return

    eye.copy(camera, false)
    eye.projectionMatrix.elements[0] *= 0.83
    eye.projectionMatrix.elements[5] *= 0.83
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    const shadow = renderer.shadowMap.needsUpdate
    const shown = mask?.visible
    try {
      if (mask) mask.visible = false
      renderer.shadowMap.needsUpdate = false
      draw.call(surface, renderer, scene, eye, surface.geometry, surface.material as T.Material, null!)
      previous.copy(camera.projectionMatrix)
      placement.copy(surface.matrixWorld)
      at = t
    } finally {
      if (mask) mask.visible = shown!
      renderer.shadowMap.needsUpdate = shadow
    }
  }
}

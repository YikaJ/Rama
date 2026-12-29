import * as T from 'three'
import { handLight } from './beam'
import { irradianceUniforms, type Bake } from './transport'
import type { Quality } from '../quality'
import { profiles } from '../quality'
import { wearerUniforms } from './wearerShade'

export function roomLight(renderer: T.WebGLRenderer, scene: T.Scene, bake: Bake, quality: Quality) {
  scene.updateMatrixWorld(true)
  const world = scene.matrixWorld.clone()
  const toSite = world.clone().invert()
  const float = renderer.extensions.has('EXT_color_buffer_float')
  const type = float ? T.HalfFloatType : T.UnsignedByteType
  const lamp = handLight(bake.scene, toSite, float && quality !== 'low')
  const size = quality === 'high' ? 3072 : profiles[quality].shadow
  const solar = new T.WebGLRenderTarget(size, size, { depthTexture: new T.DepthTexture(size, size) })
  const sun = new T.OrthographicCamera(-16.8, 16.8, 16.8, -16.8, 0.5, 80)
  const solarDir = new T.Vector3(...bake.scene.sun).normalize()
  const center = new T.Vector3(0, 3.9, 1.48).applyMatrix4(world)
  sun.position.copy(center).addScaledVector(solarDir.clone().transformDirection(world), 36)
  sun.lookAt(center)
  sun.updateMatrixWorld()
  const depthOnly = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide })
  const mirrorCamera = new T.PerspectiveCamera()
  mirrorCamera.layers.enable(1)
  mirrorCamera.layers.enable(2)
  const mirror = new T.WebGLRenderTarget(1, 1, {
    type,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  const sky = new T.WebGLCubeRenderTarget(quality === 'low' ? 128 : 256, {
    type,
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  })
  const probe = new T.CubeCamera(0.05, 50, sky)
  probe.layers.enable(1)
  const capturePoint = new T.Vector3(0.21, 2.3, 0.24)
  probe.position.copy(capturePoint).applyMatrix4(world)
  const u = {
    ...irradianceUniforms(bake),
    ...lamp.uniforms,
    ...wearerUniforms(),
    solarDir: { value: solarDir },
    solarPower: { value: new T.Vector3(...bake.scene.power) },
    toSite: { value: toSite },
    solarDepth: { value: solar.depthTexture },
    shadowTexel: { value: 1 / size },
    solarVP: { value: sun.projectionMatrix.clone().multiply(sun.matrixWorldInverse).multiply(world) },
    capturePoint: { value: capturePoint },
    localSpecular: { value: null as T.Texture | null },
    roomSpec: { value: 0 },
    mirrorGain: { value: 0 },
    mirrorVP: { value: new T.Matrix4() },
    mirrorBuffer: { value: null as T.Texture | null },
    time: { value: 0 },
  }
  const dir = new T.Vector3(),
    view = new T.Matrix4(),
    projection = new T.Matrix4()
  const resolution = Math.min(1024, profiles[quality].reflection)
  const planeY = scene.position.y
  let still = -1,
    lit = false
  let sunChanged = true
  const lastDirection = new T.Vector3()
  function setSun(direction: T.Vector3, color: T.Color, power: number) {
    u.solarPower.value.set(color.r, color.g, color.b).multiplyScalar(8.8 * power)
    if (lastDirection.distanceToSquared(direction) < 0.000016) return
    lastDirection.copy(direction)
    solarDir.copy(direction).transformDirection(toSite)
    sun.position.copy(center).addScaledVector(direction, 36)
    sun.lookAt(center)
    sun.updateMatrixWorld()
    u.solarVP.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse).multiply(world)
    sunChanged = true
    still = -1
  }
  function update(
    camera: T.PerspectiveCamera,
    t: number,
    flash: boolean,
    gi: boolean,
    reflect: boolean,
    dynamic: boolean,
    beamScene = scene,
  ) {
    camera.updateMatrixWorld()
    const saved = renderer.getRenderTarget()
    const refresh = Number(gi) !== u.giGain.value
    u.time.value = t
    u.giGain.value = gi ? 1 : 0
    if (sunChanged) {
      const original = scene.overrideMaterial
      try {
        renderer.setRenderTarget(solar)
        scene.overrideMaterial = depthOnly
        renderer.render(scene, sun)
        sunChanged = false
      } finally {
        renderer.setRenderTarget(saved)
        scene.overrideMaterial = original
      }
    }
    if (!lit || refresh) {
      // Never use the dynamic beam or recurse into the mirror while baking
      // the specular cubemap. All six views use the same transport data.
      u.lamp.value = 0
      u.localSpecular.value = null
      u.roomSpec.value = 0
      u.mirrorGain.value = 0
      const before = u.casts.value
      u.casts.value = 0
      try {
        probe.update(renderer, scene)
      } finally {
        u.casts.value = before
      }
      u.roomSpec.value = 1
      u.localSpecular.value = sky.texture
      lit = true
      still = -1
    }
    const relight = flash !== !!u.lamp.value
    lamp.update(renderer, beamScene, camera, flash, u.sourceShoulder.value)
    u.mirrorGain.value = reflect ? 1 : 0
    if (!reflect) {
      still = -1
      return
    }
    if (
      !relight &&
      !dynamic &&
      still >= 0 &&
      t - still < 0.125 &&
      projection.equals(camera.projectionMatrix) &&
      view.elements.every(
        (v, i) => Math.abs(v - camera.matrixWorld.elements[i]) < (i < 12 ? 0.00035 : 0.0012),
      )
    )
      return
    view.copy(camera.matrixWorld)
    projection.copy(camera.projectionMatrix)
    still = t
    mirror.setSize(
      Math.round(resolution * Math.min(1, camera.aspect)),
      Math.round(resolution / Math.max(1, camera.aspect)),
    )
    mirrorCamera.position.copy(camera.position)
    mirrorCamera.position.y = 2 * planeY - camera.position.y
    camera.getWorldDirection(dir)
    dir.y = -dir.y
    mirrorCamera.up.setFromMatrixColumn(camera.matrixWorld, 1)
    mirrorCamera.up.y = -mirrorCamera.up.y
    mirrorCamera.lookAt(dir.add(mirrorCamera.position))
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix)
    mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    mirrorCamera.updateMatrixWorld()
    u.mirrorVP.value.copy(projection).multiply(mirrorCamera.matrixWorldInverse).multiply(world)
    u.mirrorBuffer.value = null
    u.mirrorGain.value = 0
    // Reflect the room above the finish. Clip the underside of walls and
    // sockets with the plane in camera space, as for an oblique near plane.
    const clip = new T.Plane(new T.Vector3(0, 1, 0), -planeY - 0.002).applyMatrix4(
      mirrorCamera.matrixWorldInverse,
    )
    const q = new T.Vector4(Math.sign(clip.normal.x), Math.sign(clip.normal.y), 1, 1).applyMatrix4(
      mirrorCamera.projectionMatrixInverse,
    )
    const cp = new T.Vector4().set(...clip.normal.toArray(), clip.constant)
    cp.multiplyScalar(2 / cp.dot(q))
    const e = mirrorCamera.projectionMatrix.elements
    e[2] = cp.x
    e[6] = cp.y
    e[10] = cp.z + 1
    e[14] = cp.w
    try {
      renderer.setRenderTarget(mirror)
      renderer.render(scene, mirrorCamera)
    } finally {
      renderer.setRenderTarget(saved)
      u.mirrorBuffer.value = mirror.texture
      u.mirrorGain.value = 1
    }
  }
  return { u, update, setSun }
}

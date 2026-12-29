import { needsTurn } from './scene/phone'
import { filmAmount, filmColor } from './lighting/filmColor'
import { pageURL } from './scene/paths.ts'
import { residentialCamera } from './scene/residentialCamera'
import { SceneSlot } from './scene/residency'
import { stationOperations } from './stationOperations'
import { renderComparison } from './scene/renderComparison'
import { stationOutput } from './scene/stationOutput'
import { ShuttleResidence } from './models/ferry/residence'
import { BoardingDepth } from './boardingDepth'
import { boarding } from './boarding'
import { mannequin } from './models/mannequin'
import { profiles, dimensions, readQuality, type Quality } from './quality'
import type { Reflector } from 'three/addons/objects/Reflector.js'
import {
  recordDraw,
  resetStats,
  isTesting,
  bindPerformance,
  beforeDraw,
  afterDraw,
  resetBudget,
  suspendMeter,
  internalSize,
  monitoring,
  bindResources,
} from './monitor'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { flightFx } from './models/ferry/flightFx'
import { updateInstruments } from './models/ferry/instruments'
import { rig } from './models/ferry/motion'
import type { Pose } from './models/ferry/sequence'
import { tickPlayer } from './ferryPlayer'
import { contactPass } from './models/ferry/camera'
import { hangar } from './models/ferry/stage'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { sky } from './sky'
import { bridge } from './walk'
import { skins, quay, radius as stationRadius } from './models/structure'
import { berth07 } from './models/dock'
import { instance, defaults } from './models'
import { m, installHullMaps, type V, type Params } from './models/parts'

installHullMaps()
const canvas = document.querySelector('canvas')!
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: false,
  logarithmicDepthBuffer: true,
  alpha: true,
  powerPreference: 'high-performance',
})
bindPerformance(renderer.getContext() as WebGL2RenderingContext)
let quality: Quality = readQuality()
renderer.info.autoReset = false
renderer.setPixelRatio(1)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.02
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(34, 1, 1, 160000)
const actor = mannequin()
const residence = new ShuttleResidence()
let readyMs = 0
const routes = new SceneSlot(
  () => boarding(scene, camera, canvas, actor, displayAction, live),
  (route) => {
    route.dispose()
    prepared = false
    queueMicrotask(() => window.dispatchEvent(new Event('gm-residency')))
  },
)
const avatars = new SceneSlot(
  () => actor,
  (a) => {
    a.dispose()
    prepared = false
    queueMicrotask(() => window.dispatchEvent(new Event('gm-residency')))
  },
)
bindResources(() => {
  const state = residence.report()
  const slots = [state.shell, state.fittings, routes.report(), avatars.report()]
  return {
    detail: operations?.level() ?? (aboard() ? '可行走舱室' : state.detail),
    bytes: state.bytes + (routes.resident?.ownedBytes ?? 0),
    readyMs,
    loads: slots.reduce((v, s) => v + s.loads, 0),
    evictions: slots.reduce((v, s) => v + s.releases, 0),
    stopped: !!onboard && !onboard.needsFrame() && !monitoring(),
    motion: aboard() ? onboard?.motionStats() : undefined,
  }
})
export function prefetchFlightDeck() {
  residence.prefetch()
}
export function cancelFlightPrefetch() {
  residence.cancelPrefetch()
}
let cameraPinned = false
const localDepth = new BoardingDepth()
const corridor = bridge(scene, camera, canvas, actor, journey)
let operations: ReturnType<typeof stationOperations> | undefined
let comparison: ReturnType<typeof renderComparison> | undefined
let followService = false
let onboard: ReturnType<typeof boarding> | undefined
const aboard = () => walking && id === 'shuttle'
let walking = false
const controls = new OrbitControls(camera, canvas)
const housingLens = residentialCamera(camera, controls)
controls.mouseButtons.RIGHT = null
// Pointer activation of a toolbar action should return shortcuts to the viewport.
canvas.tabIndex = -1
document.addEventListener('click', (event) => {
  if (
    event.detail &&
    event.target instanceof Element &&
    event.target.closest('button, nav a')
  )
    canvas.focus({ preventScroll: true })
})
function setPan(held: boolean) {
  controls.mouseButtons.LEFT = held ? T.MOUSE.PAN : T.MOUSE.ROTATE
  canvas.style.cursor = held ? 'move' : ''
}
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || !controls.enabled) return
  const target = event.target
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.matches('input, textarea, select, button:focus-visible'))
  )
    return
  event.preventDefault()
  setPan(true)
})
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space') setPan(false)
})
window.addEventListener('blur', () => setPan(false))
canvas.addEventListener('pointercancel', () => setPan(false))
controls.autoRotateSpeed = 0.72
controls.enableDamping = true
controls.dampingFactor = 0.14
const pmrem = new T.PMREMGenerator(renderer)
const room = new RoomEnvironment()
scene.environment = pmrem.fromScene(room).texture
scene.environmentIntensity = 0.28
room.dispose()
pmrem.dispose()
const sun = new T.DirectionalLight(0xffecd8, 5.1)
sun.position.set(21, 22, -15).multiplyScalar(490)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 4096)
Object.assign(sun.shadow.camera, {
  left: -5600,
  right: 5600,
  top: 5600,
  bottom: -5600,
  far: 32000,
})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = 0.62
sun.shadow.bias = -0.000025
const rim = new T.DirectionalLight(0x9cbcd7, 1.15)
rim.position.set(-8, 3, 5)
const fill = new T.DirectionalLight(0x91bdeb, 0.53)
fill.position.set(4, -4, 5)
sun.shadow.autoUpdate = false
sun.shadow.needsUpdate = true
scene.add(sun, rim, fill, new T.HemisphereLight(0xcaddff, 0x53678a, 0.14))
let model: T.Group,
  id = 'station',
  mode = 'perspective',
  lastRadius = 1
const views: Record<string, V> = {
  front: [0, 0, 1],
  top: [0, 1, 0.00001],
  side: [1, 0, 0],
  perspective: [0.53, 0.55, 1],
}
const poses: Record<string, V> = {
  shuttle: [-1.22, 0.293, -1.19],
  antenna: [1.3, 0.7, 0.61],
  solar: [0.23, 1, 1],
  hub: [0.72, 0.31, 1],
  dock: [0.48, 1.43, -1],
}
// Aim along the open starboard approach, clear of the foremost loading arm.
// The movie and the static shot share the same endpoint on the real ship.
const approachAim = new T.Vector3(
  0,
  quay.floor + berth07.y + 9,
  quay.radius + berth07.z,
)
const approachOffset = new T.Vector3(100, 47, -106)
const cameraAxis = new T.Vector3(0, 1, 0)
const harborAim = new T.Vector3(0, quay.floor + 5, quay.radius + 7)
const harborOffset = new T.Vector3(-296, 232, -312)
// Present a fresh frame synchronously for capture. Normal animation can use
// the default discardable back buffer instead of preserving every frame.
export function capture() {
  draw()
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG 编码失败'))),
      'image/png',
    )
  })
}
function detach(keepLens = false) {
  if (!keepLens) housingLens.leave()
  if (!model) return
  comparison?.dispose()
  comparison = undefined
  operations?.dispose()
  operations = undefined
  residence.close()
  model.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
  })
  scene.remove(model)
}
const hdr = new T.WebGLRenderTarget(1, 1, {
  type: T.HalfFloatType,
  samples: 0,
  depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
})
const post = new EffectComposer(renderer, hdr)
const drawCity = stationOutput()
post.addPass(new RenderPass(scene, camera))
const contact = contactPass()
post.addPass(contact)
// Downsample at the pass itself so a scale change never allocates full-size
// bloom buffers just to shrink and immediately discard them.
class SceneBloom extends UnrealBloomPass {
  override setSize(width: number, height: number) {
    const scale = aboard() || id === 'station' ? 0.5 : 1
    super.setSize(Math.ceil(width * scale), Math.ceil(height * scale))
  }
}
const bloom = new SceneBloom(new T.Vector2(1, 1), 0.36, 0.42, 0.94)
post.addPass(bloom)
const output = new OutputPass()
// Reuse the composer's tone-mapped buffer before sRGB and edge smoothing.
output.material.uniforms.filmAmount = filmAmount()
const gradeFocus = { value: 0 }
output.material.uniforms.gradeFocus = gradeFocus
output.material.fragmentShader = output.material.fragmentShader
  .replace('void main()', filmColor + '\nuniform float gradeFocus;\nvoid main()')
  .replace('#ifdef SRGB_TRANSFER', 'gl_FragColor.rgb=gmPrint(gl_FragColor.rgb,0.,gradeFocus);\n#ifdef SRGB_TRANSFER')
post.addPass(output)
const antialias = new ShaderPass(FXAAShader)
post.addPass(antialias)
let live = false,
  dirty = true
let frameStart = 0
function draw() {
  renderer.info.reset()
  if (operations) housingLens.update(operations.homeAngle)
  operations?.prepare(walking || playStart ? '' : mode)
  if (
    id === 'shuttle' &&
    !walking &&
    residence.update(camera, innerHeight, cameraPinned, oldPose?.power ?? 0)
  ) {
    if (oldPose)
      updateInstruments(
        oldPose.action,
        oldPose.power,
        oldPose.speed,
        poseSeconds,
        oldPose.slide,
        oldPose,
      )
    sun.shadow.needsUpdate = true
    document.dispatchEvent(
      new CustomEvent('modeldetail', { detail: triangleCount(model) }),
    )
  }
  const timed =
    live && (id === 'shuttle' || !!operations) && frameStart > 0 && !preparing
  const probe = timed ? comparison?.sample(frameStart) : undefined
  if (probe && !probe.running) {
    comparison?.dispose()
    comparison = undefined
  }
  const area =
    probe?.area ??
    operations?.level() ??
    (aboard() ? onboard!.region() : (oldPose?.action ?? 'parked'))
  if (
    timed &&
    beforeDraw(frameStart, area, !comparison && (aboard() || !!operations))
  )
    sizePasses()
  if (bay && id === 'shuttle') {
    // Exclude only walls behind the observing camera.
    bay.visible = inBay && !m.white.wireframe && camera.layers.isEnabled(0)
    for (const wall of bay.children) {
      const dir = wall.userData.normal as T.Vector3 | undefined
      if (dir) wall.visible = camera.position.dot(dir) < 35
      if (wall.name === 'apron') {
        // A camera inside the flight deck cannot see the apron through the solid floor.
        wall.visible =
          !(
            aboard() &&
            camera.position.x < 2.45 &&
            Math.abs(camera.position.z + 8.88) > 1.8
          ) &&
          !(
            camera.position.z < -12.55 &&
            camera.position.z > -16.6 &&
            Math.abs(camera.position.x) < 1.8 &&
            camera.position.y < 2.5 &&
            camera.position.y > 0.12
          )
      }
    }
  }
  contact.enabled = live && id === 'shuttle'
  gradeFocus.value = contact.enabled && aboard() ? onboard?.focus.amount ?? 0 : 0
  if (contact.enabled) {
    const u = contact.uniforms
    const field = aboard() ? onboard?.focus : undefined
    u.attention.value = gradeFocus.value
    if (field && field.amount > 0) {
      u.viewToDeck.value.copy(camera.matrixWorld)
      u.visibleCases.value = field.count
      for (let i = 0; i < field.count; i++) {
        u.caseBounds.value[i].copy(field.bounds[i])
        u.caseLids.value[i].copy(field.hinges[i])
      }
      u.doorMin.value = field.door.min
      u.doorMax.value = field.door.max
      u.doorActivity.value = field.door.active
    }
    u.occlusionSamples.value = aboard()
      ? Math.max(3, Math.floor(profiles[quality].occlusion * 0.6))
      : profiles[quality].occlusion
    u.blurSamples.value = aboard()
      ? Math.max(2, Math.floor(profiles[quality].blur * 0.5))
      : profiles[quality].blur
    u.depthMap.value = post.readBuffer.depthTexture
    u.focusDepth.value = aboard()
      ? 9
      : camera.position.distanceTo(controls.target)
    u.logFar.value = Math.log2(1 + camera.far)
    u.localDepth.value.set(aboard() ? camera.near : 0, camera.far)
    u.projectionScale.value.set(
      1 / camera.projectionMatrix.elements[0],
      1 / camera.projectionMatrix.elements[5],
    )
  }
  bloom.strength = id === 'shuttle' ? 0.23 : id === 'station' ? 0.235 : 0.36
  bloom.enabled = probe?.bloom ?? true
  if (!probe?.skip) {
    if (probe?.empty) renderer.render(emptyProbe, camera)
    else if (live && operations && !probe?.direct) {
      const composited = operations.background(
        renderer,
        post.readBuffer,
        walking || playStart || probe ? '' : mode,
      )
      drawCity(
        renderer,
        scene,
        camera,
        post.readBuffer,
        bloom.enabled,
        composited,
        walking ? corridor.visual : undefined,
      )
    } else if (live && !probe?.direct) post.render()
    else renderer.render(scene, camera)
  }
  operations?.rendered()
  dirty = false
  if (timed) {
    afterDraw()
    recordDraw(frameStart, performance.now(), area, renderer.info)
  }
  frameStart = 0
}
function fit(dir: T.Vector3, thumb = false) {
  // The close shot changes only the camera. Keep the deck, stair and crane
  // geometry visible so the ship can still be judged in its surroundings.
  const berth = id === 'dock' && mode === 'berth' && !thumb
  const subject = berth ? model.getObjectByName('shuttle')! : model
  // Runtime batches can be empty (or extend far outside the structure).
  // Frame the surveyed city, independent of which sectors were in view.
  const surveyed = id === 'station' || id === 'ring'
  const axisScale = id === 'station' ? model.getObjectByName('hub')!.scale.y : 1
  const size = surveyed
    ? new T.Box3(
        new T.Vector3(
          -stationRadius,
          id === 'ring' ? -1950 : -4187.5 * axisScale,
          -stationRadius,
        ),
        new T.Vector3(
          stationRadius,
          id === 'ring' ? 1800 : 3218 * axisScale,
          stationRadius,
        ),
      )
    : new T.Box3().setFromObject(subject, true)
  const center = size.getCenter(new T.Vector3())
  lastRadius = size.getSize(new T.Vector3()).length() / 2
  camera.up
    .set(id === 'station' && mode === 'perspective' ? -0.153 : 0, 1, 0)
    .normalize()
  camera.near = Math.max(0.045, lastRadius * 0.00045)
  camera.far = Math.max(2500, lastRadius * 26)
  camera.updateProjectionMatrix()
  controls.update()
  const d = dir.normalize(),
    right = new T.Vector3().crossVectors(camera.up, d).normalize(),
    up = new T.Vector3().crossVectors(d, right)
  const width = window.innerWidth,
    height = window.innerHeight
  // When the navigation moves below the image, reserve vertical room for it.
  const stacked = (id === 'dock' || surveyed) && (width < 720 || height <= 620)
  const ratio = thumb
    ? 0.92
    : stacked
      ? 0.91
      : Math.max(0.25, Math.min(0.77, 1 - 320 / width))
  const vertical = thumb
    ? 0.92
    : Math.max(0.25, Math.min(0.79, 1 - (stacked ? 310 : 156) / height))
  const tan = Math.tan((camera.fov * Math.PI) / 360)
  let distance = 0
  const point = new T.Vector3()
  if (surveyed) {
    for (const [r, y] of [
      [stationRadius, 310],
      [stationRadius, -240],
      [3040, -1030],
      [560, id === 'ring' ? -2376 : -4187.5 * axisScale],
      [374, id === 'ring' ? 2226 : 3218 * axisScale],
    ]) {
      for (let i = 0; i < 64; i++) {
        const a = (i * Math.PI) / 32
        point.set(r * Math.sin(a), y, r * Math.cos(a)).sub(center)
        distance = Math.max(
          distance,
          point.dot(d) +
            Math.max(
              Math.abs(point.dot(right)) / (camera.aspect * ratio * tan),
              Math.abs(point.dot(up)) / (vertical * tan),
            ),
        )
      }
    }
  } else
    subject.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      if (o instanceof T.InstancedMesh) {
        if (!o.count) return
        o.computeBoundingBox()
        const box = o.boundingBox!
        if (box.isEmpty()) return
        for (const x of [box.min.x, box.max.x])
          for (const y of [box.min.y, box.max.y])
            for (const z of [box.min.z, box.max.z]) {
              point.set(x, y, z).applyMatrix4(o.matrixWorld).sub(center)
              distance = Math.max(
                distance,
                point.dot(d) +
                  Math.max(
                    Math.abs(point.dot(right)) / (camera.aspect * ratio * tan),
                    Math.abs(point.dot(up)) / (vertical * tan),
                  ),
              )
            }
        return
      }
      const a = o.geometry.attributes.position
      for (let j = 0; j < a.count; j++) {
        point.fromBufferAttribute(a, j).applyMatrix4(o.matrixWorld).sub(center)
        distance = Math.max(
          distance,
          point.dot(d) +
            Math.max(
              Math.abs(point.dot(right)) / (camera.aspect * ratio * tan),
              Math.abs(point.dot(up)) / (vertical * tan),
            ),
        )
      }
    })
  if (
    id === 'shuttle' &&
    !thumb &&
    (mode === 'perspective' || mode === 'berthOverview')
  )
    distance *= 1.018
  if (id === 'station' && !thumb && mode === 'perspective')
    distance *= stacked ? 0.98 : 0.965
  if (berth) distance *= 1.2
  controls.target.copy(center)
  camera.position.copy(center).addScaledVector(d, distance)
  camera.lookAt(center)
  controls.minDistance = lastRadius * 0.002
  controls.maxDistance =
    id === 'shuttle' ? Math.max(52, distance * 1.12) : distance * 4
}
export function thumbnail(key: string) {
  if (model?.parent) detach()
  if (bay) bay.visible = false
  scene.background = null
  scene.fog = null
  id = key
  model = instance(key, defaults)
  if (key === 'gallery') {
    model.position.set(0, 0, 0)
    model.rotation.set(0, 0, 0)
  }
  scene.add(model)
  sun.shadow.needsUpdate = true
  renderer.toneMappingExposure = 1.75
  renderer.setSize(128, 94, false)
  camera.aspect = 128 / 94
  camera.updateProjectionMatrix()
  fit(new T.Vector3(...(poses[key] ?? views.perspective)), true)
  renderer.render(scene, camera)
  renderer.toneMappingExposure = 1.02
  const url = canvas.toDataURL()
  detach()
  return url
}
const background = sky(renderer)
const emptyProbe = new T.Scene()
emptyProbe.background = background
let nominalWidth = 1,
  nominalHeight = 1
function sizePasses() {
  const [pw, ph] = internalSize(nominalWidth, nominalHeight)
  if (
    (id === 'station' || id === 'ring') &&
    (canvas.width !== pw || canvas.height !== ph)
  )
    renderer.setSize(pw, ph, false)
  if (post.readBuffer.width !== pw || post.readBuffer.height !== ph)
    post.setSize(pw, ph)
  else bloom.setSize(pw, ph)
  antialias.uniforms.resolution.value.set(1 / pw, 1 / ph)
}
function resize() {
  const w = innerWidth,
    h = innerHeight

  // A fixed render scale for this viewport. Playback and pause never
  // change buffers, shaders, lights, geometry or sampling density.
  const [pw, ph] = dimensions(
    w,
    h,
    devicePixelRatio,
    id === 'shuttle' || id === 'station' || id === 'ring' ? quality : 'high',
  )
  nominalWidth = pw
  nominalHeight = ph
  if (canvas.width !== pw || canvas.height !== ph) {
    renderer.setSize(pw, ph, false)
    resetBudget()
    sizePasses()
  }
  camera.aspect = w / h
  offset()
  camera.updateProjectionMatrix()
  scene.background = id === 'shuttle' && inBay ? night : background
  const ratio = camera.aspect / 1.6
  background.repeat.set(Math.min(1, ratio), Math.min(1, 1 / ratio))
  background.offset.set(
    (1 - background.repeat.x) / 2,
    (1 - background.repeat.y) / 2,
  )
}
export function offset() {
  dirty = true
  const w = innerWidth,
    h = innerHeight
  if (document.querySelector('aside')?.hidden) camera.clearViewOffset()
  else camera.setViewOffset(w, h, Math.min(w * 0.1, 116), 0, w, h)
}
const night = new T.Color(0x05080d)
const atmosphere = new T.FogExp2(0x223748, 0.0085)
let bay: T.Group | undefined
let inBay = true
const accent = new T.PointLight(0xff843a, 0, 31)
accent.position.set(-12, 1, 12)
const strip = new T.PointLight(0x93d8ff, 0, 29)
strip.position.set(6, 7, -18)
scene.add(accent, strip)
function lightRig() {
  const close = id === 'shuttle',
    stage = close && inBay
  if (stage && !bay) {
    bay = hangar()
    scene.add(bay)
    const mirror = bay.getObjectByName('apron') as Reflector
    setMirror(mirror)
  }
  if (bay) bay.visible = stage
  scene.background = stage ? night : background
  // Vary density, not the compiled material set, at the berth boundary.
  atmosphere.density = stage ? 0.0085 : 0
  scene.fog = close ? atmosphere : null
  scene.environmentIntensity = id === 'station' ? 0.28 : close ? 0.21 : 0.49
  renderer.toneMappingExposure = stage ? 0.89 : 1.02
  sun.position.copy(
    close
      ? new T.Vector3(-6, 27, -24)
      : new T.Vector3(21, 22, -15).multiplyScalar(id === 'dock' ? 16 : 490),
  )
  sun.intensity = stage ? 2.82 : close ? 2.98 : 5.1
  sun.color.setHex(stage ? 0xfff0dd : 0xffecd8)
  rim.position.set(...((close ? [6, 3, 5] : [-8, 3, 5]) as V))
  rim.intensity = close ? 1.82 : 1.15
  fill.position.set(...((close ? [-8, -1, 4] : [4, -4, 5]) as V))
  fill.intensity = close ? 0.43 : 0.53
  strip.intensity = stage ? 220 : 0
  accent.intensity = stage ? 156 : 0
  sun.shadow.needsUpdate = true

  dirty = true
}
const fx = flightFx()
scene.add(fx.group)
const blackSpace = new T.Color(0x01020a)
const portGlow = new T.PointLight(0x6ecbff, 0, 22)
portGlow.position.set(0, 0, 23)
scene.add(portGlow)
let poseShip: ReturnType<typeof rig> | undefined
let oldPose: Pose | undefined
let poseSeconds = 0
export function displayAction(state: Pose, seconds: number, distance: number) {
  if (id !== 'shuttle' || !poseShip) return
  if (inBay === state.space) {
    inBay = !state.space
    lightRig()
  }
  const mechanics =
    oldPose?.port !== state.port ||
    oldPose?.starboard !== state.starboard ||
    oldPose?.slide !== state.slide ||
    oldPose?.gear !== state.gear ||
    oldPose?.pitch !== state.pitch ||
    oldPose?.roll !== state.roll
  if (bay) {
    bay.position.y = -state.altitude
    bay.position.z = state.travel
  }
  scene.background = inBay ? night : state.warp > 0.29 ? blackSpace : background
  // The starboard plug unseats into its shaded recess in the berth.
  // Rebuild the static sun map at the endpoints, not for every millimetre.
  if (
    mechanics &&
    (!aboard() || state.starboard === 0 || state.starboard === 1)
  )
    sun.shadow.needsUpdate = true
  const changed =
    mechanics ||
    oldPose?.power !== state.power ||
    oldPose?.action !== state.action ||
    oldPose?.lift !== state.lift ||
    oldPose?.charge !== state.charge ||
    oldPose?.brake !== state.brake ||
    oldPose?.warp !== state.warp ||
    oldPose?.speed !== state.speed ||
    oldPose?.altitude !== state.altitude
  oldPose = state
  poseSeconds = seconds
  if (changed) poseShip(state)
  fx.group.quaternion.copy(model.quaternion)
  fx.update(
    seconds,
    state.power,
    state.speed,
    state.warp,
    distance,
    state.lift,
    state.brake,
  )
  portGlow.intensity = state.power * 66
  rim.intensity = 1.82 + state.warp * 1.23
  renderer.toneMappingExposure = (inBay ? 0.89 : 1.02) * (1 + state.flash * 0.5)
  const alpha = String(1 - state.flash * 0.48)
  if (canvas.style.opacity !== alpha) canvas.style.opacity = alpha
  if (!walking && residence.detailed)
    updateInstruments(
      state.action,
      state.power,
      state.speed,
      seconds,
      state.slide,
      state,
    )
  dirty = dirty || changed || fx.group.visible || mode === 'instruments'
}

function setMirror(mirror: Reflector) {
  // On foot the rough apron needs only the reflected lighting, without
  // drawing every occluded control, engine, seat and instrument twice.
  const lightsOnly = aboard() && quality !== 'ultra'
  mirror.camera.layers.set(lightsOnly ? 2 : 0)
  const size = Math.ceil(profiles[quality].reflection * (lightsOnly ? 0.5 : 1))
  mirror.getRenderTarget().setSize(size, Math.round(size * 0.625))
}
function adjustQuality() {
  const close = id === 'shuttle'
  const profile = profiles[quality]
  const size = Math.min(
    renderer.capabilities.maxTextureSize,
    close || id === 'station' || id === 'ring' ? profile.shadow : 4096,
  )
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size)
    sun.shadow.map?.dispose()
    sun.shadow.map = null
    sun.shadow.needsUpdate = true
  }
  const mirror = bay?.getObjectByName('apron') as Reflector | undefined
  if (close && mirror) setMirror(mirror)
  resetBudget()
  resize()
  sizePasses()
  resetStats()
  dirty = true
}
export function setQuality(key: Quality) {
  if (key === quality) return
  quality = key
  adjustQuality()
}
export function build(key: string, p: Params, reset = true) {
  dirty = true
  detach(!reset && key === id && mode === 'habitat')
  model = key === 'shuttle' ? residence.open() : instance(key, p)
  if (key === 'ring') {
    const wheel = new T.Group()
    wheel.name = 'wheel preview'
    wheel.add(model)
    model = wheel
  }
  scene.add(model)
  sun.shadow.needsUpdate = true
  id = key
  const close = key === 'shuttle'
  oldPose = undefined
  poseShip = close ? rig(model) : undefined
  fx.group.visible = false
  portGlow.intensity = 0
  canvas.style.opacity = ''
  if (!close) updateInstruments('parked', 0, 0, 0)
  const dock = key === 'dock'
  const span = close ? 26 : dock ? 168 : 5600
  lightRig()
  if (key === 'station' || key === 'ring')
    operations = stationOperations(
      scene,
      model,
      corridor.frame,
      camera,
      sun,
      controls.target,
      p.portLength,
      strip,
      accent,
    )
  if (
    import.meta.env.DEV &&
    key === 'station' &&
    pageURL().searchParams.get('compare') === '1'
  )
    comparison = renderComparison(scene)
  adjustQuality()
  Object.assign(sun.shadow.camera, {
    left: -span,
    right: span,
    top: span,
    bottom: -span,
    far: close ? 93 : dock ? 810 : 32000,
  })
  sun.shadow.normalBias = close ? 0.008 : dock ? 0.035 : 0.62
  sun.shadow.bias = close ? -0.000045 : -0.000025
  sun.shadow.camera.updateProjectionMatrix()
  if (key === 'gallery') {
    model.position.set(0, 0, 0)
    model.rotation.set(0, 0, 0)
  }
  if (live && key === 'station') {
    operations?.warmTraffic(renderer)
    sun.shadow.needsUpdate = true
  }
  if (reset) setView('perspective')
  return triangleCount(model)
}
function triangleCount(group: T.Group) {
  let triangles = 0
  group.traverseVisible((o) => {
    if (o instanceof T.Mesh)
      triangles +=
        ((o.geometry.index?.count ?? o.geometry.attributes.position.count) /
          3) *
        (o instanceof T.InstancedMesh ? o.count : 1)
  })
  return triangles
}
const tourButton = document.querySelector<HTMLButtonElement>('#journey')!
let reveal = 0,
  outwards = false
function updateTour() {
  const touring = reveal > 0 || outwards
  document.body.classList.toggle('touring', touring)
  tourButton.querySelector('span')!.textContent = outwards
    ? '返回廊桥'
    : '俯瞰全站'
  corridor.suspend(touring)
}
function journey() {
  if (!walking || aboard() || corridor.isInspecting()) return
  outwards = !outwards
  updateTour()
  tourButton.blur()
}
tourButton.onclick = journey

// A brief edit at the window avoids pulling the camera through bulkheads.
// Flight then remains in world space and can reverse at any point.
function journeyFrame(dt: number) {
  reveal = T.MathUtils.clamp(reveal + (outwards ? 1 : -1) * dt, 0, 10)
  if (reveal === 0) updateTour()
  const fade =
    T.MathUtils.smoothstep(reveal, 0, 0.33) *
    (1 - T.MathUtils.smoothstep(reveal, 0.33, 0.72))
  canvas.style.opacity = String(1 - fade)
  if (reveal < 0.33) {
    camera.near = 0.052
    camera.updateProjectionMatrix()
    corridor.step(0)
    return
  }
  placeJourney(T.MathUtils.smootherstep(reveal, 0.37, 10))
}
function placeJourney(u: number) {
  const origin = corridor.worldPosition()
  const point = origin.lerp(
    new T.Vector3(0, -240, 0),
    T.MathUtils.smoothstep(u, 0.63, 1),
  )
  const yaw = 3.05 - 2.6 * u
  const pitch = 0.17 + 0.255 * u + 0.64 * Math.sin(Math.PI * Math.pow(u, 0.68))
  const d = 9 * Math.pow(1810, u)
  camera.fov = 51 - u * 15
  camera.near = Math.max(0.05, d * 0.00012)
  camera.updateProjectionMatrix()
  camera.up.set(-0.18 * u, 1, 0).normalize()
  camera.position
    .set(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    )
    .multiplyScalar(d)
    .add(point)
  camera.lookAt(point)
}
let playStart = 0
const saved = new T.Vector3(),
  focus = new T.Vector3()
function finish() {
  if (!playStart) return
  playStart = 0
  dirty = true
  camera.position.copy(saved)
  camera.near = Math.max(0.045, lastRadius * 0.00045)
  camera.updateProjectionMatrix()
  controls.target.copy(focus)
  controls.enabled = true
  controls.update()
  document.dispatchEvent(new Event('endshot'))
}
// Only at the beginning of a manual door action. Looking through the
// windscreen or directly along the centreline has no nearer exterior door.
export function visibleDoor() {
  const x = model.worldToLocal(camera.position.clone()).x
  if (Math.abs(x) < 3.5) return null
  return x < 0 ? ('port' as const) : ('starboard' as const)
}
const details: Record<string, [V, V]> = {
  // Review links for the side legends and the adjacent supply manifold.
  livery: [
    [12.27, 8.84, 1.16],
    [3.27, 1.88, -3.02],
  ],
  portMark: [
    [-7.8, 0.54, -4.23],
    [-3.55, 1.7, -1.73],
  ],
  starboardMark: [
    [7.8, 0.54, -4.23],
    [3.55, 1.7, -1.73],
  ],
  cockpit: [
    [-11.7, 4.7, -25.6],
    [0, 0.25, -15.5],
  ],
  portHatch: [
    [-12.51, 0.67, -12.38],
    [-3.52, -0.43, -9.54],
  ],
  hatch: [
    [12.51, 0.67, -12.38],
    [3.52, -0.43, -9.54],
  ],
  engines: [
    [20, 5.8, 39],
    [2, 0.24, 16.6],
  ],
  seats: [
    [0, 1.49, -15.88],
    [0, 1.314, -13.91],
  ],
  instruments: [
    [0, 1.75, -13.74],
    [0, 0.96, -15.39],
  ],
  throttle: [
    [0, 2.19, -13.65],
    [0, 0.83, -14.48],
  ],
  plume: [
    [47, 5.8, 39],
    [0, -0.85, 23],
  ],
}
export function setView(view: string) {
  housingLens.leave()
  finish()
  mode = view
  followService = mode === 'service'
  cameraPinned =
    id === 'shuttle' &&
    ['cockpit', 'seats', 'instruments', 'throttle'].includes(view)
  const closeUp =
    id === 'shuttle' &&
    (mode === 'seats' || mode === 'instruments' || mode === 'throttle')
  camera.fov = closeUp
    ? mode === 'seats'
      ? 60
      : mode === 'throttle'
        ? 47
        : 68
    : 34
  if (mode === 'livery')
    camera.fov = Math.max(
      34,
      T.MathUtils.radToDeg(2 * Math.atan(0.445 / camera.aspect)),
    )
  camera.updateProjectionMatrix()
  if (oldPose && poseShip) {
    updateInstruments(
      oldPose.action,
      oldPose.power,
      oldPose.speed,
      poseSeconds,
      oldPose.slide,
      oldPose,
    )
    model.rotation.set(oldPose.pitch, 0, oldPose.roll)
    if (Object.hasOwn(details, mode)) model.rotation.set(0, 0, 0)
    fx.group.quaternion.copy(model.quaternion)
    sun.shadow.needsUpdate = true
  }
  controls.enableDamping = false
  controls.update()
  controls.enableDamping = true
  if (id === 'shuttle' && Object.hasOwn(details, mode)) {
    const [pos, look] = details[mode]
    controls.minDistance = 0.08
    camera.near = closeUp ? 0.013 : 0.038
    camera.updateProjectionMatrix()
    camera.up.set(0, 1, 0)
    camera.position.set(...pos)
    controls.target.set(...look)
    controls.update()
    draw()
    return
  }
  if (mode === 'orbit' || mode === 'below') {
    camera.up.set(-0.18, 1, 0).normalize()
    camera.near = 1
    camera.far = 46000
    camera.updateProjectionMatrix()
    if (mode === 'orbit') {
      camera.position.set(-1320, 438, 3840)
      controls.target.set(1960, 74, 4330)
    } else {
      camera.position.set(-1050, -180, 3570)
      controls.target.set(965, 159, 4260)
    }
    controls.update()
    draw()
    return
  }
  if (operations && mode === 'transfer') {
    camera.near = 0.24
    camera.far = 28000
    camera.fov = 40
    camera.up.set(0, 1, 0)
    controls.minDistance = 0.2
    camera.updateProjectionMatrix()
    operations.transferCamera()
    controls.update()
    draw()
    return
  }
  if (operations && mode === 'habitat') {
    camera.near = 0.16
    camera.far = 28000
    camera.fov = 62
    camera.updateProjectionMatrix()
    housingLens.enter()
    draw()
    return
  }
  if (operations && mode === 'service') {
    camera.up.set(0, 1, 0)
    camera.near = 0.075
    camera.far = 28000
    controls.minDistance = 0.1
    camera.updateProjectionMatrix()
    operations.serviceCamera()
    controls.update()
    draw()
    return
  }
  if (operations && mode === 'apron') {
    camera.up.set(0, 1, 0)
    camera.near = 0.15
    camera.far = 28000
    camera.updateProjectionMatrix()
    controls.target.set(0, quay.floor, quay.radius - 25)
    camera.position
      .copy(controls.target)
      .add(new T.Vector3(0, 189 * Math.max(1, 1.05 / camera.aspect), -0.016))
    operations.track(operations.angle)
    controls.update()
    draw()
    return
  }
  if (id === 'station' && (mode === 'approach' || mode === 'harbor')) {
    const wide = mode === 'harbor'
    camera.up.set(0, 1, 0)
    camera.near = 0.23
    camera.far = 28000
    camera.updateProjectionMatrix()
    controls.target.copy(wide ? harborAim : approachAim)
    camera.position
      .copy(controls.target)
      .addScaledVector(
        wide ? harborOffset : approachOffset,
        Math.max(1, (wide ? 1.12 : 1.04) / camera.aspect),
      )
    if (operations) operations.track(operations.angle)
    controls.update()
    draw()
    return
  }
  if (id === 'station' && mode === 'drive') {
    const height = model.getObjectByName('hub')!.scale.y
    camera.up.set(0.085, 1, 0).normalize()
    camera.near = 0.5
    camera.far = 50000
    camera.updateProjectionMatrix()
    controls.target.set(0, -3750 * height, 0)
    camera.position
      .copy(controls.target)
      .addScaledVector(
        new T.Vector3(4070, -3060, -5680),
        Math.max(1, 0.89 / camera.aspect),
      )
    controls.update()
    draw()
    return
  }
  if (id === 'dock' && mode === 'berth') {
    fit(new T.Vector3(0.98, 0.72, -0.95))
  } else if (id === 'shuttle' && mode === 'berthOverview') {
    const direction = new T.Vector3(...poses.shuttle)
    direction.x = Math.abs(direction.x)
    fit(direction)
  } else if (id === 'shuttle' && mode === 'front') fit(new T.Vector3(0, 0, -1))
  else
    fit(
      new T.Vector3(...((mode === 'perspective' && poses[id]) || views[mode])),
    )
  controls.update()
  draw()
}
export function toggleShot() {
  if (playStart) {
    finish()
    return
  }
  setView('perspective')
  saved.copy(camera.position)
  focus.copy(controls.target)
  controls.enabled = false
  camera.near = 0.35
  camera.updateProjectionMatrix()
  playStart = performance.now()
}
let walkRequest = 0,
  preparing = false,
  prepared = false
async function warmCabin() {
  if (prepared) return
  // Compile while targeting the same linear HDR format as RenderPass.
  // Scene traversal includes the cockpit even before its doors unlock.
  const target = renderer.getRenderTarget()
  let done: Promise<unknown>
  try {
    if (live) renderer.setRenderTarget(post.readBuffer)
    done = renderer.compileAsync(scene, camera)
  } finally {
    renderer.setRenderTarget(target)
  }
  const textures = new Set<T.Texture>()
  for (const group of [onboard!.frame, model])
    group.traverse((o) => {
      if (o instanceof T.Mesh && o.material.map instanceof T.Texture)
        textures.add(o.material.map)
    })
  for (const map of textures) renderer.initTexture(map)
  await done
  if (!onboard || !aboard()) return
  const small = new T.WebGLRenderTarget(48, 32, {
    type: live ? T.HalfFloatType : T.UnsignedByteType,
  })
  const lens = new T.PerspectiveCamera(88, 1.5, 0.052, 185)
  const apron = bay?.getObjectByName('apron'),
    visible = apron?.visible
  try {
    if (apron) apron.visible = false
    renderer.setRenderTarget(small)
    onboard.prime((eye, look) => {
      lens.position.copy(eye)
      lens.lookAt(look)
      renderer.render(scene, lens)
    })
  } finally {
    if (apron) apron.visible = !!visible
    renderer.setRenderTarget(target)
    small.dispose()
    sun.shadow.needsUpdate = true
  }
  prepared = true
}
// Entering the gallery can expose an entirely new set of hull, plume and
// glass shaders as the pressure door opens. Submit the doorway, glass and reverse angles
// once at tiny resolution while loading. Do not advance the simulation or
// interact with the door. Keep the loading duration in the exported report.
function warmGallery() {
  const city = operations
  if (!city || !live) return
  const previous = renderer.getRenderTarget()
  const small = new T.WebGLRenderTarget(64, 36, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(64, 36, T.UnsignedIntType),
  })
  const saved = camera.clone()
  const aim = new T.Vector3()
  function prime() {
    city!.prepare('')
    if (!city!.background(renderer, small, '')) {
      renderer.setRenderTarget(small)
      renderer.render(scene, camera)
    }
    city!.rendered()
  }
  try {
    for (const [x, dx, dz] of [
      [17, -1, 0],
      [0, 0, -1],
      [2, -1, -0.2],
      [-6, 1, -0.3],
      [4, 0, 1],
    ]) {
      camera.position
        .set(x, quay.floor + 1.74, quay.radius + 0.1)
        .applyAxisAngle(cameraAxis, city.angle)
      aim
        .set(dx, 0, dz)
        .applyAxisAngle(cameraAxis, city.angle)
        .add(camera.position)
      camera.lookAt(aim)
      prime()
    }
    // Exercise the same optics as the gallery reveal, not a second path.
    for (const t of [0.06, 0.215, 0.325, 0.51, 0.76, 1]) {
      placeJourney(t)
      city.track(city.angle, true)
      prime()
    }
  } finally {
    camera.copy(saved, false)
    renderer.setRenderTarget(previous)
    small.dispose()
    sun.shadow.needsUpdate = true
  }
}

export function enterWalk(on: boolean, entering = performance.now()) {
  housingLens.leave()
  const request = ++walkRequest
  preparing = false
  finish()
  controls.enabled = !on
  walking = on
  reveal = 0
  outwards = false
  canvas.style.opacity = ''
  setPan(false)
  camera.fov = on ? 62 : 34
  camera.near = on ? 0.052 : 1
  camera.far = on ? (id === 'shuttle' ? 185 : 32000) : 160000
  camera.up.set(0, 1, 0)
  camera.updateProjectionMatrix()
  const notice = document.getElementById('loadActor')!
  notice.hidden = true
  if (id === 'shuttle') {
    if (on) {
      residence.pin(0)
      onboard = routes.require()
    }
    const query = pageURL().searchParams
    onboard?.set(
      model,
      on,
      query.get('case'),
      query.get('focus') === 'cargo',
      query.get('door'),
    )
    if (!on) {
      onboard = undefined
      routes.release()
    }
    if (on) {
      localDepth.attach(model)
      localDepth.attach(onboard!.frame)
      if (bay) localDepth.attach(bay)
    } else localDepth.restore()
    if (bay) setMirror(bay.getObjectByName('apron') as Reflector)
    resetBudget()
    sizePasses()
    sun.shadow.needsUpdate = true
  } else {
    updateTour()
    corridor.set(on, model, live)
  }
  if (!on) {
    avatars.release()
    return
  }
  avatars.require()
  preparing = aboard() ? !prepared : !!operations
  notice.textContent = '正在载入人物…'
  notice.hidden = actor.ready() && !preparing
  actor
    .mount(id === 'shuttle' ? onboard!.frame : corridor.frame)
    .then(async () => {
      if (request !== walkRequest) return
      if (operations && !aboard()) {
        notice.textContent = '正在准备出发廊桥…'
        warmGallery()
      }
      if (aboard()) localDepth.attach(actor.root)
      if (aboard() && !prepared) {
        notice.textContent = '正在准备舱内场景…'
        try {
          await warmCabin()
        } catch (error) {
          console.warn('Cabin warm-up skipped', error)
        }
      }
      if (request !== walkRequest) return
      readyMs = performance.now() - entering
      notice.hidden = true
      preparing = false
      dirty = true
    })
    .catch((error) => {
      if (request !== walkRequest) return
      preparing = false
      console.error('Failed to load crew member', error)
      notice.textContent = '人物载入失败，请返回工坊后重新进入'
      notice.hidden = false
    })
  canvas.focus({ preventScroll: true })
}
export function wire(on: boolean) {
  sun.shadow.needsUpdate = true
  dirty = true
  for (const mat of [...Object.values(m), ...skins])
    if ('wireframe' in mat) mat.wireframe = on
}
export function spin(on: boolean) {
  controls.autoRotate = on
}
export function start() {
  live = renderer.extensions.has('EXT_color_buffer_float')
  document.addEventListener('resetscale', () => {
    resetBudget()
    sizePasses()
    resetStats()
  })
  document.addEventListener('boardtest', (event) => {
    if (!aboard()) return
    resetBudget()
    sizePasses()
    onboard!.startTest(model, (event as CustomEvent).detail === 'cargo')
  })
  document.addEventListener('cancelboardtest', () => onboard?.cancelTest())
  resize()
  controls.addEventListener('change', () => {
    dirty = true
  })
  controls.addEventListener('start', () => {
    cameraPinned = false
    followService = false
    document.dispatchEvent(new Event('orbit'))
  })
  window.addEventListener('resize', () => {
    resize()
    if (!walking) setView(mode)
  })
  let last = 0
  document.addEventListener('visibilitychange', () => {
    last = 0
  })
  renderer.setAnimationLoop((t) => {
    if (needsTurn() || document.hidden || (operations && !operations.activity.active(t))) {
      if (last) suspendMeter()
      last = 0
      return
    }
    if (operations?.activity.resumed()) {
      last = 0
      dirty = true
    }
    const dt = last ? Math.max(0, Math.min(0.1, (t - last) / 1000)) : 0
    last = t
    frameStart = performance.now()
    const tracking =
      !walking &&
      !playStart &&
      (mode === 'harbor' ||
        mode === 'approach' ||
        mode === 'apron' ||
        (mode === 'service' && !followService))
    const simulationDt = preparing
      ? 0
      : walking && !aboard()
        ? dt * corridor.scale
        : dt
    if (
      comparison ||
      operations?.step(
        simulationDt,
        tracking,
        !walking && !playStart ? mode : '',
      )
    )
      dirty = true
    if (followService && !walking && !playStart) operations?.serviceCamera()
    if (id === 'shuttle' && !walking) tickPlayer(dt)
    if (walking) {
      if (
        !dirty &&
        (preparing || (aboard() && !onboard!.needsFrame() && !monitoring()))
      ) {
        frameStart = 0
        return
      }
      if (aboard()) onboard!.step(preparing ? 0 : dt)
      else if (reveal > 0 || outwards) journeyFrame(dt)
      else corridor.step(preparing ? 0 : dt)
      if (operations) operations.track(operations.angle, true)
      draw()
      return
    }
    if (playStart) {
      const phase = Math.min(1, Math.max(0, (t - playStart) / 17000))
      const u =
        phase < 0.5
          ? 1 - T.MathUtils.smootherstep(phase, 0, 0.5)
          : T.MathUtils.smootherstep(phase, 0.5, 1)
      const spin = operations?.angle ?? 0
      const aim = approachAim
        .clone()
        .applyAxisAngle(cameraAxis, spin)
        .lerp(focus, T.MathUtils.smoothstep(u, 0.25, 1))
      const scale = saved.clone().sub(focus)
      const close = approachOffset
      const heading = Math.atan2(close.x, close.z) + spin
      const arc = Math.atan2(scale.x, scale.z) - heading
      const angle = heading + Math.atan2(Math.sin(arc), Math.cos(arc)) * u
      const dist = close.length() * Math.pow(scale.length() / close.length(), u)
      const pitch =
        T.MathUtils.lerp(
          Math.asin(close.y / close.length()),
          Math.asin(scale.y / scale.length()),
          u,
        ) +
        0.76 * Math.sin(u * Math.PI)
      camera.position
        .set(
          Math.sin(angle) * Math.cos(pitch),
          Math.sin(pitch),
          Math.cos(angle) * Math.cos(pitch),
        )
        .multiplyScalar(dist)
        .add(aim)
      camera.lookAt(aim)
      if (phase === 1) finish()
    } else controls.update()
    if (dirty || playStart || (id === 'shuttle' && isTesting())) draw()
    else if (operations) suspendMeter()
    frameStart = 0
  })
}

// A standalone scene with no level assets. Reuse the mounted engine when
// adding locations to an existing world instead of creating another canvas.
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import {
  Batch,
  createSceneRenderer,
  distantPass,
  planarCapture,
  readQuality,
  toggleFrameMeter,
} from '../../src/rendering'

const canvas = document.querySelector('canvas')!
const meter = document.querySelector('output')!
const { engine, renderer, post, dispose } = createSceneRenderer(canvas)
const scene = new T.Scene(),
  city = new T.Scene()
scene.background = new T.Color(0x1b3043)
const camera = new T.PerspectiveCamera(50, 1, 0.04, 65)
camera.position.set(3.8, 2.3, 8)
const controls = new OrbitControls(camera, canvas)
controls.target.set(0, 1.65, 0)
controls.enablePan = false
controls.minDistance = 4.7
controls.maxDistance = 16
controls.maxPolarAngle = Math.PI / 2 - 0.05
controls.update()
const resize = () => engine.resizeView(camera, canvas.clientWidth, canvas.clientHeight, readQuality())
resize()
engine.watch(resize)

// A single instanced batch of lights is captured in the far depth range.
city.background = new T.Color(0x0b1928)
const beacons = new Batch(undefined, new T.MeshBasicMaterial())
for (let i = 0; i < 320; i++) {
  const a = (i * Math.PI) / 160
  const h = 4 + 16 * (0.5 + 0.5 * Math.sin(13 * a)) ** 3
  beacons.add(
    110 * Math.sin(a),
    h * 0.5,
    110 * Math.cos(a),
    0.35,
    h,
    0.35,
    i % 12 === 0 ? 0xffc684 : 0x41677c,
  )
}
beacons.build(city)
const far = distantPass(renderer, { near: 40, far: 400, maxTravel: 0.3, pixels: 2_000_000 })
scene.add(far.backdrop)

// Local glass, metal and the moving gimbal are rendered at scene resolution.
const floor = new Reflector(new T.CircleGeometry(18, 128), {
  textureWidth: 1024,
  textureHeight: 576,
  multisample: 2,
  color: 0x70859a,
})
floor.rotation.x = -Math.PI / 2
scene.add(floor)
const reflect = planarCapture(floor)
const marks = new Batch(undefined, new T.MeshBasicMaterial())
for (let i = 0; i < 180; i++) {
  const a = (i * Math.PI) / 90,
    length = i % 15 === 0 ? 0.44 : i % 5 === 0 ? 0.23 : 0.1
  marks.add(
    3.3 * Math.sin(a),
    0.004,
    3.3 * Math.cos(a),
    0.018,
    0.008,
    length,
    i % 15 === 0 ? 0xffd091 : 0x688fa3,
    a,
  )
}
marks.build(scene)
for (const r of [2.15, 2.95, 3.61, 5.3, 8]) {
  const mark = new T.Mesh(
    new T.RingGeometry(r, r + 0.018, 192),
    new T.MeshBasicMaterial({ color: 0x527084 }),
  )
  mark.rotation.x = -Math.PI / 2
  mark.position.y = 0.002
  scene.add(mark)
}
const orbit = new T.Group()
orbit.position.y = 2.05
const lamp = new T.DirectionalLight(0xffe5c0, 4)
lamp.position.set(3, 6, 4)
scene.add(orbit, lamp, new T.HemisphereLight(0xd8f6ff, 0x6485a0, 1.6))
const metal = new T.MeshStandardMaterial({ color: 0xdab47b, metalness: 0.52, roughness: 0.31 })
const glow = new T.MeshBasicMaterial({ color: new T.Color(3, 1.56, 0.55) })
for (let i = 0; i < 3; i++) {
  const ring = new T.Group()
  ring.rotation.y = i * 1.03
  ring.rotation.x = i * 0.49 - 0.48
  const radius = 1.78 - 0.28 * i
  ring.add(new T.Mesh(new T.TorusGeometry(radius, 0.046, 12, 128), metal))
  ring.add(new T.Mesh(new T.TorusGeometry(radius - 0.053, 0.01, 6, 128), glow))
  orbit.add(ring)
}
orbit.add(new T.Mesh(new T.SphereGeometry(0.43, 48, 32), glow))
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyP' && !event.repeat) toggleFrameMeter(engine, meter)
})

// Precompile with the real camera. Never tick the simulation in a warm-up.
await post.prepare(scene, camera)
let last = 0,
  elapsed = 0
renderer.setAnimationLoop((now) => {
  if (document.hidden) {
    last = 0
    return
  }
  const ms = last ? now - last : 0
  last = now
  engine.frame(ms, 'gimbal', () => {
    elapsed += Math.min(ms / 1000, 0.08)
    orbit.rotation.y = elapsed * 0.26
    orbit.rotation.z = 0.21 * Math.sin(elapsed * 0.47)
    far.render(city, camera, engine.layout!.scene[0])
    reflect(renderer, scene, camera, elapsed)
    post.draw(scene, camera, elapsed)
  })
})
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return
  controls.dispose()
  far.dispose()
  floor.dispose()
  floor.removeFromParent()
  floor.geometry.dispose()
  const materials = new Set<T.Material>()
  for (const root of [scene, city])
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        materials.add(o.material)
        if (o instanceof T.InstancedMesh) o.dispose()
      }
    })
  for (const material of materials) material.dispose()
  dispose()
})

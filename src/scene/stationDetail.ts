import * as T from 'three'
import { distantPort, lights, metal } from '../models/trafficGeometry'
import { harbor } from '../models/portLayout'
import { rotorName, transferName, packetVisibility } from '../models/habitat'
import { residentialDeck } from '../models/residentialDeck'
import { homeRadius } from './habitatMotion'
import { rimDetail } from '../models/rimDetail'
import { hubDetail } from '../models/hub'
import { projectedPixels } from './residency'
import { exteriorDetails, parkedEnvelope } from '../models/ferry/trafficHull'
import { finishStructure } from '../models/stationFinish'
import { galleryAperture } from './galleryAperture'
import { hangar } from './bayCycle'
import { Parts, m } from '../models/parts'

const axis = new T.Vector3(0, 1, 0)
export type DetailState = {
  port: boolean
  ship: boolean
  hall: boolean
  tower: boolean
  enclosed: boolean
  residential: boolean
  // undefined outside the gallery, null if the glass is completely out of
  // view, otherwise the conservative sub-frustum for the exterior only.
  glazing: T.Matrix4 | null | undefined
  focal: number
  close: number
  remote: number
  levels: Uint8Array
}

function gate(active: boolean, px: number, enter: number) {
  return px >= enter * (active ? 0.76 : 1)
}

// Both previews use the same physical geometry and visibility thresholds.
// Previewing a single ring does not load the fleet or construct the ports.
export function wheelView(city: T.Group) {
  const rim = city.getObjectByName('ring') as T.Group
  const ring = rimDetail(rim)
  const rotor = rim.getObjectByName(rotorName)!
  const panels = packetVisibility(rotor)
  const cabins = packetVisibility(rim.getObjectByName(transferName)!)
  // No cost for the interior in a port or exterior shot.
  let home: ReturnType<typeof residentialDeck> | undefined

  const view = {
    eye: new T.Vector3(),
    frustum: new T.Frustum(),
    focal: 0,
    apronSlope: 0,
  }
  const vp = new T.Matrix4()
  function project(camera: T.PerspectiveCamera, height: number) {
    camera.updateMatrixWorld()
    city.updateMatrix()
    view.eye.copy(camera.position).applyAxisAngle(axis, -city.rotation.y)
    vp.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ).multiply(city.matrix)
    view.frustum.setFromProjectionMatrix(vp)
    view.focal = projectedPixels(1, 1, height, camera.fov)
  }
  function update(seconds: number, enclosed = false) {
    const r = Math.hypot(view.eye.x, view.eye.z)
    const inside = r > 4450 && r < homeRadius && Math.abs(view.eye.y) < 153.5
    rim.visible = !inside && !enclosed
    if (inside) {
      if (!home) {
        home = residentialDeck()
        city.add(home.group)
      }
      home.group.visible = true
      home.update(view, vp, rotor.rotation.y, seconds)
    } else {
      if (home) home.group.visible = false
      if (!enclosed) {
        ring.update(view)
        panels(view, vp)
        cabins(view, vp)
      }
    }
    return inside
  }
  return {
    view,
    vp,
    project,
    update,
    dispose() {
      home?.dispose()
      ring.dispose()
    },
  }
}

export function stationDetail(city: T.Group, count: number, arm: number) {
  const wheel = wheelView(city)
  const view = wheel.view
  const hub = city.getObjectByName('hub')!
  const updateHub = hubDetail(hub)
  const lower = [
    hub.getObjectByName('axial drive')!,
    ...city.getObjectsByProperty('name', 'solar'),
  ]
  const dock = city.getObjectByName('dock')!
  const ship = dock.getObjectByName('shuttle')!
  // Three's shader variants depend on the number of active point lights.
  // Keep the real cockpit and vestibule lights on a sibling of the cullable
  // port. They follow the shuttle's exact pose even behind a closed door.
  const cabin = new T.Group()
  cabin.name = 'GM-407 cabin lights'
  const lamps = ship
    .getObjectsByProperty('isPointLight', true)
    .map((light) => ({ light, parent: light.parent! }))
  city.add(cabin)
  function placeLights() {
    cabin.position.copy(dock.position).add(ship.position)
    cabin.quaternion.copy(ship.quaternion)
  }
  placeLights()
  for (const { light } of lamps) cabin.attach(light)
  const hall = dock.getObjectByName('gallery')!
  const aperture = galleryAperture()
  const shutter = hall.getObjectByName('gallery shutter 1')!
  const hidden = new Set<T.Object3D>()
  function restoreDock() {
    if (!hidden.size) return
    for (const child of hidden) child.visible = true
    hidden.clear()
  }
  const shell = new Parts()
  shell.box(m.glass, [0, 2, 0], [40, 4, 6.66])
  shell.box(m.grey, [0, 4.21, 0], [40, 0.42, 6.81])
  shell.box(m.ice, [0, 3.61, -3.34], [39, 0.12, 0.045])
  for (let i = -5; i <= 5; i++)
    shell.box(m.alloy, [i * 4, 2, -3.35], [0.18, 4.2, 0.21])
  const glass = shell.build('gallery exterior')
  dock.add(glass)
  const exterior = exteriorDetails(ship as T.Group)
  const ports = city.getObjectByName('rim terminals')!
  const local = ports.children as T.InstancedMesh[]
  const distant = distantPort(arm)
  const far = [
    new T.InstancedMesh(distant.solid, metal, count),
    new T.InstancedMesh(distant.lamps!, lights, count),
  ]
  for (const mesh of [...local, ...far]) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  for (const mesh of far) {
    mesh.name = 'orbital terminals'
    city.add(mesh)
  }
  finishStructure(city, ship)
  const frames = Array.from({ length: count }, (_, i) => {
    const angle = (i * Math.PI * 2) / count
    const position = new T.Vector3(
      0,
      harbor.floor,
      harbor.radius,
    ).applyAxisAngle(axis, angle)
    const sphere = new T.Sphere(position, 170)
    const matrix = new T.Matrix4().makeRotationY(angle).setPosition(position)
    return { sphere, matrix }
  })

  const state: DetailState = {
    port: false,
    ship: false,
    hall: false,
    tower: false,
    enclosed: false,
    residential: false,
    glazing: undefined,
    focal: 0,
    close: 0,
    remote: 0,
    levels: new Uint8Array(count),
  }
  const point = new T.Vector3(),
    vesselBounds = new T.Box3()
  const interiors = dock.getObjectByName('service bay 1')!
  const stairs = dock.getObjectByName('07 boarding stairs')!
  const axes = city.children.filter(
    (o) => o !== cabin && !o.children.includes(dock),
  )
  const forward = new T.Vector3()
  // Cull the outside only if the eye is inside BAY 07 and every corner
  // ray points away from the sole opening. Turning to the door restores it.
  function sealedView(camera: T.PerspectiveCamera) {
    const p = point.subVectors(view.eye, dock.position)
    if (
      Math.abs(p.x + hangar.centre) > 13.9 ||
      p.z < hangar.door + 1.4 ||
      p.z > 61 ||
      p.y < 0 ||
      p.y > 15
    )
      return false
    forward
      .setFromMatrixColumn(camera.matrixWorld, 2)
      .negate()
      .applyAxisAngle(axis, -city.rotation.y)
    const a = camera.projectionMatrix.elements
    const half = Math.hypot(
      (1 + Math.abs(a[8])) / a[0],
      (1 + Math.abs(a[9])) / a[5],
    )
    return forward.z > half / Math.hypot(1, half)
  }
  const hubBounds = new T.Box3(
    new T.Vector3(-984, -4188 * hub.scale.y, -984),
    new T.Vector3(984, 3218 * hub.scale.y, 984),
  )
  function update(camera: T.PerspectiveCamera, height: number, seconds = 0) {
    placeLights()
    wheel.project(camera, height)
    state.focal = view.focal
    state.glazing = m.white.wireframe
      ? undefined
      : aperture(view.eye, wheel.vp, shutter.position.x)
    if (state.glazing) {
      wheel.vp.premultiply(state.glazing)
      view.frustum.setFromProjectionMatrix(wheel.vp)
    }
    // From anywhere inside the gallery, the apron completely covers
    // the solar wings and axial drive, including the shortest hub option.
    view.apronSlope = state.glazing
      ? (view.eye.y - harbor.floor + 1.35) / 65
      : 0
    for (const obj of lower) obj.visible = !state.glazing
    if (state.glazing !== null) restoreDock()
    state.enclosed = state.glazing === null || sealedView(camera)
    state.residential = wheel.update(seconds, state.enclosed)
    for (const obj of axes) obj.visible = !state.enclosed && !state.residential
    if (state.residential || state.glazing === null) {
      dock.visible = state.glazing === null
      ports.visible = false
      for (const mesh of far) mesh.visible = false
      state.close = state.remote = 0
      state.ship = state.port = state.hall = state.tower = false
      state.levels.fill(0)
      if (state.glazing === null) {
        state.hall = hall.visible = true
        for (const child of dock.children)
          if (child !== hall && child.visible) {
            child.visible = false
            hidden.add(child)
          }
      }
      return state
    }
    ports.visible = true
    interiors.visible = stairs.visible = !state.enclosed
    const size =
      (1100 * view.focal) / Math.max(1, hubBounds.distanceToPoint(view.eye))
    const central = !state.enclosed && view.frustum.intersectsBox(hubBounds)
    state.tower = central && gate(state.tower, size, 146)
    hub.visible = central
    if (central) updateHub(size)
    state.close = state.remote = 0
    state.port = false
    for (let i = 0; i < count; i++) {
      const { matrix, sphere } = frames[i]
      if ((i > 0 && state.enclosed) || !view.frustum.intersectsSphere(sphere)) {
        state.levels[i] = 0
        continue
      }
      const px =
        (harbor.width * view.focal) /
        Math.max(1, view.eye.distanceTo(sphere.center))
      const prev = state.levels[i]
      if (!i && gate(prev === 3, px, 174)) {
        state.levels[i] = 3
        state.port = true
      } else if (gate(prev === 2, px, 50)) {
        state.levels[i] = 2
        for (const mesh of local) mesh.setMatrixAt(state.close, matrix)
        state.close++
      } else {
        state.levels[i] = 1
        for (const mesh of far) mesh.setMatrixAt(state.remote, matrix)
        state.remote++
      }
    }
    for (const buffers of [local, far])
      for (const mesh of buffers) {
        mesh.count = buffers === local ? state.close : state.remote
        mesh.visible = mesh.count !== 0
        if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
      }
    dock.visible = state.port
    point.copy(ship.position).add(dock.position)
    const shipPx = (42 * view.focal) / Math.max(1, point.distanceTo(view.eye))
    state.ship = ship.visible =
      state.port &&
      gate(state.ship, shipPx, 113) &&
      view.frustum.intersectsBox(
        vesselBounds.copy(parkedEnvelope).translate(point),
      )
    if (state.ship)
      exterior(point.subVectors(view.eye, point), view.focal, shipPx)
    point.copy(dock.position).add(hall.position)
    state.hall = hall.visible =
      state.port &&
      !state.enclosed &&
      gate(
        state.hall,
        (40 * view.focal) / Math.max(1, point.distanceTo(view.eye)),
        190,
      )
    glass.visible = state.port && !state.enclosed && !state.hall
    return state
  }
  return {
    state,
    update,
    dispose() {
      restoreDock()
      for (const { light, parent } of lamps) parent.attach(light)
      cabin.removeFromParent()
      wheel.dispose()
      glass.removeFromParent()
      glass.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose()
      })
      for (const mesh of far) {
        mesh.removeFromParent()
        mesh.dispose()
        mesh.geometry.dispose()
      }
    },
  }
}

import * as T from 'three'
import {
  sampleFlight,
  vesselPose,
  type portTraffic,
} from '../scene/portTraffic'
import { jawsPerPad, mooringPose } from './mooring'
import { berth07, berth08, harbor } from './portLayout'
import {
  bayCycle,
  serviceDuration,
  scheduledForService,
  hangar,
  type BayCycle,
} from '../scene/bayCycle'
import { m } from './parts'
import { stationFinish } from './stationFinish'
import { deck } from './ferry/layout'
import type { DetailState } from '../scene/stationDetail'
import { activeGeometry, trafficWarmLayer } from '../scene/stationPlate'
import { metal } from './trafficGeometry'
import { fleetCopy, fleetGeometry, parkedEnvelope } from './ferry/trafficHull'
import { plumeGeometry, plumeMaterial } from './plasma'

const up = new T.Vector3(0, 1, 0)
const down = new T.Quaternion().setFromAxisAngle(
  new T.Vector3(1, 0, 0),
  Math.PI / 2,
)
const reverse = new T.Quaternion().setFromAxisAngle(up, Math.PI)
const white = new T.Color(2.4, 3.3, 4.2)
const ice = new T.Color(0.5, 1.45, 3.6)
const warm = new T.Color(3.6, 1.53, 0.42)
const red = new T.Color(3.2, 0.1, 0.025)
const green = new T.Color(0.08, 2.6, 1.37)

// Sized in screen pixels only for unresolved signals. The hull and plume
// always use metres, including on the full-station shot.
function navigationLights(group: T.Group, capacity: number) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(3 * capacity), 3)
  const color = new T.BufferAttribute(new Float32Array(4 * capacity), 4)
  for (const a of [position, color]) a.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('light', color)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 light;
      varying vec3 rgb;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        rgb=light.rgb;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=light.w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      varying vec3 rgb;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p=2.*gl_PointCoord-1.;
        float r=dot(p,p);
        gl_FragColor=vec4(rgb*(exp(-r*23.)+.14*exp(-6.*r)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 4
  group.add(points)
  let n = 0
  return {
    add(p: T.Vector3, c: T.Color, power: number, size: number) {
      if (n >= capacity || power < 0.01) return
      position.setXYZ(n, p.x, p.y, p.z)
      color.setXYZW(n++, c.r * power, c.g * power, c.b * power, size)
    },
    flush() {
      geometry.setDrawRange(0, n)
      position.needsUpdate = color.needsUpdate = true
      n = 0
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export function trafficFleet(count: number, source: T.Group) {
  const group = new T.Group()
  group.name = 'Orbital traffic'
  const batches: T.InstancedMesh[] = []
  const capacity = count * 5 + 8
  function batch(geo: T.BufferGeometry, mat: T.Material, limit = capacity) {
    const mesh = new T.InstancedMesh(geo, stationFinish(mat), limit)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.count = 0
    group.add(mesh)
    batches.push(mesh)
    return mesh
  }
  const derived = fleetGeometry(source)
  const local = batch(derived.hull, metal)
  const gear = batch(derived.gear, metal)
  const distant = batch(derived.far, metal)
  const unit = new T.BoxGeometry()
  const doors = batch(unit, m.dark, count * 2)
  const carriers = batch(unit, m.alloy, count * 2)
  // The other 95 terminals reuse the detailed clamp when an individual
  // jaw spans at least two pixels. All locks share one instance buffer.
  const dog = source.parent!.getObjectByName('mooring dogs')!
    .children[0] as T.InstancedMesh
  const jaws = batch(dog.geometry, metal, count * 2 * jawsPerPad)
  jaws.name = 'remote moorings'
  const fixed = new T.Matrix4(),
    joint = new T.Matrix4()
  const engage = mooringPose((local) =>
    jaws.setMatrixAt(jaws.count++, joint.multiplyMatrices(fixed, local)),
  )
  const work = new Array<BayCycle | undefined>(count)
  const copies: ReturnType<typeof fleetCopy>[] = []
  let nextCopy = 1
  function detailed(index: number) {
    if (!copies[index]) {
      copies[index] = fleetCopy(source, 408 + index)
      activeGeometry(copies[index].ship)
      group.add(copies[index].ship)
    }
    return copies[index]
  }
  detailed(0).ship.visible = false
  // Reserve one reusable fly-by hull, with its own serial number. The
  // remaining slots still grow on demand if several ships pass together.
  const flyby = detailed(1)
  flyby.ship.visible = false
  function warmFlyby(renderer: T.WebGLRenderer, scene: T.Scene) {
    const previous = renderer.getRenderTarget()
    const lens = new T.PerspectiveCamera(42, 1.6, 0.1, 280)
    const target = new T.WebGLRenderTarget(32, 20, { type: T.HalfFloatType })
    lens.layers.set(trafficWarmLayer)
    lens.position.copy(flyby.ship.position).add(new T.Vector3(0, 2, 84))
    lens.lookAt(flyby.ship.position)
    flyby.details(new T.Vector3(0, 2, 84), 480, 232)
    flyby.ship.traverse((o) => o.layers.enable(trafficWarmLayer))
    try {
      flyby.ship.visible = true
      renderer.setRenderTarget(target)
      renderer.render(scene, lens)
    } finally {
      flyby.ship.visible = false
      renderer.setRenderTarget(previous)
      target.dispose()
    }
  }
  const flame = plumeMaterial()
  const jets = batch(plumeGeometry(), flame, capacity * 6)
  const beacons = navigationLights(group, capacity * 6)
  const scale = new T.Vector3(),
    point = new T.Vector3(),
    axis = new T.Quaternion()
  const matrix = new T.Matrix4(),
    view = new T.Matrix4(),
    frustum = new T.Frustum()
  const sphere = new T.Sphere(new T.Vector3(), 38)
  // A 38 m sphere includes plumes in flight. With the jets off, use the
  // actual 42 m hull envelope as a tighter test through the glass.
  const hullFrustum = new T.Frustum(),
    hullClip = new T.Matrix4()
  const pose = vesselPose()
  const levels = new Uint8Array(capacity + count)
  let focal = 0
  const eye = new T.Vector3(),
    relativeEye = new T.Vector3()
  const { position, rotation } = pose
  function at(x: number, y: number, z: number) {
    return point.set(x, y, z).applyQuaternion(rotation).add(position)
  }
  function plume(
    offset: T.Vector3,
    radius: number,
    length: number,
    q?: T.Quaternion,
  ) {
    axis.copy(rotation)
    if (q) axis.multiply(q)
    jets.setMatrixAt(
      jets.count++,
      matrix.compose(offset, axis, scale.set(radius, radius, length)),
    )
  }
  function show(
    distance: number,
    id: number,
    now: number,
    parked: boolean,
    primary = false,
    service = -1,
    slot = count + (id % capacity),
  ) {
    sphere.center.copy(position)
    if (!frustum.intersectsSphere(sphere)) return
    if (parked) {
      hullClip
        .makeRotationFromQuaternion(rotation)
        .setPosition(position)
        .premultiply(view)
      if (
        !hullFrustum
          .setFromProjectionMatrix(hullClip)
          .intersectsBox(parkedEnvelope)
      )
        return
    }
    const px = (42 * focal) / Math.max(1, distance)
    const old = levels[slot]
    const level = (levels[slot] =
      px >= (old === 3 ? 86 : 113)
        ? 3
        : px >= (old >= 2 ? 24 : 32)
          ? 2
          : px >= (old >= 1 ? 4.2 : 5.6)
            ? 1
            : 0)
    if (level === 0 && parked) {
      beacons.add(position, white, 0.23, Math.max(1, px))
      return
    }
    if (
      level === 3 &&
      slot !== 0 &&
      ((primary && !copies[0].ship.visible) || nextCopy < 5)
    ) {
      const copy = detailed(primary && !copies[0].ship.visible ? 0 : nextCopy++)
      copy.ship.visible = true
      copy.ship.position.copy(position)
      copy.ship.quaternion.copy(rotation)
      copy.gear(pose.gear)
      copy.hatch(service)
      relativeEye
        .copy(eye)
        .sub(position)
        .applyQuaternion(axis.copy(rotation).invert())
      copy.details(relativeEye, focal, px)
    } else if (level > 0) {
      const near = level >= 2
      const hull = near ? local : distant
      matrix.compose(position, rotation, scale.setScalar(1))
      hull.setMatrixAt(hull.count++, matrix)
      if (near && pose.gear > 0.015) {
        matrix.compose(
          at(0, -2.5 * (1 - pose.gear), 0),
          rotation,
          scale.set(1, pose.gear, 1),
        )
        gear.setMatrixAt(gear.count++, matrix)
      }
    }
    if (parked) return
    const flash = Math.pow(Math.max(0, Math.cos(now * 4.34 + id * 1.83)), 24)
    const power = pose.power * (0.95 + 0.05 * Math.cos(now * 18 + id))
    const size = T.MathUtils.clamp(1800 / distance, 5, 22)
    if (px > 12) {
      beacons.add(at(-12.2, 0, 12.2), red, 0.48 + 0.85 * flash, size)
      beacons.add(at(12.2, 0, 12.2), green, 0.48 + 0.85 * flash, size)
      beacons.add(at(0, 3.91, 1), white, 1.25 * flash, size * 1.3)
      for (const s of [-1, 1]) {
        if (power > 0.01) plume(at(s * 7.16, -0.53, 21), 1.8, 16 * power)
        if (pose.brake > 0.01)
          plume(at(s * 7.16, -0.53, -2.28), 0.78, 8 * pose.brake, reverse)
        if (pose.lift > 0.01)
          for (const z of [-2, 10.5]) {
            const lift = pose.lift
            const nozzle = at(s * 4.65, -1.48, z)
            plume(
              nozzle,
              0.42,
              Math.min(4.27 + pose.altitude, 6.8) * lift,
              down,
            )
            beacons.add(nozzle, ice, lift, Math.min(32, size * 1.8))
          }
      }
    }
    const highlight = pose.brake > 0 ? warm : ice
    const energy = Math.max(power, pose.brake * 0.7, pose.lift * 0.3)
    const resolved = 1 - T.MathUtils.smoothstep(px, 5, 32)
    const light = (0.27 + 0.5 * flash + energy * 0.82) * pose.fade
    beacons.add(at(0, 2.7, 0), highlight, resolved * light, 8.5)
    if (power > 0.01)
      for (const s of [-1, 1])
        beacons.add(
          at(s * 7.16, -0.53, 21.3),
          ice,
          power * (1 - resolved) * 2,
          Math.min(44, size * 2.6),
        )
  }
  const counts = {
    arriving: 0,
    parked: 0,
    departing: 0,
    local: '待泊',
    right: bayCycle(-1, serviceDuration, 1),
    altitude: Infinity,
    lift: 0,
  }
  const base = berth07.y + deck.apron
  function remoteBay(side: number, cycle?: BayCycle) {
    if (cycle && cycle.mooring > 0) {
      const pad = side < 0 ? berth07 : berth08
      const centre = at(pad.x, base, pad.z)
      if (eye.distanceTo(centre) < focal * 0.5) {
        fixed.makeRotationFromQuaternion(rotation).setPosition(centre)
        engage(cycle.mooring)
      }
    }
    const h = hangar.height * (1 - (cycle?.door ?? 0))
    if (h > 0.01) {
      const p = at(side * hangar.centre, base + h / 2, hangar.door)
      doors.setMatrixAt(
        doors.count++,
        matrix.compose(p, rotation, scale.set(hangar.width, h, 0.3)),
      )
    }
    if (cycle && cycle.lift > 0) {
      const p = at(cycle.x, cycle.y + deck.apron - 0.24, cycle.z)
      carriers.setMatrixAt(
        carriers.count++,
        matrix.compose(p, rotation, scale.set(10.6, 0.48, 25.6)),
      )
    }
  }
  function update(
    sim: ReturnType<typeof portTraffic>,
    camera: T.PerspectiveCamera,
    detail: DetailState,
  ) {
    const { now, angle } = sim
    focal = detail.focal
    eye.copy(camera.position)
    const heading = source.parent!
    camera.updateMatrixWorld()
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (detail.glazing) view.premultiply(detail.glazing)
    frustum.setFromProjectionMatrix(view)
    for (const b of batches) b.count = 0
    for (const copy of copies) copy.ship.visible = false
    nextCopy = 1
    counts.arriving = counts.departing = 0
    counts.parked = 1
    counts.local = '待泊'
    counts.right = bayCycle(-1, serviceDuration, 1)
    counts.altitude = Infinity
    counts.lift = 0
    work.fill(undefined)
    flame.uniforms.time.value = now
    pose.gear = 1
    if (!detail.ship && detail.levels[0]) {
      rotation.setFromAxisAngle(up, angle)
      position
        .copy(heading.position)
        .add(source.position)
        .applyQuaternion(rotation)
      show(camera.position.distanceTo(position), 0, now, true, false, -1, 0)
    }
    // Freight awaiting unloading uses the other apron, away from the live lane.
    for (let i = 1; i < count; i++) {
      if ((i * 73) % 97 > 41) continue
      counts.parked++
      if (!detail.levels[i]) continue
      const az = (i * 2 * Math.PI) / count + angle
      rotation.setFromAxisAngle(up, az)
      const v = bayCycle(
        (now + i * 35.7) % (157 + (i % 41)),
        serviceDuration,
        -1,
      )
      position
        .set(v.x, harbor.floor + v.y, harbor.radius + v.z)
        .applyQuaternion(rotation)
      show(
        camera.position.distanceTo(position),
        i,
        now,
        true,
        false,
        v.elapsed,
        i,
      )
    }
    for (const f of sim.flights) {
      if (now < f.start || now > f.end) continue
      const inbound = now < f.land,
        outbound = now > f.launch
      if (inbound) counts.arriving++
      else if (outbound) counts.departing++
      else counts.parked++
      if (detail.enclosed) continue
      if (f.port === 0 && now > f.land - 15 && now < f.launch + 7) {
        counts.local = inbound
          ? now < f.land - 6
            ? '进场'
            : '降落'
          : outbound
            ? '离港'
            : now > f.launch - 2
              ? '点火'
              : '停靠'
        if (!inbound && !outbound) {
          counts.right = bayCycle(now - f.land, f.launch - f.land, 1)
          if (counts.right.mooring === 1) counts.local = '锚固停靠'
          else if (counts.right.lift > 0 || counts.right.mooring > 0)
            counts.local = counts.right.stage
        }
      }
      if (!inbound && !outbound && f.port && !detail.levels[f.port]) continue
      sampleFlight(f, now, pose)
      if (f.port === 0 && pose.altitude < counts.altitude) {
        counts.altitude = pose.altitude
        counts.lift = pose.lift
      }
      if (f.port && !inbound && !outbound)
        work[f.port] = bayCycle(now - f.land, f.launch - f.land, 1)
      show(
        camera.position.distanceTo(position),
        f.id,
        now,
        !inbound && !outbound && pose.lift === 0,
        f.port === 0,
        scheduledForService(f.launch - f.land) ? now - f.land : -1,
      )
    }
    for (let i = 1; i < count; i++) {
      if (detail.levels[i] < 2) continue
      rotation.setFromAxisAngle(up, (i * 2 * Math.PI) / count + angle)
      position.set(0, harbor.floor, harbor.radius).applyQuaternion(rotation)
      const left =
        (i * 73) % 97 <= 41
          ? bayCycle((now + i * 35.7) % (157 + (i % 41)), serviceDuration, -1)
          : undefined
      remoteBay(-1, left)
      remoteBay(1, work[i])
    }
    for (const b of batches) {
      b.visible = b.count > 0
      if (!b.visible) continue
      b.instanceMatrix.clearUpdateRanges()
      b.instanceMatrix.addUpdateRange(0, 16 * b.count)
      b.instanceMatrix.needsUpdate = true
    }
    beacons.flush()
    return counts
  }
  return {
    group,
    update,
    warm: warmFlyby,
    dispose() {
      group.removeFromParent()
      for (const b of batches) b.dispose()
      jets.geometry.dispose()
      unit.dispose()
      flame.dispose()
      beacons.dispose()
    },
  }
}

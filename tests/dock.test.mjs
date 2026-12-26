import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Matrix4, Raycaster, Vector3, PerspectiveCamera } from 'three'
import { createServer } from 'vite'

// Exercise the same cached instances as the workshop. Text painting does not
// affect geometry, and the ray checks below use the actual instanced deck.
test('the port preview and orbital city share a grounded, full-scale GM-407', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const original = globalThis.document
  try {
    const ctx = new Proxy(
      { measureText: () => ({ width: 1 }), getImageData: () => ({ data: [] }) },
      { get: (o, k) => o[k] ?? (() => ctx) },
    )
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    const { defaults, instance, terminalCount } = await vite.ssrLoadModule(
      '/src/models/index.ts',
    )
    const { quay } = await vite.ssrLoadModule('/src/models/structure.ts')
    const ships = (root) => root.getObjectsByProperty('name', 'shuttle')
    const port = instance('dock', defaults)
    const city = instance('station', defaults)
    city.updateMatrixWorld(true)
    const ports = city.getObjectsByProperty('name', 'dock')
    assert.equal(ports.length, 1)
    assert.equal(ships(city).length, 1)
    assert.equal(terminalCount, 96)
    const remote = city.getObjectByName('rim terminals')
    const points = new Set()
    const matrix = new Matrix4()
    for (const mesh of remote.children) {
      assert.equal(mesh.count, terminalCount - 1)
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        const { x, y, z } = new Vector3().setFromMatrixPosition(matrix)
        assert.ok(Math.abs(Math.hypot(x, z) - quay.radius) < 0.001)
        assert.equal(y, quay.floor)
        points.add(Math.round(Math.atan2(x, z) * 1e4))
      }
    }
    assert.equal(points.size, 95)
    assert.ok(!points.has(0))
    assert.equal(city.getObjectsByProperty('name', 'gallery').length, 1)
    assert.ok(ports.every((p) => ships(p).length === 1))
    assert.equal(city.getObjectsByProperty('name', 'landing gear').length, 1)
    const primary = ports.find((p) => p.getObjectByName('landing gear'))
    assert.deepEqual(primary.position.toArray(), [0, quay.floor, quay.radius])
    const [moored] = ships(primary)
    const [preview] = ships(port)
    assert.notEqual(moored, preview)
    assert.ok(moored.position.equals(preview.position))
    assert.deepEqual(
      moored.getWorldPosition(new Vector3()).toArray(),
      [-17, 142.69, 4178],
    )
    const vessel = instance('shuttle', defaults)
    const dimensions = (g) =>
      new Box3().setFromObject(g, true).getSize(new Vector3())
    const reference = dimensions(vessel)
    assert.ok(Math.abs(reference.z - 42) < 0.001)
    assert.ok(Math.abs(reference.x - 25.3) < 0.001)
    for (const p of [
      port,
      primary,
      instance('dock', { ...defaults, portLength: 1.6 }),
    ]) {
      p.updateMatrixWorld(true)
      assert.equal(ships(p).length, 1)
      const [ship] = ships(p)
      assert.ok(dimensions(ship).distanceTo(reference) < 0.001)
      const surface = p.children.filter((child) => child !== ship)
      const feet = ship.getObjectByName('landing gear').children
      assert.equal(feet.length, 4)
      for (const strut of feet) {
        const bounds = new Box3().setFromObject(strut, true)
        const probe = bounds.getCenter(new Vector3())
        probe.y = bounds.min.y + 0.25
        const ray = new Raycaster(probe, new Vector3(0, -1, 0), 0, 0.5)
        const [hit] = ray.intersectObjects(surface)
        assert.ok(
          hit && Math.abs(hit.point.y - bounds.min.y) < 0.001,
          strut.name,
        )
      }
    }
    const { bayRig } = await vite.ssrLoadModule('/src/models/serviceBay.ts')
    const { storyCycle, hangar } = await vite.ssrLoadModule(
      '/src/scene/bayCycle.ts',
    )
    const drive = bayRig(port, -1)
    const stair = port.getObjectByName('07 boarding stairs')
    const foundation = stair.position.clone()
    const steps = stair.getObjectByName('articulated treads')
    const barrels = stair.getObjectByName('hydraulic cylinders')
    const rods = stair.getObjectByName('piston rods')
    const car = port.getObjectByName('transfer car')
    const gate = port.getObjectByName('rolling door')
    const { deck, gangway } = await vite.ssrLoadModule(
      '/src/models/ferry/layout.ts',
    )
    const dogs = port
      .getObjectByName('service bay -1')
      .getObjectByName('mooring dogs')
    const clamp = dogs.children[0]
    assert.equal(clamp.count, 8)
    const mat = new Matrix4()
    const joint = (mesh, n, y) => {
      mesh.getMatrixAt(n, mat)
      return new Vector3(0, y, 0).applyMatrix4(mat)
    }
    assert.equal(steps.count, gangway.steps)
    for (let i = 0; i <= 1140; i++) {
      const v = storyCycle(i / 10)
      drive(v)
      assert.ok(stair.position.equals(foundation), 'the floor lane stays put')
      assert.equal(dogs.visible, v.mooring > 0)
      if (v.mooring > 0) {
        assert.equal(v.lift, 0)
        for (let n = 0; n < 8; n++) {
          const p = joint(clamp, n, 0)
          const z = n < 4 ? -11.07 : 10.34
          const dz = Math.abs(p.z - z)
          assert.ok(Math.abs(Math.abs(p.x) - (n < 4 ? 2.1 : 3.28)) < 1e-5)
          assert.ok(dz >= 1.17 - 1e-5 && dz <= 1.59 + 1e-5)
          if (dz < 1.33)
            assert.ok(
              p.y >= -1e-5,
              'the clamp must clear the foot before sliding in',
            )
          if (v.mooring === 1) {
            assert.ok(Math.abs(p.y) < 1e-5)
            assert.ok(Math.abs(dz - 1.17) < 1e-5)
          }
        }
      }
      const anchor = car.getWorldPosition(new Vector3())
      if (car.visible) {
        assert.ok(
          anchor.distanceTo(new Vector3(v.x, v.y + deck.apron, v.z)) < 1e-4,
        )
        assert.ok(anchor.y > preview.position.y + deck.apron + 0.002)
      } else {
        assert.ok(v.y - preview.position.y <= 0.002)
        assert.ok(anchor.y < preview.position.y + deck.apron - 0.1)
      }
      for (let n = 0; n < barrels.count; n++) {
        const start = joint(barrels, n, -0.5),
          end = joint(barrels, n, 0.5)
        const rod = joint(rods, n, -0.5),
          tip = joint(rods, n, 0.5)
        const separation = start.distanceTo(rod)
        assert.ok(
          start.distanceTo(end) + rod.distanceTo(tip) > separation + 0.08,
          'ram overlap',
        )
        assert.ok(
          tip.distanceTo(start) < start.distanceTo(end),
          'rod bottom stays inside cylinder',
        )
        assert.ok(
          end.distanceTo(start) < separation,
          'cylinder clears top hinge',
        )
      }
      for (let j = 0; j < steps.count; j++) {
        const pos = joint(steps, j, 0)
        assert.ok(Math.abs(pos.z - deck.z) < 1e-4)
        assert.ok(Math.abs(pos.x - (gangway.bottom - (j + 1) * 0.375)) < 1e-4)
        if (v.lift > 0) assert.ok(pos.y - deck.apron < 0.4)
      }
      if (Math.abs(v.z - hangar.door) < 21 && Math.abs(v.x) > 45) {
        gate.computeBoundingBox()
        assert.ok(gate.boundingBox.min.y > v.y + 5.96)
        assert.ok(hangar.width / 2 - reference.x / 2 > 1.7)
        assert.equal(v.cross, 1)
      }
    }
    const { fleetGeometry, fleetCopy } = await vite.ssrLoadModule(
      '/src/models/ferry/trafficHull.ts',
    )
    const copy = fleetCopy(moored, 408)
    assert.equal(copy.ship.children[0].geometry, moored.children[0].geometry)
    const reduced = fleetGeometry(moored)
    for (const g of [reduced.hull, reduced.far]) {
      assert.ok(
        Math.abs(g.boundingBox.getSize(new Vector3()).z - reference.z) < 0.001,
      )
      assert.ok(
        Math.abs(g.boundingBox.getSize(new Vector3()).x - reference.x) < 0.001,
      )
    }
    const { driveHabitat, bearing } = await vite.ssrLoadModule(
      '/src/models/habitat.ts',
    )
    const { interchangePeriod } = await vite.ssrLoadModule(
      '/src/scene/habitatMotion.ts',
    )
    const rim = city.getObjectByName('ring')
    const wheel = driveHabitat(rim)
    // Measure actual vertices, including all angular instance transforms.
    function envelope(root) {
      let lo = Infinity,
        hi = 0,
        top = 0
      const point = new Vector3(),
        frame = new Matrix4()
      root.updateWorldMatrix(true, true)
      root.traverseVisible((mesh) => {
        if (!mesh.isMesh) return
        const pos = mesh.geometry.attributes.position
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
          if (mesh.isInstancedMesh) mesh.getMatrixAt(i, frame)
          else frame.identity()
          frame.premultiply(mesh.matrixWorld)
          for (let j = 0; j < pos.count; j++) {
            point.fromBufferAttribute(pos, j).applyMatrix4(frame)
            const r = point.x ** 2 + point.z ** 2
            lo = Math.min(lo, r)
            hi = Math.max(hi, r)
            top = Math.max(top, Math.abs(point.y))
          }
        }
      })
      return { lo: Math.sqrt(lo), hi: Math.sqrt(hi), top }
    }
    wheel.rotor.visible = wheel.cars.visible = false
    const fixed = envelope(rim)
    wheel.rotor.visible = wheel.cars.visible = true
    const rotor = envelope(wheel.rotor)
    assert.ok(Math.abs(fixed.hi - bearing.fixed) < 0.001)
    assert.ok(rotor.lo - fixed.hi > 3.998)
    assert.ok(Math.abs(rotor.hi - 5000) < 0.001 && rotor.top <= 218.001)
    wheel.set(interchangePeriod / 4)
    const moving = envelope(wheel.cars)
    assert.ok(moving.lo > 4351.7 && moving.hi < 4368.3)
    for (const [t, name, z0, z1] of [
      [0, 'port seals', 4342.5, 4351.75],
      [interchangePeriod / 2, 'habitat seals', 4368.25, 4381.2],
    ]) {
      wheel.set(t)
      const joint = wheel.cars.getObjectByName(name)
      assert.equal(joint.count, 12)
      joint.getMatrixAt(0, matrix)
      const b = new Box3()
        .setFromBufferAttribute(joint.geometry.attributes.position)
        .applyMatrix4(matrix)
      assert.ok(b.max.x - b.min.x < 7 && b.max.y - b.min.y < 6.2)
      assert.ok(
        Math.abs(b.min.z - z0) < 0.001 && Math.abs(b.max.z - z1) < 0.001,
      )
      assert.equal(joint.visible, true)
      wheel.set(t + 9)
      assert.equal(joint.visible, false)
    }
    wheel.set(0)
    const { stationDetail } = await vite.ssrLoadModule(
      '/src/scene/stationDetail.ts',
    )
    const lights = moored.getObjectsByProperty('isPointLight', true)
    const locations = lights.map((o) => o.getWorldPosition(new Vector3()))
    assert.equal(lights.length, 2)
    const details = stationDetail(city, terminalCount, 1)
    for (let i = 0; i < lights.length; i++) {
      assert.ok(
        lights[i].getWorldPosition(new Vector3()).distanceTo(locations[i]) <
          1e-5,
      )
    }
    const cam = new PerspectiveCamera(34, 16 / 9, 0.1, 50000)
    const sample = (from, at) => {
      cam.position.set(...from)
      cam.lookAt(...at)
      const result = details.update(cam, 720)
      city.updateMatrixWorld(true)
      let n = 0
      city.traverseVisible((o) => {
        if (o.isPointLight) n++
      })
      assert.equal(
        n,
        2,
        'culling the hull must not change the lighting program',
      )
      return result
    }
    const outside = () => sample([7650, 7380, 14100], [0, -480, 0])
    assert.equal(outside().remote, 96)
    const tower = city.getObjectByName('hub')
    const core = tower.children.map((mesh) => ({
      mesh,
      material: mesh.material,
      vertices: mesh.geometry?.attributes.position,
      uv: mesh.geometry?.attributes.uv,
    }))
    assert.ok(tower.getObjectsByProperty('name', 'hub windows').length >= 8)
    const shell = tower.getObjectByName('hub shell')
    const counts = new Set()
    for (const distance of [
      40000, 22000, 16000, 11000, 9900, 9100, 8700, 7800, 4500, 1800, 8500,
      12000, 42000,
    ]) {
      // Keep the eye outside the newly enclosed pressure deck at r=4500.
      sample([0, 260, distance], [0, 0, 0])
      assert.equal(
        tower.visible,
        true,
        'the station must never swap the complete tower',
      )
      counts.add(shell.geometry.index.count)
      for (const { mesh, material, vertices, uv } of core) {
        assert.equal(mesh.visible, true)
        assert.equal(mesh.material, material)
        assert.equal(mesh.geometry?.attributes.position, vertices)
        assert.equal(mesh.geometry?.attributes.uv, uv)
      }
    }
    assert.ok(counts.size >= 3, 'angular detail still scales with projection')
    outside()
    assert.equal(primary.visible, false)
    assert.equal(moored.visible, false)
    const near = sample([100, 199, 4072], [0, 152, 4178])
    assert.ok(near.ship && primary.visible)
    assert.ok(near.close < 8)
    assert.ok(!moored.getObjectByName('flight deck fittings').visible)
    assert.equal(sample([-58, 146, 4198], [-65, 143, 4213]).enclosed, true)
    const ringInDrawList = () => {
      let visible = false
      city.traverseVisible((mesh) => {
        if (mesh.name === 'ring') visible = true
      })
      return visible
    }
    assert.equal(ringInDrawList(), false)
    assert.equal(sample([-58, 146, 4198], [-65, 143, 4070]).enclosed, false)
    assert.equal(ringInDrawList(), true)
    assert.equal(outside().ship, false)
    // A narrow field at the closed median door sees only the near half
    // of the glass. An open door reveals the ports beyond it.
    const middle = city.getObjectByName('gallery shutter 1')
    const behindDoor = () => sample([11.6, 139.6, 4210], [0, 139.6, 4210])
    assert.equal(behindDoor().glazing, null)
    assert.equal(primary.getObjectByName('gallery').visible, true)
    assert.equal(moored.visible, false)
    assert.equal(ringInDrawList(), false)
    const latch = middle.position.x
    middle.position.x += 1.31
    assert.ok(behindDoor().glazing?.isMatrix4)
    assert.equal(ringInDrawList(), true)
    middle.position.x = latch
    assert.equal(behindDoor().glazing, null)
    assert.ok(
      sample([11.6, 139.6, 4210], [11.6, 139.6, 4170]).glazing?.isMatrix4,
    )
    assert.equal(ringInDrawList(), true)
    assert.equal(outside().glazing, undefined)
    assert.equal(outside().remote, 96)
    assert.ok(!city.getObjectByName('residential avenue'))
    const avenue = () => sample([0, -12, 4548], [158, 8, 4543])
    assert.equal(avenue().residential, true)
    const deckGroup = city.getObjectByName('residential avenue')
    assert.equal(deckGroup.visible, true)
    assert.equal(primary.visible, false)
    assert.equal(ringInDrawList(), false)
    const surfaces = deckGroup.getObjectsByProperty('name', 'pressure vault')
    assert.ok(
      surfaces.length === 2 &&
        surfaces.every((o) => o.count > 0 && o.count < 36),
    )
    assert.equal(outside().remote, 96)
    const { trafficFleet } = await vite.ssrLoadModule(
      '/src/models/trafficFleet.ts',
    )
    const { portTraffic } = await vite.ssrLoadModule(
      '/src/scene/portTraffic.ts',
    )
    const fleet = trafficFleet(terminalCount, moored)
    const schedule = portTraffic(terminalCount)
    schedule.advance(68)
    const activity = fleet.update(schedule, cam, details.state)
    assert.ok(
      activity.arriving > 0 && activity.departing > 0 && activity.parked > 0,
    )
    assert.equal(fleet.group.getObjectByName('remote moorings').count, 0)
    // Inspect the first available locked berth at a non-story terminal.
    const arrival = schedule.flights.find((f) => f.port > 0 && f.start < 68)
    const time = arrival.land + 4
    const spin = (time * 2 * Math.PI) / 720,
      heading = arrival.bearing + spin
    const from = (local) =>
      new Vector3(...local)
        .applyAxisAngle(new Vector3(0, 1, 0), heading)
        .toArray()
    city.rotation.y = spin
    wheel.set(time)
    const nearby = sample(from([42, 162, 4134]), from([17, 139, 4178]))
    fleet.update({ now: time, angle: spin, flights: [arrival] }, cam, nearby)
    assert.ok(fleet.group.getObjectByName('remote moorings').count >= 8)
    // The first non-story convoy fly-by must use the preallocated instance.
    // Check object identity across the frustum boundary, with no standby
    // copy submitted before the craft actually enters the shot.
    const reserved = fleet.group.getObjectByName('GM-409')
    assert.ok(reserved)
    const flyby = portTraffic(terminalCount)
    flyby.advance(83.447)
    cam.near = 1
    cam.far = 46000
    cam.up.set(-0.18, 1, 0).normalize()
    cam.updateProjectionMatrix()
    function observe(dt) {
      flyby.advance(dt)
      city.rotation.y = flyby.angle
      wheel.set(flyby.now)
      const state = sample([-1320, 438, 3840], [1960, 74, 4330])
      fleet.update(flyby, cam, state)
      assert.ok(fleet.group.getObjectByName('GM-409') === reserved)
      return reserved.visible
    }
    assert.equal(observe(32), false)
    assert.equal(observe(2.3), true)
    cam.up.set(0, 1, 0)
    fleet.dispose()
    city.rotation.y = 0
    wheel.set(0)
    assert.equal(deckGroup.visible, false)
    assert.equal(ringInDrawList(), true)
    avenue()
    assert.ok(deckGroup === city.getObjectByName('residential avenue'))
    details.dispose()
    assert.equal(moored.getObjectsByProperty('isPointLight', true).length, 2)
    assert.ok(!city.getObjectByName('residential avenue'))
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
    await vite.close()
  }
})

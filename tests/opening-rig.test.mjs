import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createServer } from 'vite'

const vec = (...args) => new T.Vector3(...args)
const near = (value, expected, eps = 1e-6) =>
  assert.ok(Math.abs(value - expected) <= eps, value + ' expected ' + expected + ' ± ' + eps)
const world = (actor, v) => actor.local(...v.toArray())
const project = (p, cam) => p.clone().project(cam)
const deg = T.MathUtils.radToDeg

test('Cradle · sample the production GLB, contacts and cinematic camera together', async (t) => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  // Only texture decoding and lettering need browser stubs. The source GLB,
  // mesh weights, lenses, time gates, skinning and trajectories are real.
  const saved = ['self', 'document', 'createImageBitmap'].map((k) => [k, globalThis[k]])
  t.after(async () => {
    await server.close()
    for (const [k, v] of saved)
      if (v === undefined) delete globalThis[k]
      else globalThis[k] = v
  })
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 2, height: 2 })
  const ctx = new Proxy({}, { get: () => () => ctx })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const load = (file) => server.ssrLoadModule('/src/opening/' + file + '.ts')
  const data = await readFile(new URL('../public/characters/maintenance-eva.glb', import.meta.url))
  const gltf = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  )
  gltf.scene.updateMatrixWorld(true)
  const { prepareRig } = await load('evaRig')
  const { cast } = await load('actors')
  const { director } = await load('camera')
  const { openingSequence, toPose } = await load('sequence')
  const { safetyAnchor, cableLimit, leadAnchor } = await load('worksite')
  const { wristLimits } = await load('suit')
  const source = prepareRig(
    gltf.scene.getObjectByName('char1'),
    await gltf.parser.getDependency('accessor', gltf.parser.json.asset.extras.wideIndices),
  )
  const crew = cast(source),
    clock = openingSequence(),
    cam = new T.PerspectiveCamera(45, 2.19, 0.014, 40000)
  const direct = director(cam, crew, {}, { set() {} })
  const { hero, partner, rope, line } = crew
  function sample(seconds) {
    clock.seek(toPose(seconds))
    crew.animate(clock)
    direct(clock)
    if (crew.stage.visible) hero.frameArms(cam)
  }
  await t.test(
    'Spatial culling · all triangle boxes intersecting each shot remain in that draw range',
    async () => {
      const { serviceVisibility } = await load('visibility')
      const { heatExchange } = await load('manifold')
      const { interlock } = await load('space')
      const side = heatExchange()
      const closer = interlock()
      const groups = [crew.rib.detail, side, closer]
      const update = serviceVisibility(...groups)
      const frustum = new T.Frustum(),
        m = new T.Matrix4(),
        box = new T.Box3(),
        p = vec()
      let submitted = 0,
        total = 0
      for (const seconds of [
        18, 23.9, 27.5, 29.09, 30.68, 32.33, 35.89, 37.5, 41.42, 45.9, 46.5, 48.5, 55.91, 60, 63.8, 66,
        68.8, 71.47, 73.5, 75.5, 76.92, 91.7, 95.21, 100, 103.1, 107.25,
      ]) {
        sample(seconds)
        update(cam)
        frustum.setFromProjectionMatrix(
          m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
        )
        for (const g of groups)
          g.traverse((mesh) => {
            if (!mesh.isMesh) return
            const geo = mesh.geometry
            if (mesh.isInstancedMesh) {
              const max = mesh.instanceMatrix.count
              if (!geo.boundingBox) geo.computeBoundingBox()
              for (let j = mesh.count; j < max; j++) {
                mesh.getMatrixAt(j, m)
                box.copy(geo.boundingBox).applyMatrix4(m)
                assert.ok(!frustum.intersectsBox(box), 'visible cooling bank removed at ' + seconds)
              }
              return
            }
            const { start, count } = geo.drawRange
            if (!Number.isFinite(count)) return
            const idx = geo.index
            if (!idx) return
            total += idx.count
            submitted += count
            const pos = geo.attributes.position
            for (let j = 0; j < idx.count; j += 3) {
              if (j >= start && j < start + count) continue
              box.makeEmpty()
              for (let k = 0; k < 3; k++) box.expandByPoint(p.fromBufferAttribute(pos, idx.getX(j + k)))
              assert.ok(!frustum.intersectsBox(box), 'geometry disappeared at ' + seconds)
            }
          })
      }
      assert.ok(submitted < total * 0.72, 'visible bands should skip irrelevant trusses')
    },
  )
  await t.test('LOD shares rig attributes and cuts distant triangles without a separate actor', () => {
    assert.equal(source.geometry.attributes.position, source.distant.attributes.position)
    assert.ok(source.distant.index.count < 0.42 * source.geometry.index.count)
    assert.ok(source.geometry.index.count < 70000 * 3)
    assert.equal(hero.rig.mesh.skeleton.bones.length, 24)
    assert.notEqual(hero.rig.mesh.skeleton, partner.rig.mesh.skeleton)
  })
  await t.test(
    'Every film frame · sealed cuffs, bounded wrist flex and both cable anchors stay connected',
    () => {
      const up = vec(0, 1, 0),
        pivot = vec(0, -0.113, 0.052)
      const v = vec(),
        q = new T.Quaternion()
      for (let i = 0; i < 110 * 60; i++) {
        sample(i / 60)
        if (!crew.stage.visible) continue
        if (clock.cue) {
          const point = project(crew.stepPoint, cam)
          assert.ok(
            Math.abs(point.x) < 0.94 && Math.abs(point.y) < 0.718 && point.z < 1,
            'cue left frame at ' + i / 60,
          )
        }
        for (const [cable, anchor] of [
          [rope, safetyAnchor],
          [line, leadAnchor],
        ]) {
          assert.ok(cable.length < cableLimit)
          near(cable.points[0].distanceTo(anchor), 0)
          const actor = cable === rope ? hero : partner
          near(cable.points.at(-1).distanceTo(world(actor, actor.loop)), 0)
        }
        for (const actor of [hero, partner])
          for (const { g, seal, sleeve, contact } of actor.hands) {
            if (!g.visible) continue
            assert.ok(sleeve.mesh.visible)
            v.copy(up).applyQuaternion(seal.quaternion).applyQuaternion(q.copy(g.quaternion).invert())
            assert.ok(deg(v.angleTo(up)) <= wristLimits.flex + 0.001)
            assert.ok(Math.abs(deg(Math.asin(v.x))) <= wristLimits.side + 0.001)
            near(
              v.copy(pivot).applyQuaternion(g.quaternion).add(g.position).distanceTo(seal.position),
              0,
            )
            near(g.position.distanceTo(contact), 0, 0.0001)
            const positions = sleeve.mesh.geometry.attributes.position
            const a = positions.count - 33,
              b = a + 16
            const hem = vec()
              .fromBufferAttribute(positions, a)
              .lerp(vec().fromBufferAttribute(positions, b), 0.5)
            assert.ok(hem.distanceTo(seal.position) < 0.058, 'fabric inside seal at ' + i / 60)
          }
      }
    },
  )
  await t.test(
    'The switch reaches the index fingertip before release, and no cut torso enters the lens',
    () => {
      sample(32.43)
      const hand = hero.hands[1]
      assert.equal(hero.rig.mesh.visible, false)
      const fingertip = hand.tip.clone().applyQuaternion(hand.g.quaternion).add(hand.g.position)
      assert.ok(fingertip.distanceTo(crew.service.detector) < 0.003)
      sample(34.55)
      assert.ok(hand.g.position.distanceTo(crew.service.handle) > 0.19)
      sample(35.08)
      assert.ok(hand.g.position.distanceTo(crew.service.handle) < 0.024)
    },
  )
  await t.test(
    'Both workers climb. The helmet clears the leading boots and the anchored hand arrests the swing',
    () => {
      sample(37.1)
      const start = crew.lead.y
      for (let i = 37 * 30; i < 46 * 30; i++) {
        sample(i / 30)
        for (const j of [2, 3])
          assert.ok(world(partner, partner.joints[j].end).distanceTo(hero.local(0, 0.769, 0)) > 0.68)
      }
      assert.ok(crew.lead.y - start > 0.9)
      const leg = vec()
      let lastBoot,
        contact = Infinity
      for (let i = 63 * 60; i <= 69 * 60; i++) {
        const seconds = i / 60
        sample(seconds)
        near(partner.hands[0].g.position.distanceTo(crew.anchor), 0)
        const thigh = partner.joints[3]
        const head = hero.local(0, 0.769, 0)
        const axis = new T.Line3(world(partner, thigh.pivot), world(partner, thigh.joint))
        assert.ok(axis.closestPointToPoint(head, true, vec()).distanceTo(head) > 0.372)
        if (seconds === 64)
          leg.copy(crew.boot).sub(crew.lead).applyQuaternion(partner.trunk.quaternion.clone().invert())
        if (seconds > 64 && seconds < 65.94) {
          // No independent forward kick. The bent leg is carried by the torso.
          near(crew.boot.distanceTo(world(partner, leg)), 0)
        }
        if (lastBoot) assert.ok(crew.boot.distanceTo(lastBoot) < 0.018)
        lastBoot = crew.boot.clone()
        if (seconds > 65.7 && seconds < 66.05)
          contact = Math.min(contact, crew.boot.distanceTo(hero.local(0, 0.38, -0.18)))
        if (seconds > 65.9 && seconds < 66.01) {
          const h = project(head, cam)
          const lead = project(crew.lead, cam)
          assert.ok(h.x - lead.x > 0.1)
        }
      }
      assert.ok(contact < 0.181)
    },
  )
  await t.test('Reverse · no extra rope. The camera, not the worker, covers the distance', () => {
    sample(71)
    const hip = crew.hip.clone(),
      distance = cam.position.distanceTo(hip)
    const height = () =>
      project(hero.local(0, 0.9, 0), cam).distanceTo(project(hero.local(0, -0.8, 0), cam))
    const close = height()
    for (let f = 71 * 60; f < 77 * 60; f++) {
      sample(f / 60)
      assert.ok(hip.distanceTo(crew.hip) < 0.215)
      assert.ok(rope.length < 3.91)
      const p = project(crew.hip, cam)
      assert.ok(Math.abs(p.x) < 0.5 && Math.abs(p.y) < 0.5)
    }
    assert.ok(cam.position.distanceTo(crew.hip) > 12 * distance)
    assert.ok(height() < close * 0.09)
  })
  await t.test('Catch and four strokes · no phantom kink and no crossed sleeves', () => {
    for (let i = 92 * 60; i < 105 * 60; i++) {
      const sec = i / 60
      sample(sec)
      const [L, R] = hero.hands
      assert.equal(hero.rig.mesh.visible, false)
      assert.ok(project(crew.safety, cam).y < -1)
      if (sec < 104.25) assert.ok(L.seal.position.x < R.seal.position.x)
      assert.ok(L.seal.position.distanceTo(R.seal.position) > 0.23)
      assert.ok(L.g.position.distanceTo(R.g.position) > 0.161)
      for (const h of [L, R]) {
        if (h.wrap < 0.99 || sec < 97) continue
        const axis = vec(1, 0, 0).applyQuaternion(h.g.quaternion)
        const direction = crew.safety.clone().sub(safetyAnchor).normalize()
        assert.ok(Math.abs(axis.dot(direction)) > 0.994)
        const gap = Math.min(
          ...rope.points.map((p, j) =>
            j === 0
              ? Infinity
              : new T.Line3(rope.points[j - 1], p)
                  .closestPointToPoint(h.g.position, true, vec())
                  .distanceTo(h.g.position),
          ),
        )
        assert.ok(gap < 0.011)
      }
      for (let j = 1; j < rope.points.length - 1; j++) {
        const v = rope.points[j]
        const incoming = v.clone().sub(rope.points[j - 1])
        const outgoing = rope.points[j + 1].clone().sub(v)
        assert.ok(incoming.angleTo(outgoing) < 0.026)
      }
    }
  })
  await t.test(
    'Pickup · sample actual black glove vertices against the white wrist bearing and sleeve throughout the reach',
    () => {
      const p = vec(),
        normal = vec()
      let clearance = Infinity
      for (let i = 105 * 60; i < 110 * 60; i++) {
        const seconds = i / 60
        sample(seconds)
        crew.stage.updateMatrixWorld(true)
        const white = hero.hands[1],
          black = partner.hands[1]
        const axis = vec(0, 1, 0).applyQuaternion(white.seal.quaternion)
        let softGap = Infinity
        const shell = white.sleeve.mesh.geometry.attributes.position
        black.g.traverse((obj) => {
          if (!obj.isMesh) return
          const positions = obj.geometry.attributes.position
          for (let j = 0; j < positions.count; j++) {
            p.fromBufferAttribute(positions, j).applyMatrix4(obj.matrixWorld).sub(white.seal.position)
            const z = -p.dot(axis),
              r = p.addScaledVector(axis, z).length()
            const dz = Math.max(0, 0.012 - z, z - 0.083)
            clearance = Math.min(clearance, Math.hypot(dz, Math.max(0, r - 0.078)))
            if (z < 0.083 || z > 0.263 || r > 0.124) continue
            const row = Math.round((80 * (0.317 - z + 0.38)) / 0.649)
            let nearest = Infinity,
              radius = 0
            for (let j = 0; j < 32; j++) {
              normal.fromBufferAttribute(shell, row * 33 + j).sub(white.seal.position)
              normal.addScaledVector(axis, -normal.dot(axis))
              const d = normal.distanceToSquared(p)
              if (d < nearest) {
                nearest = d
                radius = normal.length()
              }
            }
            softGap = Math.min(softGap, r - radius)
          }
        })
        assert.ok(softGap > -0.001, 'glove penetrated garment at ' + seconds)
        if (seconds >= 106.85) {
          near(white.seal.position.distanceTo(crew.pickup.W), 0, 0.002)
          near(black.g.position.distanceTo(crew.pickup.palm), 0, 0.002)
          assert.ok(softGap < 0.003, 'rescuing glove lost contact at ' + seconds)
        }
      }
      assert.ok(clearance > 0.025, 'hard seal clearance ' + clearance + ' m')
    },
  )
})

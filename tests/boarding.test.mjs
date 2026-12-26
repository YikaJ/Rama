import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import {
  AnimationMixer,
  Group,
  Raycaster,
  Vector3,
  Box3,
  Triangle,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  paceAt,
  defaultCadence,
  advance,
  approach,
  cargo,
  clearAt,
  companionway,
  deck,
  floorAt,
  gangway,
  location,
  radius,
  runSpeed,
  walkSpeed,
} from '../src/models/ferry/layout.ts'

const open = { outer: true, inner: true, cockpit: true }
const sealed = { outer: false, inner: false, cockpit: false }

test('the same actor can board at 01R, reach both compartments and disembark', () => {
  const p = approach()
  assert.ok(runSpeed > walkSpeed)
  assert.equal(floorAt(p.x, p.z), deck.apron)
  advance(p, -20, 0, sealed)
  assert.ok(p.x > 3.8, 'closed exterior door')
  advance(p, -9, 0, { ...sealed, outer: true })
  assert.ok(p.x > 0.54, 'closed inner door')
  advance(p, -p.x, 0, open)
  assert.equal(location(p), '登艇门厅')
  advance(p, 0, -10, { ...open, cockpit: false })
  assert.ok(p.z > deck.pilotDoor)
  advance(p, 0, -3, open)
  assert.equal(location(p), '驾驶舱')
  assert.equal(floorAt(p.x, p.z), deck.flight)
  assert.ok(p.z > deck.pedestal + radius)
  advance(p, 0, 50, open)
  assert.equal(location(p), '货舱')
  assert.ok(p.z > 10.5 && p.z < deck.aft - radius)
  advance(p, 0, deck.z - p.z, open)
  advance(p, 16, 0, open)
  assert.equal(location(p), '07 号泊位')
  assert.equal(floorAt(p.x, p.z), deck.apron)
})

test('the captain, camera and high-speed steps respect both railings and all cargo pallets', () => {
  assert.equal(cargo.length, 8)
  for (const load of cargo) {
    const p = { x: 0, z: load.z }
    advance(p, load.x * 2, 0, open)
    assert.ok(Math.abs(p.x) < Math.abs(load.x) - load.w / 2 - radius + 0.001)
    assert.equal(
      clearAt(load.x, load.z, 0.08, open, deck.main + load.h * 0.7),
      false,
    )
    assert.ok(clearAt(0, load.z, radius, open))
  }
  for (const dz of [-5, 5]) {
    const p = { x: 8, z: deck.z }
    advance(p, 0, dz, open)
    assert.ok(Math.abs(p.z - deck.z) <= deck.rail - radius)
  }
  assert.equal(clearAt(3.52, deck.z, 0.08, sealed), false)
  assert.equal(clearAt(0, deck.z, 0.08, open, 4), false)
  assert.equal(clearAt(0, deck.z, 0.08, open, -2), false)
})

// Inspect the same triangles the renderer uses, independently of the movement
// bounds. A controller with a mathematical floor can otherwise mask real holes.
test('both door mechanisms, treads and deck plates form a solid full-height route', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const doc = globalThis.document
  try {
    const ctx = new Proxy(
      {
        createImageData: () => ({ data: [] }),
        measureText: () => ({ width: 1 }),
      },
      { get: (o, k) => o[k] ?? (() => ctx) },
    )
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    const load = (name) => vite.ssrLoadModule('/src/models/' + name + '.ts')
    const { shuttle } = await load('shuttle')
    const { boardingStairs, passage, cabinDoors } =
      await load('ferry/boardingDeck')
    const { freightHold } = await load('ferry/cargo')
    const { pose } = await load('ferry/sequence')
    const { rig } = await load('ferry/motion')
    const { hangar } = await load('ferry/stage')
    const ship = shuttle(),
      group = new Group(),
      lobby = passage()
    group.add(
      ship,
      boardingStairs(),
      lobby,
      freightHold(),
      hangar().getObjectByName('apron'),
    )
    rig(ship)(pose('boarding', 1, 'starboard'))
    const doors = cabinDoors(ship, lobby)
    doors.apply(0.98, 0.5, 0.8)
    assert.deepEqual(doors.clear, sealed)
    doors.apply(1, 1, 1)
    assert.deepEqual(doors.clear, open)
    group.updateMatrixWorld(true)
    const caster = new Raycaster()
    const meshes = []
    group.traverseVisible((mesh) => {
      if (mesh.isMesh) {
        mesh.geometry.computeBoundingBox()
        meshes.push(mesh)
      }
    })
    // The two render layers must agree everywhere a cargo wall or aisle
    // can be seen. Check the actual triangles, including long bevel edges.
    const inside = new Box3(
      new Vector3(-deck.holdHalf, deck.main + 0.01, -7.61),
      new Vector3(deck.holdHalf, 1.59, deck.aft - 0.26),
    )
    const face = new Triangle()
    ship.traverseVisible((mesh) => {
      if (
        !mesh.isMesh ||
        !mesh.geometry.boundingBox
          .clone()
          .applyMatrix4(mesh.matrixWorld)
          .intersectsBox(inside)
      )
        return
      const {
        index,
        attributes: { position },
      } = mesh.geometry
      const vertex = (v, k) =>
        v
          .fromBufferAttribute(position, index ? index.getX(k) : k)
          .applyMatrix4(mesh.matrixWorld)
      for (let k = 0; k < (index?.count ?? position.count); k += 3) {
        vertex(face.a, k)
        vertex(face.b, k + 1)
        vertex(face.c, k + 2)
        if (inside.intersectsTriangle(face))
          assert.fail(
            'Exterior entered hold at ' +
              face.a.toArray() +
              ' ' +
              mesh.parent.name,
          )
      }
    })
    for (const s of [-1, 1]) {
      for (const z of [-6.6, -6.5, -6.38, -6.22, -2.55]) {
        caster.set(new Vector3(0, -0.7, z), new Vector3(s, 0, 0))
        caster.far = deck.holdHalf
        assert.equal(
          caster.intersectObject(ship).length,
          0,
          'wing root should be behind the liner on both sides',
        )
      }
    }
    function check(x, z) {
      const y = floorAt(x, z, true)
      caster.ray.origin.set(x, y + 0.055, z)
      caster.ray.direction.set(0, -1, 0)
      caster.far = 0.11
      const [hit] = caster.intersectObjects(meshes, false)
      assert.ok(
        hit && Math.abs(hit.point.y - y) < 0.047,
        'missing deck at ' + [x, y, z],
      )
      caster.ray.direction.set(0, 1, 0)
      caster.far = 1.81
      assert.equal(
        caster.intersectObjects(meshes, false).length,
        0,
        'obstruction at ' + [x, y, z],
      )
    }
    for (const x of [
      16.24, 12.77, 10, 8.72, 6.19, 5.22, 3.9, 3.6, 2.95, 2.72, 2.4, 1.2, 0.465,
      0.22, 0, -0.219, -0.52,
    ])
      check(x, deck.z)
    for (const z of [
      -13.31, -12.59, -12.47, -11.37, -10.12, -9.965, -9.849, -8.88, -7.945,
      -7.826, -7.62, -3.2, 2.83, 8.32, 10.64,
    ])
      check(0, z)
    doors.apply(0, 0, 0)
    assert.deepEqual(doors.clear, sealed)
    assert.equal(
      ship.getObjectByName('cockpit left').position.x +
        ship.getObjectByName('cockpit right').position.x,
      0,
    )
  } finally {
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
    await vite.close()
  }
})

test('local white mannequin has a real skin, in-place clips and planted feet on both flights', async () => {
  const path = new URL('../public/characters/mannequin.glb', import.meta.url)
  const bytes = await readFile(path)
  const { scene, animations } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  assert.deepEqual(animations.map((a) => a.name).sort(), [
    'Idle_Loop',
    'Sprint_Loop',
    'Walk_Loop',
  ])
  const shoes = []
  scene.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    assert.equal(mesh.skeleton.bones.length, 65)
    const indices = mesh.geometry.attributes.skinIndex
    for (let i = 0; i < indices.count; i++) {
      const name = mesh.skeleton.bones[indices.getX(i)].name
      if (/^(foot|ball)_/.test(name)) shoes.push({ mesh, i })
    }
  })
  assert.ok(shoes.length > 0)
  const mixer = new AnimationMixer(scene)
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { footing } = await vite.ssrLoadModule('/src/models/footing.ts')
    const root = new Group(),
      point = new Vector3()
    scene.rotation.y = Math.PI
    scene.scale.setScalar(1.8 / 1.784)
    const feet = footing(scene, root)
    root.add(scene)
    for (const clip of animations) {
      assert.ok(clip.duration > 0)
      mixer.clipAction(clip).play()
      const hip = scene.getObjectByName('pelvis')
      for (let j = 0; j < 10; j++) {
        mixer.setTime((clip.duration * j) / 10)
        assert.ok(
          Math.abs(hip.getWorldPosition(point).z) < 0.2,
          'unwanted root motion',
        )
      }
      mixer.stopAllAction()
    }
    mixer.clipAction(animations.find((a) => a.name === 'Walk_Loop')).play()
    for (const flight of [gangway, companionway]) {
      const outer = flight === gangway
      for (const angle of [0, Math.PI, 0.72]) {
        root.rotation.y = (outer ? Math.PI / 2 : 0) + angle
        for (let sample = 0; sample <= flight.steps * 4; sample++) {
          feet.reset()
          mixer.setTime(sample * 0.07)
          const at =
            flight.bottom +
            ((flight.top - flight.bottom) * sample) / (4 * flight.steps)
          const x = outer ? at : 0,
            z = outer ? deck.z : at
          root.position.set(x, floorAt(x, z), z)
          feet.plant()
          root.updateMatrixWorld(true)
          let clearance = Infinity
          for (const { mesh, i } of shoes) {
            mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
            clearance = Math.min(
              clearance,
              point.y - floorAt(point.x, point.z, true),
            )
          }
          assert.ok(
            clearance >= -0.01 && clearance < 0.045,
            'sole height ' + clearance + ' at ' + at,
          )
        }
      }
    }
  } finally {
    await vite.close()
  }
})

test('walking up either flight matches the step cadence and slows before the first riser', () => {
  for (const fast of [false, true]) {
    for (const stairs of [gangway, companionway]) {
      const coord = (stairs.bottom + stairs.top) / 2
      const speed =
        stairs === gangway
          ? paceAt(coord, deck.z, fast)
          : paceAt(0, coord, fast)
      const cadence = (speed * stairs.steps) / (stairs.bottom - stairs.top)
      assert.ok(Math.abs(cadence - (fast ? 3.5 : 2.5)) < 1e-8)
    }
  }
  assert.ok(paceAt(gangway.bottom + 0.32, deck.z, true) < runSpeed)
  assert.ok((gangway.bottom - gangway.top) / gangway.steps >= 0.37)
})

test('cadence changes each riser on both flights independently of level-deck speed', () => {
  for (const rates of [
    defaultCadence,
    { walk: 1.4, run: 2.2 },
    { walk: 4.3, run: 6.5 },
  ]) {
    for (const fast of [true, false]) {
      assert.equal(paceAt(0, 0, fast, rates), fast ? runSpeed : walkSpeed)
      for (const flight of [gangway, companionway]) {
        const coord = (flight.bottom + flight.top) * 0.5
        const v =
          flight === gangway
            ? paceAt(coord, deck.z, fast, rates)
            : paceAt(0, coord, fast, rates)
        assert.ok(
          Math.abs(
            (flight.bottom - flight.top) / v -
              flight.steps / (fast ? rates.run : rates.walk),
          ) < 1e-6,
        )
      }
    }
  }
})

test('the stair controls persist cadence, launch both trials and recover from a bad preference', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const nodes = new Map(),
    trials = []
  const get = (id) => {
    if (!nodes.has(id)) nodes.set(id, { blur() {}, setAttribute() {} })
    return nodes.get(id)
  }
  let value = 'broken'
  const mocks = {
    document: { getElementById: get },
    localStorage: {
      getItem: () => value,
      setItem: (k, v) => {
        value = v
      },
    },
  }
  for (const [key, mock] of Object.entries(mocks)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else delete globalThis[key]
    })
    Object.defineProperty(globalThis, key, { configurable: true, value: mock })
  }
  const { stepControls } = await vite.ssrLoadModule('/src/stepControls.ts')
  let controls = stepControls((fast) => trials.push(fast))
  controls.enable(true)
  assert.equal(controls.opened(), false)
  get('cadenceButton').onclick()
  assert.equal(controls.opened(), true)
  assert.deepEqual(controls.rates, defaultCadence)
  assert.equal(get('walkDuration').textContent, '约 9.6 秒')
  get('walkPace').valueAsNumber = 4
  get('walkPace').oninput()
  assert.equal(get('walkDuration').textContent, '约 6.0 秒')
  assert.equal(controls.rates.run, 4)
  get('runPace').valueAsNumber = 4.5
  get('runPace').oninput()
  get('walkTrial').onclick()
  get('runTrial').onclick()
  assert.deepEqual(trials, [false, true])
  controls.dispose()
  assert.equal(get('runTrial').onclick, null)
  controls = stepControls(() => {})
  assert.deepEqual(controls.rates, { walk: 4, run: 4.5 })
  get('paceDefault').onclick()
  assert.deepEqual(JSON.parse(value), defaultCadence)
  controls.dispose()
})

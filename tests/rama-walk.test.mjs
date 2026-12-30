import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { createServer } from 'vite'
import { parkReveal, duration } from '../src/rama/reveal.ts'
import { waterCheck, fieldMix, pumpX } from '../src/rama/listen.ts'
import { mayWalk, walks, floorAt, parkSpace, stairAt } from '../src/rama/walk.ts'
import { benches, plantersByPath } from '../src/rama/grounds.ts'
import { fountainZ, memorials, tau } from '../src/rama/plan.ts'
import { inscriptions } from '../src/rama/inscriptions.ts'
import { readFileSync } from 'node:fs'

test('a camera move leaves the player in place, clears all the jets and returns the exact shoulder projection', () => {
  const camera = new PerspectiveCamera(62, 1.778, 0.039, 2600)
  camera.position.set(0.46, 1.11, 37.39)
  camera.rotation.set(0.29, -0.2, 0.01, 'YXZ')
  const home = camera.clone()
  const reveal = parkReveal(camera)
  reveal.start()
  const back = () => {
    assert.ok(camera.position.distanceTo(home.position) < 1e-6)
    assert.ok(camera.quaternion.angleTo(home.quaternion) < 1e-6)
    assert.equal(camera.near, home.near)
    assert.equal(camera.fov, home.fov)
    assert.equal(reveal.playing, false)
  }
  const last = camera.clone()
  let high = 0
  for (let j = 0; j < duration * 60; j++) {
    reveal.tick(1 / 60)
    assert.ok(last.position.distanceTo(camera.position) < 0.365, 'speed at ' + j / 60)
    assert.ok(last.quaternion.angleTo(camera.quaternion) < 0.023, 'turn at ' + j / 60)
    assert.ok(Math.abs(last.fov - camera.fov) < 0.148)
    const { x, y, z } = camera.position
    if (Math.hypot(x, z - fountainZ) < 8.2) assert.ok(y > 14.5)
    assert.ok(y > ground(x, z))
    high = Math.max(high, y)
    last.copy(camera)
  }
  reveal.tick(0.02)
  assert.ok(high > 120)
  back()
  reveal.start()
  reveal.tick(17)
  reveal.handle('Space')
  reveal.tick(10)
  assert.equal(reveal.at, 17)
  reveal.handle('ArrowLeft')
  assert.equal(reveal.at, 14)
  reveal.handle('Escape')
  back()
  function ground(x, z) {
    return floorAt(x, z) + 0.25
  }
})

test('the cemetery, side paths, quay and the complete island loop are traversable, with solid furniture', () => {
  assert.equal(inscriptions.length, memorials.length)
  assert.equal(new Set(inscriptions.map((s) => s.name)).size, memorials.length)
  for (const mark of memorials) assert.equal(mayWalk(mark.x, mark.z, 0), false)
  for (const obj of [...benches, ...plantersByPath]) assert.ok(!mayWalk(obj.x, obj.z, 1))
  for (const z of [-41, fountainZ, 41])
    for (let i = 0; i < 310; i++) {
      const x = 13 + i * 0.1
      assert.ok(mayWalk(x, z, 0), 'from central path to shore ' + x + ',' + z)
    }
  for (let step = 0; step <= 3600; step++) {
    const a = (step / 3600) * tau
    const x = 178 + 55.58 * Math.cos(a),
      z = fountainZ + 0.52 * 55.58 * Math.sin(a)
    assert.ok(mayWalk(x, z, 0), 'ring blocked at ' + x + ',' + z)
    assert.equal(stairAt(x, z), undefined)
    assert.ok(Math.abs(floorAt(x, z)) < 0.104)
  }
  assert.equal(mayWalk(76, fountainZ + 2.85, 0), false)
  assert.equal(mayWalk(76, fountainZ, 0), true)
  assert.equal(mayWalk(178, fountainZ - 33, 0), false)
  assert.equal(mayWalk(178, fountainZ + 31.6, 0), false)
})

test('the high and low over-shoulder views see the cylinder axis, retain the avatar and never sink into the grass', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { followCamera } = await vite.ssrLoadModule('/src/scene/followCamera.ts')
  const camera = new PerspectiveCamera(62, 16 / 9, 0.039, 2600)
  const rig = followCamera(
    camera,
    parkSpace(() => 0),
  )
  const [x, z] = walks.park,
    p = new Vector3(x, floorAt(x, z), z)
  const gates = { outer: true, inner: true, cockpit: true }
  for (const close of [false, true]) {
    rig.reset(0, 0)
    for (let i = 0; i < 480; i++) {
      const tilt = i < 210 ? -Math.min(i / 85, 1.352) : Math.min(1.164, -1.352 + (i - 210) / 80)
      const opacity = rig.frame(p, gates, 0, tilt, close, i ? 1 / 60 : 0)
      const cp = camera.position
      assert.ok(cp.y > floorAt(cp.x, cp.z) + 0.072, 'camera below grade at ' + i)
      assert.ok(opacity > 0.94)
      camera.updateMatrixWorld()
      const figure = p
        .clone()
        .add(new Vector3(0, 1.49, 0))
        .project(camera)
      assert.ok(Math.abs(figure.x) < 0.998 && Math.abs(figure.y) < 0.998, 'model clipped at ' + i)
      if (i === 209) assert.ok(camera.getWorldDirection(new Vector3()).y > 0.874)
    }
  }
})

test('water work is local, reversible, allows time to walk, and leaves a second directional source', () => {
  const events = []
  const check = waterCheck((line) => events.push(line))
  const plaza = { x: -10.6, z: fountainZ + 3 }
  const bridge = { x: pumpX, z: fountainZ }
  check.act(bridge)
  assert.equal(check.state, 'flow')
  check.act(plaza)
  assert.equal(check.state, 'drain')
  check.tick(2.55)
  assert.ok(check.pressure > 0 && check.pressure < 1)
  check.tick(6)
  assert.equal(check.pressure, 0)
  check.tick(230)
  assert.equal(check.state, 'still')
  assert.match(check.prompt(bridge), /桥下/)
  check.act(bridge)
  assert.equal(check.state, 'heard')
  check.tick(7.6)
  check.tick(5)
  assert.equal(check.pressure, 1)
  assert.equal(events.length, 3)
  check.act(plaza)
  check.tick(9)
  check.act(plaza)
  check.tick(6)
  assert.equal(check.pressure, 1)
  const p = { x: pumpX - 2, y: 1.55, z: fountainZ }
  const left = fieldMix(p, { x: 1, z: 0 }, 0, 0, 0),
    right = fieldMix(p, { x: -1, z: 0 }, 0, 0, 0)
  assert.equal(left.fountain[0], 0)
  assert.ok(left.pump[0] > 0.15 && left.pump[1] > 0 && right.pump[1] < 0)
  const detail = fieldMix(p, { x: 1, z: 0 }, 0, 1, 0)
  assert.ok(detail.pump[0] > left.pump[0] && detail.grove[0] < left.grove[0])
  for (const name of ['pump', 'fountain', 'grove']) {
    const audio = readFileSync(new URL('../public/rama/park/' + name + '.mp3', import.meta.url))
    assert.ok(audio.length > 30000)
    assert.ok(audio.toString('ascii', 0, 3) === 'ID3' || audio[0] === 255)
  }
})

test('brisk low orbits clear the flower heads along the open path without clipping the runner', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { followCamera } = await vite.ssrLoadModule('/src/scene/followCamera.ts')
  const { flowerGeometry } = await vite.ssrLoadModule('/src/rama/flowers.ts')
  const { flowerPlan } = await import('../src/rama/flowerPlan.ts')
  const heights = [false, true].map((spike) => {
    const geo = flowerGeometry(spike, 2)
    geo.computeBoundingBox()
    return geo.boundingBox.max.y
  })
  const maxHeight = Math.max(...flowerPlan().map((f) => f.height * heights[Number(f.kind === 1)]))
  const camera = new PerspectiveCamera(62, 16 / 9, 0.039, 2600)
  const space = parkSpace(() => 0),
    rig = followCamera(camera, space),
    gates = { outer: true, inner: true, cockpit: true }
  let gap = Infinity
  for (const [x, z] of [[-5.4, 32.68], [4.74, 31.7], walks.flowers]) {
    const p = new Vector3(x, floorAt(x, z), z)
    rig.reset(0, -0.289)
    rig.frame(p, gates, 0, -0.289, false, 0)
    for (let i = 0; i < 360; i++) {
      const tilt = i < 142 ? -0.57 : i < 254 ? -1.352 : -0.32
      rig.frame(p, gates, i * 0.033, tilt, false, 1 / 60, true)
      const eye = camera.position
      gap = Math.min(gap, eye.y - floorAt(eye.x, eye.z))
      camera.updateMatrixWorld()
      const head = p
        .clone()
        .add(new Vector3(0, 1.49, 0))
        .project(camera)
      assert.ok(
        Math.max(Math.abs(head.x), Math.abs(head.y)) < 0.999,
        'lost runner at ' + [x, z, i, head.x, head.y],
      )
    }
  }
  t.diagnostic('tallest flower ' + maxHeight.toFixed(3) + ' m, lowest lens ' + gap.toFixed(3) + ' m')
  assert.ok(gap > maxHeight + 0.025)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'
import { PerspectiveCamera, Vector3 } from 'three'
import { readBake } from '../src/lighting/transport.ts'
import { hallPlan, hallX, hallZ, gateZ, tables, clockX, clockZ, planters } from '../src/rama/hall/plan.ts'
import { parkPlan } from '../src/rama/parkPlan.ts'
import { walks, mayWalk, parkSpace, floorAt } from '../src/rama/walk.ts'
import { hallAngles, lens } from '../src/story/shots.ts'

const pack = (name) =>
  gunzipSync(readFileSync(new URL('../public/rama/' + name + '.rgi', import.meta.url)))
for (const [name, scene] of [
  ['hall', hallPlan],
  ['park', parkPlan()],
]) {
  test(name + ': actual baked radiance matches geometry and never samples another chart', () => {
    const bytes = pack(name)
    const { surface, volume, atlas, samples, depth } = readBake(scene, bytes)
    assert.ok(samples >= 32)
    assert.equal(depth, 5)
    assert.equal(volume.image.data.length, 4 * 6 * scene.count.reduce((a, b) => a * b, 1))
    const { width, height } = atlas,
      seen = new Set(),
      data = surface.image.data
    const allocated = new Uint8Array(width * height)
    for (const c of atlas.charts) {
      assert.ok(c.x >= 1 && c.y >= 1 && c.x + c.w < width && c.y + c.h < height)
      const id = [c.block, c.axis, c.sign].join(':')
      assert.ok(!seen.has(id))
      seen.add(id)
      for (let y = c.y - 1; y <= c.y + c.h; y++)
        for (let x = c.x - 1; x <= c.x + c.w; x++) {
          const i = y * width + x
          assert.equal(allocated[i]++, 0)
          if (x === c.x - 1 || x === c.x + c.w) {
            const inside = i + (x < c.x ? 1 : -1)
            for (let j = 0; j < 4; j++) assert.equal(data[4 * i + j], data[4 * inside + j])
          }
        }
    }
    assert.equal(
      seen.size,
      scene.solids.reduce((n, b) => n + b.faces.length, 0),
    )
    assert.throws(() => readBake({ ...scene, sun: [0, 1, 0] }, bytes), /缓存/)
    assert.throws(() => readBake(scene, bytes.subarray(0, -2)), /缓存/)
  })
}
test('a shaded wall carries separate, spatially varying sky and warm indirect energy', (t) => {
  const { atlas, surface } = readBake(hallPlan, pack('hall'))
  // Inward normal on the rear wall of the vestibule, opposite the key light.
  const c = atlas.charts.find((b) => b.block === 9 && b.sign === -1 && b.axis === 2)
  assert.ok(c)
  assert.ok(hallPlan.sun[c.axis] * c.sign < 0)
  let n = 0,
    red = 0,
    green = 0,
    blue = 0,
    sky = 0,
    min = Infinity,
    max = 0
  const bytes = surface.image.data
  for (let j = 1; j < c.h - 1; j++)
    for (let i = 1; i < c.w - 1; i++) {
      const off = 4 * ((c.y + j) * atlas.width + c.x + i)
      const x = 4 * (bytes[off] / 255) ** 2
      red += x
      green += 4 * (bytes[off + 1] / 255) ** 2
      blue += 4 * (bytes[off + 2] / 255) ** 2
      sky += bytes[off + 3] / 255
      n++
      min = Math.min(min, x)
      max = Math.max(max, x)
    }
  assert.ok(red > green && green > blue && red / n > 0.04)
  assert.ok(sky / n > 0.005 && sky / n < 0.45)
  assert.ok(max - min > 0.04)
  t.diagnostic(
    'indirect RGB and sky openness ' + [red, green, blue, sky].map((v) => (v / n).toFixed(4)).join(', '),
  )
})
test('all walk starts and both cinematic takes clear the physical room', () => {
  const camera = new PerspectiveCamera()
  const eye = new Vector3()
  for (const [id, [x, z]] of Object.entries(walks)) {
    assert.ok(mayWalk(x, z, 0), id)
    assert.ok(Number.isFinite(floorAt(x, z)))
    assert.ok(
      [
        [-0.1, 0],
        [0.1, 0],
        [0, 0.1],
        [0, -0.1],
      ].every(([dx, dz]) => mayWalk(x + dx, z + dz, 0)),
      id,
    )
  }
  for (const shot of Object.keys(hallAngles))
    for (let i = 0; i <= 50; i++) {
      lens(camera, { u: i / 50, shot, t: i * 0.04 })
      assert.ok(mayWalk(camera.position.x, camera.position.z, 0), shot)
      assert.ok(camera.getWorldDirection(eye).toArray().every(Number.isFinite))
    }
  for (const [x, , z] of planters) assert.equal(mayWalk(hallX - z, hallZ + x, 1), false)
  for (const { x, z } of tables) assert.equal(mayWalk(hallX - z, hallZ + x, 1), false)
  assert.equal(mayWalk(hallX - clockZ, hallZ + clockX, 1), false)
})
test('the entire park-to-archive route joins on foot; only opening the door makes the threshold passable', () => {
  const route = [
    [0, 33.36],
    [0, -16.74],
    [11.21, -16.74],
    [11.21, -28],
    [170.36, -28],
    [178.5, -28],
  ]
  for (let i = 1; i < route.length; i++) {
    const [x, z] = route[i - 1],
      [endX, endZ] = route[i]
    const steps = Math.ceil(Math.hypot(endX - x, endZ - z) / 0.04)
    let old = floorAt(x, z)
    for (let j = 0; j <= steps; j++) {
      const X = x + ((endX - x) * j) / steps,
        Z = z + ((endZ - z) * j) / steps
      assert.ok(mayWalk(X, Z, 1), 'route blocked at ' + [X, Z])
      const y = floorAt(X, Z)
      assert.ok(Math.abs(y - old) < 0.153, 'excessive rise at ' + [X, Z])
      old = y
    }
  }
  const at = hallX - gateZ
  assert.ok(!mayWalk(at, hallZ, 0))
  assert.ok(!mayWalk(at, hallZ + 1.6, 0.5))
  assert.ok(mayWalk(at, hallZ + 1.6, 1))
})
test('the boarding shoulder rig stays outside the white model on both zoom levels, even turning against a closed gate', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { followCamera } = await vite.ssrLoadModule('/src/scene/followCamera.ts')
  const { advance } = await vite.ssrLoadModule('/src/models/ferry/layout.ts')
  const cam = new PerspectiveCamera(62, 16 / 9, 0.039, 2600)
  let door = 0
  const space = parkSpace(() => door),
    gates = { outer: true, inner: true, cockpit: true }
  const eye = followCamera(cam, space)
  const p = new Vector3(167.95, 0.58, hallZ)
  const walk = () => {
    advance(p, 0.18, 0, gates, space.clearAt)
    p.y = floorAt(p.x, p.z)
  }
  for (let i = 0; i < 25; i++) walk()
  assert.ok(p.x > hallX - gateZ - 0.51 && p.x < hallX - gateZ - 0.41)
  eye.reset(-Math.PI / 2, 0)
  for (let i = 0; i < 540; i++) {
    const yaw = -Math.PI / 2 + Math.min(1, i / 180) * Math.PI * 2
    const opacity = eye.frame(p, gates, yaw, 0.04, i > 234 && i < 431, i ? 1 / 60 : 0)
    cam.updateMatrixWorld()
    const torso = new Vector3(p.x, p.y + 1.26, p.z).project(cam)
    assert.ok(opacity > 0.97, 'fade at ' + i)
    assert.ok(Math.abs(torso.x) < 0.98 && Math.abs(torso.y) < 0.985, 'actor out of frame ' + i)
    assert.ok(cam.position.distanceTo(p.clone().add(new Vector3(0, 1.26, 0))) > 0.83)
    assert.ok(cam.position.x < hallX - gateZ)
  }
  door = 1
  for (let i = 0; i < 53; i++) walk()
  assert.ok(p.x > 177)
  eye.reset(walks.hall[2], walks.hall[3])
  for (let i = 0; i < 390; i++) {
    eye.frame(p, gates, walks.hall[2], 0, i > 169, i ? 1 / 60 : 0)
    if (i === 169) assert.ok(cam.position.distanceTo(p) > 2.8)
  }
  assert.ok(cam.position.distanceTo(p) < 2.36)
})

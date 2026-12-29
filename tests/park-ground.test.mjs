import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Group, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { grassRoot, lawnMargin } from '../src/rama/lawn.ts'
import { sunlight } from '../src/rama/daylight.ts'
import { fountainZ, memorials, memorialGrid, random, sideWalk } from '../src/rama/plan.ts'
import {
  groundAt,
  eastings,
  northings,
  plinthDistanceSq,
  walkFront,
  walkBack,
  walkHalf,
} from '../src/rama/grade.ts'

test('the 100 plinths have level seats on rising beds, including all four corners', () => {
  const { halfWidth, halfDepth } = memorialGrid
  for (const { x, z } of memorials) {
    const level = groundAt(x, z)
    assert.ok(level > 0.14)
    for (const dx of [-halfWidth, 0, halfWidth])
      for (const dz of [-halfDepth, 0, halfDepth]) {
        assert.ok(Math.abs(groundAt(x + dx, z + dz) - level) < 0.001)
        assert.ok(plinthDistanceSq(x + dx, z + dz) < 1e-10)
      }
  }
  assert.ok(groundAt(10.69, 28) - groundAt(2.85, 28) > 0.5)
  assert.ok(groundAt(2.85, 28) - groundAt(2.85, 26.325) > 0.02)
})

test('planting stays below the drains, irrigation, promenade and path crossings', () => {
  // Include the limits even when they are inside a terrain triangle.
  function clear(x0, x1, z0, z1) {
    const xs = [x0, x1, ...eastings.filter((x) => x > x0 && x < x1)]
    const zs = [z0, z1, ...northings.filter((z) => z > z0 && z < z1)]
    for (const x of xs)
      for (const z of zs) assert.ok(groundAt(x, z) < 0.001, 'soil above the deck at ' + [x, z])
  }
  for (let z = -5; z <= 31; z += 0.25) {
    assert.ok(groundAt(0, z) > 0.07 && groundAt(0, z) < groundAt(1.52, z))
  }
  clear(-46, 46, fountainZ - 2.105, fountainZ + 2.105)
  clear(40.4, 45.5, -103, 78)
  for (let z = -103; z < 78; z++) assert.ok(!grassRoot(43, z))
  for (const side of [-1, 1]) {
    clear(-46, 46, side * 41 - 1.55, side * 41 + 1.55)
    const x = side * sideWalk
    clear(x - walkHalf - 0.16, x + walkHalf + 0.16, walkBack, walkFront)
    clear(x - 1.32, x + 1.32, -173, 173)
    clear(side * 12.28 - 0.23, side * 12.28 + 0.23, -66, 39)
  }
})

test('the actual terrain triangles, planted grass and height queries agree on slopes', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { turfGeometry, islandGeometry, meadow } = await vite.ssrLoadModule('/src/rama/ground.ts')
  const field = new Mesh(turfGeometry())
  const island = new Mesh(islandGeometry())
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const r = random(417)
  for (let i = 0; i < 24; i++) {
    const x = (i % 2 ? 1 : -1) * (i < 6 ? 1.35 + r() * 0.12 : i < 16 ? 1.5 + r() * 10.5 : 18 + r() * 26)
    const z = 34 - r() * 39
    ray.ray.origin.set(x, 5, z)
    const [hit] = ray.intersectObject(field)
    assert.ok(Math.abs(hit.point.y - groundAt(x, z)) < 0.0001)
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24
    ray.ray.origin.set(54.1 * Math.cos(a), 5, 54.1 * 0.52 * Math.sin(a))
    assert.ok(ray.intersectObject(island)[0].point.y < 0.01)
    ray.ray.origin.set(-55 + i * 2.25, 5, (i % 2 ? -1 : 1) * 2.34)
    assert.ok(ray.intersectObject(island)[0].point.y < 0.01)
    ray.ray.origin.set(11.57 * Math.cos(a), 5, fountainZ + 11.57 * Math.sin(a))
    assert.ok(ray.intersectObject(field)[0].point.y < 0.03)
  }
  const cover = new Group()
  const updateGrass = meadow(cover, 'low')
  const day = sunlight(16.5)
  updateGrass(0, new Vector3(0, 1, 28), day)
  const matrix = new Matrix4(),
    root = new Vector3()
  let plants = 0,
    center = 0
  cover.traverseVisible((strip) => {
    if (!strip.name.startsWith('Grass')) return
    for (let i = 0; i < strip.count; i++) {
      strip.getMatrixAt(i, matrix)
      root.setFromMatrixPosition(matrix)
      assert.ok(Math.abs(root.y + 0.003 - groundAt(root.x, root.z)) < 0.0001)
      assert.ok(plinthDistanceSq(root.x, root.z) > 0.0035 && lawnMargin(root.x, root.z) > 0.016)
      if (Math.abs(root.x) < 1.46) center++
      plants++
    }
  })
  assert.ok(plants > 5000)
  assert.ok(center > 1500)
  const borders = new Set()
  for (const x0 of [132, 145, 158]) {
    updateGrass(1, new Vector3(x0, 1, fountainZ), day)
    cover.traverseVisible((strip) => {
      if (!strip.isInstancedMesh) return
      for (let i = 0; i < strip.count; i++) {
        strip.getMatrixAt(i, matrix)
        root.setFromMatrixPosition(matrix)
        const d = Math.abs(root.z - fountainZ)
        const rim = Math.hypot(root.x - 178, d / 0.52)
        if (rim > 57.25) {
          assert.ok(rim < 58.96 && d > 2.18)
          continue
        }
        assert.ok(d > 2.15 && d < 3.06)
        const lamp = 135 + 3.94 * Math.round((root.x - 135) / 3.94)
        assert.ok(Math.hypot(root.x - lamp, d - 2.27) > 0.15)
        borders.add(root.x + ',' + root.z)
      }
    })
  }
  assert.ok(borders.size > 3000, 'unique roots along the entire island border ' + borders.size)
  updateGrass(2, new Vector3(0, 34, 60), day)
  cover.traverseVisible((obj) => assert.ok(!obj.isInstancedMesh))

  function inspect(x, z) {
    updateGrass(3, new Vector3(x, 2.5, z), day)
    const points = []
    cover.traverseVisible((m) => {
      if (m.name !== 'Grass blade') return
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, matrix)
        root.setFromMatrixPosition(matrix)
        if (Math.hypot(root.x - x, root.z - z) > 2.15) continue
        assert.ok(Math.abs(root.y + 0.003 - groundAt(root.x, root.z)) < 0.0001)
        points.push(root.toArray())
      }
    })
    return points
  }
  const size = cover.children.length
  const saved = inspect(7.6, -71.5)
  assert.ok(saved.length > 550)
  for (const [x, z] of [
    [-32, 11.3],
    [9.45, 65],
    [24.55, 28],
    [36, -20],
  ])
    assert.ok(inspect(x, z).length > 375)
  assert.deepEqual(inspect(7.6, -71.5), saved, 'moving across the park did not relocate any roots')
  assert.equal(cover.children.length, size, 'crossing a cell boundary reuses its buffers')
})

test('blades stop at the kerb, plinth, fountain, lift and structural feet', () => {
  for (const [x, z] of [
    [0, -28],
    [11.48, -28],
    [0, -80],
    [0, 45],
    [32, 41],
    [14.75, 20],
    [4, 41],
    [40, -28],
    [8.4, 55.09],
    [14, 62.37],
    [12.3, 0],
    [2.12, 28],
    [140, -28],
    [178, -28],
    [78, -28],
    [269.5, 30],
  ]) {
    assert.equal(grassRoot(x, z), undefined, 'solid ground at ' + [x, z])
  }
  assert.ok(grassRoot(0, 34).height < 0.063)
  assert.ok(groundAt(8, -72) > 0.08)
  assert.ok(groundAt(-8, -72) > 0.08)
  assert.ok(groundAt(0, -72) === 0)
})

test('blade fans have real stems, and only a grounded shoe leaves a recovering print', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { grassShape, shoePrints } = await vite.ssrLoadModule('/src/rama/understory.ts')
  for (const kind of ['blade', 'tuft', 'clover']) {
    const shape = grassShape(kind),
      p = shape.attributes.position
    assert.ok(shape.index.array.every((i) => i < p.count))
    for (const attr of Object.values(shape.attributes)) assert.ok(attr.array.every(Number.isFinite))
    shape.computeBoundingBox()
    const b = shape.boundingBox
    assert.ok(b.min.y === 0 && b.max.y > 0.065 && b.max.y < 0.25)
    assert.ok(b.max.x - b.min.x > 0.06 && b.max.z - b.min.z > 0.06)
  }
  const player = new Group()
  for (const s of ['l', 'r']) {
    for (const id of ['foot', 'ball']) {
      const bone = new Group()
      bone.name = id + '_' + s
      bone.position.set(s === 'l' ? -0.16 : 0.16, s === 'l' ? 0.042 : 0.21, id === 'foot' ? 0 : -0.18)
      player.add(bone)
    }
  }
  player.updateMatrixWorld()
  const stride = shoePrints(player)
  let stamps = stride(1)
  assert.equal(stamps[0].w, 1)
  assert.equal(stamps[1].w, 0)
  const initial = stamps[0].clone()
  player.getObjectByName('ball_l').position.y = 0.26
  player.updateMatrixWorld()
  stamps = stride(1.01)
  assert.equal(stamps[0].w, 0)
  assert.ok(stamps[2].equals(initial))
  assert.ok(stride(1.4)[2].w > 0 && stride(1.4)[2].w < 0.26)
  assert.ok(stride(3)[2].w < 0.001)
})

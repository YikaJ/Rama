import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Group, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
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
  updateGrass(0, true, false)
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
      assert.ok(plinthDistanceSq(root.x, root.z) > 0.0035 && Math.abs(root.x) < 11.61)
      if (Math.abs(root.x) < 1.46) center++
      plants++
    }
  })
  assert.ok(plants > 5000)
  assert.ok(center > 1500)
  updateGrass(1, false, true)
  let borders = 0
  cover.traverseVisible((strip) => {
    if (!strip.isInstancedMesh) return
    for (let i = 0; i < strip.count; i++) {
      strip.getMatrixAt(i, matrix)
      root.setFromMatrixPosition(matrix)
      const d = Math.abs(root.z - fountainZ)
      assert.ok(d > 2.15 && d < 3.06)
      const lamp = 135 + 3.94 * Math.round((root.x - 135) / 3.94)
      assert.ok(Math.hypot(root.x - lamp, d - 2.27) > 0.15)
      borders++
    }
  })
  assert.ok(borders > 3000)
  updateGrass(2, false, false)
  cover.traverseVisible((obj) => assert.ok(!obj.isInstancedMesh))
})

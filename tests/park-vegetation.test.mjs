import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Box3, Vector3 } from 'three'
import { createServer } from 'vite'
import { fountainZ } from '../src/rama/plan.ts'
import { grove, trunkWidth } from '../src/rama/grove.ts'
import { groundAt, islandGrade } from '../src/rama/grade.ts'
import { parkBounds, lawnClear } from '../src/rama/grounds.ts'

test('tree bases match the deck, do not intersect, and leave the council sight line clear', () => {
  const { trees } = grove()
  const { north, south, west, east } = parkBounds
  assert.equal(new Set(trees.map((t) => t.species)).size, 3)
  let inPark = 0,
    onIsland = 0
  for (const [i, t] of trees.entries()) {
    const { x, z } = t
    if (t.onIsland) {
      onIsland++
      assert.equal(t.bed, islandGrade(x - 178, z - fountainZ))
      assert.ok(Math.abs(z - fountainZ) > 3.5)
    } else if (x > west && x < east && z > north && z < south) {
      inPark++
      assert.equal(t.bed, groundAt(x, z))
      assert.equal(lawnClear(x, z, 0.18), false)
      if (x > 0 && Math.abs(z - fountainZ) < 10.8) {
        assert.ok(Math.abs(z - fountainZ) >= 5.3)
        assert.ok(t.bed + t.h < 10.5)
      }
    }
    for (let j = 0; j < i; j++) {
      const b = trees[j]
      assert.ok((trunkWidth(t) + trunkWidth(b)) * 0.5 < Math.hypot(b.x - x, b.z - z))
    }
  }
  assert.ok(inPark > 95 && onIsland >= 24)
})

test('compressed plants decode, keep an open crown at low detail and fit the display budget', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { leafBudget, leavesAt } = await vite.ssrLoadModule('/src/rama/canopy.ts')
  const buffer = await readFile(new URL('../public/rama/park/grove.glb', import.meta.url))
  assert.ok(buffer.length < 2.5e6)
  const scene = (
    await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length), '')
  ).scene
  function geometry(name) {
    const mesh = scene.getObjectByName(name)
    assert.ok(mesh, name + ' is missing')
    const g = mesh.geometry
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), name)
    if (g.index) assert.ok(g.index.array.every((i) => i < g.attributes.position.count))
    return g
  }
  for (const id of [0, 1, 2]) {
    const anchors = geometry('leaves' + id)
    assert.equal(anchors.attributes.position.count, 18432)
    const cards = leavesAt(anchors, id)
    assert.equal(cards.index.count, 18432 * 6)
    const subset = new Box3(),
      p = new Vector3(),
      span = new Vector3()
    const extent = anchors.boundingBox.getSize(new Vector3())
    const low = leafBudget(8, 350, 670, 'low')
    // At the far bank a sparse prefix must still cover the outer branches.
    for (let i = 0; i < low.count; i++) {
      p.fromBufferAttribute(cards.attributes.position, 4 * i)
      subset.expandByPoint(p)
      assert.equal(cards.attributes.spray.getW(4 * i), i)
    }
    subset.getSize(span).divide(extent)
    assert.ok(Math.min(...span.toArray()) > 0.6, 'narrow silhouette ' + id + ' ' + span.toArray())
    for (const kind of ['trunk', 'limb']) {
      const indices = [0, 1, 2].map((i) => geometry(kind + id + '_' + i).index.count)
      assert.ok(indices[0] > indices[1] && indices[1] > indices[2])
    }
  }
  for (const kind of ['fern0', 'fern2', 'tuft2', 'tuft3', 'shrub2', 'shrub3']) {
    const near = geometry(kind),
      far = geometry(kind + '_far')
    assert.ok(far.index.count < near.index.count * 0.42)
  }
  let previous = Infinity
  const tiers = new Set()
  for (let distance = 1; distance <= 450; distance++) {
    const { tier, count } = leafBudget(10, distance, 880, 'high')
    assert.ok(count <= previous && count <= 18432 && count > 0)
    assert.ok(leafBudget(10, distance, 880, 'medium').count <= count)
    tiers.add(tier)
    previous = count
  }
  assert.equal(tiers.size, 5)
})

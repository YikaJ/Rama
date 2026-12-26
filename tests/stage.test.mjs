import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Vector3 } from 'three'

// Only the scene hierarchy and positions are needed. No browser or GPU.
async function makeBay() {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const original = globalThis.document
  try {
    const ctx = new Proxy(
      { createImageData: () => ({ data: [] }) },
      { get: (o, k) => o[k] ?? (() => ctx) },
    )
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    const { hangar } = await vite.ssrLoadModule('/src/models/ferry/stage.ts')
    const bay = hangar()
    bay.updateMatrixWorld(true)
    return bay
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
    await vite.close()
  }
}
function lamps(bay) {
  const lenses = new Set(),
    bases = new Set()
  const vertex = new Vector3()
  // Each fixture centre is on the 4 m grid. Its steel base is wider than
  // its luminous face, so collect both layers at the same station.
  const station = (n) => Math.round((n + 22) / 4) * 4 - 22
  bay.traverseVisible((o) => {
    if (!o.isMesh) return
    const layer = o.material.isMeshBasicMaterial ? lenses : bases
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const { x, y, z } = vertex
        .fromBufferAttribute(pos, i)
        .applyMatrix4(o.matrixWorld)
      if (Math.abs(y + 5.73) > 0.05 || Math.max(Math.abs(x), Math.abs(z)) > 23)
        continue
      if (Math.abs(Math.abs(x) - 17) < 0.25)
        layer.add(Math.round(x) + ',' + station(z))
      if (Math.abs(Math.abs(z) - 17) < 0.25)
        layer.add(station(x) + ',' + Math.round(z))
    }
  })
  return { lenses, bases }
}
test('all 48 deck lamps stay in place when the camera cuts away any hangar wall', async () => {
  const bay = await makeBay()
  const expected = lamps(bay)
  assert.equal(expected.lenses.size, 48)
  assert.deepEqual(expected.bases, expected.lenses)
  const walls = bay.children.filter((child) => child.userData.normal)
  assert.equal(walls.length, 4)
  for (let mask = 0; mask < 1 << walls.length; mask++) {
    walls.forEach((wall, i) => {
      wall.visible = Boolean(mask & (1 << i))
    })
    assert.deepEqual(lamps(bay), expected, 'wall visibility mask ' + mask)
  }
})

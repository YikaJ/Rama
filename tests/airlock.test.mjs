import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3, Raycaster } from 'three'
import { createServer } from 'vite'

// Load the same TS, JSON and geometry as the preview. Canvas calls only paint
// textures: this test inspects the transformed triangles, not the pixels.
async function fixture() {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const doc = globalThis.document
  try {
    const ctx = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (o, k) => o[k] ?? (() => ctx) },
    )
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    const { shuttle } = await vite.ssrLoadModule('/src/models/shuttle.ts')
    const { rig } = await vite.ssrLoadModule('/src/models/ferry/motion.ts')
    const { pose, actions } = await vite.ssrLoadModule(
      '/src/models/ferry/sequence.ts',
    )
    const ship = shuttle()
    const apply = rig(ship)
    apply(pose('boarding', 0))
    return { ship, apply, pose, actions }
  } finally {
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
    await vite.close()
  }
}

function triangles(mesh, sign) {
  const {
    index,
    attributes: { position },
  } = mesh.geometry
  const vertex = (i) =>
    new Vector3()
      .fromBufferAttribute(position, index ? index.getX(i) : i)
      .applyMatrix4(mesh.matrixWorld)
  const out = []
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const points = [vertex(i), vertex(i + 1), vertex(i + 2)]
    const bounds = new Box3().setFromPoints(points)
    // Keep the full mechanism on this side, including the piston and threshold.
    if (
      (sign > 0
        ? bounds.max.x < 1.9 || bounds.min.x > 4.6
        : bounds.min.x > -1.9 || bounds.max.x < -4.6) ||
      bounds.min.z > -6.7 ||
      bounds.max.z < -15 ||
      bounds.min.y > 2.4 ||
      bounds.max.y < -2
    )
      continue
    const edges = points.map((v, j) => v.clone().sub(points[(j + 1) % 3]))
    const normal = new Vector3().crossVectors(edges[0], edges[1])
    if (normal.lengthSq() > 1e-18)
      out.push({ points, bounds, edges, normal, part: mesh.parent.name })
  }
  return out
}

// Separating axis test for a translating triangle swept through the entire
// stroke versus a fixed triangle. This handles the bores without treating the
// hollow sleeve as solid. In-plane axes also handle degenerate (flat) sweeps.
function intersects(a, b, d) {
  const axis = new Vector3()
  function apart(v) {
    if (v.lengthSq() < 1e-23) return false
    const [i, j, k] = a.points.map((p) => p.dot(v))
    const [l, m, n] = b.points.map((p) => p.dot(v))
    const travel = d.dot(v),
      eps = 1e-7 * v.length()
    return (
      Math.max(i, j, k) + Math.max(0, travel) < Math.min(l, m, n) - eps ||
      Math.min(i, j, k) + Math.min(0, travel) > Math.max(l, m, n) + eps
    )
  }
  if (apart(a.normal) || apart(b.normal)) return false
  for (const u of a.edges) {
    if (apart(axis.crossVectors(u, d)) || apart(axis.crossVectors(u, a.normal)))
      return false
    for (const v of b.edges) if (apart(axis.crossVectors(u, v))) return false
  }
  for (const v of b.edges)
    if (apart(axis.crossVectors(v, d)) || apart(axis.crossVectors(v, b.normal)))
      return false
  return true
}
function sweep(moving, obstacles, delta) {
  const envelope = new Box3(),
    offset = new Box3()
  for (const tri of moving) {
    envelope.copy(tri.bounds).union(offset.copy(tri.bounds).translate(delta))
    for (const other of obstacles) {
      if (!envelope.intersectsBox(other.bounds)) continue
      if (intersects(tri, other, delta)) {
        assert.fail(
          tri.part +
            ' sweeps through ' +
            other.part +
            ' at ' +
            other.points[0].toArray().join(', '),
        )
      }
    }
  }
}
for (const [side, sign] of [
  ['starboard', 1],
  ['port', -1],
])
  test(
    'GM-407 ' + side + ' plug and carriage clear the hull through both strokes',
    async () => {
      const { ship, apply, pose, actions } = await fixture()
      const carriage = ship.getObjectByName(side + ' carriage'),
        door = ship.getObjectByName(side + ' door')
      const fixed = [],
        runner = [],
        plug = []
      ship.traverse((mesh) => {
        if (!mesh.isMesh) return
        const target = door.getObjectById(mesh.id)
          ? plug
          : carriage.getObjectById(mesh.id)
            ? runner
            : fixed
        target.push(...triangles(mesh, sign))
      })
      assert.ok(plug.length && runner.length && fixed.length)
      const at = (seconds) =>
        apply(pose('boarding', seconds / actions.boarding.seconds, side))
      at(2.95)
      assert.ok(Math.abs(door.position.x + sign * 0.56) < 1e-7)
      assert.ok(Math.abs(carriage.position.z + 1.84010516) < 1e-6)
      const other = side === 'port' ? 'starboard' : 'port'
      assert.equal(ship.getObjectByName(other + ' door').position.length(), 0)
      assert.equal(
        ship.getObjectByName(other + ' carriage').position.length(),
        0,
      )
      at(actions.boarding.seconds)
      const unlock = door.position.clone(),
        slide = carriage.position.clone()
      assert.deepEqual(unlock.toArray(), [-sign * 0.56, 0, 0])
      assert.deepEqual(slide.toArray(), [0, 0, -2.01])
      sweep(plug, [...fixed, ...runner], unlock)
      for (const t of plug) {
        t.bounds.translate(unlock)
        for (const point of t.points) point.add(unlock)
      }
      sweep([...runner, ...plug], fixed, slide)
      apply(pose('closing', 1, side))
      assert.equal(door.position.length() + carriage.position.length(), 0)
    },
  )

// Looking along either sill must reveal a real opening instead of the old
// opaque hull, and the two exterior doors must not remove the centre bulkhead.
test('left and right exits reveal their own vestibule and keep the opposite state', async () => {
  const { ship, apply, pose } = await fixture()
  const firstSurface = (sign) => {
    const ray = new Raycaster(
      new Vector3(5 * sign, 0.12, -8.88),
      new Vector3(-sign, 0, 0),
      0,
      6,
    )
    const [hit] = ray.intersectObject(ship)
    assert.ok(hit)
    return sign * hit.point.x
  }
  const check = (port, starboard) => {
    for (const [sign, open] of [
      [-1, port],
      [1, starboard],
    ]) {
      const x = firstSurface(sign)
      if (open)
        assert.ok(x > 0 && x < 0.35, 'inner bulkhead expected at x=' + x)
      else assert.ok(x > 3.45 && x < 3.6, 'closed door expected at x=' + x)
    }
  }
  check(false, false)
  apply(pose('boarding', 1, 'port'))
  check(true, false)
  apply(pose('boarding', 1, 'starboard', 1))
  check(true, true)
  apply(pose('closing', 1, 'port', 1))
  check(false, true)
  apply(pose('takeoff', 0.4))
  check(false, false)
})

test('both plugs stow behind the hull and the guides stay inboard at every stroke endpoint', async () => {
  const { ship, apply, pose } = await fixture()
  for (const [side, sign] of [
    ['port', -1],
    ['starboard', 1],
  ]) {
    const mechanism = ship.getObjectByName(side + ' airlock')
    const span = (part) => {
      const bounds = new Box3().setFromObject(
        mechanism.getObjectByName(part),
        true,
      )
      assert.ok(!bounds.isEmpty())
      return sign === 1
        ? [bounds.min.x, bounds.max.x]
        : [-bounds.max.x, -bounds.min.x]
    }
    // Pure translation makes the limits occur at the two ends of each stroke.
    for (const t of [0, 0.26, 1]) {
      apply(pose('boarding', t, side))
      for (const name of ['enclosed door pocket', 'internal runners']) {
        const [lo, hi] = span(name)
        assert.ok(
          lo > 1.8 && hi < 3.4,
          side + ' ' + name + ' must remain under the skin',
        )
      }
      // The mounting lugs meet the back of the moving door, unlike the
      // internal rails. They must remain embedded behind its outer face.
      const [lo, hi] = span('pressure leaf')
      const [tail, tip] = span('retraction pins')
      assert.ok(
        tail > 1.9 && tip >= lo && tip < lo + 0.05,
        side + ' lug must stay inside the 50 mm door skin',
      )
      const bracket = mechanism.getObjectByName('retraction pins')
      bracket.traverse((mesh) => {
        if (!mesh.isMesh) return
        const position = mesh.geometry.attributes.position
        for (let i = 0; i < position.count; i++) {
          const v = new Vector3()
            .fromBufferAttribute(position, i)
            .applyMatrix4(mesh.matrixWorld)
          if (sign * v.x > 3.4)
            assert.ok(t === 0 && v.y < 0.88 && Math.abs(v.z + 8.88) < 0.82)
        }
      })
      if (t === 0) assert.ok(lo > 3.44 && hi < 3.6)
      else
        assert.ok(
          lo > 2.71 && hi < 3.1,
          'retracted leaf must fit inside the wall pocket',
        )
    }
    const stowed = new Box3().setFromObject(
      mechanism.getObjectByName('pressure leaf'),
      true,
    )
    assert.ok(stowed.max.z < -9.78 && stowed.min.z > -12.03)
  }
})

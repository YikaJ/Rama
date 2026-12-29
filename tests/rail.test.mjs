import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, BoxGeometry, Group, Matrix4, MeshBasicMaterial, Vector3 } from 'three'
import { createServer } from 'vite'
import { radius, atArc, point, lakeLiftX } from '../src/rama/plan.ts'
import { atStation, lawnClear, entrance } from '../src/rama/grounds.ts'
import { walks } from '../src/rama/walk.ts'
import {
  lines,
  hubs,
  ringLines,
  ringLength,
  railRadius,
  ringHeight,
  axialHeight,
  interchange,
  longLines,
  parkStops,
  route,
  locationAt,
  exitsAt,
  itinerary,
  linkFor,
} from '../src/rama/rail/network.ts'
import {
  portals,
  edge,
  otherTrack,
  platformClear,
  nearestDoor,
  carAt,
  centers,
  standX,
  standZ,
  wall,
  RailService,
  schedule,
} from '../src/rama/rail/service.ts'

test('R04 Central Park extends the original 56 junctions without changing their transfers', () => {
  assert.equal(ringLines.length, 7)
  assert.equal(longLines.length, 8)
  assert.equal(hubs.length, 56)
  assert.equal(new Set(hubs.map((p) => p.id)).size, 56)
  const initial = itinerary(new URLSearchParams())
  assert.equal(initial.start.name, '中央公园')
  assert.equal(initial.end.name, '调蓄湖')
  assert.equal(initial.line.id, 'R04')
  assert.equal(route(initial.line, initial.start, -1).end.name, '议政厅')
  assert.ok(atStation(...walks.metro.slice(0, 2)))
  assert.ok(!lawnClear(entrance.x, entrance.z, 0.37))
  assert.ok(exitsAt(initial.end).url.endsWith('start=lake'))
  for (const k of hubs) {
    assert.ok(ringLines[k.ring].stops.includes(k))
    assert.ok(longLines[k.axial].stops.includes(k))
    assert.equal(interchange(ringLines[k.ring], k), longLines[k.axial])
    assert.equal(interchange(longLines[k.axial], k), ringLines[k.ring])
    assert.ok(k.name && k.en)
  }
})
test('each directed route has a positive duration, a continuous seam and a smooth stop at both ends', () => {
  for (const line of lines) {
    let length = 0
    for (const start of line.stops)
      for (const dir of [1, -1]) {
        const k = route(line, start, dir)
        const query = new URL(linkFor(k), 'https://rail.example').searchParams
        assert.deepEqual(itinerary(query), k)
        if ([k.start.id, k.end.id].sort().join(',') === 'lake,park') {
          assert.ok(k.distance > lakeLiftX)
          assert.ok(Math.abs(2 * railRadius * Math.sin(k.distance / (2 * railRadius)) - lakeLiftX) < 1e-9)
        } else assert.ok(k.distance > 400 && k.distance < 10100)
        if (line.ring && dir === 1) length += k.distance
        const end = locationAt(k, k.distance)
        assert.ok(Math.abs(atArc(end.s - k.end.s)) < 1e-7)
        assert.equal(end.a, k.end.a)
        const timetable = schedule(k.distance)
        const final = timetable.sample(timetable.duration)
        assert.ok(Math.abs(final.distance - k.distance) < 1e-6)
        assert.equal(final.speed, 0)
        let before = 0
        for (let i = 0; i < 50; i++) {
          const t = (timetable.duration * i) / 50
          const { speed, distance } = timetable.sample(t)
          const diff =
            (timetable.sample(t + 0.001).distance - timetable.sample(t - 0.001).distance) / 0.002
          assert.ok(Math.abs(diff - speed) < 0.0001, 'distance derivative matches carriage speed')
          assert.ok(speed >= 0 && speed <= 62 && distance >= before)
          before = distance
        }
      }
    if (line.ring) assert.ok(Math.abs(length - ringLength) < 1e-6)
    else {
      assert.equal(route(line, line.stops.at(-1), 1).dir, -1)
      assert.equal(route(line, line.stops[0], -1).dir, 1)
    }
  }
})
test('the camera and walker fit inside all eight openings, never through a moving train or closed glass', () => {
  const r = 0.374
  assert.equal(portals.length, 8)
  assert.equal(platformClear(standX, standZ, r, 0), true)
  for (const x of portals) {
    assert.equal(nearestDoor(x + 0.29), x)
    for (let z = 0.01; z < 4; z += 0.024) {
      assert.ok(platformClear(x, z, r, 1), 'door blocked at ' + [x, z])
      assert.ok(platformClear(x, z, 0.09, 1, 1.66))
    }
    assert.equal(platformClear(x, wall, r, 0), false)
    assert.equal(platformClear(x, wall, 0.1, 0, 1.67), false)
    assert.equal(platformClear(x, wall, 0.1, 1, 2.54), false)
  }
  for (const [i, c] of centers.entries()) {
    assert.equal(carAt(c), i + 1)
    assert.equal(platformClear(c, wall, r, 1), false)
    assert.equal(platformClear(c, 1.048, r, 1), false)
  }
  for (let x = -32; x <= 32; x += 0.042) assert.ok(platformClear(x, 0, r, 0))
  assert.ok(!platformClear(0, -1.6, r, 1))
})
function until(service, p, when, limit = 65) {
  for (let i = 0; i < limit * 60; i++) {
    if (when()) return
    service.step(1 / 60, p)
  }
  assert.fail('timeout in ' + service.phase + ' after ' + limit + 's')
}
test('departure interlock holds for a passenger and reopens on late entry at any frame rate', () => {
  const k = itinerary(new URLSearchParams())
  const events = []
  const sim = new RailService(k, (e) => events.push(e))
  const p = { x: portals[0], z: 4 }
  until(sim, p, () => sim.canPass)
  p.z = wall
  for (let i = 0; i < 3600; i++) sim.step(1 / 60, p)
  assert.equal(sim.phase, 'boarding')
  assert.equal(sim.door, 1)
  assert.equal(sim.distance, 0)
  assert.ok(events.includes('hold'))
  p.z = 0
  until(sim, p, () => sim.phase === 'closing')
  sim.step(0.23, p)
  p.z = wall
  sim.step(0.03, p)
  assert.equal(sim.phase, 'boarding')
  assert.equal(sim.speed, 0)
  until(sim, p, () => sim.canPass)
  p.z = 0
  until(sim, p, () => sim.canSkip)
  assert.equal(sim.door, 0)
  assert.ok(sim.eta > 6)
  until(sim, p, () => sim.canPass)
  assert.equal(sim.leg.start.id, 'lake')
  assert.equal(sim.speed, 0)
  assert.equal(events.filter((q) => q === 'arrival').length, 1)
  p.z = 4
  until(sim, p, () => sim.phase === 'leaving')
  const eta = sim.secondsToStop
  assert.ok(eta > 0)
  until(sim, p, () => sim.phase === 'arriving')
  assert.ok(sim.x > 150 && sim.secondsToStop < eta)
  until(sim, p, () => sim.canPass)
  assert.equal(sim.secondsToStop, 0)
  assert.equal(sim.leg.start.id, 'lake')
})
test('travelling uses the same curved ground frame on every ring, even across the wraparound', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { railFrame } = await vite.ssrLoadModule('/src/rama/rail/track.ts')
  for (const line of lines)
    for (const start of line.stops) {
      const leg = route(line, start, 1)
      for (const d of [0, leg.distance * 0.46, leg.distance]) {
        const frame = railFrame(leg, d, new Matrix4())
        const axis = new Vector3(0, 1, 0).transformDirection(frame)
        const { s, a, h } = locationAt(leg, d)
        const middle = new Vector3(0, 0, otherTrack / 2).applyMatrix4(frame)
        assert.ok(middle.distanceTo(new Vector3(...point(s, a, h))) < 1e-6)
        assert.ok(middle.addScaledVector(axis, radius - h).distanceTo(new Vector3(0, radius, -a)) < 1e-6)
        assert.ok(Math.abs(frame.determinant() - 1) < 1e-8)
      }
    }
})

test('the city train timetable loops at every ring seam and at both axial termini', async () => {
  const { timetable } = await import('../src/rama/rail/traffic.ts')
  for (const line of lines) {
    const table = timetable(line)
    const start = table.at(0)
    for (const end of [table.at(table.duration), table.at(-0.001), table.at(0.001)]) {
      assert.ok(Math.abs(atArc(end.s - start.s)) < 0.001)
      assert.ok(Math.abs(end.a - start.a) < 0.001)
      assert.ok(Math.abs(end.dir - start.dir) < 0.001)
      assert.ok(end.speed < 0.001)
    }
    let prior = start
    for (let second = 1; second < table.duration; second++) {
      const next = table.at(second)
      const change = Math.hypot(atArc(next.s - prior.s), next.a - prior.a)
      assert.ok(change < 63)
      assert.ok(next.speed <= 62)
      prior = next
    }
  }
})

test('both station decks have a single walking surface above the lift shafts, ribs and lights', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const prior = globalThis.document
  t.after(async () => {
    if (prior) globalThis.document = prior
    else delete globalThis.document
    await vite.close()
  })
  const ctx = new Proxy({}, { get: () => () => ctx })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const { terminal } = await vite.ssrLoadModule('/src/rama/rail/station.ts')
  const { materials } = await vite.ssrLoadModule('/src/rama/rail/palette.ts')
  const tile = { floor: new MeshBasicMaterial(), fern: new MeshBasicMaterial() }
  const plants = { fern0: new BoxGeometry(), fern2: new BoxGeometry() }
  for (const [h, through] of [
    [ringHeight, false],
    [axialHeight, false],
    [ringHeight, true],
  ]) {
    const { root } = terminal(new Group(), materials(), tile, plants, h, through)
    root.updateMatrixWorld(true)
    const matrix = new Matrix4(),
      box = new Box3(),
      sides = [0, 0],
      conflicts = [],
      obstacles = []
    const passage = new Box3(new Vector3(-1.54, 0.035, 7.82), new Vector3(1.54, 2.68, 10.73))
    root.traverse((o) => {
      if (!o.isMesh) return
      o.geometry.computeBoundingBox()
      for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
        if (o.isInstancedMesh) o.getMatrixAt(i, matrix)
        else matrix.identity()
        matrix.premultiply(o.matrixWorld)
        box.copy(o.geometry.boundingBox).applyMatrix4(matrix)
        if (through && box.intersectsBox(passage)) obstacles.push(box.min.toArray())
        // Find all structural faces that could compete with a y=0 floor.
        if (box.min.y < -0.08 && Math.abs(box.max.y) < 0.002) conflicts.push(box.min.toArray())
        if (box.min.y > -h + 0.02 || box.max.y < -1.8 || Math.abs(box.min.x) > 4) continue
        sides[Number(box.min.z > 0)]++
        assert.ok(Math.abs(box.min.y + h) < 0.001, 'the shaft must still reach street level')
      }
    })
    assert.equal(conflicts.length, 0, 'solid caps at floor level on ' + h + 'm platforms')
    assert.deepEqual(sides, [9, through ? 0 : 9])
    assert.deepEqual(obstacles, [], 'the full A exit must be clear of rails and glass')
  }
})

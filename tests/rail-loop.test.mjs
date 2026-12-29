import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3, Matrix4 } from 'three'
import { createServer } from 'vite'
import { point, radius, lakeLiftX, platformZ, rings } from '../src/rama/plan.ts'
import { districtBed } from '../src/rama/grade.ts'
import {
  ringLength,
  bayCount,
  bayLength,
  railRadius,
  ringLines,
  ringHeight,
  parkStops,
  route,
  parkArc,
  deckX,
  turnRadius,
  locationAt,
} from '../src/rama/rail/network.ts'
import { orbitalTracks, sectionSize } from '../src/rama/rail/ring.ts'
import { Journey } from '../src/rama/rail/journey.ts'
import { otherTrack, nearestDoor } from '../src/rama/rail/service.ts'

test('the seven guideways use a closed indexed cross-section including the active R04', () => {
  const root = new Group()
  orbitalTracks(root)
  const rail = root.children[0],
    g = rail.geometry
  assert.equal(rail.count, 7)
  const world = new Matrix4(),
    v = new Vector3()
  for (const [i, axial] of rings.entries()) {
    rail.getMatrixAt(i, world)
    assert.ok(Math.abs(world.elements[14] + axial) < 0.001)
  }
  assert.equal(bayCount * bayLength, ringLength)
  // Inspect the actual triangles: every edge is shared by exactly two
  // triangles, including the last row whose indices return to the first.
  const edges = new Map()
  const n = g.attributes.position.count
  for (let i = 0; i < g.index.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = g.index.getX(i + k),
        b = g.index.getX(i + ((k + 1) % 3))
      assert.ok(a < n && b < n && a !== b)
      const pair = Math.min(a, b) * n + Math.max(a, b)
      edges.set(pair, (edges.get(pair) ?? 0) + 1)
    }
  }
  for (const count of edges.values()) assert.equal(count, 2)
  for (let j = 0; j < sectionSize; j++) {
    assert.equal(edges.get(j * n + n - sectionSize + j), 2)
    for (let i = 0; i < bayCount; i++) {
      v.fromBufferAttribute(g.attributes.position, i * sectionSize + j)
      const below = Math.hypot(v.x, radius - v.y) - railRadius
      assert.ok(below > 0.6 && below < 2.12)
    }
  }
})

test('the deck, both landings, track and buildings share the same axis in the wide shot', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { trackSpace, parkToShip, railFrame } = await vite.ssrLoadModule('/src/rama/rail/track.ts')
  const space = trackSpace()
  for (const x of [-940, -700, -200, 440, 750, 955]) {
    const p = new Vector3(x, districtBed(x), 0).applyMatrix4(parkToShip)
    assert.ok(Math.abs(Math.hypot(p.x, p.y - radius) - radius) < 1e-7)
  }
  for (const [stop, x] of [
    [parkStops[1], 0],
    [parkStops[2], lakeLiftX],
  ]) {
    const leg = route(ringLines[3], stop, 1)
    const pivot = new Vector3(x, ringHeight, platformZ)
    const expected = new Vector3().setFromMatrixPosition(railFrame(leg, 0))
    for (let i = 0; i <= 40; i++) {
      space.update(leg, 0, x, i / 40)
      const head = pivot.clone().applyMatrix4(space.park)
      const train = new Vector3().setFromMatrixPosition(space.guide)
      assert.ok(head.distanceTo(train) < 1e-7, 'floating station or sagging rail')
      assert.ok(train.applyMatrix4(space.ship).distanceTo(expected) < 1e-7)
    }
  }
  const linked = route(ringLines[3], parkStops[1], 1)
  const middle = new Vector3()
    .setFromMatrixPosition(railFrame(linked, parkArc / 2))
    .applyMatrix4(parkToShip.clone().invert())
  assert.ok(Math.abs(middle.x - lakeLiftX / 2) < 1e-7)
  assert.ok(middle.y > 33.23 && middle.y < 33.25)
  for (const line of ringLines)
    for (const station of line.stops) {
      const leg = route(line, station, 1)
      for (let i = 0; i <= 100; i++) {
        const distance = (leg.distance * i) / 100
        const center = deckX(leg.start.s * turnRadius + distance)
        space.update(leg, distance, center, 1)
        const p = new Vector3(center, ringHeight, platformZ - otherTrack / 2).applyMatrix4(space.ship)
        const { s, a } = locationAt(leg, distance)
        assert.ok(p.distanceTo(new Vector3(...point(s, a, ringHeight))) < 1e-6)
        const up = new Vector3(0, 1, 0).transformDirection(space.ship)
        assert.ok(p.addScaledVector(up, railRadius).distanceTo(new Vector3(0, radius, -a)) < 1e-6)
      }
    }
})

for (const dir of [1, -1])
  test(
    'a passenger can board, cross the map seam and disembark at the original platform, direction ' + dir,
    () => {
      for (const line of ringLines) {
        const first = line === ringLines[3] ? parkStops[1] : line.stops[3]
        const leg = route(line, first, dir)
        const p = { x: deckX(first.s * turnRadius) - nearestDoor(0), z: platformZ - 4 }
        const events = []
        const j = new Journey(leg, p, true, (e) => events.push(e))
        assert.ok(j.changeService(leg, first))
        const intermediate = []
        const original = p.x
        let metres = 0,
          seam = 0,
          advanced = false,
          wasAboard = false
        for (let frame = 0; frame < 24 * 3200; frame++) {
          const prev = j.leg,
            x = j.center
          j.step(1 / 24, (dx) => {
            p.x += dx
          })
          assert.ok(
            Math.abs(j.center - x) < 62 / 24 + 0.01,
            'no discontinuous translation at the map border',
          )
          if (j.leg !== prev) {
            if (Math.abs(j.leg.start.s - prev.start.s) > Math.PI * radius) seam++
            intermediate.push(j.leg.start)
            metres += prev.distance
            advanced = true
          }
          const q = j.waypoint()
          if (q) {
            const k = Math.min(1, 2.16 / 24 / Math.hypot(q.x - p.x, q.z - p.z))
            p.x += (q.x - p.x) * k
            p.z += (q.z - p.z) * k
          }
          j.moved()
          if (j.train) wasAboard = true
          if (wasAboard && j.platform && !j.guided) break
          if (!advanced && wasAboard) assert.equal(j.destination, first)
        }
        assert.equal(seam, 1)
        assert.ok(Math.abs(metres - ringLength) < 1e-6)
        assert.equal(intermediate.length, line.stops.length)
        assert.equal(new Set(intermediate).size, line.stops.length)
        assert.equal(j.leg.start, first)
        assert.equal(j.destination, undefined)
        assert.ok(j.platform && !j.guided && j.service.canPass)
        assert.ok(Math.abs(p.x - original) < 0.002)
        assert.equal(events.filter((k) => k === 'arrival').length, line.stops.length)
      }
    },
  )

test('a returning train keeps its position through a rider arrival and stops at the same park doors', async () => {
  const { timetable, opposingTraffic } = await import('../src/rama/rail/traffic.ts')
  const line = ringLines[3],
    times = timetable(line),
    reverse = opposingTraffic(line)
  const park = parkStops[1],
    lake = parkStops[2]
  const start = times.departure(park)
  assert.equal(times.at(start).s, park.s)
  assert.ok(Math.abs(times.at(start + times.duration).s - park.s) < 1e-6)
  let lastX = Infinity
  for (let i = 0; i <= 24 * 80; i++) {
    const t = i / 24
    const fromPark = reverse(t, 0, 1)
    const fromLake = reverse(t, parkArc, 1)
    assert.ok(fromPark && fromLake)
    assert.ok(Math.abs(fromPark.x - fromLake.x - parkArc) < 1e-5)
    assert.ok(fromPark.x <= lastX + 0.00001)
    if (i) assert.ok(Math.abs(fromPark.x - lastX) < 62 / 24 + 0.001)
    if (fromPark.door > 0)
      assert.ok(Math.min(Math.abs(fromPark.x - parkArc), Math.abs(fromPark.x)) < 0.0001)
    lastX = fromPark.x
  }
  for (const dir of [1, -1]) {
    const j = new Journey(route(line, park, dir), { x: 0, z: platformZ }, true, () => {})
    j.destination = lake
    j.service.phase = 'running'
    j.step(0.01, () => {})
    j.person.x += 1
    j.moved()
    assert.equal(j.destination, lake)
    j.person.z = platformZ - 4
    j.moved()
    assert.equal(j.destination, undefined)
  }
})

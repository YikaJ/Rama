import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { daylightClock, sunlight, timeLabel } from '../src/rama/daylight.ts'
import { flowerPath, flowerPlan } from '../src/rama/flowerPlan.ts'
import { groundAt, plinthDistanceSq } from '../src/rama/grade.ts'
import { mayWalk } from '../src/rama/walk.ts'

test('a continuous 24 hour light cycle changes direction, spectrum, power and guide lights', () => {
  const clock = daylightClock()
  assert.equal(timeLabel(clock.hour), '16:30')
  clock.advance(108)
  assert.equal(timeLabel(clock.hour), '18:18')
  const evening = clock.light
  const morning = sunlight(6.3),
    noon = sunlight(12),
    night = sunlight(23)
  assert.ok(morning.direction.x > 0 && evening.direction.x < 0)
  assert.ok(noon.direction.y > evening.direction.y && noon.direct.b > evening.direct.b)
  assert.ok(noon.fill > evening.fill && night.fill < evening.fill)
  assert.ok(noon.power > night.power && night.lamps > evening.lamps)
  clock.set(23.5, 720)
  clock.advance(3)
  assert.equal(timeLabel(clock.hour), '00:06')
  clock.set(18.3)
  clock.advance(3600)
  assert.equal(timeLabel(clock.hour), '18:18')
  const l = sunlight(0),
    r = sunlight(24 - 0.00001)
  assert.ok(l.direction.distanceTo(r.direction) < 1e-5)
  assert.equal(l.sky.getHex(), r.sky.getHex())
  for (let min = 0; min < 1440; min++) {
    const sun = sunlight(min / 60)
    assert.ok(Math.abs(sun.direction.length() - 1) < 1e-6 && sun.direction.y > 0)
    assert.ok(sun.lamps >= 0 && sun.lamps <= 1)
  }
})

test('planting respects the grass grade, the memorials and the unpaved path', () => {
  const plan = flowerPlan()
  assert.ok(plan.length > 6000)
  assert.equal(new Set(plan.map((f) => f.kind)).size, 4)
  for (const f of plan) {
    assert.equal(f.y, groundAt(f.x, f.z) - 0.014)
    assert.ok(plinthDistanceSq(f.x, f.z) >= 0.066)
    if (f.x > 17) assert.ok(Math.abs(f.x - flowerPath(f.z)) > 0.78)
    else assert.ok(Math.abs(f.x) > 0.98)
  }
  for (let z = 4; z < 38; z += 0.1) assert.ok(mayWalk(flowerPath(z), z, 0))
})

test('near flowers have curved petals and far levels progressively reduce triangles', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { flowerGeometry } = await vite.ssrLoadModule('/src/rama/flowers.ts')
  for (const spike of [true, false]) {
    let previous = 0
    for (const d of [0, 1, 2]) {
      const g = flowerGeometry(spike, d)
      const p = g.attributes.position
      for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite))
      assert.ok(g.index.array.every((i) => i < p.count))
      assert.ok(g.index.count > previous)
      assert.ok(g.attributes.blossom.array.some((v) => v === 1))
      previous = g.index.count
    }
  }
})

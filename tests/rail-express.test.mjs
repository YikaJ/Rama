import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Group, Matrix4, Vector3 } from 'three'
import { atArc, berths, districts, length, platformZ, point, radius } from '../src/rama/plan.ts'
import { floorAt, mayWalk, walks } from '../src/rama/walk.ts'
import { advance } from '../src/models/ferry/layout.ts'
import { walkingPath } from '../src/rama/path.ts'
import { Journey } from '../src/rama/rail/journey.ts'
import {
  boarding,
  branches,
  connections,
  dispatch,
  districtStops,
  expressLap,
  portStops,
  stations,
  standby,
} from '../src/rama/rail/grid.ts'
import {
  hubs,
  lines,
  linkFor,
  locationAt,
  level,
  parkStops,
  ringLines,
  ringLength,
} from '../src/rama/rail/network.ts'
import { otherTrack, portals, RailService, rapidSchedule, wall } from '../src/rama/rail/service.ts'

const park = parkStops[1],
  lake = parkStops[2],
  R04 = ringLines[3]
const place = (name) => stations.find((s) => s.name === name)
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + ' and ' + b + ' differ')
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d))

test('RAMA 03 plot centres have individual platforms, including the folded border and both port fronts', () => {
  assert.equal(districts.length, 35)
  assert.equal(hubs.length, 56)
  assert.equal(portStops.length, 24)
  assert.equal(stations.length, 117)
  for (const field of ['id', 'name'])
    assert.equal(new Set(stations.map((k) => k[field])).size, stations.length)
  const expected =
    '舰首运动公园 港务商务区 舰首入港大厅 生物科研园 舰队总医院 港北老城 联合大学城 地球文化博物馆 自然历史博物馆 南湖新城 剧院广场 河岸社区 启航老城 对岸艺术中心 中央公园 市民体育公园 中央商务区 医学园区 商业娱乐中心 蓝星海洋馆 滨湖社区 东部商务区 罗摩植物园 动物园 生态研究院 物种保存中心 北岸社区 材料研究所 疗养社区 罗摩号军事学院 环城体育中心 康复中心 舰尾换乘区 花园住宅区 工程学院'.split(
      ' ',
    )
  assert.deepEqual(
    districtStops.map((k) => k.name),
    expected,
  )
  districts.forEach((p, i) => {
    const k = districtStops[i]
    if (k === park) assert.ok(p.name.includes(park.name) && p.name.includes(parkStops[0].name))
    else assert.deepEqual([k.s, k.a], [p.s, p.a])
  })
  for (const s of berths)
    for (const sign of [-1, 1])
      assert.ok(portStops.some((k) => k.s === s && k.a * sign > length / 2 - 1000))
  for (const k of branches) {
    assert.ok(k.en)
    const q = new URL(linkFor(standby(k)), 'https://example.org').searchParams
    assert.equal(boarding(q).start, k)
    assert.ok(connections.some((run) => run.points[0].s === k.s && run.points[0].a === k.a))
  }
})

test('every platform and allowed door side reaches every destination with coincident docking frames', () => {
  let count = 0
  for (const line of lines) {
    for (const start of [...line.stops, ...branches.filter((k) => ringLines[k.ring] === line)]) {
      for (const side of parkStops.includes(start) ? [1] : [1, -1]) {
        for (const end of stations) {
          if (start === end) continue
          const leg = dispatch(line, start, end, side)
          const { distance, path } = leg
          const physicalGap = Math.hypot(atArc(end.s - start.s), end.a - start.a)
          assert.ok(
            distance >= physicalGap * 0.994 && distance < physicalGap * (side === 1 ? 2.1 : 3.5),
            start.id + ' → ' + end.id,
          )
          assert.equal(path.via[0].stop, start)
          assert.equal(path.via.at(-1).stop, end)
          if (parkStops.includes(end)) assert.equal(path.exit, 1)
          for (const [d, stop, track, facing] of [
            [0, start, line, side],
            [distance, end, path.endLine, path.exit],
          ]) {
            const p = locationAt(leg, d)
            close(atArc(p.s - stop.s), 0)
            close(p.a, stop.a)
            close(p.h, level(track))
            close(Math.cos(p.yaw), track.ring ? facing : 0)
            close(Math.sin(p.yaw), track.ring ? 0 : facing)
          }
          count++
        }
      }
    }
  }
  assert.equal(count, 39788)
})

test('every 3D connector remains on the surface, clear of the park and free of zero-length or inverted spans', () => {
  for (const run of connections) {
    assert.ok(run.length > 0)
    for (const [i, p] of run.points.entries()) {
      assert.ok(Math.abs(p.a) < length / 2)
      assert.ok(Math.abs(p.s) > 700 || Math.abs(p.a) > 550)
      close(
        Math.hypot(
          ...point(p.s, p.a, p.h)
            .slice(0, 2)
            .map((x, i) => (i ? radius - x : x)),
        ),
        radius - p.h,
      )
      if (!i) continue
      const prev = run.points[i - 1]
      assert.ok(p.d > prev.d)
      assert.ok(Math.abs(angle(p.yaw - prev.yaw)) < 0.5)
    }
  }
})

test('ride clock eases at the doors, unlocks high speeds in the middle and does not coast for long trips', () => {
  let longest = 0
  for (const end of stations.filter((p) => p !== park)) {
    const leg = dispatch(R04, park, end)
    const trip = rapidSchedule(leg),
      T = trip.duration
    longest = Math.max(longest, T)
    assert.equal(trip.sample(0).speed, 0)
    assert.equal(trip.sample(T).speed, 0)
    assert.equal(trip.sample(T + 1).distance, leg.distance)
    assert.ok(trip.sample(1).distance < 8)
    assert.ok(leg.distance - trip.sample(T - 1).distance < 8)
    let before = 0,
      peak = 0
    for (let n = 1; n < 240; n++) {
      const s = trip.sample((T * n) / 240)
      assert.ok(s.distance > before && s.speed > 0)
      before = s.distance
      peak = Math.max(peak, s.speed)
    }
    if (leg.distance > 12000) assert.ok(peak > 800)
  }
  const tour = dispatch(R04, park, place('对岸艺术中心'))
  const t = rapidSchedule(tour)
  assert.ok(longest < 31)
  assert.ok(t.duration < 24)
  assert.ok(t.sample(t.duration * 0.5).speed > 1.25 * t.sample(t.duration * 0.28).speed)
})

function simulation(stop, dt, ground = false) {
  const events = []
  const initial = standby(stop)
  const p = { x: 0, y: level(initial.line), z: platformZ - 4.45 }
  const j = new Journey(initial, p, !ground, (k) => events.push(k))
  if (!ground) p.x = j.center - portals[3]
  else {
    const [x, z] = walks.park
    Object.assign(p, { x, z, y: floorAt(x, z) })
  }
  j.moved()
  const gates = { outer: true, inner: true, cockpit: true }
  const run = (done, max = 70) => {
    for (let i = 0; i < max / dt; i++) {
      if (done()) return
      const anchored = j.train && j.service.phase === 'running'
      const local = j.local.x
      j.step(dt, (dx, dy) => {
        p.x += dx
        p.y += dy
      })
      if (anchored) {
        close(j.local.x, local)
        close(p.y, j.floor)
      }
      const q = j.waypoint()
      if (q) {
        const v = j.deck || j.nearLift ? 2.16 : 3.65
        const step = Math.min(1, (v * dt) / Math.hypot(q.x - p.x, q.z - p.z))
        advance(
          p,
          (q.x - p.x) * step,
          (q.z - p.z) * step,
          gates,
          (x, z, r) => j.clear(x, z, r) ?? mayWalk(x, z, 1, r),
        )
      }
      p.y = j.floor
      j.moved()
      if (j.service.phase === 'running') {
        assert.ok(j.train)
        assert.equal(j.service.door, 0)
      }
    }
    assert.fail(
      'stuck on ' +
        [
          j.leg.start.name,
          j.leg.end.name,
          j.service.phase,
          j.local.x,
          j.local.z,
          JSON.stringify(j.queue),
        ],
    )
  }
  function ride(to, leg = dispatch(j.leg.line, j.leg.start, to, j.leg.facing)) {
    const prev = events.length
    const [x, z] = walks.metro
    assert.ok(j.reserve(leg, to, j.deck ? [] : walkingPath(p, { x, z })))
    run(() => j.platform && j.leg.start === to && !j.guided && events.slice(prev).includes('arrival'))
    assert.deepEqual(
      events.slice(prev).filter((e) => e === 'depart' || e === 'arrival'),
      ['depart', 'arrival'],
    )
    assert.ok(j.service.canPass)
    assert.equal(j.service.speed, 0)
  }
  return { j, p, events, ride, run }
}

test('the same passenger can alight at all 116 other stops, board again and get back to the park', () => {
  const { ride } = simulation(park, 1 / 24)
  for (const stop of stations.filter((k) => k !== park)) {
    ride(stop)
    ride(park)
  }
})
for (const rate of [15, 60]) {
  test(
    'one reservation walks, lifts, crosses R04 to R05, crosses the fold via R07 and returns at ' +
      rate +
      ' Hz',
    () => {
      const { j, p, ride, run, events } = simulation(park, 1 / rate, true)
      for (const k of ['蓝星海洋馆', '对岸艺术中心', '工程学院', '中央公园']) ride(place(k))
      assert.ok(j.station)
      j.joinLift(j.station)
      run(() => !j.deck && !j.guided && !j.lift)
      close(p.x, 0, 0.09)
      close(p.z, 42.25, 0.1)
      assert.deepEqual(
        events.filter((e) => e.startsWith('lift')),
        ['liftStart', 'liftStop', 'liftStart', 'liftStop'],
      )
    },
  )
}

test('a called car holds on the platform, reopens for a blocked threshold and never parks a passenger mid-switch', () => {
  const k = dispatch(R04, park, place('工程学院'))
  const car = new RailService(k)
  const p = { x: portals[2], z: 4.1 }
  for (let i = 0; i < 1000; i++) car.step(0.08, p, false, true)
  assert.ok(car.canPass)
  p.z = 0
  for (let i = 0; i < 20; i++) car.step(0.08, p, false, true)
  assert.equal(car.phase, 'closing')
  p.z = wall
  for (let i = 0; i < 32; i++) car.step(0.08, p, false, true)
  assert.ok(car.canPass)
  p.z = 0
  for (let i = 0; i < 850; i++) car.step(0.08, p, false, true)
  assert.equal(car.leg.start, k.end)
  assert.ok(car.canPass)
})

test('the rendered branch mesh and near guideway follow the same tangent around turns', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, ws: false, hmr: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { linkGeometry } = await vite.ssrLoadModule('/src/rama/rail/links.ts')
  const { corridor, railFrame } = await vite.ssrLoadModule('/src/rama/rail/track.ts')
  const links = linkGeometry()
  assert.ok(links.index.count > 0)
  links.computeBoundingSphere()
  assert.ok(Number.isFinite(links.boundingSphere.radius))
  const end = place('工程学院')
  const leg = dispatch(R04, park, end)
  const c = corridor(),
    obj = new Group()
  for (let d = 300; d < leg.distance - 300; d += 186) {
    c.update(leg, d)
    const anchor = railFrame(leg, d, new Matrix4(), 1)
    c.place(obj, -285 * leg.dir)
    const station = new Vector3(0, 0, otherTrack / 2).applyMatrix4(obj.matrix).applyMatrix4(anchor)
    const { s, a, h } = locationAt(leg, d + 285)
    assert.ok(station.distanceTo(new Vector3(...point(s, a, h))) < 1e-5)
    close(obj.matrix.determinant(), 1)
  }
  links.dispose()
})

test('express lap crosses the seam once each way with no intermediate door opening and returns to its original door', () => {
  for (const line of ringLines)
    for (const dir of [-1, 1]) {
      const start = line === R04 ? park : line.stops[1]
      const trip = expressLap(line, start, dir)
      const profile = rapidSchedule(trip)
      assert.ok(profile.duration > 23 && profile.duration < 27)
      assert.equal(trip.path.via.length, line.stops.length + 1)
      close(trip.distance, ringLength)
      close(trip.path.via.at(-1).at, ringLength)
      const { ride, p } = simulation(start, 1 / 30)
      const old = { ...p }
      ride(start, trip)
      close(p.x, old.x, 0.06)
      close(p.y, old.y)
      close(p.z, old.z, 0.06)
      let last = start.s,
        seam = 0
      for (let n = 1; n <= 180; n++) {
        const here = trip.path.at((n * ringLength) / 180).s
        if (Math.abs(last - here) > Math.PI * radius) seam++
        last = here
      }
      assert.equal(seam, 1)
    }
})

test('interrupting a reservation before the lift cancels boarding and permits booking another stop', () => {
  const { j, ride } = simulation(park, 1 / 30, true)
  const k = dispatch(R04, park, place('蓝星海洋馆'))
  const [x, z] = walks.metro
  assert.ok(j.reserve(k, k.end, walkingPath(j.person, { x, z })))
  assert.ok(j.guided)
  j.cancel()
  for (let i = 0; i < 1500; i++) {
    j.step(0.066, () => assert.fail('no lift or vehicle may carry a cancelled reservation'))
    assert.equal(j.waypoint(), undefined)
  }
  assert.ok(!j.guided)
  assert.equal(j.destination, undefined)
  ride(lake)
})

test('walk-in passengers can wait with the doors open and choose from inside the cabin', () => {
  const { j, p, ride, run } = simulation(park, 1 / 30)
  run(() => j.service.canPass)
  for (let i = 0; i < 46; i++) {
    p.z = platformZ - 4.5 + i * 0.1
    assert.ok(j.clear(p.x, p.z, 0.36))
    j.moved()
    j.step(1 / 30, () => assert.fail('premature motion'))
  }
  for (let i = 0; i < 1400; i++) j.step(1 / 30, () => assert.fail('premature departure'))
  assert.ok(j.choosing && j.service.canPass)
  assert.equal(j.leg.start, park)
  ride(place('地球文化博物馆'))
  assert.ok(!j.choosing)
})

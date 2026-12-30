import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FrameHistory, FrameStats } from '../src/rendering/metrics.ts'

test('ADR-0003 distinguishes budget misses, live delays and long frames at their exact boundaries', () => {
  const stats = new FrameStats()
  for (const [ms, counts] of [
    [1000 / 60, [0, 0, 0]],
    [20, [1, 0, 0]],
    [33.34, [2, 1, 0]],
    [35, [3, 2, 1]],
  ]) {
    stats.interval(ms)
    assert.deepEqual([stats.overBudget, stats.late, stats.slow], counts)
  }
})

test('first draw records CPU and resources without inventing a frame interval', () => {
  const stats = new FrameHistory()
  const empty = stats.summary()
  assert.deepEqual(empty.byAction, {})
  assert.ok(Object.values(empty.overall).every((v) => v === 0))
  stats.frame(0, 4, 'parked', 21, 432, 12, 7)
  const first = stats.summary()
  assert.deepEqual(first.overall, {
    fps: 0,
    p50: 0,
    p95: 0,
    p99: 0,
    max: 0,
    slow: 0,
    overBudget: 0,
    frames: 1,
    cpuP95: 4,
    calls: 21,
    triangles: 432,
    geometries: 12,
    textures: 7,
    seconds: 0,
  })
  assert.deepEqual(first.byAction.parked, first.overall)
  stats.frame(50, 51, 'parked', 1, 1, 1, 1)
  assert.equal(first.overall.frames, 1)
  stats.reset()
  assert.deepEqual(stats.summary(), empty)
  stats.frame(1e6, 1e6 + 1, 'landing', 1, 1, 1, 1)
  assert.equal(stats.summary().overall.seconds, 0)
})

test('start intervals belong to the preceding draw, even across repeated actions', () => {
  const stats = new FrameHistory()
  stats.frame(0, 3, 'A', 11, 200, 5, 6)
  stats.frame(10, 19, 'A', 10, 300, 2, 3)
  stats.frame(50, 51, 'B', 3, 400, 3, 7)
  stats.frame(70, 72, 'A', 5, 120, 10, 1)
  const {
    overall,
    byAction: { A, B },
  } = stats.summary()
  assert.equal(A.frames, 3)
  assert.equal(A.fps, 40)
  assert.equal(A.slow, 1)
  assert.equal(A.seconds, 0.05)
  assert.equal(A.p95, 40)
  assert.equal(A.cpuP95, 9)
  assert.equal(B.frames, 1)
  assert.equal(B.fps, 50)
  assert.equal(B.seconds, 0.02)
  assert.equal(B.slow, 0)
  assert.equal(B.cpuP95, 1)
  assert.deepEqual(overall, {
    fps: 3 / 0.07,
    p50: 20,
    p95: 40,
    p99: 40,
    max: 40,
    slow: 1,
    overBudget: 2,
    frames: 4,
    cpuP95: 9,
    calls: 11,
    triangles: 400,
    geometries: 10,
    textures: 7,
    seconds: 0.07,
  })
})

test('strict slow threshold, nearest-rank quantiles and snapshot consistency', () => {
  const stats = new FrameHistory()
  const draw = (t) => stats.frame(t, t, 'test', 0, 0, 0, 0)
  draw(0)
  draw(33.34)
  assert.equal(stats.summary().overall.slow, 0)
  draw(66.69)
  assert.equal(stats.summary().overall.slow, 1)
  stats.reset()
  let time = 0
  draw(time)
  for (let i = 100; i >= 1; i--) draw((time += i))
  const { p50, p95, p99, slow } = stats.summary().overall
  assert.deepEqual([p50, p95, p99, slow], [50, 95, 99, 67])
  assert.deepEqual(stats.summary().overall, stats.summary().byAction.test)
})

test('long runs preserve global counts, elapsed time and peaks beyond the sample cap', () => {
  const stats = new FrameHistory()
  stats.frame(0, 7, 'boost', 9, 10, 4, 2)
  for (let i = 1; i <= 20000; i++)
    stats.frame(60 + i * 10, 61 + i * 10, 'boost', 3, 7, 2, 2)
  const report = stats.summary()
  const { frames, max, slow, seconds, calls, p95, cpuP95 } = report.overall
  assert.deepEqual(
    [frames, max, slow, seconds, calls, p95, cpuP95],
    [20001, 70, 1, 200.06, 9, 10, 1],
  )
  assert.deepEqual(stats.summary(), report)
})

test('the eight worst frames retain the right region, wall time and CPU cost', () => {
  const stats = new FrameHistory()
  for (let i = 0; i <= 11; i++)
    stats.frame(i * i * 10, i * i * 10 + i, 'area' + i, 1, 1, 1, 1)
  const list = stats.slowest()
  assert.equal(list.length, 8)
  assert.deepEqual(list[0], {
    area: 'area10',
    atSeconds: 1,
    intervalMs: 210,
    submitMs: 10,
  })
  list[0].area = 'changed'
  assert.equal(stats.slowest()[0].area, 'area10')
  stats.reset()
  assert.deepEqual(stats.slowest(), [])
})

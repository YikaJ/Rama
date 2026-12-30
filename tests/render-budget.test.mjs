import test from 'node:test'
import assert from 'node:assert/strict'
import { RenderBudget, GpuTimer, scales } from '../src/rendering/budget.ts'
import { FrameHistory } from '../src/rendering/metrics.ts'
function frames(control, count, ms, gpu) {
  for (let i = 0; i < count; i++) control.add(ms, gpu)
}
test('a lone stall, tab switch, or sustained CPU-bound work does not reduce resolution', () => {
  const b = new RenderBudget()
  frames(b, 55, 16.7)
  b.add(92)
  b.add(5000)
  frames(b, 240, 25, 6)
  assert.equal(b.scale, 1)
  assert.equal(b.changes, 0)
})
test('38 FPS with repeated 76 ms stalls scales within the selected tier and recovers slowly', () => {
  const b = new RenderBudget()
  for (let i = 0; i < 150; i++) b.add(i % 12 === 0 ? 76.8 : 21.8)
  assert.ok(b.scale <= 0.875)
  frames(b, 200, 46)
  assert.equal(b.scale, scales.at(-1))
  frames(b, 320, 16)
  assert.equal(b.scale, scales.at(-1))
  frames(b, 170, 16)
  assert.equal(b.scale, 0.75)
  frames(b, 145, 27)
  assert.equal(b.scale, 0.625)
  frames(b, 1200, 12)
  assert.equal(b.scale, 0.625, 'do not hunt after a failed recovery')
  b.reset()
  assert.deepEqual([b.scale, b.minScale, b.changes], [1, 1, 0])
})
test('sustained GPU overload can drop two steps quickly without waiting on a query', () => {
  const b = new RenderBudget()
  frames(b, 6, 34, 26)
  assert.equal(b.scale, 0.75)
  frames(b, 30, 32, 26)
  assert.equal(b.scale, 0.75)
})
test('GPU samples are optional, belong to the submitted room, and never substitute for frame time', () => {
  const stats = new FrameHistory()
  stats.frame(0, 2, 'stairs', 9, 200, 1, 1)
  stats.frame(20, 22, 'lobby', 12, 300, 1, 1)
  stats.recordGpu('stairs', 8)
  stats.recordGpu('lobby', NaN)
  const x = stats.summary()
  assert.equal(x.byAction.stairs.gpuP95, 8)
  assert.equal(x.overall.gpuSamples, 1)
  assert.equal(x.overall.p95, 20)
  assert.equal(x.byAction.lobby.gpuP95, undefined)
  stats.reset()
  stats.recordGpu('stairs', 8)
  assert.equal(stats.summary().overall.gpuP95, undefined)
})
test('GPU queries are bounded, non-blocking and discard disjoint timings', () => {
  let created = 0,
    deleted = 0,
    reads = 0,
    ready = false,
    invalid = false
  const gl = {
    QUERY_RESULT_AVAILABLE: 2,
    QUERY_RESULT: 3,
    getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 4 }),
    createQuery: () => ({ id: created++ }),
    beginQuery() {},
    endQuery() {},
    getParameter: () => invalid,
    deleteQuery() {
      deleted++
    },
    getQueryParameter(q, kind) {
      if (kind === 2) return ready
      assert.ok(ready && !invalid)
      reads++
      return 9_200_000
    },
  }
  const timer = new GpuTimer(gl)
  for (let j = 0; j < 60; j++) {
    timer.begin('zone ' + j)
    timer.end()
    assert.equal(timer.read(), undefined)
  }
  assert.equal(reads, 0)
  assert.equal(created, 6)
  ready = true
  assert.deepEqual(timer.read(), { ms: 9.2, area: 'zone 0' })
  invalid = true
  assert.equal(timer.read(), undefined)
  assert.equal(reads, 1)
  assert.equal(deleted, 5)
  const unsupported = new GpuTimer({ getExtension: () => null })
  assert.equal(unsupported.supported, false)
  unsupported.begin('zero')
  unsupported.end()
  assert.equal(unsupported.read(), undefined)
})

test('60 Hz callback jitter must not step the story down to 62.5 percent', () => {
  const b = new RenderBudget()
  for (let i = 0; i < 1200; i++) {
    const ms = 1000 / 60 + [0.92, -0.39, -0.53, 0][i % 4]
    b.add(ms, undefined, true)
  }
  assert.equal(b.scale, 1)
  for (let i = 0; i < 210; i++) b.add(22, 2.7, true)
  assert.equal(b.scale, 1)
  for (let i = 0; i < 160; i++) b.add(23, 19, true)
  assert.ok(b.scale < 1)
  for (let i = 0; i < 1800; i++) b.add(1000 / 60 + (i % 2 ? -0.93 : 0.93), 3, true)
  assert.equal(b.scale, 1)
})

test('a single missed frame does not cut the internal image on a display without timers', () => {
  const b = new RenderBudget()
  for (let i = 0; i < 240; ++i) b.add(i === 4 ? 117 : 1000 / 60, undefined, true)
  assert.equal(b.scale, 1)
  assert.equal(b.changes, 0)
})

test('a failed upshift does not permanently lock a lighter shot at low resolution', () => {
  const b = new RenderBudget()
  frames(b, 60, 22, 18)
  frames(b, 490, 16, 5)
  frames(b, 78, 22, 18)
  assert.ok(b.scale < 1)
  frames(b, 2400, 16, 4)
  assert.equal(b.scale, 1)
})

test('a burst that ended early on a 120 Hz display cannot trigger a late cut, persistent misses still do', () => {
  const b = new RenderBudget()
  for (const ms of [33, 44, 86, 37, 28]) b.add(ms, 24, true)
  for (let i = 0; i < 80; i++) b.add(8.33, 12.7, true)
  assert.equal(b.scale, 1)
  for (let i = 0; i < 155; i++) b.add(i % 7 === 0 ? 20 : 12.5, 15.2, true)
  assert.ok(b.scale < 1)
})

test('balanced 60 Hz jitter with real GPU samples keeps coverage, repeated misses still release it', () => {
  const b = new RenderBudget()
  b.reset(true)
  // The same paired delays as the high-DPI park sweep. Each late
  // callback is followed by a shorter one, without a missed refresh.
  for (let i = 0; i < 720; i++) {
    const jitter = [1.97, -1.97, 0.12, -0.12, 0.4, -0.4][i % 6]
    b.add(1000 / 60 + jitter, i % 6 === 0 ? 13.4 : undefined, true)
  }
  assert.equal(b.changes, 0)
  assert.equal(b.coverage, true)
  for (let i = 0; i < 72; i++) b.add(i % 7 === 0 ? 33.33 : 16.67, 15.8, true)
  assert.equal(b.scale, 1)
  assert.equal(b.coverage, false)
  for (let i = 0; i < 180; i++) b.add(18.2, 17.3, true)
  assert.ok(b.scale < 1)
  // Recovery is deliberately gradual, one step per stable interval.
  for (let i = 0; i < 30 * 60; i++) b.add(1000 / 60 + (i % 2 ? 1.98 : -1.98), 8.1, true)
  assert.equal(b.coverage, true)
})

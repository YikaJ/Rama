// Run 'npm run --silent bench:motion' from the project root.
// The baseline is a reproducible full-table reference, not a browser FPS test.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { createServer } from 'vite'
import { activeMotions } from '../src/scene/activeMotions.ts'
import { framePlan } from '../src/scene/framePlan.ts'
import { CaseCycle } from '../src/models/ferry/caseMotion.ts'

const loader = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
})
const { caseQuery, caseInReach, focusCapacity } = await loader.ssrLoadModule(
  '/src/models/ferry/caseQuery.ts',
)
await loader.close()
const dt = 1 / 60,
  frames = 180,
  repeats = 5
const median = (list) =>
  list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)]
const fixed = (v) => Math.round(v * 1000) / 1000
const results = []

// Keep the near field and activity count identical as the station grows.
// Objects are fixed to pallets. Only their lids move. No WebGL or DOM.
function scene(count, moving) {
  const items = Array.from({ length: count }, (_, id) => ({
    pack: {
      id: 'item-' + String(id).padStart(6, '0'),
      x: id % 2 ? 1.8 : -1.8,
      z: Math.floor(id / 2) * 4,
      w: 1.6,
      d: 2.4,
      h: 1.4,
    },
    cycle: new CaseCycle(),
  }))
  const awake = Array.from(
    { length: moving },
    (_, i) => items[Math.floor((i * count) / moving)],
  )
  const tracked = activeMotions((item, seconds) => {
    item.cycle.step(seconds)
    return item.cycle.busy
  })
  const observer = { x: 0, z: 0 }
  const start = performance.now()
  const query = caseQuery(items)
  const buildMs = performance.now() - start
  let choice,
    iteration = 0,
    checksum = 0,
    scanning = false
  const chosen = new Array(frames)
  const plan = framePlan([
    {
      id: 'mechanisms',
      run: (seconds) => {
        if (!scanning) return tracked.step(seconds)
        for (const item of items) if (item.cycle.busy) item.cycle.step(seconds)
        return true
      },
    },
    {
      id: 'interact',
      after: ['mechanisms'],
      run: () => {
        observer.z = Math.sin(iteration * 0.045) * 1.25
        observer.x = Math.cos(iteration * 0.035) * 0.18
        choice = scanning
          ? caseInReach(items, observer, Math.PI)
          : query.choose(observer, Math.PI)
        chosen[iteration] = choice?.pack.id
        checksum += choice === items[0] ? 1 : choice === items[1] ? 2 : 0
      },
    },
  ])
  function run(linear, n = frames) {
    checksum = 0
    tracked.reset()
    scanning = linear
    for (const item of awake) {
      item.cycle.reset()
      item.cycle.start()
      if (!linear) tracked.wake(item)
    }
    const t = performance.now()
    for (iteration = 0; iteration < n; iteration++) plan.run(dt)
    const ms = performance.now() - t
    return {
      ms,
      checksum,
      targets: chosen.slice(0, n),
      progress: awake.reduce((sum, v) => sum + v.cycle.time, 0),
    }
  }
  run(true, 30)
  run(false, 30)
  const indexed = [],
    linear = []
  for (let i = 0; i < repeats; i++) {
    const a = run(i % 2 === 0),
      b = run(i % 2 !== 0)
    assert.deepEqual(a.targets, b.targets)
    assert.equal(a.checksum, b.checksum)
    assert.equal(a.progress, b.progress)
    assert.ok(a.checksum > 0)
    indexed.push(i % 2 === 0 ? b.ms : a.ms)
    linear.push(i % 2 === 0 ? a.ms : b.ms)
  }
  const verify = run(false)
  assert.equal(tracked.stats().visits, moving * frames)
  query.discover(observer, true, choice)
  // The second row starts at z=2.8. At z=1.25 both rows intersect the
  // broad phase even though only the first row can be actuated.
  assert.equal(query.stats().peakNear, 4)
  assert.equal(query.slots.length, focusCapacity)
  return {
    registered: count,
    moving,
    frames,
    buildMs: fixed(buildMs),
    linearMedianMs: fixed(median(linear)),
    indexedMedianMs: fixed(median(indexed)),
    fullScanMotionChecks: frames * count,
    activeMotionVisits: tracked.stats().visits,
    peakActionCandidates: query.stats().peakNear,
    focusCandidates: query.stats().peakLocal,
    matchingChecksum: verify.checksum,
    indexedMs: indexed.map(fixed),
    linearMs: linear.map(fixed),
  }
}
for (const n of [100, 1000, 10000, 50000]) results.push(scene(n, 8))
results.push(scene(10000, 0), scene(10000, 128))
console.log(
  JSON.stringify(
    {
      kind: 'cpu-motion-and-reach',
      node: process.version,
      arch: process.arch,
      dt,
      repeats,
      focusCapacity,
      results,
    },
    null,
    2,
  ),
)

import test from 'node:test'
import assert from 'node:assert/strict'
import { framePlan } from '../src/scene/framePlan.ts'
import { activeMotions } from '../src/scene/activeMotions.ts'
import { FootprintIndex } from '../src/scene/footprintIndex.ts'
import { CaseCycle, caseTiming } from '../src/models/ferry/caseMotion.ts'

test('dependencies outrank priority, peers are deterministic and hot frames reuse the same plan', () => {
  const seen = []
  const system = (id, priority, after = [], clock = 'real') => ({
    id,
    priority,
    after,
    clock,
    run: (t) => {
      seen.push([id, t])
    },
  })
  const units = [
    system('hud', 1000, ['camera']),
    system('camera', -2, ['move']),
    system('move', 4, ['door'], 'simulation'),
    system('door', 1),
    system('b', 1),
    system('a', 1),
  ]
  const expected = [
    ['a', 0.1],
    ['b', 0.1],
    ['door', 0.1],
    ['move', 0.03],
    ['camera', 0.1],
    ['hud', 0.1],
  ]
  for (const list of [
    units,
    [...units].reverse(),
    [...units.slice(3), ...units.slice(0, 3)],
  ]) {
    const plan = framePlan(list)
    seen.length = 0
    plan.run(0.1, 0.3)
    assert.deepEqual(seen, expected)
    assert.deepEqual(
      plan.snapshot().order.map((s) => s.id),
      seen.map(([id]) => id),
    )
    seen.length = 0
    plan.run(0.1, 0)
    assert.equal(seen[3][1], 0)
    assert.equal(seen[4][1], 0.1)
    assert.ok(plan.snapshot().order.every((unit) => unit.runs === 2))
    plan.resetCounters()
    assert.equal(plan.snapshot().frames, 0)
  }
})
test('dirty propagation joins multiple producers once and expires before the next frame', () => {
  let door = false,
    lift = false,
    changed = true
  const turns = []
  const plan = framePlan([
    { id: 'door', run: () => door },
    { id: 'lift', run: () => lift },
    {
      id: 'floor',
      changedBy: ['lift', 'door'],
      run: () => {
        turns.push('floor')
        return changed
      },
    },
    {
      id: 'path',
      changedBy: ['floor'],
      run: () => {
        turns.push('path')
      },
    },
    {
      id: 'move',
      after: ['path'],
      run: () => {
        turns.push('move')
      },
    },
  ])
  plan.run(0)
  assert.deepEqual(turns, ['move'])
  turns.length = 0
  door = lift = true
  plan.run(0.02)
  assert.deepEqual(turns, ['floor', 'path', 'move'])
  turns.length = 0
  lift = false
  changed = false
  plan.run(0.02)
  assert.deepEqual(turns, ['floor', 'move'])
  turns.length = 0
  door = false
  plan.run(0.02)
  assert.deepEqual(turns, ['move'])
})
test('invalid scene definitions stop at assembly with a useful dependency path', () => {
  const unit = (id, after = [], changedBy = []) => ({
    id,
    after,
    changedBy,
    run() {},
  })
  assert.throws(
    () => framePlan([unit('lift'), unit('lift')]),
    /duplicate.*lift/,
  )
  assert.throws(
    () => framePlan([unit('camera', ['missing'])]),
    /camera -> missing/,
  )
  assert.throws(
    () => framePlan([unit('a', ['b']), unit('b', [], ['a'])]),
    /a -> b -> a/,
  )
  assert.throws(() => framePlan([unit('door', ['door'])]), /door -> door/)
  assert.throws(
    () => framePlan([{ ...unit('hud'), priority: NaN }]),
    /priority/,
  )
  const reenter = framePlan([{ id: 'nested', run: () => reenter.run(0) }])
  assert.throws(() => reenter.run(0.016), /re-enter/)
  assert.throws(() => reenter.run(-0.1), /frame time/)
})
test('only active items advance, the terminal update publishes once and a chain starts next tick', () => {
  const idle = Array.from({ length: 10000 }, (_, id) => ({
    id,
    n: (id % 2) + 1,
  }))
  const history = []
  const actions = activeMotions((item) => {
    history.push(item.id)
    if (item.id === 6) actions.wake(idle[2])
    return --item.n > 0
  })
  actions.wake(idle[3])
  actions.wake(idle[3])
  actions.wake(idle[6])
  assert.equal(actions.size, 2)
  assert.ok(actions.step(0.016))
  assert.deepEqual(history, [3, 6])
  assert.equal(actions.size, 2)
  assert.ok(actions.step(0.016))
  assert.deepEqual(history, [3, 6, 3, 2])
  assert.equal(actions.size, 0)
  for (let frame = 0; frame < 100; frame++)
    assert.equal(actions.step(0.016), false)
  assert.equal(actions.stats().visits, 4)
  actions.wake(idle[7])
  actions.reset()
  assert.equal(actions.size, 0)
})
test('case completion is not one tick late at exact frame boundaries', () => {
  for (const hz of [20, 60, 120]) {
    const c = new CaseCycle()
    c.start()
    for (let i = 0; i < caseTiming.open * hz - 1; i++) c.step(1 / hz)
    assert.equal(c.busy, true)
    c.step(1 / hz)
    assert.equal(c.opened, true)
    assert.equal(c.time, caseTiming.open)
  }
})
test('spatial queries match brute force after moves, on negative boundaries, and across multiple cells', () => {
  const index = new FootprintIndex(3, 0.5)
  const rects = Array.from({ length: 700 }, (_, id) => ({
    id,
    x: (id % 28) * 2 - 24,
    z: Math.floor(id / 28) * 2 - 26,
    w: 0.65 + (id % 8),
    d: 0.3 + (id % 11),
  }))
  for (const r of rects) index.set(r, r)
  for (let i = 0; i < rects.length; i += 11) {
    const r = rects[i]
    r.x += 75
    r.z -= 12
    index.set(r, r)
  }
  const out = []
  for (let k = 0; k < 180; k++) {
    const x = (k % 49) - 30,
      z = ((k * 23) % 49) - 29,
      r = (k % 5) * 0.5
    index.query(x - r, z - r, x + r, z + r, out)
    const match = rects.filter(
      (b) =>
        Math.abs(b.x - x) <= r + b.w / 2 && Math.abs(b.z - z) <= r + b.d / 2,
    )
    assert.deepEqual(new Set(out), new Set(match))
    assert.equal(out.length, match.length)
    if (r <= 0.5)
      assert.ok(match.every((item) => index.cellAt(x, z).includes(item)))
  }
  for (const b of rects) assert.ok(index.delete(b))
  assert.deepEqual(index.query(-50, -50, 150, 80, out), [])
  assert.throws(() => new FootprintIndex(0), /Invalid/)
  assert.throws(() => index.set('x', { x: NaN, z: 0, w: 1, d: 1 }), /footprint/)
})

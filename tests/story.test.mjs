import test from 'node:test'
import assert from 'node:assert/strict'
import { script, chapters, destinations, validPath, endings } from '../src/story/script.ts'
import { deckSpace, anchors } from '../src/story/floor.ts'
import { takes, readDraft, timeline } from '../src/story/rehearsal.ts'
import { shots, shotDuration } from '../src/story/shots.ts'
import { interchanges, radius, point, circumference, berths, memorials } from '../src/rama/plan.ts'

test('every route resolves. Each choice, QTE, shot, checkpoint and prop has a working destination', (t) => {
  const results = new Set(),
    tested = new Set(),
    scenes = new Set()
  let complete = 0
  function visit(path) {
    const beat = script(path)
    const id = path.at(-1)
    assert.ok(path.length < 100, id)
    const links = destinations(beat)
    if (!tested.has(id)) {
      tested.add(id)
      assert.ok(validPath(path), id)
      if (beat.qte) assert.ok(beat.qte[2] > 0)
      for (const line of beat.lines ?? []) {
        const name = line[0]
        scenes.add(name)
        assert.ok(Object.hasOwn(shots, name), name)
        assert.ok(shotDuration(line) > 0)
      }
      for (const [label, , key] of beat.exits ?? [])
        if (key) {
          const space = deckSpace(beat.room)
          const [x, y, z] = anchors[key]
          assert.ok(space.clearAt(0, space.start, 0.374, {}), beat.room)
          assert.ok(
            [0, -1, 1].some((offset) =>
              [1, 1.5, 2].some(
                (d) =>
                  Math.abs(space.floorAt(x + offset, z + d) - y) < 2.35 &&
                  space.clearAt(x + offset, z + d, 0.374, {}),
              ),
            ),
            label,
          )
        }
    }
    if (id === 'meeting') {
      assert.equal(links.includes('proof'), path.includes('scan'))
      assert.ok(links.includes(beat.next))
    }
    if (!links.length) {
      assert.equal(id, 'departure')
      if (path[0] === 'arrival') {
        complete++
        const outcomes = path.filter((i) => endings.includes(i))
        assert.equal(outcomes.length, 1)
        results.add(outcomes[0])
      }
    }
    for (const next of links) visit([...path, next])
  }
  for (const [, start] of chapters) visit([start])
  assert.deepEqual(results, new Set(endings))
  assert.ok(!validPath(['arrival', 'passed']))
  assert.ok(!validPath(['arrival', 'gallery', 'memory', 'gallery', 'memory']))
  t.diagnostic(complete + ' paths, ' + tested.size + ' nodes, ' + scenes.size + ' cameras')
})

test('Rama unrolls without an edge and buildings rise towards its axis', () => {
  for (const s of [-18423, 0, 583, 36540]) {
    const a = point(s, 0),
      b = point(s + circumference, 0),
      c = point(s, 0, 140)
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-7)
    assert.ok(Math.abs(Math.hypot(c[0], c[1] - radius) - (radius - 140)) < 1e-7)
  }
  assert.equal(interchanges.length, 56)
  assert.equal(berths.length, 12)
  assert.equal(memorials.length, 100)
})

test('rehearsals represent playable variants and only change local picture timing', () => {
  const all = takes()
  const cameras = new Set()
  const variants = new Set()
  for (const [key, take] of all) {
    assert.ok(validPath(take.path), key)
    const before = script(take.path)
    assert.deepEqual(take.lines, before.lines)
    const t = timeline(take.lines)
    assert.ok(t.duration > 0)
    assert.equal(t.sample(t.duration).u, 1)
    for (const [i, [name]] of take.lines.entries()) {
      cameras.add(name)
      assert.ok(Object.hasOwn(shots, name))
      assert.equal(t.sample(t.offsets[i]).i, i)
    }
    if (take.path.at(-1) === 'departure') variants.add(take.lines[1][2])
  }
  assert.deepEqual(cameras, new Set(Object.keys(shots)))
  assert.equal(variants.size, 3)
  const original = all.get('arrival').lines
  const changed = readDraft(null, original, cameras)
  changed[2] = ['echo', '祝影', '这次停久一点。', 7]
  assert.notDeepEqual(changed, original)
  const raw = JSON.stringify({ from: original, to: changed })
  assert.deepEqual(readDraft(raw, original, cameras), changed)
  assert.deepEqual(readDraft(raw, changed, cameras), changed)
  assert.deepEqual(script(['arrival']).lines, original)
  assert.deepEqual(readDraft(raw, original, new Set(['crown'])), original)
  for (const d of [0, -2, Infinity, 31, '3']) {
    changed[0][3] = d
    assert.deepEqual(
      readDraft(JSON.stringify({ from: original, to: changed }), original, cameras),
      original,
    )
  }
  assert.deepEqual(readDraft('{', original, cameras), original)
})

test('one continuous shot traverses each line in actual seconds, including silent holds', () => {
  const l = [
    ['ticket', '', '', 2],
    ['ticket', '祝影', '过去', 6],
    ['arch', '', '', 1],
  ]
  const c = timeline(l)
  assert.equal(c.duration, 9)
  assert.deepEqual(c.sample(2), { i: 1, u: 0.25 })
  assert.deepEqual(c.sample(8), { i: 2, u: 0 })
  assert.deepEqual(c.sample(20), { i: 2, u: 1 })
  assert.deepEqual(c.sample(-3), { i: 0, u: 0 })
  const alternate = structuredClone(l)
  alternate[1][0] = 'echo'
  assert.deepEqual(timeline(alternate).sample(2), { i: 1, u: 0 })
  assert.deepEqual(timeline(alternate, l).sample(2), { i: 1, u: 0.25 })
})

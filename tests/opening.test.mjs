import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cuts,
  editTimes,
  end,
  duration,
  toPose,
  toTimecode,
  shotAt,
  shotMiddle,
  beats,
  tasks,
  openingSequence,
  dialogue,
  rehearse,
} from '../src/opening/sequence.ts'

function tap(clock, key = 'KeyE') {
  clock.press(key)
  clock.release(key)
}
function at(pose, signal) {
  const clock = openingSequence(signal)
  clock.seek(pose)
  clock.pause(false)
  return clock
}
test('Opening 01–20 · separate pose coordinates and the 110 second cut are invertible', () => {
  assert.equal(cuts.length, 20)
  assert.equal(duration, 110)
  assert.equal(end, 53)
  for (let i = 0; i < 20; i++) {
    assert.equal(toPose(editTimes[i]), cuts[i][0])
    assert.equal(shotAt(shotMiddle(i + 1)), i + 1)
    assert.equal(toTimecode(cuts[i][0]), editTimes[i])
  }
  for (let frame = 0; frame <= duration * 60; frame++) {
    const s = frame / 60
    assert.ok(Math.abs(toTimecode(toPose(s)) - s) < 1e-9)
  }
  assert.equal(toPose(-1), 0)
  assert.equal(toPose(111), 53)
})

test('Opening · uncluttered impact, radio breathing on black, and action-gated confirmations', () => {
  for (const [i, [start, stop, speaker]] of dialogue.entries()) {
    assert.ok(stop > start && stop <= duration)
    if (i) assert.ok(start >= dialogue[i - 1][1])
    assert.ok(stop <= 66 || start >= 81)
    assert.ok(speaker === '祝影' || speaker === '搭档')
  }
  const line = (infix) => dialogue.find((d) => d[3].includes(infix))[0]
  assert.ok(line('又松') > toTimecode(tasks[1].gate))
  assert.ok(line('好了') > toTimecode(tasks[2].gate) + 0.63)
  assert.ok(line('抓着了') > toTimecode(beats[4].gate) + 0.4)
  assert.ok(line('问题不大') < 87)
  assert.equal(dialogue.at(-1)[3], '带上你自己的钱。')
})

test('Opening 04 · Q slows the worksite while the E switch and latch keep their own clock', () => {
  const events = []
  const c = at(10, (e) => events.push(e))
  tap(c, 'KeyQ')
  c.tick(10)
  assert.equal(c.time, tasks[0].gate)
  tap(c)
  assert.equal(c.serviceStage, 0)
  tap(c, 'KeyQ')
  c.tick(0.6)
  assert.equal(c.focus, 1)
  const before = c.world
  c.tick(1)
  assert.ok(Math.abs(c.world - before - 0.3) < 1e-6)
  c.tick(0.25)
  assert.equal(c.time, tasks[1].gate)
  c.press('KeyE')
  c.tick(6)
  c.press('KeyE', true)
  c.press('KeyE')
  assert.equal(c.time, tasks[2].gate)
  assert.equal(c.serviceStage, 2)
  assert.equal(c.serviced(1), 1)
  assert.equal(c.serviced(2), 0)
  c.release('KeyE')
  tap(c)
  c.tick(5)
  assert.equal(c.serviceStage, 3)
  assert.equal(c.focus, 0)
  assert.deepEqual(events, ['focus', 'inspect', 'secure'])
})

test('Opening 05 · E does not move the player. W and Up continue from a planted hand, pause clears held movement', () => {
  const c = at(13)
  tap(c)
  c.tick(9)
  assert.equal(c.progress, 0)
  assert.equal(c.time, beats[0].gate)
  c.press('KeyW')
  c.tick(0.1)
  c.pause()
  const t = c.real,
    pose = c.climbing
  c.tick(5)
  assert.equal(c.real, t)
  assert.equal(c.climbing, pose)
  c.pause(false)
  c.tick(5)
  assert.equal(c.progress, 1)
  assert.equal(c.climbing, 1)
  c.press('ArrowUp')
  c.tick(6)
  assert.equal(c.progress, 3)
  assert.equal(c.climbing, 3)
  assert.equal(c.shot, 6)
})

test('Opening 09 · prompt changes boost timing, never abandons the other worker', () => {
  const assisted = at(22),
    manual = at(22)
  tap(manual)
  manual.tick(0.3)
  assisted.tick(0.3)
  assert.ok(manual.action(3) > 0.1)
  assert.equal(assisted.action(3), 0)
  assisted.tick(6)
  manual.tick(6)
  assert.equal(assisted.progress, 4)
  assert.equal(manual.progress, 4)
  assert.equal(assisted.assisted, true)
  assert.equal(manual.assisted, false)
  assert.equal(assisted.action(3), 1)
})

test('Opening 18–20 · miss does not rewind. Success requires shoulder alignment and four separate strokes', () => {
  const c = at(41)
  c.tick(19)
  assert.equal(c.time, beats[4].gate)
  assert.equal(c.misses, 0)
  tap(c)
  c.tick(0.8)
  assert.ok(c.hintAfterMiss)
  assert.equal(c.misses, 1)
  assert.equal(c.progress, 4)
  const clock = c.real
  c.press('KeyD')
  c.tick(1.32)
  c.release()
  assert.equal(c.aligned, false)
  c.press('KeyA')
  c.tick(0.43)
  c.release()
  assert.ok(c.real > clock && c.waiting && c.aligned)
  tap(c)
  c.tick(8)
  assert.equal(c.time, beats[5].gate)
  assert.equal(c.progress, 5)
  for (let i = 0; i < 4; i++) {
    c.press('KeyE')
    c.tick(3.4)
    c.press('KeyE')
    c.press('KeyE', true)
    assert.equal(c.progress, 6 + i)
    assert.equal(c.pulling, i + 1)
    c.release()
  }
  c.tick(10)
  assert.equal(c.done, true)
  c.seek(0)
  assert.equal(c.progress + c.serviceStage + c.misses, 0)
  assert.equal(c.aim, 0)
  assert.equal(c.done, false)
})
test('Opening · equivalent progression at 24, 60 and 120 Hz without skipped inputs', () => {
  for (const hz of [24, 60, 120]) {
    const c = at(0)
    const seen = new Set()
    for (let i = 0; i < 114 * hz && !c.done; i++) {
      c.tick(1 / hz)
      seen.add(c.shot)
      const cue = c.cue?.kind
      if (cue === 'focus') tap(c, 'KeyQ')
      else if (cue === 'climb') c.press('KeyW')
      else if (cue === 'catch' && !c.aligned) c.press('KeyD')
      else if (cue) tap(c)
    }
    assert.equal(c.done, true)
    assert.equal(c.timecode, duration)
    assert.equal(c.progress + c.serviceStage, 12)
    assert.equal(seen.size, 20)
    assert.ok(c.real >= 110 - 1e-6 && c.real < 110.1)
  }
})
test('Opening · automatic review replays the actual inputs including every QTE', () => {
  for (const hz of [24, 60, 120]) {
    const events = []
    const clock = at(0, (action) => events.push(action))
    for (let i = 0; i < 111 * hz && !clock.done; i++) {
      rehearse(clock)
      clock.tick(1 / hz)
    }
    assert.equal(clock.timecode, 110)
    assert.equal(clock.misses, 0)
    assert.equal(clock.assisted, false)
    assert.deepEqual(events, [
      'focus',
      'inspect',
      'secure',
      'step',
      'step',
      'step',
      'brace',
      'grip',
      'pull',
      'pull',
      'pull',
      'pull',
    ])
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { profiles, dimensions, isQuality, frameSize, resolutionText } from '../src/quality.ts'
test('five fixed tiers descend in cost and do not upscale beyond the display', () => {
  const keys = Object.keys(profiles)
  assert.equal(keys.length, 5)
  let last = Infinity
  for (const [i, key] of keys.entries()) {
    assert.ok(isQuality(key))
    const profile = profiles[key]
    if (i)
      for (const k of Object.keys(profile).filter((k) => k !== 'name'))
        assert.ok(profile[k] < profiles[keys[i - 1]][k])
    // On a 2x laptop several tiers now reach native. Use a viewport above
    // all five ceilings to exercise the strictly descending pixel limits.
    const [w, h] = dimensions(3840, 2160, 2, key)
    assert.ok(Math.abs(w / h - 3840 / 2160) < 0.003)
    assert.ok(w * h < last)
    last = w * h
    const [a, b] = dimensions(800, 600, 1, key)
    assert.ok(a <= 800 && b <= 600)
  }
  assert.equal(isQuality('toString'), false)
})

test('a Retina station, walk and cinematic draw at physical resolution on high', () => {
  for (const [width, height, dpr] of [
    [1712, 982, 2],
    [1920, 1080, 2],
    [1666, 920, 2],
    [1280, 720, 2],
    [1280, 584.25, 2],
    [2560, 1440, 1],
    [1536, 846, 1.25],
  ]) {
    const pixels = [Math.round(width * dpr), Math.round(height * dpr)]
    assert.deepEqual(dimensions(width, height, dpr, 'high'), pixels)
    const frame = frameSize(width, height, dpr, 'high', 1)
    assert.deepEqual(frame.screen, pixels)
    assert.deepEqual(frame.output, pixels)
    assert.deepEqual(frame.scene, pixels)
  }
})

test('only 3D scales under load and the reported percentage is relative to real display pixels', () => {
  for (const quality of Object.keys(profiles)) {
    const full = frameSize(1712, 982, 2, quality, 1)
    const reduced = frameSize(1712, 982, 2, quality, 0.75)
    assert.deepEqual(full.output, [3424, 1964])
    assert.deepEqual(reduced.output, full.output)
    assert.deepEqual(
      reduced.scene,
      full.scene.map((side) => Math.round(side * 0.75)),
    )
    assert.ok(reduced.scene[0] < reduced.output[0])
    assert.doesNotMatch(resolutionText(reduced), /100%/)
  }
  const load = frameSize(1712, 982, 2, 'high', 0.75)
  assert.match(resolutionText(load), /2568 × 1473.*75%/)
  assert.match(resolutionText(load), /3424 × 1964/)
  const bounded = frameSize(5120, 2880, 1, 'high', 1)
  assert.doesNotMatch(resolutionText(bounded), /100%/)
  assert.deepEqual(bounded.output, [5120, 2880])
})

test('small, rotated and hardware-limited surfaces always allocate valid matching buffers', () => {
  for (const [w, h, dpr] of [
    [0, 0, 2],
    [844, 390, 3],
    [390, 844, 3],
    [2560, 1600, 3],
    [8192, 1152, 2],
  ]) {
    const frame = frameSize(w, h, dpr, 'medium', 1, 4096)
    for (let axis = 0; axis < 2; ++axis) {
      assert.ok(frame.output[axis] <= 4096)
      assert.ok(frame.scene[axis] <= frame.output[axis])
      assert.ok(frame.scene[axis] > 0)
    }
    if (h && w) assert.ok(Math.abs(frame.output[0] / frame.output[1] - w / h) < 0.01)
  }
})

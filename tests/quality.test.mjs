import test from 'node:test'
import assert from 'node:assert/strict'
import { profiles, dimensions, isQuality } from '../src/quality.ts'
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
    const [w, h] = dimensions(1666, 920, 2, key)
    assert.ok(Math.abs(w / h - 1666 / 920) < 0.003)
    assert.ok(w * h < last)
    last = w * h
    const [a, b] = dimensions(800, 600, 1, key)
    assert.ok(a <= 800 && b <= 600)
  }
  assert.equal(isQuality('toString'), false)
})

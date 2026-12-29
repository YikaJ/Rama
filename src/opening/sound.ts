import type { Gesture, OpeningClock } from './sequence'
import { asset } from '../scene/paths'
import { ease, dialogue, duration, openingSequence, rehearse, toTimecode } from './sequence'
type Stem = 'ignition' | 'zhu' | 'tools' | 'shift'
// Audio sprites are indexed in seconds. Mechanical foley follows actual
// contact events; dialogue follows editorial time. Pause leaves no queued cues.
const originalDurations = [1.39, 2.76, 0.99, 2.38, 1.38, 2.49]
const extras = [2.91, 2.98, 2.5, 1.98, 1.72, 0.72, 2.45, 0.87, 1.16]
export function soundtrack(offline?: OfflineAudioContext, prepared?: Map<Stem, AudioBuffer>) {
  const ctx = offline ?? new AudioContext({ latencyHint: 'interactive' })
  let playhead = 0
  const audioTime = () => (offline ? playhead : ctx.currentTime)
  const masters = ctx.createGain(),
    filter = ctx.createBiquadFilter()
  const squash = ctx.createDynamicsCompressor()
  squash.threshold.value = -13
  squash.ratio.value = 3.7
  squash.attack.value = 0.002
  squash.release.value = 0.13
  masters.gain.value = 0.89
  masters.connect(squash)
  squash.connect(ctx.destination)
  filter.type = 'bandpass'
  filter.frequency.value = 1480
  filter.Q.value = 0.44
  filter.connect(masters)
  const contacts = [false, false, false]
  const buffers = prepared ?? new Map<Stem, AudioBuffer>()
  const sources = new Map<AudioScheduledSourceNode, number>()
  let quiet = false,
    last = -0.01,
    live = false,
    lastBreath = -4,
    score: AudioBufferSourceNode | undefined,
    lastTension = -9
  const ready = Promise.all(
    (['zhu', 'tools', 'ignition', 'shift'] as Stem[]).map(async (id) => {
      if (buffers.has(id)) return
      const response = await fetch(asset('/opening/' + id + '.wav'))
      if (!response.ok) throw Error(id + ' failed to load')
      buffers.set(id, await ctx.decodeAudioData(await response.arrayBuffer()))
    }),
  )
  function play(
    id: Stem,
    offset: number,
    duration: number,
    volume = 1,
    speed = 1,
    comm = false,
    pan = 0,
    delay = 0,
  ) {
    const data = buffers.get(id)
    if (!data || !live) return
    const clip = ctx.createBufferSource(),
      amp = ctx.createGain()
    clip.buffer = data
    clip.playbackRate.value = speed
    const now = audioTime() + delay
    const len = duration / speed
    amp.gain.setValueAtTime(0, now)
    amp.gain.linearRampToValueAtTime(volume, now + Math.min(0.009, len * 0.12))
    amp.gain.setValueAtTime(volume, now + Math.max(0.012, len - 0.034))
    amp.gain.linearRampToValueAtTime(0, now + len)
    clip.connect(amp)
    const output = comm ? filter : masters
    const stereo = pan === 0 ? null : ctx.createStereoPanner()
    if (stereo) {
      stereo.pan.value = pan
      amp.connect(stereo)
      stereo.connect(output)
    } else amp.connect(output)
    sources.set(clip, now + len)
    clip.onended = () => {
      sources.delete(clip)
      amp.disconnect()
      stereo?.disconnect()
      clip.disconnect()
    }
    clip.start(now, offset, duration)
    return clip
  }
  function tool(i: number, vol: number, rate = 1, pan = 0, delay = 0) {
    return play(
      'tools',
      i * 2.25,
      [1.17, 0.85, 2.01, 1.68, 1.26, 0.79][i],
      vol,
      rate,
      false,
      pan,
      delay,
    )
  }
  function resonance(hz: number, vol: number, duration: number, end = hz * 0.36) {
    if (!live) return
    const tone = ctx.createOscillator(),
      amp = ctx.createGain(),
      now = audioTime()
    tone.frequency.setValueAtTime(hz, now)
    tone.frequency.exponentialRampToValueAtTime(end, now + duration)
    amp.gain.setValueAtTime(0.0001, now)
    amp.gain.exponentialRampToValueAtTime(vol, now + 0.007)
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    tone.connect(amp)
    amp.connect(masters)
    tone.onended = () => {
      sources.delete(tone)
      amp.disconnect()
      tone.disconnect()
    }
    tone.start(now)
    tone.stop(now + duration)
    sources.set(tone, now + duration)
  }
  function stop() {
    const at = audioTime()
    for (const [s, until] of sources) if (until > at) s.stop(at)
    sources.clear()
    score = undefined
  }
  function pause() {
    if (!live) return
    live = false
    if (ctx instanceof AudioContext) void ctx.suspend()
  }
  function playFrom(t: number, reset: boolean) {
    if (reset) {
      stop()
      last = t - 0.003
      contacts.fill(false)
      lastBreath = lastTension = -9
    }
    live = true
    if (ctx instanceof AudioContext) void ctx.resume()
    const s = toTimecode(t)
    const played = s * 0.89
    if (!score && played < 16) score = play('ignition', played, 16 - played, 0.681, 0.89)
    if (!score && s > 46 && s < 66) {
      const offset = 9.6 + (s - 46) * 0.82
      score = play('ignition', offset, 26 - offset, 0.524, 0.82)
    }
  }
  function event(action: Gesture) {
    if (!live) return
    if (action === 'focus') {
      resonance(468, 0.039, 0.56, 130)
      tool(5, 0.14, 1.21)
    }
    if (action === 'inspect') {
      tool(1, 0.379, 1.2, 0.28, 0.067)
      resonance(891, 0.044, 0.29, 881)
    }
    if (action === 'secure') {
      tool(1, 0.705, 0.81, 0.15, 0.199)
      resonance(155, 0.125, 0.41)
    }
    if (action === 'step') {
      tool(4, 0.225, 1.114)
    }
    if (action === 'miss') {
      tool(4, 0.22, 1.49)
    }
    if (action === 'brace') {
      tool(0, 0.529, 1.42, -0.107, 0.326)
      resonance(87, 0.11, 0.23)
    }
    if (action === 'grip' || action === 'pull') {
      tool(4, 0.45, action === 'grip' ? 1.14 : 1.04)
      resonance(68, 0.052, 0.35)
    }
  }
  function update(clock: OpeningClock) {
    if (!live) return
    playhead = clock.real
    const t = clock.time
    const cross = (n: number) => last < n && t >= n
    if (cross(26) || cross(53)) stop()
    if ((t >= 26 && t < 36) || clock.done) {
      last = t
      return
    }
    for (const [start, , who, , bank, i, speed] of dialogue) {
      if (clock.timecode < start || toTimecode(last) >= start) continue
      if (bank && i !== undefined)
        play(
          bank,
          i * (bank === 'zhu' ? 5.25 : 3),
          bank === 'zhu' ? originalDurations[i] : extras[i],
          1.01,
          speed ?? 1,
          true,
        )
      else if (who === '搭档') tool(5, 0.087, 1.48)
    }
    const sec = clock.timecode
    const passed = toTimecode(last)
    const at = (stamp: number) => passed < stamp && sec >= stamp
    if (cross(36.016)) play('zhu', 15.81, 1.009, 0.631, 1.018)
    if (cross(37.015)) play('zhu', 17.72, 1.021, 0.603, 1.105)
    if (cross(0.01)) resonance(64, 0.243, 3.72, 32)
    if (at(2.645)) resonance(58, 0.126, 6.373, 23)
    if (at(7.63)) resonance(79, 0.066, 1.675, 28)
    if (at(14.12)) tool(1, 0.282, 1.068, 0.313)
    // The same pair of knocks turns the worker toward both failing parts.
    for (const stamp of [27.94, 49.23])
      if (at(stamp)) {
        play('tools', 2.427, 0.358, 0.461, 1.126, false, 0.35)
        play('tools', 2.43, 0.411, 0.337, 0.871, false, 0.29, 0.343)
      }
    for (const [index, when] of [18.35, 19.42, 20.571, 22.04, 28.26].entries()) {
      if (at(when)) tool(0, 0.216, 1.04 + 0.083 * (index % 3), index % 2 ? 0.21 : -0.21)
    }
    for (let i = 0; i < 3; i++) {
      if (!contacts[i] && clock.action(i, 1.78) > 0.81) {
        contacts[i] = true
        if (clock.action(i, 1.78) < 1 && clock.shot === 5) {
          tool(0, 0.42, 1.08 - 0.054 * i, i === 1 ? 0.344 : -0.305)
          resonance(103, 0.081, 0.275)
        }
      }
    }
    if (at(46)) score = play('ignition', 9.6, 16.4, 0.524, 0.82)
    if (at(51.71)) tool(2, 0.711, 1.138, 0.208)
    if (at(52.741)) resonance(187, 0.074, 1.18, 91)
    if (at(53.65)) tool(1, 0.52, 0.71, -0.043)
    if (at(54.73)) {
      tool(1, 0.871, 0.953, 0.246)
      resonance(144, 0.199, 0.354, 52)
    }
    if (at(61.853)) play('tools', 9.04, 0.731, 0.29, 0.92, false, -0.34)
    if (at(62.682)) tool(1, 0.794, 0.92, -0.165)
    if (cross(25.806)) {
      tool(3, 0.92, 1.29)
      resonance(103, 0.44, 0.206, 22)
    }
    if (cross(37.31)) tool(5, 0.18, 0.84)
    if (at(106.597)) {
      tool(0, 0.44, 1.35)
      tool(1, 0.27)
    }
    if (at(107.621)) tool(4, 0.202, 0.84, -0.192)
    if (
      ((t >= 13 && t < 24) || (t >= 41 && t <= 50.6)) &&
      clock.real - lastBreath > (t > 41 ? 1.7 : 2.7)
    ) {
      lastBreath = clock.real
      play('zhu', 15.84, 0.957, t > 41 ? 0.115 : 0.06, 0.75 + 0.065 * Math.sin(clock.real * 1.7))
    }
    if (t >= 19.72 && t < 25.7 && clock.real - lastTension > 1.02 - 0.65 * ease(t, 19.8, 25.8)) {
      lastTension = clock.real
      resonance(74, 0.098, 0.23)
    }
    last = t
  }
  return {
    ready,
    event,
    playFrom,
    update,
    pause,
    stop,
    get muted() {
      return quiet
    },
    mute() {
      quiet = !quiet
      masters.gain.setTargetAtTime(quiet ? 0 : 0.89, ctx.currentTime, 0.019)
    },
    async mixdown() {
      // Same actual cue graph, deterministic 120 Hz control input. No
      // microphone or desktop recording is required to render the mix.
      const movieAudio = new OfflineAudioContext(2, duration * 48000, 48000)
      const bus = soundtrack(movieAudio, buffers)
      await bus.ready
      const playback = openingSequence(bus.event)
      playback.pause(false)
      bus.playFrom(0, true)
      for (let frame = 0; frame < duration * 120; frame++) {
        rehearse(playback)
        playback.tick(1 / 120)
        bus.update(playback)
      }
      return movieAudio.startRendering()
    },
    dispose() {
      stop()
      if (ctx instanceof AudioContext) void ctx.close()
    },
  }
}

import type { DoorActuator } from './models/ferry/passageDoors'
import { caseTiming, type CaseCycle } from './models/ferry/caseMotion'

// Optional diegetic sounds. Create audio only on a real interaction. The
// simulation clock triggers each cue, so a suspended tab cannot run ahead.
export function caseAudio() {
  let ctx: AudioContext | undefined, noise: AudioBuffer | undefined
  const armed = new Set<CaseCycle | DoorActuator>()
  const playing = new Set<AudioBufferSourceNode>()
  function enable(cycle?: CaseCycle | DoorActuator) {
    if (typeof AudioContext === 'undefined') return
    try {
      ctx ??= new AudioContext()
      if (!noise) {
        noise = ctx.createBuffer(
          1,
          Math.ceil(ctx.sampleRate * 1.25),
          ctx.sampleRate,
        )
        const data = noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      }
      if (ctx.state === 'suspended')
        void ctx.resume().catch(() => cycle && armed.delete(cycle))
      if (cycle) armed.add(cycle)
    } catch {
      // Game actions remain available if this browser has no audio output.
    }
  }
  function play(
    duration: number,
    peak: number,
    hz: number,
    endHz: number,
    delay = 0,
  ) {
    if (!ctx || !noise || ctx.state !== 'running') return
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain()
    const t = ctx.currentTime + delay
    source.buffer = noise
    filter.type = 'bandpass'
    filter.Q.value = duration > 0.25 ? 0.69 : 3.7
    filter.frequency.setValueAtTime(hz, t)
    filter.frequency.exponentialRampToValueAtTime(endHz, t + duration)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(
      peak,
      t + (duration > 0.25 ? 0.032 : 0.004),
    )
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    source.connect(filter).connect(gain).connect(ctx.destination)
    playing.add(source)
    source.onended = () => {
      playing.delete(source)
      source.disconnect()
      filter.disconnect()
      gain.disconnect()
    }
    source.start(t, 0, duration)
  }
  function step(cycle: CaseCycle, previous: number) {
    if (!armed.has(cycle)) return
    const crosses = (t: number) => previous < t && cycle.time >= t
    if (cycle.action === 'open') {
      if (crosses(0.32)) play(0.075, 0.16, 1570, 870)
      if (crosses(caseTiming.vent)) {
        play(1.16, 0.16, 4750, 1370)
        play(0.94, 0.09, 1130, 620)
      }
      if (crosses(caseTiming.unlocked)) catchSound()
      if (crosses(caseTiming.open)) play(0.14, 0.2, 460, 230)
    } else {
      if (crosses(caseTiming.shut)) play(0.235, 0.35, 360, 127)
      if (crosses(caseTiming.locked)) catchSound()
    }
    if (!cycle.busy) armed.delete(cycle)
  }
  // Compact inner shutters slide in one stroke. The outer plug first
  // unseats, slides into its pocket and latches in the reverse order.
  function doorCue(door: DoorActuator, previous: number) {
    if (!armed.has(door)) return
    const crosses = (t: number) => previous < t && door.progress >= t
    if (crosses(0.035)) {
      play(0.105, 0.18, 1430, 640)
      play(
        door.id === 'outer' ? 0.65 : 0.48,
        0.105,
        door.opening ? 1980 : 1140,
        470,
      )
    }
    if (door.id === 'outer') {
      if (crosses(door.opening ? 0.26 : 0.08)) play(1.2, 0.21, 350, 240)
      if (crosses(door.opening ? 0.72 : 0.74)) play(0.72, 0.12, 1380, 410)
    }
    if (!door.busy) {
      play(0.21, door.id === 'outer' ? 0.34 : 0.25, 345, 124)
      if (!door.open) catchSound()
      armed.delete(door)
    }
  }
  function catchSound() {
    play(0.13, 0.25, 1040, 550)
    play(0.1, 0.15, 1650, 850, 0.048)
    play(0.18, 0.24, 423, 181, 0.044)
  }
  function stop() {
    armed.clear()
    for (const source of playing) source.stop()
    playing.clear()
  }
  function dispose() {
    stop()
    if (ctx) void ctx.close()
    ctx = noise = undefined
  }
  return { enable, step, doorCue, stop, dispose, play, catchSound, get context(){return ctx} }
}

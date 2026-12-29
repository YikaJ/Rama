// Propulsion follows the simulated speed. The shorter return from the rail
// sleepers is at vehicle speed divided by 0.8 m. Silence on pause or blur.
export function traction(ctx: AudioContext) {
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(ctx.destination)
  const partials = [1, 2.015, 4.01, 8.03].map((ratio, i) => {
    const tone = ctx.createOscillator(),
      amplitude = ctx.createGain()
    amplitude.gain.value = [0.66, 0.26, 0.11, 0.039][i]
    tone.connect(amplitude).connect(gain)
    tone.start()
    return { tone, ratio }
  })
  const pulse = ctx.createOscillator(),
    sleeper = ctx.createGain()
  sleeper.gain.value = 0.01
  pulse.connect(sleeper).connect(gain.gain)
  pulse.start()
  let previous = -1
  return {
    update(speed: number, aboard: boolean) {
      const v = Math.min(1, speed / 62)
      if (Math.abs(v - previous) < 0.008 && v !== 0) return
      if (!v && !previous) return
      previous = v
      const now = ctx.currentTime
      const level = (aboard ? 0.041 : 0.016) * Math.min(1, speed * 0.19)
      gain.gain.setTargetAtTime(level, now, 0.19)
      sleeper.gain.setTargetAtTime(level * 0.18, now, 0.11)
      pulse.frequency.setTargetAtTime(speed / 0.8, now, 0.08)
      for (const { tone, ratio } of partials)
        tone.frequency.setTargetAtTime((39 + v * 58) * ratio, now, 0.1)
    },
    stop() {
      previous = -1
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.035)
      sleeper.gain.setTargetAtTime(0, ctx.currentTime, 0.035)
    },
  }
}

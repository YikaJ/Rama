import { MathUtils, type PerspectiveCamera } from 'three'
import { asset } from '../scene/paths.ts'
import { fountainZ } from './plan.ts'

export const pumpX = 76
type Point = { x: number; z: number }
const { smootherstep, clamp } = MathUtils

// Optional environmental scene. Leave the player in control, including
// when following the sound onto the bridge. No story flags or timer race.
export function waterCheck(tell: (line: string) => void) {
  let phase: 'flow' | 'drain' | 'still' | 'heard' | 'refill' = 'flow'
  let seconds = 0
  let head = 1
  const byRim = (p: Point) => Math.hypot(p.x, p.z - fountainZ) < 12.82
  const overPump = (p: Point) => Math.abs(p.x - pumpX) < 6.3 && Math.abs(p.z - fountainZ) < 2.12
  function prompt(p: Point) {
    if (phase === 'still' && overPump(p)) return 'E　听桥下的声音'
    if (phase === 'flow' && byRim(p)) return 'E　等候停泵检修'
    if (phase === 'still' && byRim(p)) return 'E　等候复喷'
    return ''
  }
  function enter(next: typeof phase) {
    phase = next
    seconds = 0
  }
  function act(p: Point) {
    if (!prompt(p)) return
    if (phase === 'flow') {
      enter('drain')
      tell('公园水务　·　例行检修，喷泉即将停止。')
    } else if (overPump(p)) {
      enter('heard')
      tell('脚下的钢板还在震。另一组泵，通往湖心。')
    } else enter('refill')
  }
  function tick(dt: number) {
    seconds += dt
    if (phase === 'drain') {
      head = 1 - smootherstep(seconds, 0.82, 4.66)
      if (seconds > 6.35) {
        enter('still')
        tell('水声停了。跨湖桥那边，还有低鸣。')
      }
    } else if (phase === 'heard' && seconds > 7.4) enter('refill')
    else if (phase === 'refill') {
      head = smootherstep(seconds, 0, 4.53)
      if (head === 1) enter('flow')
    }
  }
  return {
    act,
    tick,
    prompt,
    get pressure() {
      return head
    },
    get state() {
      return phase
    },
  }
}

// Attenuate at the physical rim of the pool. A second source stays below
// the grating even when the fountain is silent. Pan follows the camera.
export function fieldMix(
  eye: Point & { y: number },
  right: Point,
  head: number,
  focus: number,
  inside: number,
) {
  const dz = fountainZ - eye.z
  function source(x: number, base: number, near: number, radius: number) {
    const dx = x - eye.x
    const d = Math.hypot(dx, dz, eye.y - base)
    return {
      distance: d,
      gain: near / (near + Math.max(0, d - radius)),
      pan: 0.82 * clamp((dx * right.x + dz * right.z) / Math.max(0.01, d), -1, 1),
    }
  }
  const f = source(0, 1.2, 9, 7.41),
    p = source(pumpX, -0.9, 5.8, 1.55)
  const open = 1 - 0.96 * inside
  return {
    fountain: [
      0.62 * f.gain * Math.sqrt(head) * open * (1 - 0.43 * focus),
      f.pan,
      16100 * Math.max(0.085, f.gain) * open + 320,
    ],
    pump: [0.284 * p.gain * open * (1 + 0.88 * focus), p.pan, 475 + 1210 * p.gain],
    grove: [
      0.116 * open * (1 - 0.71 * focus) * (1 - 0.72 * smootherstep(eye.y, 5, 45)),
      0,
      15360 - 10500 * inside,
    ],
  }
}

export function ambience(ctx: AudioContext) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  function layer(name: string) {
    const gain = ctx.createGain(),
      pan = ctx.createStereoPanner(),
      filter = ctx.createBiquadFilter()
    gain.gain.value = 0
    filter.type = 'lowpass'
    filter.Q.value = 0.19
    filter.connect(pan).connect(gain).connect(master)
    const url = asset('/rama/park/' + name + '.mp3')
    void fetch(url)
      .then((r) => {
        if (!r.ok) throw Error('HTTP ' + r.status)
        return r.arrayBuffer()
      })
      .then((b) => ctx.decodeAudioData(b))
      .then((buffer) => {
        if (ctx.state === 'closed') return
        const loop = ctx.createBufferSource()
        loop.loop = true
        loop.buffer = buffer
        loop.connect(filter)
        loop.start()
      })
      .catch((e) => console.warn('无法载入公园环境声', name, e))
    return ([g, p, f]: number[]) => {
      gain.gain.setTargetAtTime(g, ctx.currentTime, 0.105)
      pan.pan.setTargetAtTime(p, ctx.currentTime, 0.074)
      filter.frequency.setTargetAtTime(f, ctx.currentTime, 0.164)
    }
  }
  const fountain = layer('fountain'),
    pump = layer('pump'),
    grove = layer('grove')
  let last = -1
  return {
    mute() {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.039)
    },
    resume() {
      master.gain.setTargetAtTime(1, ctx.currentTime, 0.25)
    },
    update(camera: PerspectiveCamera, pressure: number, focus: number, inside: number) {
      if (ctx.currentTime - last < 0.047) return
      last = ctx.currentTime
      const m = camera.matrixWorld.elements
      const mix = fieldMix(camera.position, { x: m[0], z: m[2] }, pressure, focus, inside)
      fountain(mix.fountain)
      pump(mix.pump)
      grove(mix.grove)
    },
  }
}

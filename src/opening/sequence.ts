import { focusClock } from '../scene/focusClock.ts'
import { cinematic } from '../scene/cinematic.ts'

// Seconds in the editorial cut. Physical gestures have a separate clock
// so a missed window can breathe, recoil and offer the grip again.
export const cuts = [
  [0, '最后一次点火'],
  [4, '作业点定位'],
  [7, '头灯与检修道'],
  [10, 'C03 检修'],
  [13, '攀爬'],
  [17, '回头与迟疑'],
  [20, '松动'],
  [21, '双螺栓脱开'],
  [22, '够不着'],
  [23, '托一把'],
  [24, '抓牢'],
  [25, '惯性回摆'],
  [26, '只有祝影脱手'],
  [29, '制动与远景'],
  [33, '第一章'],
  [36, '面罩里的声音'],
  [41, '恢复视野'],
  [43, '调整身形'],
  [45, '收绳'],
  [49, '接住'],
] as const
// Times on the PDF are pose coordinates, not the playback clock. Each
// shot has its own duration in the 110-second director's cut.
export const editTimes = [
  0, 9.6, 14.4, 24, 37, 46, 52, 54.8, 57, 60.2, 62.7, 64.8, 66, 68.92, 77, 81, 87, 92, 97, 105, 110,
] as const
export const end = 53
export const duration = editTimes[20]
export function toTimecode(t: number) {
  const i = shotAt(t) - 1
  const out = cuts[i + 1]?.[0] ?? end
  return editTimes[i] + ((editTimes[i + 1] - editTimes[i]) * (t - cuts[i][0])) / (out - cuts[i][0])
}
export function toPose(seconds: number) {
  let i = 0
  while (i < 19 && seconds >= editTimes[i + 1]) i++
  return (
    cuts[i][0] +
    ((cuts[i + 1]?.[0] ?? end) - cuts[i][0]) *
      clamp((seconds - editTimes[i]) / (editTimes[i + 1] - editTimes[i]))
  )
}
// Editorial seconds, out point, speaker, line, voice bank, take, speed.
// A line is triggered by crossing its in point and decays in real time,
// even if the player is still deciding when to press a key.
type Speech = readonly [number, number, '搭档' | '祝影', string, ('zhu' | 'shift')?, number?, number?]
export const dialogue: readonly Speech[] = [
  [12.51, 14.21, '搭档', '看见我头灯了吗？'],
  [14.563, 17.55, '祝影', '看见了。你把灯挪挪，晃眼。', 'shift', 0],
  [18.67, 21.62, '祝影', '这条线，咱们上周是不是来过？', 'shift', 1],
  [21.84, 24.16, '搭档', '来过。「一切正常」。你签的字。'],
  [24.72, 26.14, '搭档', '哎，晚上还去吗？'],
  [26.413, 27.97, '祝影', '你请客？', 'zhu', 0],
  [28.51, 30.53, '搭档', '等会儿。你那边什么在响？'],
  [30.86, 32.08, '搭档', '老地方？'],
  [32.29, 34.59, '祝影', '三号卡箍。又松了。', 'shift', 2, 1.13],
  [35.36, 37.16, '祝影', '好了。你先走。', 'shift', 3, 1.16],
  [37.62, 40.02, '搭档', '上次不就是我请的？'],
  [41.66, 44.47, '祝影', '上次你付的钱是我的。', 'zhu', 1],
  [46.2, 48.53, '搭档', '那我……也跑了一趟啊。'],
  [49.73, 51.56, '搭档', '等会儿。这根……'],
  [52.13, 53.94, '祝影', '别使劲！', 'shift', 4],
  [54.93, 55.94, '搭档', '哎！'],
  [56.13, 56.98, '祝影', '看我！', 'shift', 5],
  [57.48, 59.22, '搭档', '差一点……'],
  [60.21, 61.19, '祝影', '上面！', 'zhu', 2],
  [63.43, 64.59, '搭档', '抓住了……'],
  [64.95, 65.88, '搭档', '小心！'],
  [82.72, 84.73, '搭档', '祝影，还好吗？！'],
  [85.02, 86.6, '祝影', '问题不大。', 'zhu', 4],
  [87.31, 89.84, '祝影', '你这脚劲儿，还挺大。', 'shift', 6],
  [90.15, 92.28, '搭档', '慢点。绳子在你右边。'],
  [96.32, 97.48, '祝影', '抓着了。', 'shift', 7],
  [98.16, 99.88, '搭档', '看着我，别看底下。'],
  [100.28, 101.71, '祝影', '哪边算下边？', 'shift', 8],
  [103.16, 104.97, '搭档', '来，右手给我。'],
  [106.42, 107.52, '搭档', '晚上我请。'],
  [107.57, 109.98, '祝影', '带上你自己的钱。', 'zhu', 5],
]
export function shotAt(t: number) {
  let n = 1
  while (n < cuts.length && t >= cuts[n][0]) n++
  return n
}
export type Beat = {
  kind: 'climb' | 'support' | 'catch' | 'haul'
  at: number
  gate: number
  step: number
}
export const beats: readonly Beat[] = [
  ...[13, 14.27, 15.54].map((at, i) => ({ kind: 'climb' as const, at, gate: at + 0.46, step: i })),
  { kind: 'support', at: 22, gate: 23, step: 0 },
  { kind: 'catch', at: 42.81, gate: 44.54, step: 0 },
  ...[45, 46, 47, 48].map((at, i) => ({ kind: 'haul' as const, at, gate: at + 0.36, step: i })),
]
export const tasks = [
  { kind: 'focus', step: 0, at: 11.22, gate: 11.47 },
  { kind: 'inspect', step: 1, at: 11.62, gate: 11.88 },
  { kind: 'secure', step: 2, at: 12.18, gate: 12.46 },
] as const
export type Gesture =
  | 'focus'
  | 'inspect'
  | 'secure'
  | 'step'
  | 'brace'
  | 'miss'
  | 'grip'
  | 'pull'
  | 'strain'
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export function ease(x: number, a = 0, b = 1) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export function shotMiddle(index: number) {
  const start = cuts[index - 1][0]
  return (start + (cuts[index]?.[0] ?? end)) / 2
}

export function openingSequence(signal: (what: Gesture) => void = () => {}) {
  let t = 0,
    real = 0,
    index = 0,
    shoulder = 0,
    paused = true,
    tries = 0,
    failed = -99,
    hit = -99,
    catchAngle = 0,
    catchError = 0
  let auto = false,
    feedback: Gesture | '' = '',
    blocked = false
  let prompt: ReturnType<typeof cinematic> | undefined
  const gestures = new Float64Array(beats.length).fill(-1)
  const down = new Set<string>()
  const field = focusClock()
  const maintenance = new Float64Array(3).fill(-1)
  let task = 0,
    world = 0
  function job() {
    const j = tasks[task]
    return j && t >= j.at ? j : undefined
  }
  function service() {
    if (task === 3) return
    signal(tasks[task].kind)
    maintenance[task++] = real
    blocked = false
  }
  function pending() {
    const b = beats[index]
    return b && t >= b.at ? b : undefined
  }
  function difference() {
    return shoulder - (0.66 + 0.103 * Math.sin(real * 2.08))
  }
  function miss() {
    failed = real
    feedback = 'miss'
    tries++
    signal('miss')
    prompt = undefined
  }
  function finish(b: Beat, assisted = false) {
    if (b !== beats[index]) return
    if (b.kind === 'catch') {
      catchAngle = shoulder
      catchError = difference()
    }
    auto = assisted || auto
    gestures[index++] = real
    hit = real
    feedback =
      b.kind === 'support' ? 'brace' : b.kind === 'catch' ? 'grip' : b.kind === 'haul' ? 'pull' : 'step'
    signal(feedback)
    blocked = false
    prompt = undefined
  }
  function arm() {
    const b = pending()
    if (!b || b.kind === 'climb' || prompt || real - failed < 0.42) return
    // The boost is narratively guaranteed. Only its timing is interactive.
    prompt = cinematic(
      {
        kind: 'qte',
        code: 'KeyE',
        seconds:
          b.kind === 'support'
            ? Math.max(0.001, toTimecode(23) - toTimecode(t))
            : b.kind === 'catch'
              ? 6.85
              : 4.1,
      },
      (result) => {
        if (result.kind !== 'qte' || b !== beats[index]) return
        if (!result.hit) {
          if (b.kind === 'support') finish(b, true)
          else prompt = undefined
        } else if (b.kind === 'catch' && Math.abs(difference()) > 0.185) miss()
        else finish(b)
      },
    )
  }
  function tick(dt: number) {
    if (paused || t >= end || !Number.isFinite(dt) || dt <= 0) return
    // Subdivide dropped frames. Key edges are consumed once, never once per step.
    for (let left = dt; left > 1e-9; ) {
      const d = Math.min(1 / 60, left)
      left -= d
      real += d
      if (t > 12.63 && field.active()) field.toggle()
      world += field.tick(d) * d
      const b = beats[index]
      let next = toPose(toTimecode(t) + d)
      if (b && next >= b.gate - 1e-7 && b.kind !== 'support') {
        next = b.gate
        blocked = true
      }
      const j = tasks[task]
      if (j && next >= j.gate - 1e-7) {
        next = j.gate
        blocked = true
      }
      t = next
      if (b?.kind === 'climb' && pending() && (down.has('KeyW') || down.has('ArrowUp'))) finish(b)
      if (t >= 41 && index <= 4) {
        const steering = Number(down.has('KeyD')) - Number(down.has('KeyA'))
        shoulder = clamp(shoulder + steering * d * 0.89, -0.5, 1.05)
      }
      if (b && b.kind === 'support' && t >= 23) finish(b, true)
      if (!prompt) arm()
      else prompt.input.tick?.(d)
    }
  }
  function press(code: string, repeat = false) {
    if (paused || t >= end || repeat || down.has(code)) return
    down.add(code)
    if (code === 'KeyQ' && t >= 11.22 && t < 12.64) {
      field.toggle()
      if (task === 0 && field.active()) service()
      return
    }
    if (code !== 'KeyE') return
    if (job() && task > 0) {
      service()
      return
    }
    arm()
    prompt?.input.handle(code)
  }
  function release(code?: string) {
    if (code) down.delete(code)
    else down.clear()
  }
  function seek(seconds: number) {
    release()
    t = clamp(seconds, 0, end)
    real = toTimecode(t)
    prompt = undefined
    index = tries = 0
    hit = failed = -99
    feedback = ''
    auto = blocked = false
    field.reset()
    task = 0
    world = real
    maintenance.fill(-1)
    for (const j of tasks) if (t > j.gate) maintenance[task++] = toTimecode(j.gate)
    if (task > 0 && t <= 12.63) {
      field.toggle()
      field.tick(0.5)
    }
    catchError = 0
    shoulder = catchAngle = 0.66 * ease(t, 42.4, 44.32)
    gestures.fill(-1)
    for (const b of beats) {
      if (t <= b.gate) break
      gestures[index++] = toTimecode(b.gate)
    }
    arm()
  }
  return {
    tick,
    press,
    release,
    seek,
    pause(value = true) {
      paused = value
      release()
    },
    get time() {
      return t
    },
    get timecode() {
      return toTimecode(t)
    },
    get real() {
      return real
    },
    get paused() {
      return paused
    },
    get shot() {
      return shotAt(t)
    },
    get done() {
      return t >= end
    },
    get cue() {
      return job() ?? pending()
    },
    get serviceStage() {
      return task
    },
    get focus() {
      return field.amount
    },
    get world() {
      return world
    },
    serviced(i: number, duration = 1) {
      return maintenance[i] < 0 ? 0 : ease(real - maintenance[i], 0, duration)
    },
    get progress() {
      return index
    },
    get misses() {
      return tries
    },
    get assisted() {
      return auto
    },
    get waiting() {
      return blocked
    },
    get aim() {
      return index > 4 ? catchAngle : shoulder
    },
    get offset() {
      return index > 4 ? catchError * (1 - this.action(4, 0.26)) : difference()
    },
    get aligned() {
      return index > 4 || Math.abs(difference()) <= 0.185
    },
    get missed() {
      return ease(real - failed, 0, 0.132) * (1 - ease(real - failed, 0.16, 0.42))
    },
    get hintAfterMiss() {
      return index === 4 && tries === 1 && real - failed > 0.49 && real - failed < 2.64
    },
    get elapsed() {
      return prompt?.elapsed ?? 0
    },
    get feedback() {
      return real - Math.max(failed, hit) < 0.34 ? feedback : ''
    },
    get cueStrength() {
      return index === 3
        ? clamp((toTimecode(23) - toTimecode(t)) / (toTimecode(23) - toTimecode(22)))
        : 1
    },
    action(i: number, duration = 0.64) {
      return gestures[i] < 0 ? 0 : ease(real - gestures[i], 0, duration)
    },
    get climbing() {
      return this.action(0, 1.78) + this.action(1, 1.78) + this.action(2, 1.78)
    },
    get pulling() {
      return this.action(5, 1.12) + this.action(6, 1.12) + this.action(7, 1.12) + this.action(8, 1.12)
    },
  }
}
export type OpeningClock = ReturnType<typeof openingSequence>

// Review-only rehearsal uses the same input edges and pose clocks as the
// game. No timeline seeking across contacts, no changes to player saves.
export function rehearse(clock: OpeningClock) {
  const cue = clock.cue
  if (clock.time >= 42.81 && clock.progress === 4) {
    if (clock.aim < 0.61) {
      clock.release('KeyA')
      clock.press('KeyD')
    } else if (clock.aim > 0.704) {
      clock.release('KeyD')
      clock.press('KeyA')
    } else {
      clock.release('KeyA')
      clock.release('KeyD')
    }
  } else {
    clock.release('KeyA')
    clock.release('KeyD')
  }
  if (cue?.kind === 'climb') {
    clock.press('KeyW')
    return
  }
  clock.release('KeyW')
  if (!cue || clock.time < cue.gate - (cue.kind === 'support' ? 0.371 : 0.069)) return
  if (cue.kind === 'catch' && !clock.aligned) return
  const key = cue.kind === 'focus' ? 'KeyQ' : 'KeyE'
  clock.press(key)
  clock.release(key)
}

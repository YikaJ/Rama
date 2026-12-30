import type { RenderEngine } from './engine'

export type Metrics = {
  fps: number
  /** Percentiles and maximum of draw-start intervals, in milliseconds. */
  p50: number
  p95: number
  p99: number
  max: number
  slow: number
  overBudget: number
  frames: number
  /** CPU submission wall time in milliseconds. Does not measure GPU execution. */
  cpuP95: number
  gpuP95?: number
  gpuSamples?: number
  /** Peak values, including the first submitted frame. */
  calls: number
  triangles: number
  geometries: number
  textures: number
  seconds: number
}

// Exact nearest-rank quantiles through 16,384 samples (over a minute at
// 240 Hz). Use a bounded reservoir for longer runs, not a last-N window.
// Sorting only happens on a snapshot, never on the rendering path.
const capacity = 16_384
class Samples {
  private data: number[] = []
  private seed = 407
  count = 0

  add(ms: number) {
    this.count++
    if (this.count <= capacity) {
      this.data.push(ms)
      return
    }
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    const slot = Math.floor((this.seed / 4294967296) * this.count)
    if (slot < capacity) this.data[slot] = ms
  }

  sorted() {
    return Float64Array.from(this.data).sort()
  }
}

function percentile(sorted: Float64Array, fraction: number) {
  return sorted[Math.ceil(sorted.length * fraction) - 1] ?? 0
}

export class FrameStats {
  intervals = new Samples()
  submit = new Samples()
  gpu = new Samples()
  duration = 0
  max = 0
  slow = 0
  late = 0
  overBudget = 0
  calls = 0
  triangles = 0
  geometries = 0
  textures = 0

  interval(ms: number) {
    this.intervals.add(ms)
    this.duration += ms
    this.max = Math.max(this.max, ms)
    if (ms > 20) this.late++
    if (ms > 33.34) this.slow++
    if (ms > 1000 / 60) this.overBudget++
  }

  draw(ms: number, calls: number, triangles: number, geometries: number, textures: number) {
    this.submit.add(ms)
    this.calls = Math.max(this.calls, calls)
    this.triangles = Math.max(this.triangles, triangles)
    this.geometries = Math.max(this.geometries, geometries)
    this.textures = Math.max(this.textures, textures)
  }

  metrics(): Metrics {
    const sorted = this.intervals.sorted()
    const seconds = this.duration / 1000
    return {
      fps: seconds > 0 ? this.intervals.count / seconds : 0,
      p50: percentile(sorted, 0.5),
      p95: percentile(sorted, 0.95),
      p99: percentile(sorted, 0.99),
      max: this.max,
      slow: this.slow,
      overBudget: this.overBudget,
      frames: this.submit.count,
      cpuP95: percentile(this.submit.sorted(), 0.95),
      ...(this.gpu.count
        ? {
            gpuP95: percentile(this.gpu.sorted(), 0.95),
            gpuSamples: this.gpu.count,
          }
        : {}),
      calls: this.calls,
      triangles: this.triangles,
      geometries: this.geometries,
      textures: this.textures,
      seconds,
    }
  }
}

/** One instance per measured quality run. Reset before changing tiers or clocks. */
export class FrameHistory {
  private overall = new FrameStats()
  private actions = new Map<string, FrameStats>()
  private previous?: FrameStats
  private previousStart = 0
  private previousName = ''
  private previousCpu = 0
  private spikes: {
    area: string
    atSeconds: number
    intervalMs: number
    submitMs: number
  }[] = []
  slowest() {
    return this.spikes.map((row) => ({ ...row }))
  }

  // No presentation was requested while the preview was inactive. Break
  // the pair without discarding long frames from the active sample.
  suspend() {
    this.previous = undefined
  }

  reset(): void {
    this.overall = new FrameStats()
    this.actions.clear()
    this.previous = undefined
    this.previousStart = 0
    this.spikes.length = 0
  }

  frame(
    startMs: number,
    endMs: number,
    action: string,
    calls: number,
    triangles: number,
    geometries: number,
    textures: number,
  ): void {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return
    if (this.previous && startMs < this.previousStart) return
    // The preceding draw owns the elapsed interval even across a cue change.
    // The last draw has no known interval; never fabricate one from CPU time.
    if (this.previous) {
      const elapsed = startMs - this.previousStart
      if (this.spikes.length < 8 || elapsed > this.spikes[this.spikes.length - 1].intervalMs) {
        this.spikes.push({
          area: this.previousName,
          atSeconds: this.overall.duration / 1000,
          intervalMs: elapsed,
          submitMs: this.previousCpu,
        })
        this.spikes.sort((a, b) => b.intervalMs - a.intervalMs)
        if (this.spikes.length > 8) this.spikes.pop()
      }
      this.overall.interval(elapsed)
      this.previous.interval(elapsed)
    }
    // The authored route has 13 actions. Bound accidental high-cardinality labels.
    if (this.actions.size >= 64 && !this.actions.has(action)) action = 'other'
    let current = this.actions.get(action)
    if (!current) {
      current = new FrameStats()
      this.actions.set(action, current)
    }
    const cpu = endMs - startMs
    this.overall.draw(cpu, calls, triangles, geometries, textures)
    current.draw(cpu, calls, triangles, geometries, textures)
    this.previousName = action
    this.previousCpu = cpu
    this.previousStart = startMs
    this.previous = current
  }

  recordGpu(action: string, ms: number) {
    const bucket = this.actions.get(action)
    if (!bucket || !Number.isFinite(ms) || ms <= 0) return
    this.overall.gpu.add(ms)
    bucket.gpu.add(ms)
  }

  summary(): { overall: Metrics; byAction: Record<string, Metrics> } {
    const byAction = Object.fromEntries(
      Array.from(this.actions, ([name, bucket]) => [name, bucket.metrics()]),
    )
    return { overall: this.overall.metrics(), byAction }
  }
}

// Scene labels and extra diagnostics stay in the owning screen.
export function toggleFrameMeter(engine: RenderEngine, panel: HTMLElement, extra?: () => string) {
  panel.hidden = !panel.hidden
  if (panel.hidden) {
    engine.observe()
    return
  }
  panel.textContent = '正在采样…'
  engine.observe((s) => {
    const r = engine.renderer.info.render
    panel.textContent = [
      s.fps.toFixed(1) + ' fps   ' + r.calls + ' calls   ' + r.triangles.toLocaleString() + ' tris',
      engine.description,
      extra?.(),
      s.late +
        ' / ' +
        s.frames +
        ' 帧 >20ms    P95 ' +
        s.p95.toFixed(1) +
        '   P99 ' +
        s.p99.toFixed(1) +
        ' ms',
      '提交 P95 ' +
        s.cpuP95.toFixed(1) +
        ' ms' +
        (s.gpuP95 ? '   WebGL GPU P95 ' + s.gpuP95.toFixed(1) + ' ms' : ''),
    ]
      .filter(Boolean)
      .join('\n')
  })
}

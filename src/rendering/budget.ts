// The quality tier owns texture, shadows and the maximum buffer size.
// Only the internal 3D image may scale, never the UI or the animation clock.
export const frameBudget = 1000 / 60
export const scales = [1, 0.875, 0.75, 0.625] as const

export class RenderBudget {
  private level = 0
  private coverageStep = 0
  private elapsed = 0
  private frames = 0
  private longest = 0
  private slow = 0
  private marginal = 0
  private firstMiss = 0
  private lastMiss = 0
  private severe = 0
  private stable = 0
  private cooldown = 0
  private ceiling = 0
  private retryIn = 0
  private sinceUpgrade = Infinity
  private gpu = 0
  private gpuCount = 0
  changes = 0
  minScale = 1
  get coverage() {
    return this.level === 0 && this.coverageStep === 1
  }
  get scale() {
    return scales[Math.max(0, this.level - this.coverageStep)]
  }

  private clearWindow() {
    this.elapsed =
      this.frames =
      this.longest =
      this.slow =
      this.marginal =
      this.firstMiss =
      this.lastMiss =
      this.severe =
      this.gpu =
      this.gpuCount =
        0
  }
  reset(hasCoverage = this.coverageStep === 1) {
    this.coverageStep = Number(hasCoverage)
    this.level =
      this.stable =
      this.cooldown =
      this.changes =
      this.ceiling =
      this.retryIn =
        0
    this.minScale = 1
    this.sinceUpgrade = Infinity
    this.clearWindow()
  }

  // Use asynchronous GPU samples when the driver exposes them. Frame
  // intervals are the fallback, never presented as measurements of the GPU.
  add(ms: number, gpuMs?: number, strict = false) {
    if (!(ms > 0) || ms > 500) {
      this.clearWindow()
      return false
    }
    this.sinceUpgrade += ms
    if (this.retryIn > 0 && (this.retryIn -= ms) <= 0) this.ceiling = 0
    if (this.cooldown > 0) {
      this.cooldown -= ms
      return false
    }
    this.frames++
    this.longest = Math.max(this.longest, ms)
    this.elapsed += ms
    if (ms > frameBudget * (strict ? 1.1 : 1.4)) {
      if (this.slow === 0) this.firstMiss = this.elapsed
      this.lastMiss = this.elapsed
      this.slow++
      if (strict && ms < frameBudget * 1.2) this.marginal++
    }
    this.severe = ms > frameBudget * 1.8 ? this.severe + 1 : 0
    if (gpuMs !== undefined && gpuMs > 0) {
      this.gpu += gpuMs
      this.gpuCount++
    }
    const panic = this.severe >= 6
    if (!panic && this.elapsed < 800) return false
    // One upload, shader compile or missed callback is not sustained GPU
    // pressure. Keep the outlier in the frame statistics, not in this mean.
    const avg = (this.elapsed - this.longest) / (this.frames - 1)
    const gpu = this.gpuCount >= 3 ? this.gpu / this.gpuCount : undefined
    // 18.6 and 14.7 ms can alternate without a missed 60 Hz refresh.
    // Treat small misses as pressure only with less than 10% GPU headroom.
    // The trimmed mean still catches sustained 17–20 ms frame intervals.
    const tight = gpu !== undefined && gpu >= frameBudget * 0.9
    const late = (this.slow - (tight ? 0 : this.marginal)) / this.frames
    // At high refresh, a brief hitch can dominate the count long after it
    // cleared. Require misses spread over the window for this signal only.
    const recurring = this.lastMiss - this.firstMiss >= 320
    const overloaded =
      (avg > frameBudget * (strict ? 1.025 : 1.14) ||
        (recurring &&
          late > (strict ? 0.045 : 0.19) &&
          (gpu !== undefined || avg > frameBudget * 1.007)) ||
        panic) &&
      (gpu === undefined || gpu > frameBudget * 0.72)
    const headroom =
      avg < frameBudget * 1.045 &&
      late < 0.025 &&
      (gpu === undefined || gpu < frameBudget * 0.67)
    const last = scales.length - 1 + this.coverageStep
    let next = this.level
    if (overloaded) {
      // Hold a failed upshift long enough to avoid oscillation, then allow
      // a fresh probe. A heavy shot must not cap an entire subsequent walk.
      if (this.sinceUpgrade < 5400) {
        this.ceiling = Math.min(last, this.level + 1)
        this.retryIn = 25000
      }
      // Preserve the pixel grid on the first normal step. A severe miss
      // still skips two density levels even on a multisampled surface.
      next = Math.min(
        last,
        this.level + (panic ? 2 + Number(this.coverage) : 1),
      )
      this.stable = 0
    } else {
      this.stable = headroom ? this.stable + this.elapsed : 0
      if (this.stable >= 6000 && this.level > this.ceiling) {
        next = this.level - 1
        this.sinceUpgrade = this.stable = 0
      }
    }
    this.clearWindow()
    if (next === this.level) return false
    this.level = next
    this.minScale = Math.min(this.minScale, this.scale)
    this.changes++
    this.cooldown = 1300
    return true
  }
}

type TimerExt = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
// A small ring, polled only on later frames. Never spin or call gl.finish.
export class GpuTimer {
  private ext: TimerExt | null
  private pending: { query: WebGLQuery; area: string }[] = []
  private free: WebGLQuery[] = []
  private active?: { query: WebGLQuery; area: string }
  private tick = 0
  private gl: WebGL2RenderingContext
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  }
  get supported() {
    return !!this.ext
  }
  reset() {
    this.end()
    for (const { query } of this.pending) this.gl.deleteQuery(query)
    this.pending.length = 0
    this.tick = 0
  }
  dispose(){
    this.reset()
    for (const query of this.free) this.gl.deleteQuery(query)
    this.free.length=0
  }
  begin(area: string) {
    const ext = this.ext,
      gl = this.gl
    if (
      !ext ||
      this.active ||
      this.tick++ % 6 !== 0 ||
      this.pending.length >= 6
    )
      return
    const query = this.free.pop() ?? gl.createQuery()
    if (!query) return
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
    this.active = { query, area }
  }
  end() {
    if (!this.active || !this.ext) return
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)
    this.pending.push(this.active)
    this.active = undefined
  }
  read() {
    const gl = this.gl,
      ext = this.ext,
      sample = this.pending[0]
    if (
      !sample ||
      !ext ||
      !gl.getQueryParameter(sample.query, gl.QUERY_RESULT_AVAILABLE)
    )
      return
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      this.reset()
      return
    }
    this.pending.shift()
    const ms = gl.getQueryParameter(sample.query, gl.QUERY_RESULT) / 1e6
    this.free.push(sample.query)
    if (Number.isFinite(ms) && ms > 0) return { ms, area: sample.area }
  }
}

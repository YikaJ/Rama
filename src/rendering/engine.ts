import * as T from 'three'
import { frameSize, resolutionText, type FrameSize, type Quality } from '../quality'
import { GpuTimer, RenderBudget } from './budget'
import { FrameStats, type Metrics } from './metrics'
import { touchGame } from '../scene/phone'

export type TargetLayout = FrameSize & { samples: number; upscale: boolean }
export type FrameMode = 'adaptive' | 'external' | 'fixed' | 'untimed'

// Probe both attachments once. MAX_SAMPLES alone describes neither FP16 nor
// depth resolves, and some drivers advertise only 4x, not 2x.
function supportedSamples(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const format = renderer.extensions.has('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8
  const samples = (f: number) =>
    Array.from((gl.getInternalformatParameter(gl.RENDERBUFFER, f, gl.SAMPLES) as Int32Array) ?? [])
  const depth = samples(gl.DEPTH_COMPONENT24)
  return samples(format).filter((n) => depth.includes(n) && (n === 2 || n === 4))
}

export function coverageSamples(
  supported: number[],
  frame: FrameSize,
  quality: Quality,
  mobile: boolean,
) {
  if (quality === 'low') return 0
  // The multisampled colour + depth surfaces alone cost 12 bytes per sample.
  const area = frame.scene[0] * frame.scene[1]
  const limit = mobile ? 4500000 : 24000000
  const want = mobile || quality === 'medium' || area > 4200000 ? 2 : 4
  for (const n of want === 4 ? [4, 2] : [2, 4]) {
    if (supported.includes(n) && area * n <= limit) return n
  }
  return 0
}

export function createEngine(
  canvas: HTMLCanvasElement,
  options: { logarithmicDepthBuffer?: boolean; alpha?: boolean } = {},
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    ...options,
    antialias: false,
    powerPreference: 'high-performance',
  })
  // All sizes passed to Three are already in pixels. Geometry AA belongs to
  // the offscreen scene, not the full-screen triangle in the default buffer.
  renderer.setPixelRatio(1)
  renderer.info.autoReset = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  return new RenderEngine(renderer)
}

// One owner per mounted game. Scenes keep the simulation clock and camera.
// A pipeline only sizes its private attachments and submits its passes.
export class RenderEngine {
  readonly renderer: T.WebGLRenderer
  readonly budget = new RenderBudget()
  readonly gpu: GpuTimer
  private readonly supported: number[]
  private readonly maxSide: number
  private viewport?: [number, number, Quality, number]
  private fit?: (layout: TargetLayout) => void
  private geometryAA = false
  private readonly listeners = new AbortController()
  private samples = 0
  private current?: TargetLayout
  private live?: FrameStats
  private report?: (snapshot: Metrics & { late: number }) => void

  constructor(renderer: T.WebGLRenderer) {
    this.renderer = renderer
    const gl = renderer.getContext() as WebGL2RenderingContext
    this.gpu = new GpuTimer(gl)
    this.supported = supportedSamples(renderer)
    this.maxSide = Math.min(
      8192,
      renderer.capabilities.maxTextureSize,
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    )
  }

  attach(fit: (layout: TargetLayout) => void, geometryAA = true) {
    this.fit = fit
    this.geometryAA = geometryAA
  }

  get layout() {
    return this.current
  }
  get description() {
    if (!this.current) return ''
    const n = this.current.samples
    return resolutionText(this.current) + (n ? '  MSAA ' + n + '×' : '')
  }

  resizeView(camera: T.PerspectiveCamera, width: number, height: number, quality: Quality, dpr?: number) {
    if (!(width > 0 && height > 0)) return
    this.resize(width, height, quality, dpr)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }

  resize(width: number, height: number, quality: Quality, dpr = window.devicePixelRatio) {
    const prev = this.viewport
    if (!prev || prev[0] !== width || prev[1] !== height || prev[2] !== quality || prev[3] !== dpr) {
      this.viewport = [width, height, quality, dpr]
      this.resetTiming()
      const native = frameSize(width, height, dpr, quality, 1, this.maxSide, touchGame())
      this.samples = this.geometryAA ? coverageSamples(this.supported, native, quality, touchGame()) : 0
      this.budget.reset(!!this.samples)
      this.commit(native, this.samples)
      return
    }
    this.apply()
  }

  private apply() {
    if (!this.viewport) return
    const [width, height, quality, dpr] = this.viewport
    const { scale } = this.budget
    const phone = touchGame()
    const size = frameSize(width, height, dpr, quality, scale, this.maxSide, phone)
    this.commit(size, this.budget.coverage ? this.samples : 0)
  }

  // Explicit resolution for export sheets, preroll and movie encoders only.
  fixed(width: number, height: number) {
    const size: [number, number] = [width, height]
    this.commit({ viewport: size, screen: size, output: size, scene: size }, 0)
  }

  private commit(size: FrameSize, samples: number) {
    const canvas = this.renderer.domElement
    const [w, h] = size.output
    if (canvas.width !== w || canvas.height !== h) this.renderer.setSize(w, h, false)
    const upscale = w !== size.scene[0] || h !== size.scene[1]
    this.current = { ...size, samples, upscale }
    this.fit?.(this.current)
  }

  // A monitor change can change devicePixelRatio without a CSS resize.
  watch(onChange: () => void) {
    const { signal } = this.listeners
    const listen = () => {
      const dpi = window.matchMedia('(resolution: ' + window.devicePixelRatio + 'dppx)')
      dpi.addEventListener(
        'change',
        () => {
          listen()
          onChange()
        },
        { once: true, signal },
      )
    }
    listen()
    window.addEventListener('resize', onChange, { signal })
  }

  // A live monitor is opt-in. Stop sorting, storing or reading CPU
  // timings as soon as the scene closes its panel.
  observe(report?: (snapshot: Metrics & { late: number }) => void) {
    this.report = report
    this.live = report ? new FrameStats() : undefined
  }

  resetTiming() {
    this.gpu.reset()
    if (this.live) this.live = new FrameStats()
  }

  dispose() {
    this.listeners.abort()
    this.renderer.setAnimationLoop(null)
    this.observe()
    this.gpu.dispose()
    this.renderer.dispose()
  }

  reset() {
    const reduced = this.budget.scale !== 1 || this.current?.samples !== this.samples
    this.budget.reset()
    this.resetTiming()
    if (reduced) this.apply()
  }

  frame(ms: number, area: string, draw: () => void, mode: FrameMode = 'adaptive') {
    const timed = mode !== 'untimed'
    const sample = timed ? this.gpu.read() : undefined
    // A second compositor (e.g. WebGPU HDR) runs outside the WebGL timer.
    // Keep the partial sample for diagnostics, but use actual frame pacing
    // for control in that case, as on a device without timer queries.
    if (
      (mode === 'adaptive' || mode === 'external') &&
      this.budget.add(ms, mode === 'external' ? undefined : sample?.ms, true)
    )
      this.apply()
    const measuring = timed ? this.live : undefined
    const start = measuring ? performance.now() : 0
    this.renderer.info.reset()
    if (timed) this.gpu.begin(area)
    try {
      draw()
    } finally {
      if (timed) this.gpu.end()
    }
    if (this.live && (!timed || this.live === measuring)) {
      const cpu = timed ? performance.now() - start : 0
      const stats = this.live
      // The interval belongs to the preceding draw. The first frame of
      // a fresh window has no predecessor and can't measure startup time.
      if (!timed || ms <= 0 || !Number.isFinite(ms)) this.live = new FrameStats()
      else if (stats.submit.count) {
        stats.interval(ms)
        if (sample) stats.gpu.add(sample.ms)
        if (stats.duration >= 1800) {
          this.live = new FrameStats()
          this.report?.({ ...stats.metrics(), late: stats.late })
        }
      }
      if (timed && this.live) {
        const { render: r, memory: m } = this.renderer.info
        this.live.draw(cpu, r.calls, r.triangles, m.geometries, m.textures)
      }
    }
    return sample
  }
}

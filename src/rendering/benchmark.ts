import type { Quality } from '../quality'
import type { RenderEngine } from './engine'
import { FrameStats } from './metrics.ts'

// Development entry point. Replay fixed simulation steps independently
// of browser cadence. Warm-up and the final frame boundary are explicit.
export function runBenchmark(
  engine: RenderEngine,
  params: URLSearchParams,
  route: {
    name: string
    quality: Quality
    hdr?: boolean
    input?: (frame: number) => void
    draw: (seconds: number) => void
    finish: () => Record<string, unknown>
  },
) {
  const { renderer } = engine
  const frames = Math.min(3600, Math.max(60, Math.trunc(Number(params.get('n'))) || 320))
  const mode = params.has('adaptive') ? (route.hdr ? 'external' : 'adaptive') : 'fixed'
  const stats = new FrameStats()
  let last = performance.now(),
    index = -25,
    calls = 0,
    triangles = 0
  renderer.setAnimationLoop((now) => {
    const elapsed = now - last
    last = now
    if (document.hidden) return
    const i = index++
    if (i === 0) engine.resetTiming()
    if (i > 0) {
      stats.interval(elapsed)
      if (i === frames) return finish()
    }
    if (i >= 0) route.input?.(i)
    const start = performance.now()
    const gpu = engine.frame(elapsed, route.name, () => route.draw(1 / 60), mode)
    const cpu = performance.now() - start
    if (i < 0) return
    const { render: r, memory: m } = renderer.info
    stats.draw(cpu, r.calls, r.triangles, m.geometries, m.textures)
    if (gpu) stats.gpu.add(gpu.ms)
    calls += r.calls
    triangles += r.triangles
  })
  function finish() {
    renderer.setAnimationLoop(null)
    const s = stats.metrics()
    const result = {
      ...route.finish(),
      quality: route.quality,
      hdr: !!route.hdr,
      mode,
      frames,
      display: engine.description,
      changes: engine.budget.changes,
      fps: s.fps,
      p95: s.p95,
      p99: s.p99,
      max: s.max,
      late: stats.late,
      cpu95: s.cpuP95,
      gpu95: s.gpuP95,
      gpuSamples: s.gpuSamples,
      meanCalls: calls / frames,
      meanTriangles: triangles / frames,
    }
    const out = document.createElement('output')
    out.style.cssText =
      'position:fixed;z-index:9000;bottom:0;left:0;overflow-wrap:anywhere;padding:8px;white-space:pre-wrap;background:#09111aee;color:white;font:14px monospace'
    out.textContent =
      route.name +
      ' benchmark ' +
      JSON.stringify(result, (_k, v) => (typeof v === 'number' ? +v.toFixed(2) : v))
    document.body.append(out)
  }
}

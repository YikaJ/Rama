import type { Vector3 } from 'three'
import type { RenderEngine } from '../rendering/engine'
import { FrameStats } from '../ferryStats'
import type { Quality } from '../quality'

// Dev builds only. Replay exactly the same input at the same simulation
// time, even on machines that miss vsync. Wall-clock intervals and GPU
// queries still come from the real browser and the shared renderer.
export function parkBench(params: URLSearchParams) {
  const move = params.get('bench')
  const adaptive = params.has('adaptive')
  const frames = Math.min(3600, Math.max(60, Math.trunc(Number(params.get('n'))) || 320))
  const [width, height, dpr] =
    params.get('size') === '4k'
      ? [1920, 1080, 2]
      : params.get('size') === 'hd'
        ? [1920, 1080, 1]
        : [1712, 982, 2]
  const warm = 25
  const stats = new FrameStats()
  let index = 0,
    late = 0,
    calls = 0,
    triangles = 0
  const simulationStep = 1 / 60
  function begin(
    engine: RenderEngine,
    quality: Quality,
    hdr: boolean,
    keys: Set<string>,
    pos: Vector3,
    draw: (dt: number) => void,
  ) {
    const { renderer } = engine
    const mode = adaptive ? (hdr ? 'external' : 'adaptive') : 'fixed'
    let last = performance.now()
    renderer.setAnimationLoop((now) => {
      const elapsed = now - last
      last = now
      if (document.hidden) return
      const i = index++ - warm
      // The current frame boundary measures the previous draw. Count
      // the last presentation too, and exclude the final warmup interval.
      if (i === 0) engine.resetTiming()
      if (i > 0) {
        stats.interval(elapsed)
        if (elapsed > 20) late++
        if (i === frames) return finish()
      }
      if (i >= 0) {
        const turn = i % 240
        keys.clear()
        keys.add('KeyW')
        keys.add('ShiftLeft')
        if (move === 'pan') {
          if (turn < 23 || (turn >= 187 && turn < 212)) keys.add('ArrowRight')
          if (turn >= 62 && turn < 108) keys.add('ArrowLeft')
        } else if (move !== 'run') keys.add('ArrowRight')
      }
      const start = performance.now()
      const gpu = engine.frame(elapsed, 'record', () => draw(simulationStep), mode)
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
      keys.clear()
      const sample = stats.metrics()
      const result = {
        start: params.get('start') ?? 'park',
        move,
        quality,
        hdr,
        mode,
        frames,
        display: engine.description,
        changes: engine.budget.changes,
        fps: sample.fps,
        p95: sample.p95,
        p99: sample.p99,
        max: sample.max,
        late,
        cpu95: sample.cpuP95,
        gpu95: sample.gpuP95,
        gpuSamples: sample.gpuSamples,
        meanCalls: calls / frames,
        meanTriangles: triangles / frames,
        end: [pos.x, pos.z],
      }
      const out = document.createElement('output')
      out.style.cssText =
        'position:fixed;z-index:50;bottom:0;left:0;overflow-wrap:anywhere;padding:8px;white-space:pre-wrap;background:#09111aee;color:white;font:14px monospace'
      out.textContent =
        'Park benchmark ' + JSON.stringify(result, (_k, v) => (typeof v === 'number' ? +v.toFixed(2) : v))
      document.body.append(out)
    }
  }
  return { width, height, dpr, begin }
}

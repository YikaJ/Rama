import type { Vector3 } from 'three'
import type { RenderEngine } from '../rendering/engine'
import { runBenchmark } from '../rendering/benchmark'
import type { Quality } from '../quality'

export function parkBench(params: URLSearchParams) {
  const move = params.get('bench')
  const [width, height, dpr] =
    params.get('size') === '4k'
      ? [1920, 1080, 2]
      : params.get('size') === 'hd'
        ? [1920, 1080, 1]
        : [1712, 982, 2]
  function begin(
    engine: RenderEngine,
    quality: Quality,
    hdr: boolean,
    keys: Set<string>,
    pos: Vector3,
    draw: (dt: number) => void,
  ) {
    runBenchmark(engine, params, {
      name: 'Park',
      quality,
      hdr,
      draw,
      input(i) {
        const turn = i % 240
        keys.clear()
        keys.add('KeyW')
        keys.add('ShiftLeft')
        if (move === 'pan') {
          if (turn < 23 || (turn >= 187 && turn < 212)) keys.add('ArrowRight')
          if (turn >= 62 && turn < 108) keys.add('ArrowLeft')
        } else if (move !== 'run') keys.add('ArrowRight')
      },
      finish() {
        keys.clear()
        return { start: params.get('start') ?? 'park', move, end: [pos.x, pos.z] }
      },
    })
  }
  return { width, height, dpr, begin }
}

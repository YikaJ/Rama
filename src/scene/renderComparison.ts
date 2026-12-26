import * as T from 'three'

// Dev-only fixed-pose comparison. All variants replay the same stationary
// traffic frame at the same internal resolution. Do not use this as gameplay FPS.
const probes = [
  '基准',
  '关闭辉光',
  '关闭阴影采样',
  '简化材质',
  '直出',
  '仅背景',
  '空帧回调',
  '恢复基准',
]
export function renderComparison(scene: T.Scene) {
  const receivers: T.Mesh[] = []
  const original = new Map<T.Mesh, T.Material>()
  const substitutes = new Map<T.Material, T.Material>()
  let variant = -1,
    start = 0
  function restore() {
    for (const mesh of receivers) mesh.receiveShadow = true
    receivers.length = 0
    for (const [mesh, mat] of original) mesh.material = mat
    original.clear()
  }
  function sample(time: number) {
    if (!start) start = time
    if (variant < 0 || time - start >= 4200) {
      start = time
      restore()
      variant++
      if (variant === 2 || variant === 3)
        scene.traverseVisible((o) => {
          if (!(o instanceof T.Mesh)) return
          if (variant === 2 && o.receiveShadow) {
            receivers.push(o)
            o.receiveShadow = false
          }
          if (variant === 3 && o.material instanceof T.MeshStandardMaterial) {
            const m = o.material
            if (!substitutes.has(m))
              substitutes.set(
                m,
                new T.MeshLambertMaterial({
                  map: m.map,
                  color: m.color,
                  vertexColors: m.vertexColors,
                  side: m.side,
                  transparent: m.transparent,
                  opacity: m.opacity,
                  depthWrite: m.depthWrite,
                }),
              )
            original.set(o, m)
            o.material = substitutes.get(m)!
          }
        })
    }
    return {
      running: variant < probes.length,
      area: time - start < 900 ? '切换预热' : probes[variant],
      bloom: variant !== 1,
      direct: variant === 4,
      empty: variant === 5,
      skip: variant === 6,
    }
  }
  return {
    sample,
    dispose() {
      restore()
      for (const m of substitutes.values()) m.dispose()
    },
  }
}

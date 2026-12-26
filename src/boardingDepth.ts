import { Material, Object3D } from 'three'

// The shared renderer also has to cover a 10 km station. On the short-range
// playable set, let hardware depth rejection run before expensive PBR shading.
// In r180 all four log-depth chunks are gated by this one define. Use a
// separate program key, and restore every hook when leaving the local set.
export class BoardingDepth {
  private restores = new Map<Material, () => void>()
  attach(root: Object3D) {
    root.traverse((o) => {
      const material = (o as Object3D & { material?: Material | Material[] })
        .material
      if (Array.isArray(material))
        material.forEach((mat) => this.attachMaterial(mat))
      else if (material) this.attachMaterial(material)
    })
  }
  private attachMaterial(mat: Material) {
    if (this.restores.has(mat)) return
    const compile = mat.onBeforeCompile,
      key = mat.customProgramCacheKey
    const variant = key.call(mat) + '|boarding-depth-r180'
    mat.customProgramCacheKey = () => variant
    mat.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer)
      const prefix = '#undef USE_LOGARITHMIC_DEPTH_BUFFER\n'
      shader.vertexShader = prefix + shader.vertexShader
      shader.fragmentShader = prefix + shader.fragmentShader
    }
    mat.needsUpdate = true
    this.restores.set(mat, () => {
      mat.onBeforeCompile = compile
      mat.customProgramCacheKey = key
      mat.needsUpdate = true
    })
  }
  restore() {
    for (const restore of this.restores.values()) restore()
    this.restores.clear()
  }
}

import * as T from 'three'
import { frameSlice } from '../scene/residency.ts'

// Restore even a nested cubemap face or mip level. A callback must submit
// its GPU work synchronously. Never hold a render target across an await.
export function withTarget<R>(
  renderer: T.WebGLRenderer,
  target: T.WebGLRenderTarget | null,
  draw: () => R,
): R {
  const previous = renderer.getRenderTarget()
  const face = renderer.getActiveCubeFace?.() ?? 0
  const level = renderer.getActiveMipmapLevel?.() ?? 0
  try {
    renderer.setRenderTarget(target)
    return draw()
  } finally {
    renderer.setRenderTarget(previous, face, level)
  }
}

// A shadow/lighting/colour capture reads the existing shadows. Keep any
// pending shadow refresh for the main view, including on exceptional exits.
export function captureScene(
  renderer: T.WebGLRenderer,
  target: T.WebGLRenderTarget,
  scene: T.Scene,
  camera: T.Camera,
  override?: T.Material,
) {
  const shadows = renderer.shadowMap
  const { needsUpdate, autoUpdate } = shadows
  const previous = scene.overrideMaterial
  try {
    shadows.needsUpdate = shadows.autoUpdate = false
    if (override) scene.overrideMaterial = override
    withTarget(renderer, target, () => renderer.render(scene, camera))
  } finally {
    scene.overrideMaterial = previous
    shadows.needsUpdate = needsUpdate
    shadows.autoUpdate = autoUpdate
  }
}

// Maps added by onBeforeCompile have no standard material slot. Register
// them without cloning their pixels into Material.userData.
const extraMaps = new WeakMap<T.Material, readonly T.Texture[]>()
export function shaderTextures(material: T.Material, ...maps: T.Texture[]) {
  extraMaps.set(material, maps)
}

// Stage shared colour, normal, coverage and shader maps once. An atlas
// supplied by a render target belongs to its own pass and must not be
// initialised as an image. Decode compressed images before their first bind.
async function prepareMaps(renderer: T.WebGLRenderer, roots: readonly T.Object3D[]) {
  const seen = new Set<T.Material>(),
    maps = new Set<T.Texture>()
  function collect(item: unknown) {
    if (
      item instanceof T.Texture &&
      !item.isRenderTargetTexture &&
      !(item instanceof T.DepthTexture) &&
      item.image
    )
      maps.add(item)
  }
  for (const root of roots)
    root.traverse((o) => {
      if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite)) return
      const materials = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of materials) {
        if (seen.has(m)) continue
        seen.add(m)
        for (const prop of Object.values(m)) collect(prop)
        for (const map of extraMaps.get(m) ?? []) collect(map)
        if (m instanceof T.ShaderMaterial) for (const u of Object.values(m.uniforms)) collect(u.value)
      }
    })
  const images = new Set<HTMLImageElement>()
  for (const map of maps) if (map.image?.decode && map.image.complete) images.add(map.image)
  if (images.size) await Promise.allSettled([...images].map((img) => img.decode()))
  const checkpoint = frameSlice()
  for (const map of maps) {
    renderer.initTexture(map)
    await checkpoint()
  }
}

// Link programs for the same linear output as playback while textures upload.
export function preparePrograms(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.Camera,
  target: T.WebGLRenderTarget | null,
  roots?: readonly T.Object3D[],
) {
  const linked = withTarget(renderer, target, () => renderer.compileAsync(scene, camera))
  return Promise.all([linked, prepareMaps(renderer, roots ?? [scene])])
}

// Reuse one small target for all views of a sequence. Each draw has its
// own scope so callers can yield to the loading screen between views.
export function warmupPass(
  renderer: T.WebGLRenderer,
  width: number,
  height: number,
  options: T.RenderTargetOptions = {},
) {
  const target = new T.WebGLRenderTarget(width, height, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    ...options,
  })
  return {
    draw: (submit: (buffer: T.WebGLRenderTarget) => void) =>
      withTarget(renderer, target, () => submit(target)),
    dispose: () => target.dispose(),
  }
}

// Yield between non-blocking fence polls. Hidden contexts and device
// loss must not hold up startup.
export async function waitForUploads(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) return
  const t0 = performance.now()
  gl.flush()
  try {
    while (
      !document.hidden &&
      !gl.isContextLost() &&
      performance.now() - t0 < 3000 &&
      gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED
    )
      await new Promise<number>((resolve) => requestAnimationFrame(resolve))
  } finally {
    gl.deleteSync(fence)
  }
}

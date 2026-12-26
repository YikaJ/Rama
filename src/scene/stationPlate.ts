import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Layer zero is normal rendering. The additional layers are exclusive to
// the stationary-background pass. No layer assignment changes an object's
// visibility, animation time, or interaction state.
export const trafficWarmLayer = 10
const fixed = 4,
  moving = 5,
  inside = 6,
  work = 7,
  outsideGlass = 8,
  insideGallery = 9
export function activeGeometry(root: T.Object3D) {
  root.traverse((o) => {
    o.layers.disable(fixed)
    o.layers.enable(moving)
    o.layers.enable(outsideGlass)
    o.layers.disable(inside)
    o.layers.enable(work)
  })
}

export function stationPlate(
  scene: T.Scene,
  city: T.Group,
  ship: T.Group,
  dynamic: T.Object3D[],
  player: T.Group,
) {
  const cache = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const material = new T.ShaderMaterial({
    depthWrite: true,
    depthTest: true,
    depthFunc: T.AlwaysDepth,
    uniforms: {
      base: { value: cache.texture },
      z: { value: cache.depthTexture },
    },
    vertexShader: `
      varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D base,z;
      void main(){
        gl_FragColor=texture2D(base,vUv);
        // The stored depth already uses the renderer's logarithmic encoding.
        gl_FragDepth=texture2D(z,vUv).r;
      }`,
  })
  const quad = new FullScreenQuad(material)
  city.traverse((o) => {
    o.layers.enable(fixed)
    o.layers.enable(inside)
    o.layers.enable(outsideGlass)
  })
  for (const obj of dynamic) activeGeometry(obj)
  ship.traverse((o) => {
    o.layers.disable(fixed)
    o.layers.enable(moving)
  })
  activeGeometry(ship.getObjectByName('starboard carriage')!)
  scene.traverse((o) => {
    if (o instanceof T.Light)
      for (const layer of [
        fixed,
        moving,
        inside,
        work,
        outsideGlass,
        insideGallery,
        trafficWarmLayer,
      ])
        o.layers.enable(layer)
  })
  const hall = city.getObjectByName('gallery')!
  hall.traverse((o) => {
    o.layers.disable(outsideGlass)
    o.layers.enable(insideGallery)
  })
  // The fill lights attached to the character are local to the gallery.
  // Keep their variants out of the exterior pass, including in the hangar.
  player.traverse((o) => o.layers.disable(outsideGlass))
  function registerPlayer(o: T.Object3D) {
    o.layers.enable(insideGallery)
  }
  const rect = new T.Vector4()
  function renderGallery(
    renderer: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    buffer: T.WebGLRenderTarget,
    crop: T.Matrix4,
  ) {
    const projection = crop.elements
    const x0 = Math.max(
      0,
      Math.floor(
        (1 - (1 + projection[12]) / projection[0]) * 0.5 * buffer.width,
      ),
    )
    const y0 = Math.max(
      0,
      Math.floor(
        (1 - (1 + projection[13]) / projection[5]) * 0.5 * buffer.height,
      ),
    )
    const x1 = Math.min(
      buffer.width,
      Math.ceil(
        (1 + (1 - projection[12]) / projection[0]) * 0.5 * buffer.width,
      ),
    )
    const y1 = Math.min(
      buffer.height,
      Math.ceil(
        (1 + (1 - projection[13]) / projection[5]) * 0.5 * buffer.height,
      ),
    )
    const previousMask = camera.layers.mask,
      previousBackground = scene.background,
      auto = renderer.autoClear,
      test = buffer.scissorTest
    rect.copy(buffer.scissor)
    // Keep a single HDR colour/depth pair. No resampling or read-back.
    // Logarithmic depth otherwise shades even large occluded hull surfaces.
    renderer.setRenderTarget(buffer)
    renderer.clear()
    renderer.autoClear = false
    try {
      buffer.scissorTest = true
      buffer.scissor.set(x0, y0, x1 - x0, y1 - y0)
      renderer.setRenderTarget(buffer)
      camera.layers.set(outsideGlass)
      renderer.render(scene, camera)
      buffer.scissorTest = false
      renderer.setRenderTarget(buffer)
      scene.background = null
      player.traverse(registerPlayer)
      camera.layers.set(insideGallery)
      renderer.render(scene, camera)
    } finally {
      buffer.scissorTest = test
      buffer.scissor.copy(rect)
      renderer.setRenderTarget(buffer)
      renderer.autoClear = auto
      camera.layers.mask = previousMask
      scene.background = previousBackground
    }
  }
  const matrix = new T.Matrix4(),
    prior = new T.Matrix4(),
    projection = new T.Matrix4()
  let state = '',
    stable = 0
  let reused = false
  function render(
    renderer: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    buffer: T.WebGLRenderTarget,
    key: string,
  ) {
    reused = false
    matrix.multiplyMatrices(camera.matrixWorldInverse, city.matrix)
    const different =
      key !== state ||
      cache.width !== buffer.width ||
      cache.height !== buffer.height ||
      !projection.equals(camera.projectionMatrix) ||
      matrix.elements.some((x, i) => Math.abs(x - prior.elements[i]) > 1e-6)
    if (!key || different) {
      stable = 0
      state = key
      prior.copy(matrix)
      projection.copy(camera.projectionMatrix)
      if (key) cache.setSize(buffer.width, buffer.height)
      return false
    }
    // Avoid paying for a second pass during drags or moving camera shots.
    if (++stable < 3) return false
    const oldMask = camera.layers.mask,
      background = scene.background,
      auto = renderer.autoClear
    try {
      if (stable === 3) {
        camera.layers.set(key === 'inside' ? inside : fixed)
        renderer.setRenderTarget(cache)
        renderer.render(scene, camera)
      } else reused = true
      renderer.setRenderTarget(buffer)
      quad.render(renderer)
      renderer.autoClear = false
      scene.background = null
      camera.layers.set(key === 'inside' ? work : moving)
      renderer.render(scene, camera)
    } finally {
      renderer.autoClear = auto
      scene.background = background
      camera.layers.mask = oldMask
    }
    return true
  }
  return {
    render,
    renderGallery,
    get reused() {
      return reused
    },
    invalidate() {
      state = ''
      stable = 0
      reused = false
    },
    dispose() {
      cache.dispose()
      material.dispose()
      quad.dispose()
    },
  }
}

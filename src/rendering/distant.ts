import * as T from 'three'
import { captureScene } from './passes.ts'
import { coverageTest, ViewPadding } from './visibility.ts'

// A perspective colour layer for distant geometry only. The material
// projects directions through clip, leaving foreground depth untouched.
// The owner decides when changes to lights or actors invalidate the layer.
export function distantPass(
  renderer: T.WebGLRenderer,
  limits: {
    near: number
    far: number
    pixels: number
    maxTravel: number
    maxSide?: number
  },
  sky: Pick<T.ShaderMaterialParameters, 'fragmentShader' | 'uniforms'> = {},
) {
  const lens = new T.PerspectiveCamera(60, 1, limits.near, limits.far)
  const cap = Math.min(limits.maxSide ?? 4096, renderer.capabilities.maxTextureSize)
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1, { type: hdr ? T.HalfFloatType : T.UnsignedByteType })
  const clip = new T.Matrix4(),
    basis = new T.Quaternion()
  const lastFrame = new T.Matrix4(),
    lastEye = new T.Vector3(),
    eye = new T.Vector3()
  const padding = new ViewPadding()
  const covered = coverageTest()
  const identity = new T.Matrix4()
  let valid = false,
    direct: T.Camera | undefined
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      ...sky.uniforms,
      farFrame: { value: target.texture },
      toFrame: { value: clip },
      directView: { value: false },
    },
    vertexShader: `varying vec3 ray; varying vec3 anchor; uniform mat4 toFrame;
      void main(){
        ray=position;
        vec4 p=toFrame*vec4(ray,0.);
        anchor=vec3(.5*(p.xy+p.w),p.w);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:
      sky.fragmentShader ??
      `varying vec3 anchor;
      uniform bool directView;
      uniform sampler2D farFrame;
      void main(){
        if(!directView) discard;
        gl_FragColor = texture2DProj(farFrame,anchor);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  // Draw behind opaque geometry without replacing its depth. A custom
  // fragment may supply a reflection probe when directView is false.
  const backdrop = new T.Mesh(new T.SphereGeometry(1, 32, 16), material)
  backdrop.frustumCulled = false
  backdrop.renderOrder = 2
  backdrop.onBeforeRender = (_renderer, _scene, camera) => {
    material.uniforms.directView.value = valid && camera === direct
    material.uniformsNeedUpdate = true
  }
  material.addEventListener('dispose', () => {
    valid = false
    target.dispose()
  })

  function render(
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    sceneWidth = renderer.domElement.width,
    prepare?: (eye: T.Vector3) => void,
    frame = identity,
    anticipate = true,
  ) {
    direct = camera
    camera.updateWorldMatrix(true, false)
    eye.setFromMatrixPosition(camera.matrixWorld)
    padding.track(camera)
    const aspect = camera.aspect
    const w = Math.max(
      1,
      Math.round(Math.min(cap, cap * aspect, Math.sqrt(limits.pixels * aspect), sceneWidth / 0.88)),
    )
    const height = Math.max(1, Math.round(w / aspect))
    if (
      valid &&
      w === target.width &&
      height === target.height &&
      lastFrame.equals(frame) &&
      lens.aspect === aspect &&
      Math.abs(lens.fov - camera.fov) <= 1.25 &&
      lens.zoom === camera.zoom * 0.86 &&
      lastEye.distanceToSquared(eye) <= limits.maxTravel ** 2 &&
      covered(clip, camera)
    )
      return false

    valid = false
    target.setSize(w, height)
    lens.position.copy(eye).applyMatrix4(frame)
    camera.getWorldQuaternion(lens.quaternion)
    lens.quaternion.premultiply(basis.setFromRotationMatrix(frame))
    lens.fov = camera.fov
    lens.aspect = aspect
    lens.zoom = camera.zoom * 0.86
    lens.updateProjectionMatrix()
    padding.project(camera, lens, 0.86, false, anticipate)
    lens.updateMatrixWorld()
    prepare?.(lens.position)
    captureScene(renderer, target, scene, lens)
    clip.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse).multiply(frame)
    lastFrame.copy(frame)
    lastEye.copy(eye)
    valid = true
    return true
  }
  return {
    backdrop,
    clip,
    texture: target.texture,
    render,
    invalidate() {
      valid = false
    },
    dispose() {
      backdrop.removeFromParent()
      backdrop.geometry.dispose()
      material.dispose()
    },
  }
}

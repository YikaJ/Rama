import * as T from 'three'
import type { Quality } from '../quality'
import { mesh } from './kit'

// Keep a separate depth range for the whole 60 km cylinder. Interiors and
// mirrors can still use the shared reflection probe. For the direct view,
// render the real city from the current position and reproject the margin
// while the player turns. No per-frame building pass for a stationary eye.
export function horizon(
  renderer: T.WebGLRenderer,
  city: T.Scene,
  root: T.Group,
  cube: T.CubeTexture,
  quality: Quality,
) {
  const far = new T.PerspectiveCamera(60, 1, 22, 79500)
  const cap = { ultra: 3072, veryHigh: 2784, high: 2304, medium: 1776, low: 1056 }[quality]
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1, { type: hdr ? T.HalfFloatType : T.UnsignedByteType })
  const clip = new T.Matrix4(),
    corners = new T.Matrix4(),
    v = new T.Vector4()
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      cylinderSky: { value: cube },
      farFrame: { value: target.texture },
      toFrame: { value: clip },
      directView: { value: false },
      elevated: { value: false },
    },
    vertexShader: `varying vec3 ray; varying vec3 anchor; uniform mat4 toFrame;
      void main(){
        ray=position;
        vec4 p=toFrame*vec4(ray,0.);
        anchor=vec3(.5*(p.xy+p.w),p.w);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader: `uniform samplerCube cylinderSky;
      uniform sampler2D farFrame;
      uniform bool directView;
      uniform bool elevated;
      varying vec3 ray;
      varying vec3 anchor;
      void main(){
        vec3 d=normalize(ray);
        vec3 district=directView ? texture2DProj(farFrame,anchor).rgb : textureCube(cylinderSky,d).rgb;
        // A shallow moist layer over the park. Only near-horizontal rays
        // traverse the entire layer. Falloff keeps the opposite shore visible.
        float altitude=max(0.,cameraPosition.y);
        float depth=.078+.77*exp(-max(0.,d.y)*9.34)*exp(-altitude*.0093);
        if(elevated)depth*=.36+.64*smoothstep(.0,.26,d.y);
        district=mix(vec3(luminance(district)),district,.818);
        float light=max(0.,dot(d,normalize(vec3(-.326,.517,-1.))));
        vec3 air=mix(vec3(.288,.437,.547),vec3(.72,.694,.596),pow(light,11.));
        vec3 sky=mix(district,air,.79*depth);
        sky+=vec3(1.,.763,.517)*(.064*pow(light,15.)+.16*pow(light,82.)+.57*pow(light,761.));
        float axis=abs(d.x)/max(.0001,d.y);
        sky+=smoothstep(.346,.421,d.y)*vec3(.36,.329,.246)*exp(-axis*14.);
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const shell = mesh(root, new T.SphereGeometry(1700, 32, 16), material)
  shell.frustumCulled = false
  // Render after solids, before transparency. Early depth rejects any
  // covered sky fragments inside the hall.
  shell.renderOrder = 2
  let direct: T.Camera | undefined
  const basis = new T.Quaternion()
  shell.onBeforeRender = (_r, _world, camera) => {
    material.uniforms.directView.value = camera === direct
    material.uniformsNeedUpdate = true
  }
  function covered(camera: T.PerspectiveCamera) {
    if (
      !direct ||
      far.aspect !== camera.aspect ||
      Math.abs(far.fov - camera.fov) > 1.25 ||
      far.position.distanceToSquared(camera.position) > 0.19
    )
      return false
    corners.multiplyMatrices(clip, camera.matrixWorld).multiply(camera.projectionMatrixInverse)
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        v.set(x, y, 1, 1).applyMatrix4(corners)
        if (Math.max(Math.abs(v.x), Math.abs(v.y)) > v.w * 0.988) return false
      }
    return true
  }
  const lastFrame = new T.Matrix4()
  return (camera: T.PerspectiveCamera, frame?: T.Matrix4) => {
    material.uniforms.elevated.value = !!frame
    shell.position.copy(camera.position)
    camera.updateMatrixWorld()
    const aspect = camera.aspect
    const w = Math.round(Math.min(cap, Math.max(320, renderer.domElement.width) * 1.16))
    const height = Math.round(w / aspect)
    if (
      w === target.width &&
      height === target.height &&
      (frame
        ? lastFrame.equals(frame) && camera.matrixWorld.equals(corners) && camera.fov === far.fov
        : covered(camera))
    ) {
      direct = camera
      return
    }
    direct = camera
    target.setSize(w, height)
    far.position.copy(camera.position)
    far.quaternion.copy(camera.quaternion)
    if (frame) {
      lastFrame.copy(frame)
      corners.copy(camera.matrixWorld)
      far.position.applyMatrix4(frame)
      far.quaternion.premultiply(basis.setFromRotationMatrix(frame))
    }
    far.fov = camera.fov
    far.aspect = aspect
    far.zoom = camera.zoom * 0.88
    far.updateProjectionMatrix()
    far.updateMatrixWorld()
    clip.multiplyMatrices(far.projectionMatrix, far.matrixWorldInverse)
    if (frame) clip.multiply(frame)
    const current = renderer.getRenderTarget()
    const redrawShadow = renderer.shadowMap.needsUpdate
    try {
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(city, far)
    } finally {
      renderer.setRenderTarget(current)
      renderer.shadowMap.needsUpdate = redrawShadow
    }
  }
}

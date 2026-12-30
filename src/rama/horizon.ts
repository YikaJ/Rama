import * as T from 'three'
import { profiles, type Quality } from '../quality'
import { mesh } from './kit'
import type { Cylinder } from './hull'
import type { Daylight } from './daylight'
import { parkToShip } from './rail/track'

// Keep a separate depth range for the whole 60 km cylinder. Interiors and
// mirrors can still use the shared reflection probe. For the direct view,
// render the real city from the current position and reproject the margin
// while the player turns. No per-frame building pass for a stationary eye.
export function horizon(
  renderer: T.WebGLRenderer,
  city: Cylinder,
  root: T.Group,
  cube: T.CubeTexture,
  quality: Quality,
) {
  const far = new T.PerspectiveCamera(60, 1, 22, 79500)
  const cap = Math.min(4096, renderer.capabilities.maxTextureSize)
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
      beam: { value: new T.Color() },
      haze: { value: new T.Color() },
      lightDir: { value: new T.Vector3() },
      fill: { value: 1 },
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
      uniform vec3 haze,beam,lightDir;
      uniform float fill;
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
        if(!directView)district*=mix(haze,vec3(1.),.32)*fill;
        float light=max(0.,dot(d,lightDir));
        vec3 air=mix(haze*.53,haze*.72+beam*.23,pow(light,11.));
        vec3 sky=mix(district,air,.79*depth);
        sky+=beam*(.058*pow(light,15.)+.142*pow(light,82.)+.43*pow(light,761.));
        float axis=abs(d.x)/max(.0001,d.y);
        sky+=smoothstep(.354,.383,d.y)*beam*(.32*exp(-axis*14.)+1.6*exp(-axis*axis*4200.));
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
      lastEye.distanceToSquared(camera.position) > 0.81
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
  const previousRay = new T.Vector3(),
    pan = new T.Vector3()
  const lastFrame = new T.Matrix4(),
    lastEye = new T.Vector3()
  const districts: T.Object3D[] = []
  city.traverse((obj) => {
    if (obj.userData.zone) districts.push(obj)
  })
  let previous: Daylight | undefined
  return (
    camera: T.PerspectiveCamera,
    light: Daylight,
    frame = parkToShip,
    sceneWidth = renderer.domElement.width,
    time = 0,
    elevated = false,
  ) => {
    const u = material.uniforms
    u.beam.value.copy(light.beam).multiplyScalar(0.08 + light.power)
    u.haze.value.copy(light.haze)
    u.lightDir.value.copy(light.direction)
    u.fill.value = light.fill
    const relight = !previous || Math.abs(previous.hour - light.hour) > 0.035
    material.uniforms.elevated.value = elevated
    shell.position.copy(camera.position)
    camera.updateMatrixWorld()
    pan.copy(previousRay).transformDirection(camera.matrixWorldInverse)
    camera.getWorldDirection(previousRay)
    const aspect = camera.aspect
    // Bound the padded city projection by its share of the scene budget.
    const w = Math.max(
      1,
      Math.round(
        Math.min(
          cap,
          cap * aspect,
          Math.sqrt(profiles[quality].pixels * 0.75 * aspect),
          sceneWidth / 0.88,
        ),
      ),
    )
    const height = Math.max(1, Math.round(w / aspect))
    if (
      !relight &&
      w === target.width &&
      height === target.height &&
      lastFrame.equals(frame) &&
      covered(camera)
    ) {
      direct = camera
      return false
    }
    previous = light
    city.irradiate(light)
    direct = camera
    target.setSize(w, height)
    far.position.copy(camera.position)
    far.quaternion.copy(camera.quaternion)
    lastFrame.copy(frame)
    lastEye.copy(camera.position)
    far.position.applyMatrix4(frame)
    far.quaternion.premultiply(basis.setFromRotationMatrix(frame))
    // The rider can be anywhere in the cylinder. Activate small buildings
    // around the actual eye instead of leaving them at the original park.
    for (const tile of districts)
      tile.visible = tile.userData.zone.distanceToSquared(far.position) < 8300 ** 2
    city.transit(time, far.position)
    far.fov = camera.fov
    far.aspect = aspect
    far.zoom = camera.zoom * 0.86
    far.updateProjectionMatrix()
    if (!elevated && pan.z < -0.9) {
      // Bias the guard band in the direction of the last turn. The
      // unpadded camera still fits, even on a sudden reversal. The
      // corner test above is authoritative for reuse, not a frame timer.
      const p = far.projectionMatrix.elements
      p[8] = T.MathUtils.clamp(-pan.x * p[0] * 3.5, -0.104, 0.104)
      p[9] = T.MathUtils.clamp(-pan.y * p[5] * 3.5, -0.104, 0.104)
      far.projectionMatrixInverse.copy(far.projectionMatrix).invert()
    }
    far.updateMatrixWorld()
    clip.multiplyMatrices(far.projectionMatrix, far.matrixWorldInverse)
    clip.multiply(frame)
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
    return true
  }
}

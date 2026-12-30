import * as T from 'three'
import { profiles, type Quality } from '../quality'
import { distantPass } from '../rendering/distant'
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
  const far = distantPass(
    renderer,
    { near: 22, far: 79500, pixels: profiles[quality].pixels * 0.75, maxTravel: 0.9 },
    {
      uniforms: {
        cylinderSky: { value: cube },
        elevated: { value: false },
        beam: { value: new T.Color() },
        haze: { value: new T.Color() },
        lightDir: { value: new T.Vector3() },
        fill: { value: 1 },
      },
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
    },
  )
  root.add(far.backdrop)
  const material = far.backdrop.material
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
    if (relight) far.invalidate()
    const redrawn = far.render(
      city,
      camera,
      sceneWidth,
      (eye) => {
        city.irradiate(light)
        for (const tile of districts) tile.visible = tile.userData.zone.distanceToSquared(eye) < 8300 ** 2
        city.transit(time, eye)
      },
      frame,
      !elevated,
    )
    if (redrawn) previous = light
    return redrawn
  }
}

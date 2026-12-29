import * as T from 'three'
import type { Quality } from '../quality'

// The park shadow follows the actor at centimetre precision. Keep a second,
// cached projection for the district, refreshing only as the louvres turn.
export function districtShade(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  zone: T.Group,
  quality: Quality,
) {
  const res = quality === 'low' ? 1280 : quality === 'medium' ? 1792 : 3072
  const clip = new T.OrthographicCamera(-960, 960, 900, -900, 12, 2710)
  clip.layers.set(4)
  const target = new T.WebGLRenderTarget(res, res, {
    depthTexture: new T.DepthTexture(res, res),
    format: T.RedFormat,
  })
  const depth = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
  const vp = new T.Matrix4(),
    last = new T.Vector3()
  zone.traverse((o) => {
    if (
      o instanceof T.Mesh &&
      !Array.isArray(o.material) &&
      !o.material.transparent &&
      o.material.alphaTest === 0
    )
      o.layers.enable(4)
  })
  function align(direction: T.Vector3) {
    if (last.distanceToSquared(direction) < 0.000064) return
    last.copy(direction)
    clip.position.copy(direction).setLength(1370)
    clip.lookAt(0, 0, 0)
    clip.updateMatrixWorld()
    vp.multiplyMatrices(clip.projectionMatrix, clip.matrixWorldInverse)
    const active = renderer.getRenderTarget(),
      previous = scene.overrideMaterial
    const dirty = renderer.shadowMap.needsUpdate
    try {
      renderer.shadowMap.needsUpdate = false
      scene.overrideMaterial = depth
      renderer.setRenderTarget(target)
      renderer.render(scene, clip)
    } finally {
      renderer.setRenderTarget(active)
      renderer.shadowMap.needsUpdate = dirty
      scene.overrideMaterial = previous
    }
  }
  return {
    align,
    uniforms: {
      districtDepth: { value: target.depthTexture },
      districtVP: { value: vp },
      districtPixel: { value: 1 / res },
    },
  }
}

export const districtGLSL = `
uniform sampler2D districtDepth;
uniform mat4 districtVP;
uniform float districtPixel;
float atStreet(vec3 p){
  vec3 proj=(districtVP*vec4(p,1.)).xyz*.5+.5;
  float lit=0.;
  vec2 uv=proj.xy/districtPixel-.5;
  vec2 tile=(floor(uv)+.5)*districtPixel,f=fract(uv);
  for(int i=0;i<4;i++){
    vec2 offset=vec2(i%2,i/2);
    float sampleZ=texture2D(districtDepth,tile+offset*districtPixel).r;
    vec2 weight=mix(1.-f,f,offset);
    lit+=weight.x*weight.y*step(proj.z-.00022,sampleZ);
  }
  return lit;
}`

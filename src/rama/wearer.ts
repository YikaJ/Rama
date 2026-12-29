import * as T from 'three'
import { mannequin } from '../models/mannequin'
import { irradianceGLSL } from '../lighting/transport'
import { sunGLSL, type Uniforms } from '../lighting/surfaces'
import { beamGLSL } from '../lighting/beam'
import { group } from './kit'

// Mount the complete boarding rig in world coordinates. It is visible to the
// main camera and moving mirror only, never baked into the static light.
export async function parkActor(renderer: T.WebGLRenderer, room: T.Scene, u: Uniforms) {
  const actor = mannequin()
  const mount = group(room)
  mount.matrixAutoUpdate = false
  mount.matrix.copy(u.toSite.value)
  mount.updateWorldMatrix(true, false)
  await actor.mount(mount)
  actor.root.traverse((m) => {
    m.layers.set(2)
    if (!(m instanceof T.SkinnedMesh)) return
    const material = m.material as T.MeshStandardMaterial
    // Preserve the white suit, dark joints, skin weights and fade of the
    // shared third-person model. Only replace the indoor lighting terms.
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u)
      shader.fragmentShader =
        'uniform mat4 toSite;uniform vec3 solarPower;uniform samplerCube localSpecular;\n' +
        irradianceGLSL +
        sunGLSL +
        beamGLSL +
        '\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 actorP=(toSite*vec4(cameraPosition-transpose(mat3(viewMatrix))*vViewPosition,1.)).xyz;
        float interior=(1.-smoothstep(12.38,13.28,actorP.z))*smoothstep(-10.42,-9.86,actorP.z)*(1.-smoothstep(9.74,10.1,abs(actorP.x)));
        if (interior>.0) {
           vec3 n=normalize(mat3(toSite)*transpose(mat3(viewMatrix))*normal);
           vec3 incident=sampleProbes(actorP,n);
           vec3 sun=solarPower*max(.0,dot(n,solarDir))*sunVisibility(actorP,n);
           if(lamp>0.)incident+=giGain*lampBounce(actorP,n);
           vec3 viewNormal=transpose(mat3(viewMatrix))*normal;
           vec3 reflected=textureLod(localSpecular,reflect(-transpose(mat3(viewMatrix))*normalize(vViewPosition),viewNormal),4.2).rgb;
           vec3 result=diffuseColor.rgb*(incident*1.19+sun/(1.+sun*.59))+.045*min(reflected,vec3(2.2));
           outgoingLight=mix(outgoingLight,result,interior);
        }
        if(interior<1.){
           // The polymer is almost neutral. Keep a trace of the reflected
           // lawn but let the much larger sky hemisphere fill its reverse.
           vec3 wn=transpose(mat3(viewMatrix))*normal;
           vec3 bounce=mix(vec3(luminance(outgoingLight)),outgoingLight,.55);
           float fresnel=pow(1.-max(.0,dot(normal,normalize(vViewPosition))),3.);
           float sky=.115+.076*wn.y+.102*fresnel;
           vec3 fill=diffuseColor.rgb*sky*vec3(1.02,1.02,1.13);
           outgoingLight=mix(bounce+fill,outgoingLight,interior);
        }
        #include <opaque_fragment>`,
        )
    }
  })
  const sun = new T.OrthographicCamera(-1.46, 1.46, 1.46, -1.46, 0.1, 11.5)
  sun.layers.set(2)
  const shadow = new T.WebGLRenderTarget(512, 512, { depthTexture: new T.DepthTexture(512, 512) })
  const caster = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide })
  const center = new T.Vector3(),
    right = new T.Vector3()
  const incoming = u.solarDir.value.clone().transformDirection(room.matrixWorld)
  u.wearerDepth.value = shadow.depthTexture
  function light(camera: T.PerspectiveCamera, direction = incoming) {
    actor.root.updateWorldMatrix(true, true)
    center.copy(actor.root.position)
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    u.sourceShoulder.value.copy(center).addScaledVector(right, 0.31)
    u.sourceShoulder.value.y += 1.436
    center.y += 0.91
    sun.position.copy(center).addScaledVector(direction, 5.3)
    sun.lookAt(center)
    sun.updateMatrixWorld()
    u.wearerVP.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
    u.casts.value = 1
    const original = room.overrideMaterial,
      target = renderer.getRenderTarget()
    try {
      actor.shadow.visible = false
      room.overrideMaterial = caster
      renderer.setRenderTarget(shadow)
      renderer.render(room, sun)
    } finally {
      renderer.setRenderTarget(target)
      room.overrideMaterial = original
      actor.shadow.visible = true
    }
  }
  const forward = new T.Vector3()
  const gaze = ['neck_01', 'Head'].map((id) => actor.root.getObjectByName(id)!)
  const base = gaze.map((b) => b.quaternion.clone())
  let pitch = 0
  // An additive gaze, restored before the next mixer sample even if the
  // idle clip happens to repeat exactly the same quaternion.
  function relax() {
    gaze.forEach((b, i) => b.quaternion.copy(base[i]))
  }
  function look(camera: T.PerspectiveCamera, dt: number, watching = false) {
    camera.getWorldDirection(forward)
    const facing =
      -Math.sin(actor.root.rotation.y) * forward.x - Math.cos(actor.root.rotation.y) * forward.z
    const tilt = Math.asin(T.MathUtils.clamp(forward.y, -1, 1))
    const target = watching ? 0.46 : tilt * 0.64 * T.MathUtils.smoothstep(facing, -0.11, 0.36)
    pitch = T.MathUtils.damp(pitch, T.MathUtils.clamp(target, -0.38, 0.63), 5.1, dt)
    gaze.forEach((b, i) => {
      base[i].copy(b.quaternion)
      b.rotateX(-pitch * (i ? 0.61 : 0.39))
    })
  }
  return { actor, light, look, relax }
}

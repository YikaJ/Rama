import { districtGLSL, type districtShade } from './district'
import * as T from 'three'
import { irradianceGLSL, irradianceUniforms, type Bake } from './transport'
import { beamGLSL } from './beam'
import { wearerShade } from './wearerShade'
import type { Uniforms } from './surfaces'

// Install transport on existing PBR and Lambert materials. Preserve their
// normal maps, alpha clipping, animation, BRDF and directional shadows.
export function siteLight(
  root: T.Group,
  bake: Bake,
  shade: ReturnType<typeof districtShade>,
  beam?: Uniforms,
) {
  const u = irradianceUniforms(bake)
  const sunScale = { value: new T.Color() }
  const { width, height, charts } = bake.atlas
  const rects = charts
    .map((c) => {
      const { p, size } = bake.scene.solids[c.block]
      return {
        h: p[1] + size[1] * 0.5,
        area: new T.Vector4(p[0] - size[0] * 0.5, p[2] - size[2] * 0.5, 1 / size[0], 1 / size[2]),
        box: new T.Vector4(
          (c.x + 0.5) / width,
          (c.y + 0.5) / height,
          (c.w - 1) / width,
          (c.h - 1) / height,
        ),
      }
    })
    .sort((a, b) => b.h - a.h)
  const header = `varying vec3 gmP;
 uniform vec3 sunScale;
 uniform vec4 deckArea[${rects.length}],deckUV[${rects.length}];
 ${irradianceGLSL}
 ${districtGLSL}
 ${beam ? 'uniform mat4 toSite; uniform vec3 solarDir;' + beamGLSL + wearerShade : ''}
 vec3 incidentAt(vec3 p,vec3 n){
   if(n.y>.84&&p.y<1.42){
     for(int i=0;i<${rects.length};i++){
        vec2 raw=(p.xz-deckArea[i].xy)*deckArea[i].zw;
        if(max(abs(raw.x-.5),abs(raw.y-.5))<=.5)
          return unpackGI(texture2D(giMap,deckUV[i].xy+raw*deckUV[i].zw));
     }
   }
   return sampleProbes(p,n);
 }`
  const touched = new Set<T.Material>()
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const m = o.material
    if (touched.has(m) || !(m instanceof T.MeshStandardMaterial || m instanceof T.MeshLambertMaterial))
      return
    if (m.transparent || m.alphaTest > 0) return
    touched.add(m)
    const before = m.onBeforeCompile
    const key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-outdoor-' + !!beam
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m, shader, renderer)
      Object.assign(shader.uniforms, beam, u, shade.uniforms, {
        sunScale,
        deckArea: { value: rects.map((v) => v.area) },
        deckUV: { value: rects.map((v) => v.box) },
      })
      shader.vertexShader =
        'varying vec3 gmP;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        vec4 gmSource=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          gmSource=instanceMatrix*gmSource;
        #endif
        gmP=(modelMatrix*gmSource).xyz;
        #include <project_vertex>
     `,
        )
      shader.fragmentShader =
        header +
        '\n' +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `
         vec3 gmNormal=inverseTransformDirection(normal,viewMatrix);
         float street=smoothstep(47.,95.,max(abs(gmP.x),abs(gmP.z)));
         if(street>0.){
            float gmSun=mix(1.,atStreet(gmP+gmNormal*.42),street);
            reflectedLight.directDiffuse*=gmSun;
            reflectedLight.directSpecular*=gmSun;
            irradiance*=.6+.4*gmSun;
         }
         vec3 gmUv=(gmP-giOrigin)/giPitch;
         vec3 gmBounds=min(gmUv,giSize-1.-gmUv);
         float inside=smoothstep(-.65,.36,min(gmBounds.x,min(gmBounds.y,gmBounds.z)));
         if(inside>.0){
            irradiance=mix(irradiance,PI*incidentAt(gmP,gmNormal)*sunScale,inside);
            #if defined(USE_ENVMAP) && defined(STANDARD)
             iblIrradiance*=1.-.76*inside;
            #endif
         }
         ${
           beam
             ? `
          float gmShade=bodyVisibility(gmP);
          reflectedLight.directDiffuse*=gmShade;
          reflectedLight.directSpecular*=gmShade;
          if(lamp>0.){
            vec3 point=(toSite*vec4(gmP,1.)).xyz;
            vec3 nrm=mat3(toSite)*gmNormal;
            vec3 add=vec3(13.7,15.7,17.9)*litByLamp(point,nrm)*max(0.,dot(nrm,normalize(beamOrigin-point)));
            irradiance+=PI*(add+giGain*lampBounce(point,nrm));
          }`
             : ''
         }
         #include <lights_fragment_end>`,
        )
    }
    m.needsUpdate = true
  })
  return (gi: boolean, scale: number, daylight: T.Color) => {
    u.giGain.value = Number(gi)
    sunScale.value.copy(daylight).multiplyScalar(scale)
  }
}

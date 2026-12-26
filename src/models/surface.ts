import * as T from 'three'
import { random } from './structure'
// Close-range finishes for the walkable set and pressure suit, in metres.
export function finishSurface(
  material: T.MeshStandardMaterial,
  grain: number,
  wear: number,
) {
  const n = 512,
    c = document.createElement('canvas'),
    r = random(118)
  c.width = c.height = n
  const ctx = c.getContext('2d')!,
    d = ctx.createImageData(n, n)
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 130 + (r() - 0.5) * 116
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v
    d.data[i + 3] = 255
  }
  ctx.putImageData(d, 0, 0)
  for (let j = 0; j < 1200; j++) {
    ctx.fillStyle = r() < 0.5 ? '#23262a53' : '#eff6f550'
    ctx.fillRect(r() * n, r() * n, r() ** 6 * 52 + 1, 1.2)
  }
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  material.onBeforeCompile = (shader) => {
    shader.uniforms.noiseSurface = { value: map }
    shader.uniforms.grain = { value: grain }
    shader.uniforms.wear = { value: wear }
    const varying = 'varying vec3 vLocal;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   vLocal=position;
   #ifdef USE_INSTANCING
     vLocal=(instanceMatrix*vec4(position,1.)).xyz;
   #endif
   `,
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D noiseSurface;uniform float grain,wear;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec2 q=(vLocal.xz+vLocal.y*vec2(.84,.67))*grain;
    float scuff=(texture2D(noiseSurface,q).r-.51)+.56*(texture2D(noiseSurface,q*.15).r-.51);
    float seam=abs(fract((vLocal.y+vLocal.z)*1.64)-.5);
    diffuseColor.rgb*=clamp(1.+scuff*wear,.28,1.45)*(.84+.16*smoothstep(.0,.005,seam));
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+scuff*wear*.5,.15,.94);`,
        )
  }
}

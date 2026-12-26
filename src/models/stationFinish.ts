import * as T from 'three'
import { m, hullAtlas } from './parts'
import { skins } from './structure'

const cache = new WeakMap<T.Material, T.MeshLambertMaterial>()
const cladding = new Set<T.Material>(Object.values(m))

// A distant surface does not warrant multiple triplanar, roughness, normal
// and reflection lookups. Preserve the original paint and use one atlas tap
// on the dominant face. The close-up shell keeps its authored PBR pipeline.
export function stationFinish(source: T.Material) {
  if (!(source instanceof T.MeshStandardMaterial)) return source
  const cached = cache.get(source)
  if (cached) return cached
  const mat = new T.MeshLambertMaterial({
    color: source.color.clone().multiplyScalar(1 - 0.48 * source.metalness),
    vertexColors: source.vertexColors,
    side: source.side,
    wireframe: source.wireframe,
    transparent: source.transparent,
    opacity: source.opacity,
    depthWrite: source.depthWrite,
    map: source.map,
    alphaTest: source.alphaTest,
    emissive: source.emissive,
    emissiveMap: source.emissiveMap,
    emissiveIntensity: source.emissiveIntensity,
  })
  // Lambert omits environment reflections. Keep indirect cool-white deck
  // light even under an opaque roof, without a second texture projection.
  if (source.emissiveMap) {
    // The retained window ribbons use their own UV projection.
    mat.onBeforeCompile = source.onBeforeCompile
    mat.customProgramCacheKey = () => 'city-frontage'
  } else if (!source.map && !source.transparent && hullAtlas) {
    const steel = cladding.has(source) || source.vertexColors
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.sheet = { value: hullAtlas }
      shader.uniforms.tiling = { value: steel ? 0.033 : 0.12 }
      shader.vertexShader =
        'varying vec2 vSheet;uniform float tiling;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec3 local=position;
          vec3 axis=abs(normal);
          #ifdef USE_INSTANCING
            local=(instanceMatrix*vec4(position,1.)).xyz;
            axis=abs(mat3(instanceMatrix)*normal);
          #endif
          vSheet=(axis.x>axis.y&&axis.x>axis.z?local.zy:axis.y>axis.z?local.xz:local.xy)*tiling;
        `,
        )
      shader.fragmentShader =
        'varying vec2 vSheet;uniform sampler2D sheet;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          diffuseColor.rgb*=.46+.69*texture2D(sheet,vSheet).r;
        `,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `
          #include <emissivemap_fragment>
          // diffuseColor already contains the per-instance / per-vertex paint.
          vec3 albedo=max(diffuseColor.rgb,vec3(0.));
          vec3 facing=normalize(vViewPosition);
          vec3 worldN=inverseTransformDirection(normal,viewMatrix);
          vec3 reflection=inverseTransformDirection(reflect(-facing,normal),viewMatrix);
          float hemi=clamp(.56+.44*worldN.y,0.,1.);
          float grazing=pow(1.-clamp(dot(facing,normal),0.,1.),3.);
          float softbox=smoothstep(.55,.96,reflection.y)*.14+
            smoothstep(.84,.99,abs(dot(reflection,vec3(.39,.18,-.902))))*.21;
          totalEmissiveRadiance+=albedo*mix(vec3(.09,.115,.14),vec3(.19,.23,.27),hemi)
            +sqrt(albedo)*vec3(.07,.092,.123)
            +vec3(.68,.82,1.)*(.004+.021*grazing+softbox*(.2+.8*grazing));
        `,
          )
    }
    mat.customProgramCacheKey = () => 'city-sheet'
  }
  cache.set(source, mat)
  skins.add(mat)
  source.addEventListener('dispose', () => {
    cache.delete(source)
    skins.delete(mat)
    mat.dispose()
  })
  return mat
}

export function finishStructure(group: T.Object3D, except?: T.Object3D) {
  function visit(obj: T.Object3D) {
    if (obj === except || obj.name === 'loader' || obj.name === 'transfer car')
      return
    if (obj instanceof T.Mesh && !Array.isArray(obj.material)) {
      obj.material = stationFinish(obj.material)
      if (obj instanceof T.InstancedMesh || obj.material.isMeshBasicMaterial)
        obj.receiveShadow = false
    }
    for (const child of obj.children) visit(child)
  }
  visit(group)
}

export function hullFinish(ship: T.Group) {
  const entries: { part: T.Mesh; original: T.Material; paint: T.Material }[] =
    []
  ship.traverse((o) => {
    if (
      !(o instanceof T.Mesh) ||
      !(o.material instanceof T.MeshStandardMaterial)
    )
      return
    if (o.material instanceof T.MeshPhysicalMaterial || o.material.map) return
    entries.push({
      part: o,
      original: o.material,
      paint: stationFinish(o.material),
    })
  })
  let physical = true
  return (pixels: number) => {
    const next = pixels > (physical ? 500 : 630)
    if (next === physical) return
    physical = next
    for (const { part, original, paint } of entries)
      part.material = physical ? original : paint
  }
}

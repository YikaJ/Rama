import * as T from 'three'
import { asset } from '../scene/paths'
import { canvas, texture } from './kit'
import { random, tau } from './plan'

async function decode() {
  const plants: Record<string, T.BufferGeometry> = {}
  await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ]).then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(asset('/rama/park/grove.glb'))
    gltf.scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) plants[o.name] = o.geometry
    })
  })
  return plants
}
let cache: ReturnType<typeof decode> | undefined
export function plantsForScene() {
  return (cache ??= decode())
}

// Garden terraces and street medians occupy a few pixels in the distance.
// Reuse a projection of the actual crown there, including the skylight at
// each spray. Keep foreground trees fully three-dimensional.
export function leafCards(crown: T.BufferGeometry) {
  const c = canvas(256, 256),
    r = random(280)
  const { position, uv } = crown.attributes
  for (let i = 0; i < position.count; i += 2) {
    const u = 135 + 189 * position.getX(i),
      v = 7 + 266 * (1 - position.getY(i))
    const brightness = Math.round(73 + 107 * Math.sqrt(uv.getX(i)) + 57 * r() + 30 * position.getZ(i))
    c.beginPath()
    c.ellipse(u, v, 1.51 + r() * 2.27, 0.85 + r() * 1.47, r() * Math.PI, 0, tau)
    c.fillStyle = 'rgb(' + brightness + ',' + brightness + ',' + brightness + ')'
    c.fill()
  }
  const map = texture(c)
  map.anisotropy = 1
  const mat = new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: 0.38 })
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        `
      #include <normal_fragment_begin>
      normal=normalize(normal*.27+mat3(viewMatrix)*vec3(.0,.72,.0));
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight+=diffuseColor.rgb*.5;\n#include <opaque_fragment>',
      )
  }
  return mat
}

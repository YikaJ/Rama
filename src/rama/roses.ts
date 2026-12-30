import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch } from './kit'
import { windGLSL } from '../rendering/foliage'

// Use the world position of each vertex. Touching stems, leaves and
// flowers follow exactly the same displacement, including their bases.
export function inBreeze(material: T.Material, time: { value: number }) {
  material.onBeforeCompile = (s) => {
    s.uniforms.weather = time
    s.vertexShader =
      windGLSL +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 garden=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      float h=clamp(garden.y,0.,1.6);
      float wind=gustAt(garden);
      vec3 delta=h*h*(wind+.26*sin(weather*2.42+garden.x*2.8+garden.z))*vec3(.023,0.,.014);
      transformed+=vec3(dot(delta,instanceMatrix[0].xyz)/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),
                        dot(delta,instanceMatrix[1].xyz)/dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),
                        dot(delta,instanceMatrix[2].xyz)/dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz));
    `,
      )
  }
}

// A curved leaflet with a folded vein, tapered tip and a scanned cutout.
export function leaflets(leaf: { map: T.Texture; alphaMap: T.Texture }) {
  const g = new T.PlaneGeometry(1, 1, 2, 4)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const s = uv.getX(i) * 2 - 1,
      t = uv.getY(i)
    position.setXYZ(i, t, 0.185 * Math.sin(Math.PI * t) - 0.059 * Math.abs(s) - 0.083 * t * t, s * 0.254)
    uv.setXY(i, 0.251 + 0.089 * s, 0.595 + 0.392 * t)
  }
  g.computeVertexNormals()
  return new Batch(
    g,
    new T.MeshStandardMaterial({
      ...leaf,
      roughness: 0.71,
      alphaTest: 0.32,
      side: T.DoubleSide,
      emissive: 0x233414,
    }),
  )
}

// The blossoms laid at the grave come from the garden on the island.
export function roses() {
  const parts: T.BufferGeometry[] = []
  // Twisted cups open into progressively wider, recurved outer petals.
  for (let i = 0; i < 14; i++) {
    const g = new T.PlaneGeometry(1, 1, 4, 3)
    const { position, uv } = g.attributes
    const v = i / 14,
      a = i * 2.39996
    for (let j = 0; j < position.count; j++) {
      const u = uv.getX(j) * 2 - 1,
        t = uv.getY(j)
      const r = 0.005 + 0.028 * v + t * t * (0.012 + 0.073 * v)
      const h = t * (0.105 - 0.05 * v) - 0.017 * u * u * t - 0.019 * Math.pow(t, 5) * v
      position.setXYZ(
        j,
        r - 0.022 * u * u * t,
        h,
        u * (0.011 + 0.055 * v) * (0.45 + 0.67 * Math.sin(t * 2.14)),
      )
    }
    g.rotateY(a)
    g.computeVertexNormals()
    parts.push(g)
  }
  const mat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.79,
    emissive: 0x665644,
    vertexColors: true,
  })
  for (const [index, g] of parts.entries()) {
    const t = g.attributes.uv
    const colors = []
    for (let i = 0; i < t.count; i++) {
      const edge = 0.33 + 0.67 * t.getY(i) ** 0.69
      const heart = index / 14
      colors.push(edge, edge * (0.71 + 0.29 * heart), edge * (0.44 + 0.56 * heart))
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  }
  return new Batch(mergeGeometries(parts), mat)
}

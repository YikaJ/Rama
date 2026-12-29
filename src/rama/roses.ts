import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch } from './kit'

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
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.79, emissive: 0x453c32 })
  return new Batch(mergeGeometries(parts), mat)
}

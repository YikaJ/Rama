import {
  BufferGeometry,
  Mesh,
  Object3D,
  Material,
  Texture,
  InstancedMesh,
  InstancedBufferGeometry,
} from 'three'
import { skins } from '../models/structure'

// Only for an independently constructed group, never for a shared model clone.
export function releaseOwned(root: Object3D) {
  root.removeFromParent()
  const geometry = new Set<BufferGeometry>(),
    materials = new Set<Material>()
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return
    if (o instanceof InstancedMesh) o.dispose()
    geometry.add(o.geometry)
    for (const mat of Array.isArray(o.material) ? o.material : [o.material])
      if (mat.userData.ownedMap || mat.userData.ownedMaterial)
        materials.add(mat)
  })
  for (const g of geometry) g.dispose()
  for (const mat of materials) {
    const tex = (mat as Material & { map?: Texture }).map
    tex?.dispose()
    skins.delete(mat)
    mat.dispose()
  }
  root.clear()
}

export function geometryBudget(root: Object3D) {
  let bytes = 0,
    triangles = 0
  const seen = new Set<BufferGeometry>()
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return
    const geo: BufferGeometry = o.geometry
    const count =
      o instanceof InstancedMesh
        ? o.count
        : geo instanceof InstancedBufferGeometry &&
            Number.isFinite(geo.instanceCount)
          ? geo.instanceCount
          : 1
    triangles +=
      ((geo.index?.count ?? geo.attributes.position.count) / 3) * count
    if (o instanceof InstancedMesh)
      bytes +=
        o.instanceMatrix.array.byteLength +
        (o.instanceColor?.array.byteLength ?? 0)
    if (seen.has(geo)) return
    seen.add(geo)
    for (const a of Object.values(geo.attributes)) bytes += a.array.byteLength
    bytes += geo.index?.array.byteLength ?? 0
  })
  return { bytes, triangles }
}

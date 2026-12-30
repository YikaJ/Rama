import * as T from 'three'

// One instance buffer per material / primitive / visibility group.
export class Batch {
  private matrices: T.Matrix4[] = []
  private colors: T.Color[] = []
  private pose = new T.Object3D()
  private geometry: T.BufferGeometry
  private material: T.Material
  constructor(
    geometry: T.BufferGeometry = new T.BoxGeometry(),
    material: T.Material = new T.MeshLambertMaterial(),
  ) {
    this.geometry = geometry
    this.material = material
  }
  add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: T.ColorRepresentation,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    const obj = this.pose
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(rx, ry, rz, 'ZXY')
    obj.updateMatrix()
    this.matrices.push(obj.matrix.clone())
    this.colors.push(new T.Color(color))
  }
  build(parent: T.Object3D, shadows = false) {
    const m = new T.InstancedMesh(this.geometry, this.material, this.matrices.length)
    this.matrices.forEach((mat, i) => {
      m.setMatrixAt(i, mat)
      m.setColorAt(i, this.colors[i])
    })
    m.castShadow = m.receiveShadow = shadows
    parent.add(m)
    this.matrices = []
    this.colors = []
    return m
  }
  // One batch spanning the whole district intersects every frustum, even
  // from inside the hall. Keep the same instances in bounded, cullable sets.
  buildTiles(parent: T.Object3D, side: number, shadows = false) {
    if (!(side > 0)) throw new RangeError('Invalid tile size')
    const tiles = new Map<string, Batch>()
    this.matrices.forEach((mat, i) => {
      const x = Math.floor(mat.elements[12] / side)
      const z = Math.floor(mat.elements[14] / side)
      const key = x + ',' + z
      let part = tiles.get(key)
      if (!part) {
        part = new Batch(this.geometry, this.material)
        tiles.set(key, part)
      }
      part.matrices.push(mat)
      part.colors.push(this.colors[i])
    })
    this.matrices = []
    this.colors = []
    return Array.from(tiles.values(), (part) => part.build(parent, shadows))
  }
}
// A single range replaces the previous submission even if an invisible
// object skipped a render. Zero live entries never trigger a GPU upload.
export function uploadPrefix(attribute: T.InstancedBufferAttribute, count: number) {
  if (!Number.isInteger(count) || count < 0 || count > attribute.count)
    throw new RangeError('Instance count exceeds buffer capacity')
  attribute.clearUpdateRanges()
  if (!count) return
  attribute.addUpdateRange(0, count * attribute.itemSize)
  attribute.needsUpdate = true
}

export function uploadInstances(mesh: T.InstancedMesh, count = mesh.count) {
  uploadPrefix(mesh.instanceMatrix, count)
  if (mesh.instanceColor) uploadPrefix(mesh.instanceColor, count)
  mesh.count = count
  mesh.visible = count > 0
}

// A compact stream for interleaved records. Each record starts with a
// column-major matrix and linear RGB. Callers own any extra fields.
export function visibleInstances(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  material: T.Material,
  capacity: number,
) {
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  const poses = mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const colors = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  mesh.instanceColor = colors
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.visible = false
  mesh.count = 0
  parent.add(mesh)
  const matrix = poses.array,
    rgb = colors.array
  let n = 0
  function append(data: Float32Array, offset: number) {
    if (n >= capacity || offset < 0 || offset + 19 > data.length)
      throw new RangeError('Invalid instance record')
    const start = n * 16
    for (let i = 0; i < 16; i++) matrix[start + i] = data[offset + i]
    rgb[3 * n] = data[offset + 16]
    rgb[3 * n + 1] = data[offset + 17]
    rgb[3 * n + 2] = data[offset + 18]
    n++
  }
  function commit() {
    uploadInstances(mesh, n)
    n = 0
  }
  return { mesh, append, commit }
}

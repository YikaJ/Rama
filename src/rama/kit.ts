import * as T from 'three'

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}
export function texture(ctx: CanvasRenderingContext2D, repeat = 1) {
  const t = new T.CanvasTexture(ctx.canvas)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.setScalar(repeat)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function mesh(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, mat)
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const obj = new T.Group()
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}
export function stone(color: number) {
  return new T.MeshStandardMaterial({ color, roughness: 0.87 })
}
export function flat(color: number) {
  return new T.MeshBasicMaterial({ color })
}
// One instance buffer per material / primitive / visibility group.
export class Batch {
  private matrices: T.Matrix4[] = []
  private colors: T.Color[] = []
  private pose = new T.Object3D()
  constructor(
    private geometry: T.BufferGeometry = new T.BoxGeometry(),
    private material: T.Material = new T.MeshLambertMaterial(),
  ) {}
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
export function ring(parent: T.Object3D, r: number, width: number, y: number, mat: T.Material, z = 0) {
  const m = mesh(parent, new T.RingGeometry(r - width, r, 128), mat, 0, y, z)
  m.rotation.x = -Math.PI / 2
  return m
}

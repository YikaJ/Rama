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
}
export function ring(parent: T.Object3D, r: number, width: number, y: number, mat: T.Material, z = 0) {
  const m = mesh(parent, new T.RingGeometry(r - width, r, 128), mat, 0, y, z)
  m.rotation.x = -Math.PI / 2
  return m
}

import * as T from 'three'
import { skins } from './structure'
import type { V } from './parts'
const cache = new Map<string, T.MeshBasicMaterial>()
export function sign(
  g: T.Group,
  text: string,
  width: number,
  height: number,
  position: V,
  rotation: V = [0, 0, 0],
  color = '#e5eff5',
) {
  const key = text + color
  let mat = cache.get(key)
  if (!mat) {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 192
    const ctx = c.getContext('2d')!
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 136px "Helvetica Neue",Arial,sans-serif'
    ctx.fillText(text, 512, 100, 989)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    skins.add(mat)
    cache.set(key, mat)
  }
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), mat)
  mesh.userData.inscription = text
  mesh.position.set(...position)
  mesh.rotation.set(...rotation)
  g.add(mesh)
}

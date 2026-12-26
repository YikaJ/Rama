import * as T from 'three'
import { m, tau, type V } from './parts'
import config from '../station.json'
import { harbor } from './portLayout'

export const radius = config.diameterMetres / 2
export const quay = {
  radius: harbor.radius,
  floor: harbor.floor,
  ship: 42,
  doorHeight: 2.5,
  person: 1.8,
}
export function random(seed: number) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export const skins = new Set<T.Material>()
// A window is ~1.6 m high. Concentric inhabited drums have independent floor grids.
function frontage(length: number, height: number, decks: number, seed: number) {
  const rand = random(seed),
    c = document.createElement('canvas')
  c.width = 2048
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#030608'
  ctx.fillRect(0, 0, c.width, c.height)
  const rows = height / decks
  for (let i = 0; i < decks; i++) {
    const step = 2048 / 112
    const y = ((i + 0.32) * 512) / decks
    for (let j = 0; j < 112; ) {
      const count = Math.floor(rand() * 10 + 2)
      const tint =
        rand() < 0.42 ? '#ffb767' : rand() < 0.41 ? '#b6e7ff' : '#f1f6ec'
      const value = rand() ** 1.5
      for (let k = 0; k < count; k++) {
        ctx.fillStyle = tint
        ctx.globalAlpha = rand() < 0.11 ? 0.022 : value * (0.5 + rand() * 0.5)
        ctx.fillRect(
          (j + k) * step,
          y,
          step * (0.28 + rand() * 0.38),
          ((512 / decks) * 1.6) / rows,
        )
      }
      j += count + 1
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  tex.repeat.x = Math.round(length / 480)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  const mat = new T.MeshStandardMaterial({
    color: 0x090e14,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 6.9,
    side: T.DoubleSide,
  })
  skins.add(mat)
  return mat
}
const faces = new Map<string, T.Material>()
export function windows(
  g: T.Group,
  r: number,
  y: number,
  h: number,
  floors: number,
  segments = 512,
) {
  const key = [r, h, floors].join('/')
  if (!faces.has(key)) faces.set(key, frontage(tau * r, h, floors, h))
  const mesh = new T.Mesh(
    new T.CylinderGeometry(r, r, h, segments, 1, true),
    faces.get(key)!,
  )
  mesh.position.y = y
  g.add(mesh)
}
export function band(
  g: T.Group,
  mat: T.Material,
  r: number,
  y: number,
  w: number,
  h: number,
  cut = 0,
  segments?: number,
) {
  const a = r - w / 2,
    b = r + w / 2,
    c = y - h / 2,
    d = y + h / 2,
    k = cut
  // Independent faces give hard bevels along a smooth circumference.
  const pts = [
    [a + k, c],
    [b - k, c],
    [b, c + k],
    [b, d - k],
    [b - k, d],
    [a + k, d],
    [a, d - k],
    [a, c + k],
  ]
  const pos: number[] = [],
    norm: number[] = [],
    ix: number[] = []
  const n = segments ?? Math.max(64, Math.min(640, Math.ceil(r * 0.16)))
  for (let i = 0; i < 8; i++) {
    const [r1, y1] = pts[i],
      [r2, y2] = pts[(i + 1) % 8],
      len = Math.hypot(y2 - y1, r2 - r1)
    if (!len) continue
    for (let j = 0; j <= n; j++) {
      const s = Math.sin((j * tau) / n),
        c = Math.cos((j * tau) / n),
        k = pos.length / 3
      pos.push(r1 * s, y1, r1 * c, r2 * s, y2, r2 * c)
      for (let l = 0; l < 2; l++)
        norm.push(((y2 - y1) * s) / len, (r1 - r2) / len, ((y2 - y1) * c) / len)
      if (j < n) ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  const geo = new T.BufferGeometry()
  geo.userData.profile = { pts, w, h, cut }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  geo.setIndex(ix)
  const mesh = new T.Mesh(geo, mat)
  mesh.receiveShadow = mesh.castShadow = true
  g.add(mesh)
}

// Group thousands of differently sized plates, trusses and windows by material.
export class Yard {
  private batches = new Map<T.Material, T.Matrix4[]>()
  private base = new T.Matrix4()
  at(angle: number) {
    this.base.makeRotationY(angle)
  }
  box(mat: T.Material, pos: V, dim: V, q = new T.Quaternion()) {
    if (!this.batches.has(mat)) this.batches.set(mat, [])
    this.batches
      .get(mat)!
      .push(
        new T.Matrix4()
          .compose(new T.Vector3(...pos), q, new T.Vector3(...dim))
          .premultiply(this.base),
      )
  }
  beam(mat: T.Material, a: V, b: V, width: number, depth = width) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b)
    const delta = to.clone().sub(from)
    this.box(
      mat,
      from.lerp(to, 0.5).toArray(),
      [width, delta.length(), depth],
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        delta.normalize(),
      ),
    )
  }
  lights(x: number, y: number, z: number, n: number, pitch: number) {
    for (let i = 0; i < n; i++)
      this.box(
        i % 7 ? m.ice : m.warm,
        [x + i * pitch, y, z],
        [pitch * 0.44, 1.55, 0.55],
      )
  }
  finish(g: T.Group) {
    for (const [mat, batch] of this.batches) {
      // Cull city details in arc sections when the camera is inside the station.
      const cells = new Map<number, T.Matrix4[]>()
      for (const matrix of batch) {
        const e = matrix.elements
        const cell =
          g.name === 'ring'
            ? Math.floor((Math.atan2(e[12], e[14]) * 12) / tau)
            : 0
        if (!cells.has(cell)) cells.set(cell, [])
        cells.get(cell)!.push(matrix)
      }
      for (const list of cells.values()) {
        const mesh = new T.InstancedMesh(new T.BoxGeometry(), mat, list.length)
        list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
        mesh.castShadow = mesh.receiveShadow = !(
          mat instanceof T.MeshBasicMaterial
        )
        g.add(mesh)
      }
    }
  }
}

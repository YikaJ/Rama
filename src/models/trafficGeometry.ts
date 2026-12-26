import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { m, Parts } from './parts'
import { berth07, berth08, harbor, landingPanel } from './portLayout'
import { deck } from './ferry/layout'
import { skins } from './structure'
import { hangar } from '../scene/bayCycle'

// The distant terminal and fleet use two batches per prototype. Bake the
// material palette into vertex colours so a new port adds no draw calls.
export const metal = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.54,
  roughness: 0.48,
})
export const lights = new T.MeshBasicMaterial({ vertexColors: true })
const padPaint = new T.MeshStandardMaterial({ color: landingPanel })
skins.add(metal)
skins.add(lights)

export function bakeParts(p: Parts) {
  const solid: T.BufferGeometry[] = [],
    lamps: T.BufferGeometry[] = []
  for (const obj of p.build('prototype').children) {
    const { geometry, material } = obj as T.Mesh<
      T.BufferGeometry,
      T.MeshStandardMaterial
    >
    const n = geometry.attributes.position.count
    const rgb = new T.Float32BufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) material.color.toArray(rgb.array, i * 3)
    geometry.setAttribute('color', rgb)
    if (material instanceof T.MeshBasicMaterial) lamps.push(geometry)
    else solid.push(geometry)
  }
  return {
    solid: mergeGeometries(solid),
    lamps: lamps.length ? mergeGeometries(lamps) : null,
  }
}

export function distantPort(arm: number) {
  const p = new Parts()
  p.box(m.dark, [0, -12, 8], [harbor.width, 16, harbor.depth])
  p.box(m.grey, [0, -3, 5], [180, 3.4, 151])
  for (const s of [-1, 1]) {
    p.box(m.white, [s * 69, 9, 22], [34, 22, 87])
    p.box(m.black, [s * 69, 8, -22], [29, 17, 2])
    p.box(m.warm, [s * 69, 17, -23.2], [18, 1, 0.7])
    p.box(m.ice, [s * 44, -5, -71], [41, 1.2, 1])
    p.box(padPaint, [s * 17, -1.16, -32], [29, 0.17, 46])
    p.box(m.alloy, [s * 48, 16 * arm, 16], [4, 32 * arm, 4])
    p.box(m.orange, [s * 40, 32 * arm, 16], [18, 3, 4])
    p.strut(m.grey, [s * 46, -15, -54], [s * 46, -112, 52], 5, 4)
  }
  return bakeParts(p)
}

export function portRing(count: number, arm: number) {
  const p = new Parts()
  metal.onBeforeCompile = m.grey.onBeforeCompile
  const top = berth07.y + deck.apron
  p.box(m.dark, [0, -12, 8], [harbor.width, 16, harbor.depth])
  p.box(m.grey, [0, top - 1.72, 5], [180, 3.4, 151])
  for (const pad of [berth07, berth08])
    p.box(padPaint, [pad.x, pad.y + deck.apron - 0.12, pad.z], [29, 0.24, 46])
  for (const s of [-1, 1]) {
    const x = hangar.centre * s
    p.box(m.dark, [x, 9, 65], [34, 22, 2])
    p.box(m.white, [x, 19.55, 21.5], [34.3, 1.7, 88.4])
    p.box(m.black, [x, 17.66, -22.58], [34, 4.94, 3.55])
    p.box(m.orange, [x, 20.15, -21.32], [28, 1.34, 2.6])
    p.box(m.warm, [x, 15.54, -24.71], [19, 0.21, 0.21])
    for (const a of [-1, 1]) {
      p.box(m.grey, [x + a * 15.98, 8.9, 21.2], [2.04, 22, 88.4])
      p.box(m.dark, [x + a * 17.1, 10, 22], [0.34, 14, 85])
      p.box(m.ice, [x + a * 17.36, 15, 22], [0.25, 0.48, 79])
      p.box(m.black, [x + a * 15.61, 7.3, -23.2], [2.26, 17.45, 2.5])
      p.box(m.orange, [x + a * 15.25, 7.7, -24.6], [0.5, 17.6, 0.45])
      p.box(m.grey, [x + a * 5.1, top + 0.015, 3], [0.45, 0.05, 105])
      p.box(
        m.orange,
        [43 * s, top + 0.01, hangar.lane + a * 12.25],
        [52, 0.047, 0.21],
      )
    }
    for (let j = 0; j < 9; j++)
      for (const a of [-1, 1])
        p.box(m.grey, [x + a * 16.75, 10, -17 + j * 9.9], [1.5, 22, 0.65])
    p.box(m.orange, [s * 86, 0.65, -44], [2.6, 3.2, 38])
    p.box(m.white, [s * 38, top, 29], [10, 0.15, 67])
    for (let j = 0; j < 4; j++)
      p.strut(m.grey, [x - 13, 20, 1 + j * 17], [x + 13, 20, 1 + j * 17], 4, 8)
    for (let j = 0; j < 3; j++) {
      const z = -3 + j * 30,
        h = 31 * arm
      p.strut(m.grey, [s * 56, -1, z], [s * 48, h, z], 1.55, 4)
      p.strut(m.alloy, [s * 49, -1, z - 7], [s * 48, h, z], 1.15, 4)
      p.strut(m.grey, [s * 48, h + 3, z], [s * 34, h + 6 * arm + 3, z], 0.48, 4)
      p.strut(m.white, [s * 48, h, z], [s * 34, h + 6 * arm, z], 1.36, 4)
      p.box(m.orange, [s * 48, h, z], [6, 5, 5])
      p.box(m.warm, [s * 48, h, z - 2.6], [3.6, 1.1, 0.6])
      p.box(m.dark, [s * 49, 0.27, z - 7], [8, 5, 7])
    }
    for (let j = 0; j < 6; j++) {
      p.box(m.alloy, [s * (7 + 14 * j), -10, -71], [11, 10, 2])
      p.box(m.ice, [s * (7 + 14 * j), -5, -72.2], [4, 0.6, 0.7])
      p.box(m.black, [s * (7 + 14 * j), -11, -72.2], [9, 5, 1])
    }
  }
  for (const x of [-72, -36, 0, 36, 72]) {
    p.strut(m.grey, [x, -17, -58], [x, -112, 54], 3, 4)
    p.box(m.grey, [x, -65, 48], [10, 100, 15])
  }
  const geom = bakeParts(p)
  const group = new T.Group()
  group.name = 'rim terminals'
  const frame = new T.Matrix4()
  for (const material of [metal, lights]) {
    const mesh = new T.InstancedMesh(
      material === metal ? geom.solid : geom.lamps!,
      material,
      count,
    )
    mesh.count = count - 1
    for (let i = 1; i < count; i++) {
      const a = (i * 2 * Math.PI) / count
      frame
        .makeRotationY(a)
        .setPosition(
          Math.sin(a) * harbor.radius,
          harbor.floor,
          Math.cos(a) * harbor.radius,
        )
      mesh.setMatrixAt(i - 1, frame)
    }
    mesh.receiveShadow = material === metal
    group.add(mesh)
  }
  return group
}

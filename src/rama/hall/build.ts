import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { finishMaterial, surfaceMaps, type Uniforms } from '../../lighting/surfaces'
import { assignCharts, type Bake } from '../../lighting/transport'
import type { Vec } from '../../lighting/layout'
import { hallBlocks, type Finish } from './plan'
import { mesh, texture } from '../kit'

export async function hallMaps() {
  const [marble, wood, tile, plaster, paving, metal] = await Promise.all([
    ...['marble_01', 'fine_grained_wood', 'square_floor', 'plaster_stone_wall_01', 'floor_tiles_02'].map(
      (name) => surfaceMaps('/rama/hall/' + name),
    ),
    surfaceMaps('/opening/metal_plate_02', 4, true),
  ])
  return { marble, wood, tile, plaster, paving, metal }
}
export type HallMaps = Awaited<ReturnType<typeof hallMaps>>
type Surface = Finish | 'water' | 'floor' | 'porcelain' | 'leaves'
const paint: Record<Surface, number> = {
  marble: 0xf8f4ec,
  timber: 0xd79c6a,
  tile: 0x78afa8,
  brass: 0xd6a363,
  bronze: 0x947250,
  steel: 0x68747a,
  lacquer: 0x193536,
  paint: 0x467066,
  slate: 0x4d5b62,
  travertine: 0xf2ebde,
  stone: 0x98b3b3,
  cloth: 0xa1553b,
  shadow: 0x1a2326,
  lamp: 0xffcc83,
  water: 0x163435,
  floor: 0x809da7,
  porcelain: 0xf9e7ca,
  leaves: 0x618249,
}
export function hallKit(parent: T.Group, baked: Bake, u: Uniforms, maps: HallMaps) {
  const { marble, wood, tile, plaster } = maps
  const materials = {
    marble: finishMaterial(u, { maps: marble, scale: 3.6, relief: 0.67, rough: 0.49 }),
    travertine: finishMaterial(u, { maps: plaster, scale: 3.25, relief: 0.46, rough: 0.72 }),
    stone: finishMaterial(u, { maps: marble, rough: 0.56, scale: 4.2, relief: 0.49 }),
    floor: finishMaterial(u, {
      maps: maps.paving,
      rough: 0.41,
      relief: 0.58,
      scale: 3.62,
      mode: 'floor',
    }),
    timber: finishMaterial(u, { maps: wood, scale: 1.62, rough: 0.52, relief: 0.43 }),
    tile: finishMaterial(u, { maps: tile, scale: 3.5, relief: 0.35, rough: 0.41 }),
    brass: finishMaterial(u, { maps: maps.metal, metal: 0.84, rough: 0.285, scale: 0.91, relief: 0.15 }),
    bronze: finishMaterial(u, { maps: maps.metal, metal: 0.81, rough: 0.39, scale: 1.82, relief: 0.18 }),
    steel: finishMaterial(u, { metal: 0.74, rough: 0.47 }),
    lacquer: finishMaterial(u, { metal: 0.45, rough: 0.31 }),
    slate: finishMaterial(u, { maps: plaster, scale: 2.97, rough: 0.58, relief: 0.3 }),
    paint: finishMaterial(u, { maps: plaster, scale: 2.1, rough: 0.5, relief: 0.32 }),
    shadow: finishMaterial(u, { rough: 0.67 }),
    cloth: finishMaterial(u, { maps: plaster, scale: 1.3, rough: 0.87, relief: 0.37 }),
    porcelain: finishMaterial(u, { rough: 0.22 }),
    lamp: finishMaterial(u, { glow: 6.5 }),
    water: finishMaterial(u, { maps: marble, mode: 'water', rough: 0.16, relief: 0.02, scale: 1.5 }),
    leaves: finishMaterial(u, { rough: 0.59, mode: 'leaves' }),
  } satisfies Record<Surface, T.ShaderMaterial>
  const bins = new Map<Surface, T.BufferGeometry[]>()
  const color = new T.Color()
  const gain: Partial<Record<Surface, number>> = {
    timber: 2.45,
    marble: 1.56,
    tile: 4.25,
    travertine: 1.34,
    slate: 1.94,
    paint: 2.24,
    floor: 1.04,
    stone: 1.65,
    cloth: 1.96,
  }
  function add(
    type: Surface,
    g: T.BufferGeometry,
    p: Vec,
    tint = paint[type],
    rot?: Vec,
    project = false,
  ) {
    if (g.index) g = g.toNonIndexed()
    if (rot) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot, 'YXZ')))
    g.translate(...p)
    const { position, normal, uv } = g.attributes
    const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
    color.setHex(tint).multiplyScalar(gain[type] ?? 1)
    for (let i = 0; i < position.count; i++) {
      const vertex = g.attributes.color
      colors.setXYZ(
        i,
        color.r * (vertex?.getX(i) ?? 1),
        color.g * (vertex?.getY(i) ?? 1),
        color.b * (vertex?.getZ(i) ?? 1),
      )
      if (project) {
        const j = i - (i % 3)
        const x = Math.abs(normal.getX(j)),
          y = Math.abs(normal.getY(j)),
          z = Math.abs(normal.getZ(j))
        const a = x > y && x > z ? 2 : 0,
          b = y > x && y > z ? 2 : 1
        const U = position.getComponent(i, a),
          V = position.getComponent(i, b)
        uv.setXY(i, U, b === 1 ? V : -V)
      }
    }
    g.setAttribute('color', colors)
    if (!g.hasAttribute('bakeUV'))
      g.setAttribute('bakeUV', new T.BufferAttribute(new Float32Array(position.count * 2).fill(-1), 2))
    if (!bins.has(type)) bins.set(type, [])
    bins.get(type)!.push(g)
  }
  function box(type: Surface, p: Vec, size: Vec, tint?: number, edge = 0, rotation?: Vec) {
    const g = edge ? new RoundedBoxGeometry(...size, 1, edge) : new T.BoxGeometry(...size)
    add(type, g, p, tint, rotation, true)
  }
  function rod(type: Surface, p: Vec, q: Vec, r: number, tint?: number, r2 = r, sides = 9) {
    const d = new T.Vector3(...q).sub(new T.Vector3(...p))
    const g = new T.CylinderGeometry(r2, r, d.length(), sides)
    const mid = new T.Vector3(...p).addScaledVector(d, 0.5)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    add(type, g, mid.toArray(), tint)
  }
  function hoop(
    type: Surface,
    p: Vec,
    r: number,
    w: number,
    tint?: number,
    rotation: Vec = [0, 0, 0],
    arc = Math.PI * 2,
  ) {
    add(
      type,
      new T.TorusGeometry(r, w, 8, Math.ceil((Math.max(28, r * 65) * arc) / (Math.PI * 2))),
      p,
      tint,
      rotation,
    )
  }
  function disk(type: Surface, p: Vec, r: number, h: number, tint?: number, rotation?: Vec, top = r) {
    add(type, new T.CylinderGeometry(top, r, h, r > 0.6 ? 96 : 32), p, tint, rotation)
  }
  function bead(type: Surface, p: Vec, r: number, tint?: number, sy = 1) {
    add(type, new T.SphereGeometry(r, r > 0.2 ? 48 : 10, r > 0.2 ? 32 : 6).scale(1, sy, 1), p, tint)
  }
  hallBlocks.forEach((b, i) => {
    if (b.proxy) return
    const g = b.bevel ? new RoundedBoxGeometry(...b.size, 1, b.bevel) : new T.BoxGeometry(...b.size)
    if (b.faces) assignCharts(g, i, baked)
    add(i === 0 || i === 1 ? 'floor' : b.finish, g, b.p, undefined, undefined, true)
  })
  function finish() {
    for (const [type, parts] of bins) {
      const base = mesh(parent, mergeGeometries(parts), materials[type])
      base.name = 'Rama / ' + type
      if (type === 'water') base.layers.set(1)
      for (const g of parts) g.dispose()
    }
    bins.clear()
  }
  function print(
    ctx: CanvasRenderingContext2D,
    g: T.BufferGeometry,
    p: Vec,
    rotation: Vec,
    metal = 0,
    emission = 0,
  ) {
    const m = mesh(
      parent,
      g,
      finishMaterial(u, { ink: texture(ctx), rough: 0.44, metal, glow: emission }),
      ...p,
    )
    m.rotation.set(...rotation, 'YXZ')
    m.layers.set(1)
    return m
  }
  return { box, bead, hoop, disk, rod, add, finish, materials, print }
}
export type HallKit = ReturnType<typeof hallKit>

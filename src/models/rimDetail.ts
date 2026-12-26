import * as T from 'three'
import { tau, Parts } from './parts'
import { bakeParts, metal, lights } from './trafficGeometry'

// All tests are in the rotating model's frame. The logical viewport controls
// detail, never the transient resolution chosen by the GPU budget.
export type Visibility = {
  eye: T.Vector3
  frustum: T.Frustum
  focal: number
  apronSlope?: number
}

// The camera is at least 65 metres inside an opaque 180 × 151 m deck.
// A sight line descending faster than the tangent from the eye to its
// nearest possible edge must hit the deck first. Use the farthest corner
// and highest point of each box so a partially exposed cell always stays.
export function belowApron(view: Visibility, bounds: T.Box3) {
  const slope = view.apronSlope
  if (!slope || bounds.max.y >= view.eye.y - slope * 65) return false
  const dx = Math.max(
    Math.abs(bounds.min.x - view.eye.x),
    Math.abs(bounds.max.x - view.eye.x),
  )
  const dz = Math.max(
    Math.abs(bounds.min.z - view.eye.z),
    Math.abs(bounds.max.z - view.eye.z),
  )
  const drop = view.eye.y - bounds.max.y
  return drop * drop > slope * slope * (dx * dx + dz * dz)
}
export function tierFor(
  old: number,
  distance: number,
  levels: readonly number[],
) {
  let level = old
  while (level > 0 && distance < levels[level] * (old < 0 ? 1 : 0.88)) level--
  while (
    level + 1 < levels.length &&
    distance >= levels[level + 1] * (old < 0 ? 1 : 1.12)
  )
    level++
  return level
}

const cuts = [0, 2, 5, 10, 16, 25, 34, 44, 58, 76]
type Row = { matrix: T.Matrix4; color: T.Color; weight: number }
type Bin = { box: T.Box3; rows: Row[] }

// Group the slow frame, service decks and utility lines into fixed spatial cells.
// A cell stores its large structures first. On a normal tracking frame no
// instance buffers are rewritten unless a cell crosses a visibility boundary.
function structureBatches(ring: T.Group, root: T.Group) {
  const groups = new Map<T.Material, Map<string, Bin>>()
  const centre = new T.Vector3(),
    bounds = new T.Box3(),
    dims = new T.Vector3()
  const unit = new T.Box3(
    new T.Vector3(-0.5, -0.5, -0.5),
    new T.Vector3(0.5, 0.5, 0.5),
  )
  for (const mesh of ring.children) {
    if (!(mesh instanceof T.InstancedMesh)) continue
    mesh.visible = false
    const original = mesh.material as T.MeshStandardMaterial
    const material = original.map
      ? original
      : original instanceof T.MeshBasicMaterial
        ? lights
        : metal
    let cells = groups.get(material)
    if (!cells) groups.set(material, (cells = new Map()))
    for (let i = 0; i < mesh.count; i++) {
      const matrix = new T.Matrix4()
      mesh.getMatrixAt(i, matrix)
      centre.setFromMatrixPosition(matrix)
      dims.setFromMatrixScale(matrix)
      const a = Math.max(dims.x, dims.y, dims.z),
        small = Math.min(dims.x, dims.y, dims.z)
      const b = dims.x + dims.y + dims.z - a - small
      const weight =
        Math.max(a * 0.16, Math.sqrt(a * b)) *
        (material === lights ? 2.65 : original.map ? 1.55 : 1)
      const key = [
        Math.floor(centre.x / 420),
        Math.floor(centre.y / 380),
        Math.floor(centre.z / 420),
        a > 700,
      ].join('/')
      let cell = cells.get(key)
      if (!cell) cells.set(key, (cell = { box: new T.Box3(), rows: [] }))
      cell.box.union(bounds.copy(unit).applyMatrix4(matrix))
      cell.rows.push({ matrix, color: original.color, weight })
    }
  }
  const cube = new T.BoxGeometry()
  cube.setAttribute(
    'color',
    new T.Float32BufferAttribute(new Float32Array(72).fill(1), 3),
  )
  const batches = Array.from(groups, ([material, cells]) => {
    let limit = 0
    const chunks = Array.from(cells.values(), ({ box, rows }) => {
      limit += rows.length
      rows.sort((a, b) => b.weight - a.weight)
      const entries = new Float32Array(rows.length * 16),
        palette = new Float32Array(rows.length * 3)
      rows.forEach((row, i) => {
        row.matrix.toArray(entries, i * 16)
        row.color.toArray(palette, i * 3)
      })
      const counts = cuts.map((cut) => {
        let i = rows.length
        while (i > 0 && rows[i - 1].weight < cut) i--
        return i
      })
      return { box, entries, palette, counts, n: -1, level: -1 }
    })
    const batch = new T.InstancedMesh(cube, material, limit)
    batch.name = 'service decks and trusses'
    batch.receiveShadow = batch.castShadow = material !== lights
    batch.frustumCulled = false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if (!('map' in material && material.map)) {
      batch.instanceColor = new T.InstancedBufferAttribute(
        new Float32Array(limit * 3),
        3,
      )
      batch.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    root.add(batch)
    return (view: Visibility) => {
      const { eye, frustum, focal } = view
      let changed = false
      for (const cell of chunks) {
        let n = 0
        if (frustum.intersectsBox(cell.box) && !belowApron(view, cell.box)) {
          const cutoff = (cell.box.distanceToPoint(eye) * 3.55) / focal
          cell.level = tierFor(cell.level, cutoff, cuts)
          n = cell.counts[cell.level]
        }
        if (cell.n !== n) {
          cell.n = n
          changed = true
        }
      }
      if (!changed) return
      let cursor = 0
      for (const { entries, palette, n } of chunks) {
        if (n === 0) continue
        batch.instanceMatrix.array.set(entries.subarray(0, n * 16), cursor * 16)
        batch.instanceColor?.array.set(palette.subarray(0, n * 3), cursor * 3)
        cursor += n
      }
      batch.visible = cursor > 0
      batch.count = cursor
      for (const attr of [batch.instanceMatrix, batch.instanceColor])
        if (attr && cursor) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, cursor * attr.itemSize)
          attr.needsUpdate = true
        }
    }
  })
  return (view: Visibility) => {
    for (const push of batches) push(view)
  }
}

// Revolve the authored cross-sections into reusable arcs. Far away only the
// load-bearing walls and the outer rail have a resolvable cross-section.
const arcCount = 32
function arcGeometry(ring: T.Group, segments: number, band: number) {
  const p = new Parts()
  for (const mesh of ring.children) {
    if (!(mesh instanceof T.Mesh)) continue
    const section = mesh.geometry.userData.profile
    if (!section) continue
    mesh.visible = false
    const { pts, w } = section
    const r = pts[0][0]
    if ((r > 4100 ? 0 : r > 3200 ? 1 : 2) !== band) continue
    if (segments <= 6 && w < 80) continue
    const positions: number[] = [],
      normals: number[] = [],
      indices: number[] = []
    for (let i = 0; i < pts.length; i++) {
      const [r1, y1] = pts[i],
        [r2, y2] = pts[(i + 1) % pts.length]
      const len = Math.hypot(y2 - y1, r2 - r1)
      if (!len) continue
      for (let j = 0; j <= segments; j++) {
        const a = (tau * j) / (segments * arcCount)
        const s = Math.sin(a),
          c = Math.cos(a),
          k = positions.length / 3
        positions.push(r1 * s, y1, r1 * c, r2 * s, y2, r2 * c)
        for (let n = 0; n < 2; n++)
          normals.push(
            ((y2 - y1) * s) / len,
            (r1 - r2) / len,
            ((y2 - y1) * c) / len,
          )
        if (j < segments) indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geo.setIndex(indices)
    p.add(geo, mesh.material as T.Material, [0, 0, 0])
  }
  return bakeParts(p).solid
}
export function rimDetail(ring: T.Group) {
  const root = new T.Group()
  root.name = 'rim detail'
  const updateStructure = structureBatches(ring, root)
  const windows = ring.children.flatMap((o) => {
    if (
      !(o instanceof T.Mesh) ||
      o instanceof T.InstancedMesh ||
      o.geometry.userData.profile
    )
      return []
    o.geometry.computeBoundingBox()
    o.updateMatrix()
    return [{ o, box: o.geometry.boundingBox!.clone().applyMatrix4(o.matrix) }]
  })
  // Keep each physical deck in its own cells. A near dock must never
  // promote an unrelated shaft hundreds of metres below to full detail.
  const layers = [0, 1, 2].map((band) => {
    const levels = [24, 10, 6, 3].map((n) => {
      const arc = new T.InstancedMesh(
        arcGeometry(ring, n, band),
        metal,
        arcCount,
      )
      arc.name = 'ring arc ' + band + ' / ' + n
      arc.frustumCulled = false
      arc.receiveShadow = arc.castShadow = true
      root.add(arc)
      return arc
    })
    const source = new T.Box3().setFromBufferAttribute(
      levels[0].geometry.attributes.position as T.BufferAttribute,
    )
    const cells = Array.from({ length: arcCount }, (_, i) => {
      const matrix = new T.Matrix4().makeRotationY((tau * i) / arcCount)
      return { matrix, box: source.clone().applyMatrix4(matrix), level: -1 }
    })
    return { levels, cells }
  })
  ring.add(root)
  const stops = [0, 1.6, 4.8, 12]
  return {
    update(view: Visibility) {
      updateStructure(view)
      for (const { o, box } of windows) o.visible = !belowApron(view, box)
      for (const { levels, cells } of layers) {
        for (const mesh of levels) mesh.count = 0
        for (const cell of cells) {
          if (
            !view.frustum.intersectsBox(cell.box) ||
            belowApron(view, cell.box)
          )
            continue
          const scale = cell.box.distanceToPoint(view.eye) / view.focal
          cell.level = tierFor(cell.level, scale, stops)
          const mesh = levels[cell.level]
          mesh.setMatrixAt(mesh.count++, cell.matrix)
        }
        for (const mesh of levels) {
          mesh.visible = mesh.count > 0
          if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
        }
      }
    },
    dispose() {
      root.removeFromParent()
      const geometry = new Set<T.BufferGeometry>()
      for (const mesh of root.children)
        if (mesh instanceof T.InstancedMesh) {
          mesh.dispose()
          geometry.add(mesh.geometry)
        }
      for (const geo of geometry) geo.dispose()
    },
  }
}

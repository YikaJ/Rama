import * as T from 'three'

// Static service hardware shares a draw per finish. Reorder its triangles
// once along the shaft without moving any vertices or splitting materials.
// Every range is conservative: long conduits retain their full span.
export function serviceVisibility(...groups: T.Group[]) {
  const view = new T.Frustum(),
    vp = new T.Matrix4()
  const clips: ((frustum: T.Frustum) => void)[] = []
  function clip(box: T.Box3, apply: (a: number, b: number) => void) {
    const { min, max } = box
    clips.push((frustum) => {
      let lo = min.y,
        hi = max.y
      for (const { normal: n, constant } of frustum.planes) {
        const c = n.x * (n.x > 0 ? max.x : min.x) + n.z * (n.z > 0 ? max.z : min.z) + constant
        if (n.y > 1e-6) lo = Math.max(lo, -c / n.y)
        else if (n.y < -1e-6) hi = Math.min(hi, -c / n.y)
        else if (c < 0) {
          apply(1, -1)
          return
        }
      }
      // Shadow casters can be just outside the view volume.
      if (lo > hi) {
        // A long diagonal triangle can straddle opposing clipping planes.
        // If the enclosing box still passes, retain that finish conservatively.
        if (frustum.intersectsBox(box)) apply(min.y, max.y)
        else apply(1, -1)
      } else apply(lo - 1.78, hi + 1.78)
    })
  }
  for (const group of groups)
    group.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return
      const geo = mesh.geometry as T.BufferGeometry
      if (mesh instanceof T.InstancedMesh) {
        if (!mesh.userData.rowPitch) return
        mesh.computeBoundingBox()
        mesh.computeBoundingSphere()
        const count = mesh.count
        clip(mesh.boundingBox!, (lo, hi) => {
          const level = Math.ceil(Math.max(Math.abs(lo), Math.abs(hi)) / mesh.userData.rowPitch)
          mesh.count = lo > hi ? 0 : Math.min(count, 2 + level * 4)
        })
        return
      }
      const position = geo.attributes.position
      if (geo.index || position.count < 3000) return
      geo.computeBoundingBox()
      const { min, max } = geo.boundingBox!
      const n = Math.ceil((max.y - min.y) * 0.83) + 1
      const bins = Array.from({ length: n }, () => ({
        ids: [] as number[],
        lo: Infinity,
        hi: -Infinity,
        start: 0,
        end: 0,
      }))
      for (let j = 0; j < position.count; j += 3) {
        const a = position.getY(j),
          b = position.getY(j + 1),
          c = position.getY(j + 2)
        const lo = Math.min(a, b, c),
          hi = Math.max(a, b, c)
        const bin = bins[Math.floor(((lo + hi) * 0.5 - min.y) * 0.83)]
        bin.lo = Math.min(bin.lo, lo)
        bin.hi = Math.max(bin.hi, hi)
        bin.ids.push(j, j + 1, j + 2)
      }
      let offset = 0
      const entries =
        position.count > 65535 ? new Uint32Array(position.count) : new Uint16Array(position.count)
      for (const bin of bins) {
        bin.start = offset
        entries.set(bin.ids, offset)
        offset += bin.ids.length
        bin.end = offset
        bin.ids = []
      }
      geo.setIndex(new T.BufferAttribute(entries, 1))
      clip(geo.boundingBox!, (lo, hi) => {
        let first = offset,
          last = 0
        if (lo <= hi)
          for (const b of bins) {
            if (b.hi < lo || b.lo > hi) continue
            if (b.start < first) first = b.start
            last = b.end
          }
        geo.setDrawRange(last ? first : 0, Math.max(0, last - first))
      })
    })
  return (camera: T.PerspectiveCamera) => {
    view.setFromProjectionMatrix(
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    for (const update of clips) update(view)
  }
}

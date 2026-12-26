// Broad phase for a single deck in metres. Heights, exact volumes and
// eligibility stay with the caller. Moving items replace their footprint
// explicitly; articulated lids do not change the footprint of their pallet.
export type Footprint = { x: number; z: number; w: number; d: number }
type Entry<T> = {
  key: T
  x0: number
  x1: number
  z0: number
  z1: number
  stamp: number
}
const empty: readonly never[] = []

export class FootprintIndex<T> {
  private readonly cells = new Map<number, Map<number, T[]>>()
  private readonly entries = new Map<T, Entry<T>>()
  private stamp = 0
  readonly size: number
  readonly padding: number
  constructor(size = 4, padding = 0) {
    if (
      !Number.isFinite(size) ||
      size <= 0 ||
      !Number.isFinite(padding) ||
      padding < 0
    )
      throw new Error('Invalid cell size or padding')
    this.size = size
    this.padding = padding
  }
  private cell(n: number) {
    return Math.floor(n / this.size)
  }
  private visit(entry: Entry<T>, insert: boolean) {
    const lo = this.cell(entry.z0 - this.padding),
      hi = this.cell(entry.z1 + this.padding)
    for (
      let x = this.cell(entry.x0 - this.padding);
      x <= this.cell(entry.x1 + this.padding);
      x++
    ) {
      let row = this.cells.get(x)
      if (!row) {
        if (!insert) continue
        row = new Map()
        this.cells.set(x, row)
      }
      for (let z = lo; z <= hi; z++) {
        let bucket = row.get(z)
        if (insert) {
          if (!bucket) row.set(z, (bucket = []))
          bucket.push(entry.key)
        } else if (bucket) {
          const i = bucket.indexOf(entry.key)
          if (i !== -1) bucket.splice(i, 1)
          if (!bucket.length) row.delete(z)
        }
      }
      if (!row.size) this.cells.delete(x)
    }
  }
  set(key: T, { x, z, w, d }: Footprint) {
    if (w < 0 || d < 0 || ![x, z, w, d].every(Number.isFinite))
      throw new Error('Invalid footprint')
    const entry = {
      key,
      x0: x - w * 0.5,
      x1: x + w * 0.5,
      z0: z - d * 0.5,
      z1: z + d * 0.5,
      stamp: 0,
    }
    const margin = this.padding
    if (
      ![
        entry.x0 - margin,
        entry.x1 + margin,
        entry.z0 - margin,
        entry.z1 + margin,
      ].every((v) => Number.isSafeInteger(this.cell(v)))
    )
      throw new Error('Footprint exceeds the local coordinate range')
    this.delete(key)
    this.entries.set(key, entry)
    this.visit(entry, true)
  }
  delete(key: T) {
    const old = this.entries.get(key)
    if (!old) return false
    this.visit(old, false)
    return this.entries.delete(key)
  }
  // A single pre-expanded cell is sufficient for any probe <= padding.
  cellAt(x: number, z: number): readonly T[] {
    return this.cells.get(this.cell(x))?.get(this.cell(z)) ?? empty
  }
  // Reuse a caller-owned buffer; de-duplicate items spanning several cells.
  query(x0: number, z0: number, x1: number, z1: number, out: T[]) {
    out.length = 0
    const lo = this.cell(z0),
      hi = this.cell(z1),
      end = this.cell(x1)
    const start = this.cell(x0)
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      !Number.isSafeInteger(lo) ||
      !Number.isSafeInteger(hi) ||
      x1 < x0 ||
      z1 < z0
    )
      throw new Error('Invalid query range')
    const stamp = ++this.stamp
    for (let x = start; x <= end; x++) {
      const row = this.cells.get(x)
      if (!row) continue
      for (let z = lo; z <= hi; z++) {
        const group = row.get(z)
        if (!group) continue
        for (let i = 0; i < group.length; i++) {
          const entry = this.entries.get(group[i])!
          if (entry.stamp === stamp) continue
          entry.stamp = stamp
          if (
            entry.x0 <= x1 &&
            entry.x1 >= x0 &&
            entry.z0 <= z1 &&
            entry.z1 >= z0
          )
            out.push(entry.key)
        }
      }
    }
    return out
  }
}

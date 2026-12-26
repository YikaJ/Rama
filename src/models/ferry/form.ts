import { deck, skid } from './layout'
import * as T from 'three'
import { Parts, tau, type V } from '../parts'
import { paint as c } from './finish'
export type Section = [z: number, width: number, height: number, y: number]
const power = (v: number, k: number) => Math.sign(v) * Math.pow(Math.abs(v), k)
const root: V = [0, 0, 0]
export function sample(profile: Section[], z: number): Section {
  const i = profile.findIndex((row) => row[0] >= z)
  if (i < 0) return profile[profile.length - 1]
  if (i === 0) return profile[0]
  const a = profile[i - 1],
    b = profile[i],
    u = (z - a[0]) / (b[0] - a[0])
  return [
    z,
    T.MathUtils.lerp(a[1], b[1], u),
    T.MathUtils.lerp(a[2], b[2], u),
    T.MathUtils.lerp(a[3], b[3], u),
  ]
}
// The belt spans [0,2π], but individual port panels use negative angles.
// Cut the same clearance from both representations, including the red trim.
const apertures = [
  [1.373, 2.005],
  [-2.005, -1.373],
  [tau - 2.005, tau - 1.373],
]
export class Shell {
  constructor(
    public p: Parts,
    public profile: Section[],
    public x = 0,
    public k = 0.71,
  ) {}
  point(z: number, theta: number, offset = 0): V {
    const [, w, h, y] = sample(this.profile, z)
    return [
      this.x + (w + offset) * power(Math.sin(theta), this.k),
      y + (h + offset) * power(Math.cos(theta), this.k),
      z,
    ]
  }
  // A wrapped skin panel can taper on both edges independently.
  panel(
    mat: T.Material,
    start: number,
    end: number,
    a: number,
    b: number,
    offset = 0,
    a2 = a,
    b2 = b,
  ) {
    if (this.x === 0 && end > -9.78 && start < -7.98) {
      for (const [lo, hi] of apertures) {
        if (b <= lo || a >= hi) continue
        if (start < -9.78) this.panel(mat, start, -9.78, a, b, offset)
        if (end > -7.98) this.panel(mat, -7.98, end, a2, b2, offset)
        const l = Math.max(start, -9.78),
          r = Math.min(end, -7.98)
        if (a < lo) this.panel(mat, l, r, a, lo, offset)
        if (b > hi) this.panel(mat, l, r, hi, b, offset)
        return
      }
    }
    const zs = [
      start,
      ...this.profile.map((t) => t[0]).filter((z) => z > start && z < end),
      end,
    ]
    const count = Math.max(3, Math.ceil(Math.max(b - a, b2 - a2) * 14))
    const pos: number[] = [],
      idx: number[] = []
    for (let j = 0; j < zs.length; j++) {
      const z = zs[j],
        s = (z - start) / (end - start)
      const lo = a + (a2 - a) * s,
        hi = b + (b2 - b) * s
      for (let i = 0; i <= count; i++) {
        pos.push(...this.point(z, lo + ((hi - lo) * i) / count, offset))
        const u = j * (count + 1) + i
        if (i < count && j < zs.length - 1)
          idx.push(u, u + count + 1, u + 1, u + 1, u + count + 1, u + count + 2)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    this.p.add(g, mat, root)
  }
  belt(mat: T.Material, a: number, b: number, lift = 0) {
    this.panel(mat, a, b, 0, tau, lift)
  }
  cage(
    mat: T.Material,
    start: number,
    end: number,
    a: number,
    b: number,
    offset: number,
    t: number,
  ) {
    const zs = [
      start,
      ...this.profile.map((it) => it[0]).filter((z) => z > start && z < end),
      end,
    ]
    for (let j = 0; j < zs.length - 1; j++) {
      const at = (z: number) =>
        this.point(z, a + ((b - a) * (z - start)) / (end - start), offset)
      this.p.strut(mat, at(zs[j]), at(zs[j + 1]), t)
    }
  }
}
export function tube(
  p: Parts,
  mat: T.Material,
  x: number,
  y: number,
  z1: number,
  z2: number,
  r1: number,
  r2 = r1,
  n = 48,
) {
  p.add(
    new T.CylinderGeometry(r2, r1, z2 - z1, n),
    mat,
    [x, y, (z1 + z2) * 0.5],
    [Math.PI * 0.5, 0, 0],
  )
}
export function rim(
  p: Parts,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
) {
  p.add(new T.TorusGeometry(r, t, 8, 52), mat, [x, y, z])
}
export function cord(p: Parts, mat: T.Material, pts: V[], r: number) {
  const curve = new T.CatmullRomCurve3(pts.map((v) => new T.Vector3(...v)))
  p.add(new T.TubeGeometry(curve, pts.length * 4, r, 7, false), mat, root)
}
export function plate(
  p: Parts,
  mat: T.Material,
  outline: number[][],
  thick: number,
  pos: V,
  rotation: V,
  edge = 0.05,
) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
  const g = new T.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelSize: edge,
    bevelThickness: edge,
    bevelSegments: 2,
  })
  g.translate(0, 0, -thick / 2)
  p.add(g, mat, pos, rotation)
}
export function gear(p: Parts, s: number, z: number) {
  const front = z < 0,
    x = s * skid.offset(z)
  const foot: V = [x, -5.33, z]
  p.box(
    c.tile,
    [x, deck.apron + skid.lipHeight / 2, z],
    [1.27, skid.lipHeight, 2 * skid.halfLength],
    [0, 0, 0],
    0.09,
  )
  p.box(c.tile, [x, -5.49, z], [1.14, 0.16, 1.98], [0, 0, 0], 0.058)
  p.box(c.armor, foot, [0.79, 0.26, 0.88], [0, 0, 0], 0.074)
  for (const dir of [-1, 1]) {
    const a: V = [x * 0.82, -2.45, z + dir * 1.06]
    p.strut(c.titanium, a, foot, 0.144, 16)
    p.strut(c.chrome, [x * 0.91, -3.89, z + dir * 0.53], foot, 0.104, 14)
    p.strut(
      c.armor,
      [x * 0.93, -4.31, z + dir * 0.39],
      [x, -4.82, z + dir * 0.96],
      0.066,
    )
    p.strut(c.steel, [x, -4.82, z + dir * 0.96], foot, 0.065)
    p.strut(c.steel, [x + 0.53 * dir, -5.33, z], [x, -5.33, z], 0.15, 12)
    for (let j = 0; j < 8; j++)
      p.box(
        c.cavity,
        [x + 0.612 * dir, -5.64, z - 0.77 + j * 0.22],
        [0.06, 0.127, 0.085],
      )
  }
  p.strut(c.chrome, foot, [x, -2.23, z], 0.18, 16)
  p.strut(c.graphite, [x, -4.34, z], [x, -2.42, z], 0.25, 16)
  for (let j = 0; j < 6; j++)
    p.strut(
      j === 2 ? c.gold : c.steel,
      [x, -4.29 + 0.155 * j, z],
      [x, -4.238 + 0.155 * j, z],
      0.258,
      16,
    )
  cord(
    p,
    c.tile,
    [
      [x + s * 0.23, -3.14, z],
      [x + s * 0.33, -4.26, z - 0.22],
      [x + s * 0.39, -4.89, z - 0.32],
      [x + s * 0.31, -5.35, z],
    ],
    0.044,
  )
}

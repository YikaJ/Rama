import * as T from 'three'
import { random } from '../structure'
import { packingFoam, caseSurface } from './packing'
import { Parts } from '../parts'
import { paint as c } from './finish'
import type { cargo } from './layout'

export type CasePack = Extract<(typeof cargo)[number], { kind: 'case' }>
type Crop = 'tomato' | 'gourd' | 'greens' | 'pear' | 'melon'
const orders: Record<CasePack['id'], Crop[]> = {
  A2: ['tomato', 'greens', 'gourd', 'pear', 'melon', 'tomato'],
  B1: ['melon', 'tomato', 'pear', 'greens', 'gourd', 'greens'],
  B3: ['gourd', 'pear', 'greens', 'tomato', 'greens', 'melon'],
}
const tau = Math.PI * 2
const { sin, cos, pow, abs } = Math
const palette = {
  tomato: [0x6d1a12, 0xe4431e],
  gourd: [0x98521c, 0xe0aa47],
  melon: [0x173c29, 0x8faa51],
  pear: [0x241534, 0x994a6a],
  greens: [0x173833, 0xbbce73],
}

// Produce stays three-dimensional even in the low tier. Each species uses
// one prototype, including its folded leaves, stems and coloured ribs.
function plant(kind: Crop) {
  const pos: number[] = [],
    colors: number[] = [],
    tissue: number[] = [],
    index: number[] = []
  const dark = new T.Color(palette[kind][0]),
    light = new T.Color(palette[kind][1])
  const tint = new T.Color()
  let kindIndex = { tomato: 1, melon: 2, gourd: 3, pear: 4, greens: 5 }[kind]
  function point(
    x: number,
    y: number,
    z: number,
    a: T.Color,
    b: T.Color,
    t: number,
    shade = 1,
  ) {
    pos.push(x, y, z)
    tint
      .copy(a)
      .lerp(b, Math.max(0, Math.min(1, t)))
      .multiplyScalar(shade)
    colors.push(tint.r, tint.g, tint.b)
  }
  function grid(n: number, m: number, sample: (u: number, v: number) => void) {
    const start = pos.length / 3
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        sample(i / n, j / m)
        tissue.push(kindIndex, kindIndex === 5 ? (2 * i) / n - 1 : i / n, j / m)
        const a = start + j * (n + 1) + i
        if (i < n && j < m)
          index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1)
      }
  }
  const leafBase = new T.Color(0x154c30),
    leafEdge = new T.Color(0xa3cb47)
  const shrub = kind === 'greens',
    pear = kind === 'pear',
    gourd = kind === 'gourd',
    melon = kind === 'melon'
  const bodyHeight = pear ? 1.22 : gourd ? 0.79 : melon ? 0.98 : 0.87
  if (!shrub) {
    grid(gourd ? 40 : 32, 18, (u, v) => {
      const a = u * tau,
        lat = (v - 0.5) * Math.PI
      const f = sin(lat),
        belt = Math.max(0, cos(lat))
      const flutes = gourd ? 9 : melon ? 10 : pear ? 5 : 7
      const lobe =
        0.5 + 0.5 * cos(flutes * a + 0.38 * f + 0.36 * sin(a * 3 - f))
      const shape = pear
        ? 1 - 0.38 * f - 0.25 * f * f + 0.1 * pow(Math.max(0, f), 7)
        : melon
          ? 0.94 + f * 0.04
          : 1
      const irregular =
        1 +
        0.026 * sin(3 * a + f) +
        0.011 * sin(5 * a - f * 4) +
        0.008 * sin(a * 8.0 + v * 10)
      const r =
        pow(belt, gourd ? 0.69 : pear ? 0.88 : 0.93) *
        shape *
        irregular *
        (1 -
          (1 - lobe) * (gourd ? 0.235 : melon ? 0.017 : pear ? 0.014 : 0.066))
      const tip = pow(Math.max(f, 0), gourd ? 11 : 18)
      const y =
        bodyHeight * f -
        tip * (pear ? 0.04 : melon ? 0.064 : gourd ? 0.194 : 0.163) +
        0.062 * pow(Math.max(-f, 0), 14) +
        belt * (0.017 * sin(4 * a + v * 2) + 0.019 * lobe)
      const hue = melon
        ? 0.18 + 0.45 * pow(lobe, 4) + 0.22 * v
        : pear
          ? 0.16 + 0.38 * v + 0.081 * lobe + 0.18 * sin(a + v * 2)
          : 0.15 + 0.51 * v + 0.23 * lobe
      point(
        r * sin(a) + (pear ? 0.114 * f * f : 0),
        y,
        r * cos(a) + 0.04 * f,
        dark,
        light,
        hue,
        0.41 + 0.61 * v - 0.35 * tip,
      )
    })
    // Only tomatoes have the large radiating calyx. The melon has a
    // corky curl, the squash a flared ribbed stalk and the pear a twig.
    const top =
      bodyHeight - (pear ? 0.04 : melon ? 0.064 : gourd ? 0.194 : 0.163)
    const cork = new T.Color(pear ? 0x382018 : gourd ? 0x534029 : 0x2c351a)
    const straw = new T.Color(pear ? 0x937049 : gourd ? 0xb9a06b : 0x89984b)
    kindIndex = 6
    const stalk = pear ? 0.325 : gourd ? 0.37 : melon ? 0.183 : 0.241
    grid(12, 5, (u, v) => {
      const angle = u * tau
      const base = gourd ? 0.16 : melon ? 0.062 : pear ? 0.043 : 0.063
      const r =
        base * (1 - 0.45 * v + 0.19 * cos(5 * angle)) * (v > 0.95 ? 0.36 : 1)
      point(
        r * sin(angle) +
          (pear ? 0.114 : 0) +
          (0.2 + v * 0.74) * v * (pear ? -0.125 : melon ? 0.135 : 0.083),
        top - 0.054 + v * stalk,
        r * cos(angle) + 0.04 + 0.052 * sin(v * 2.4),
        cork,
        straw,
        0.16 + 0.49 * v + 0.22 * cos(angle * 5),
      )
    })
    if (!pear && !melon && !gourd) {
      kindIndex = 7
      for (let i = 0; i < 7; i++) {
        const angle = (tau * i) / 7
        const reach = 0.38 + 0.102 * (1 + sin(i * 9))
        grid(4, 6, (u, v) => {
          const a = angle + 0.44 * v + 0.35 * sin(i) * v
          const wide =
            (u - 0.5) *
            (0.178 + 0.096 * sin(i)) *
            (1 - v * v) *
            (0.54 + 0.57 * sin(v * 3))
          const r = 0.028 + v * reach
          const y =
            top +
            0.022 +
            0.137 * sin(v * 2.8) -
            v * v * 0.037 +
            0.065 * abs(u - 0.5) +
            0.114 * pow(v, 4) * sin(i)
          point(
            sin(a) * r + wide * cos(a),
            y,
            cos(a) * r - wide * sin(a) + 0.04,
            leafBase,
            leafEdge,
            0.29 + 0.35 * v + 0.18 * sin(i),
            0.49 + 0.42 * sin(v * 2),
          )
        })
      }
    }
  } else {
    // Nested rosettes. The central ridge and rippled rim have different
    // normals, which keeps the leaf shapes readable in grazing light.
    // Fold the basal leaves around a moist root plug. The fibre collar
    // extends into the pocket, leaving no exposed black void under the stem.
    kindIndex = 8
    const fibre = new T.Color(0x625e45),
      rib = new T.Color(0xc9c1a1)
    grid(36, 5, (u, v) => {
      const a = u * tau
      const r =
        (0.39 + 0.21 * v + 0.052 * sin(Math.PI * v) + 0.026 * cos(a * 12)) *
        (v < 0.05 ? 0.8 : v > 0.95 ? 0.94 : 1)
      point(
        sin(a) * r,
        -0.84 + 0.68 * v,
        cos(a) * r,
        fibre,
        rib,
        0.31 + 0.3 * v + 0.22 * cos(a * 12),
        0.53 + 0.42 * v,
      )
    })
    kindIndex = 5
    const vein = new T.Color(0xbbcd8e)
    for (let i = 0; i < 17; i++) {
      const layer = i / 16,
        a = i * 2.39996,
        T0 = new T.Color(0x10443c).lerp(leafBase, layer)
      grid(8, 9, (u, v) => {
        const q = 2 * u - 1,
          k = abs(q)
        const loose = 1 - layer
        const curl =
          sin(8 * q + i * 3.78 + v * 4.2) +
          0.61 * sin(15 * q - i * 2.79 + v * 8)
        const width =
          pow(Math.max(0.001, sin(v * 2.69)), 0.52) *
          (0.63 - 0.33 * layer) *
          (1 + 0.145 * sin(i * 8.8) + 0.105 * curl * k)
        const r =
          (1 - layer * 0.83) *
            (0.26 +
              v * 0.77 +
              0.16 * sin(v * Math.PI) -
              0.24 * v * v * v * layer) -
          width * q * q * 0.35 +
          v * k * curl * 0.044
        const lateral = q * width,
          ang = a + v * 0.31 + v * v * 0.108 * sin(i)
        const y =
          -0.64 +
          v * (0.66 + 1.02 * layer + 0.099 * cos(i * 4.65)) +
          0.58 * sin(v * 2.89) +
          k * k * (0.11 + 0.076 * loose) +
          0.092 * curl * v * k +
          0.048 * sin(5 * i + q * 14) * v ** 4
        const edge = 0.14 * v * v * v + 0.21 * k * k
        point(
          r * sin(ang) + cos(ang) * lateral,
          y,
          r * cos(ang) - sin(ang) * lateral,
          T0,
          k < 0.05 ? vein : light,
          0.052 + 0.21 * v + 0.38 * layer + edge,
          0.36 + 0.59 * v + 0.14 * sin(i * 7.2),
        )
      })
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('tissue', new T.Float32BufferAttribute(tissue, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  // Match the parametric seam normals without welding the texture seam.
  if (!shrub) {
    const ring = gourd ? 40 : 32
    const normals = geo.getAttribute('normal'),
      a = new T.Vector3(),
      b = new T.Vector3()
    for (let j = 0; j <= 18; j++) {
      const start = j * (ring + 1)
      a.fromBufferAttribute(normals, start)
        .add(b.fromBufferAttribute(normals, start + ring))
        .normalize()
      if (j === 0 || j === 18) a.set(0, j === 0 ? -1 : 1, 0)
      for (let k = 0; k <= ring; k += j === 0 || j === 18 ? 1 : ring)
        normals.setXYZ(start + k, a.x, a.y, a.z)
    }
  }
  return geo
}

export function harvestLibrary() {
  const prototypes = new Map<Crop, T.BufferGeometry>()
  function geometry(crop: Crop) {
    if (!prototypes.has(crop)) prototypes.set(crop, plant(crop))
    return prototypes.get(crop)!
  }
  function crate(pack: CasePack, lip: number, back: number, front: number) {
    const group = new T.Group()
    group.name = pack.id + ' • harvest'
    const tray = new Parts()
    const { surface, illuminate } = caseSurface(
      lip,
      back,
      front,
      (pack.d - 0.73) * 0.5,
    )
    const foam = packingFoam()
    const { d, id } = pack,
      rnd = random(407 + id.charCodeAt(0) * 26 + id.charCodeAt(1))
    const width = d - 0.464,
      depth = front - back - 0.135
    const slots = orders[id],
      w = width / 3,
      l = depth / 2,
      origin = (front + back) / 2
    // Two rows of three removable trays fit between the gas stays.
    const matrices = new Map<Crop, { pose: T.Matrix4; tint: T.Color }[]>()
    for (let id = 0; id < slots.length; id++) {
      const crop = slots[id],
        x = ((id % 3) - 1) * w,
        z = origin + (id < 3 ? -0.5 : 0.5) * l
      const base = lip - 0.255
      const insert = crop === 'tomato' ? 0.048 : crop === 'gourd' ? 0.018 : 0
      if (insert > 0)
        tray.box(
          c.tile,
          [x, base - 0.004 + insert * 0.5, z],
          [w - 0.058, insert, l - 0.055],
        )
      const surfaceY = base + 0.002 + insert
      const vertices = geometry(crop).getAttribute('position')
      tray.box(c.tile, [x, base - 0.022, z], [w - 0.018, 0.036, l - 0.018])
      for (const j of [-1, 1]) {
        tray.box(
          c.graphite,
          [x + j * (w / 2 - 0.018), base + 0.073, z],
          [0.021, 0.154, l - 0.03],
        )
        tray.box(
          c.armor,
          [x, base + 0.067, z + j * (l / 2 - 0.016)],
          [w - 0.02, 0.142, 0.018],
        )
        tray.box(
          c.steel,
          [x + j * (w / 2 - 0.018), base + 0.151, z],
          [0.026, 0.009, l - 0.025],
        )
      }
      const rows = (crop === 'tomato' || crop === 'pear') && l > 0.475 ? 3 : 2
      const cols = crop === 'tomato' || crop === 'pear' ? 4 : 3
      const sx = (w - 0.065) / cols,
        sz = (l - 0.06) / rows
      for (let k = 0; k < rows; k++)
        for (let i = 0; i < cols; i++) {
          const cx = x + (i - (cols - 1) * 0.5) * sx,
            cz = z + (k - (rows - 1) * 0.5) * sz
          const px = cx + (rnd() - 0.5) * sx * 0.085
          const pz = cz + (rnd() - 0.5) * sz * 0.09
          const r =
            (0.819 + 0.186 * rnd()) *
            (crop === 'greens'
              ? 0.128
              : crop === 'pear'
                ? 0.086
                : crop === 'tomato'
                  ? 0.087
                  : 0.114)
          const rot = new T.Quaternion().setFromEuler(
            new T.Euler(
              (rnd() - 0.5) *
                (crop === 'pear' ? 0.68 : crop === 'greens' ? 0.22 : 0.55),
              rnd() * tau,
              (rnd() - 0.5) * (crop === 'greens' ? 0.18 : 0.46),
            ),
          )
          const pose = new T.Matrix4()
            .makeRotationFromQuaternion(rot)
            .scale(
              new T.Vector3(
                Math.min(r * 1.12, sx * 0.48),
                r,
                Math.min(r * 1.13, sz * 0.48),
              ),
            )
          // A tilted stem can be the highest point. Seat the exact rotated
          // geometry on the insert and leave clearance for the lamp and seal.
          const e = pose.elements
          let lo = Infinity,
            hi = -Infinity,
            radX = 0,
            radZ = 0
          for (let j = 0; j < vertices.count; j++) {
            const y =
              vertices.getX(j) * e[1] +
              vertices.getY(j) * e[5] +
              vertices.getZ(j) * e[9]
            const x = vertices.getX(j),
              by = vertices.getY(j),
              z = vertices.getZ(j)
            radX = Math.max(radX, Math.abs(x * e[0] + by * e[4] + z * e[8]))
            radZ = Math.max(radZ, Math.abs(x * e[2] + by * e[6] + z * e[10]))
            lo = Math.min(lo, y)
            hi = Math.max(hi, y)
          }
          const fit = Math.min(1, (lip - 0.036 - surfaceY) / (hi - lo))
          const fx = Math.min(1, (0.493 * sx - Math.abs(px - cx)) / radX)
          const fz = Math.min(1, (0.493 * sz - Math.abs(pz - cz)) / radZ)
          for (let r = 0; r < 12; r += 4) {
            e[r] *= fx
            e[r + 1] *= fit
            e[r + 2] *= fz
          }
          pose.setPosition(px, surfaceY - lo * fit, pz)
          foam.seat(
            geometry(crop),
            pose,
            cx,
            cz,
            surfaceY,
            sx,
            sz,
            crop === 'greens',
          )
          const tint = new T.Color(
            0.86 + rnd() * 0.24,
            0.78 + rnd() * 0.42,
            0.68 + rnd() * 0.36,
          ).multiplyScalar(0.79 + 0.29 * rnd())
          if (!matrices.has(crop)) matrices.set(crop, [])
          matrices.get(crop)!.push({ pose, tint })
        }
    }
    group.add(tray.build('harvest trays'), foam.build(surface))
    for (const [name, batch] of matrices) {
      const bunch = new T.InstancedMesh(geometry(name), surface, batch.length)
      bunch.name = name
      for (const [i, item] of batch.entries()) {
        bunch.setMatrixAt(i, item.pose)
        bunch.setColorAt(i, item.tint)
      }
      bunch.receiveShadow = true
      bunch.computeBoundingBox()
      bunch.computeBoundingSphere()
      group.add(bunch)
    }
    return Object.assign(group, { illuminate })
  }
  return crate
}

import * as T from 'three'
import { Batch, group, mesh } from '../kit'
import { label, parts, stripe, type, type Palette, steel, graphite, ivory, gold, amber } from './palette'
import { districts } from '../plan'
import { type Stop } from './network'

// This is a site programme, not a final facade. A stop can later replace
// its own construction envelope without changing its platform or track.
export function siteKind(stop: Stop) {
  if (stop.zone !== undefined) return districts[stop.zone].site
  if (stop.port) return '港区连廊'
  return stop.id === 'council' ? '公共展厅' : '换乘大厅'
}

export function worksite(host: T.Group, m: Palette, height: number) {
  // The fence sits outside the clear platform. The placard is on the
  // locked lift doors, so a passenger can see where the walkable area ends.
  const board = label(1536, 448, () => {})
  board.install(host, 0, 1.87, 7.85, 2.93, 0.855, Math.PI)
  const works = group(host, 0, 0, 50)
  const b = parts(m)
  // Shared service podium stops at the edge of the bus lane.
  const pad = -4.55
  b.shell.add(0, pad - 0.64, 23, 98, 1.26, 74, 0xc8c5b5)
  b.dark.add(0, pad - 1.52, 23, 97, 0.5, 73, graphite)
  for (const x of [-45, -30, -15, 0, 15, 30, 45]) {
    for (const z of [-9, 21, 52]) {
      b.shell.add(x, -height * 0.5 - 3.15, z, 1.8, height - 5.5, 2.4, 0x9ba9ac)
      for (const side of [-1, 1])
        b.metal.add(x + side * 2, -10.1, z, 0.8, 8.6, 1.5, steel, 0, side * 0.52)
    }
    for (const z of [-11, 57]) b.lit.add(x, pad + 0.03, z, 9, 0.07, 0.17, 0xffdf94)
  }
  for (const x of [-32, 0, 32]) {
    b.dark.add(x, -1.38, -13, 31.98, 6.23, 0.49, graphite)
    b.metal.add(x, 1.82, -13, 31.98, 0.16, 0.6, gold)
    for (let i = -6; i <= 6; i++) b.metal.add(x + i * 2.4, -1.38, -13.29, 0.12, 6.31, 0.18, steel)
    board.install(works, x, -1.14, -13.38, 16, 4.67, Math.PI)
    for (const i of [-1, 1]) {
      b.lit.add(x + i * 12, 1.8, -13.32, 5.6, 0.065, 0.12, 0xffdda0)
      for (let j = 0; j < 5; j++)
        b.metal.add(x + i * (9.5 + j * 1.28), -1.1, -13.37, 0.38, 3.84, 0.09, 0xe09b43, 0, -0.47)
    }
  }
  // Modular stock and a clear assembly lane below the jib.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      b.dark.add(46 * side, -3.29, 4 + i * 10, 3.6, 2.53, 9, i % 2 ? 0x345667 : 0x8b5735)
      for (let j = 0; j < 8; j++)
        b.metal.add(46 * side, -1.99, 0.5 + i * 10 + j, 3.54, 0.079, 0.15, steel)
    }
    for (let i = 0; i < 7; i++) {
      b.metal.add(48 * side, -2.43, -10 + i * 11, 0.08, 4.27, 0.08, steel)
      b.lit.add(48 * side, -0.28, -10 + i * 11, 1.04, 0.24, 0.23, 0xffde97)
    }
    b.shell.add(48 * side, -4.19, 23, 0.37, 0.77, 72, ivory)
    b.lit.add(48 * side, -3.79, 23, 0.37, 0.065, 72, 0x9de6da)
  }
  const girder = 0xb48957,
    mast = -39,
    lane = -7
  for (let i = 0; i < 12; i++) {
    const y = i * 4 - 2.5
    for (const side of [-1, 1]) {
      for (const edge of [-1, 1])
        b.metal.add(mast + side * 1.35, y, lane + edge * 1.33, 0.26, 4.11, 0.26, girder)
      b.metal.add(mast, y, lane + side * 1.33, 0.16, 4.86, 0.17, gold, 0, side * 0.594)
      b.metal.add(mast + side * 1.35, y, lane, 0.17, 4.86, 0.16, gold, 0, 0, side * 0.594)
    }
  }
  for (const y of [42, 44.4]) b.metal.add(-20, y, lane, 67, 0.36, 0.55, gold)
  for (let i = 0; i < 32; i++)
    b.metal.add(-52 + i * 2.05, 43.2, lane, 0.21, 3.21, 0.26, gold, 0, (i % 2 ? 1 : -1) * 0.71)
  b.shell.add(-51, 40.9, lane, 5.48, 2.4, 3.1, ivory)
  b.dark.add(mast + 2.7, 40.63, lane, 2.81, 2.68, 2.72, graphite)
  for (const x of [-52, 12.74, mast]) b.lit.add(x, 44.82, lane, 0.42, 0.53, 0.47, 0xff773e)
  for (const x of [-25, -24.5]) b.metal.add(x, 31, lane, 0.08, 22, 0.08, graphite)
  b.shell.add(-24.75, 19.6, lane, 1.1, 1.32, 0.63, amber)
  b.build(works, true)

  const types = new Map<string, T.Group>()
  function shell(kind: string) {
    const model = group(works, 0, 0, 23)
    const { metal, dark, shell, lit, build } = parts(m)
    const floors = (x: number, z: number, width: number, depth: number, top: number) => {
      for (let i = -1; i <= top; i++) {
        const y = i * 4.8
        shell.add(x, y, z, width, 0.5, depth, ivory)
        if (i === top) continue
        if (i < top - 2)
          dark.add(x, y + 2.4, z, width - 0.95, 4.4, depth - 0.88, i % 3 ? 0x425b66 : 0x53818a)
        else
          for (let j = -2; j <= 2; j++)
            metal.add(x + j * width * 0.233, y + 2.4, z - depth * 0.47, 0.39, 4.8, 0.49, steel)
        if (i % 3 === 0) lit.add(x, y - 0.26, z - depth * 0.5, width * 0.97, 0.18, 0.13, 0xffde98)
      }
    }
    if (kind === '海洋馆穹顶' || kind === '生态温室') {
      const marine = kind === '海洋馆穹顶'
      const glass = m.glass.clone()
      glass.color.set(marine ? 0x82cbd9 : 0xb4dab4)
      const radius = 30
      mesh(model, new T.SphereGeometry(radius, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0, 0)
      const frames = new Batch(new T.TorusGeometry(30.05, 0.23, 6, 54, Math.PI), m.metal)
      for (let i = 0; i < 16; i++) frames.add(0, 0, 0, 1, 1, 1, i % 2 ? ivory : steel, (i * Math.PI) / 16)
      const hoops = new Batch(new T.TorusGeometry(1, 0.008, 5, 72), m.metal)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.172,
          r = Math.cos(a) * 30.23
        hoops.add(0, Math.sin(a) * radius, 0, r, r, 30, ivory, 0, 0, Math.PI / 2)
      }
      const drums = new Batch(new T.CylinderGeometry(1, 1, 1, 64), m.paint)
      drums.add(0, -2.26, 0, 32, 4.58, 32, 0x244352)
      drums.add(0, -0.25, 0, 32.4, 0.58, 32.4, ivory)
      drums.add(0, 0.12, 0, 29.52, 0.19, 29.52, marine ? 0x08798c : 0x41684b)
      for (let i = 0; i < 3; i++) {
        const y = i * 4.82,
          w = marine ? 13 + i : 12 - i * 2
        drums.add(0, y + 2.46, 0, w, 4.84, w, marine ? 0x16485a : 0x347767)
        drums.add(0, y + 4.79, 0, w + 1, 0.36, w + 1, ivory)
        for (let k = 0; k < 26; k++) {
          const a = (Math.PI * 2 * k) / 26
          const x = Math.cos(a),
            z = Math.sin(a)
          metal.add(w * x, y + 2.46, w * z, 0.27, 4.91, 0.27, steel)
          lit.add(
            (w + 0.18) * x,
            y + 2.46,
            (w + 0.18) * z,
            0.12,
            3.76,
            0.12,
            marine ? 0x8feef1 : 0xffd698,
          )
        }
      }
      for (let i = 0; i < 32; i++) {
        const a = (Math.PI * i) / 16
        const x = Math.cos(a),
          z = Math.sin(a)
        metal.add(31.05 * x, -2.15, 31.05 * z, 1.32, 4.36, 2.3, steel, -a)
        lit.add(32 * x, -0.91, 32 * z, 0.11, 0.25, 5.4, 0x72ebfc, -a)
        if (i % 4 === 0) shell.add(22.4 * x, 0.67, 22.4 * z, 16, 0.8, 2.2, ivory, -a)
        if (!marine) {
          for (let j = -1; j <= 1; j++)
            drums.add((21 + j * 3) * x, 1.02, (21 + j * 3) * z, 1.7, 1.61, 1.7, 0x54723d)
        }
      }
      frames.build(model, true)
      hoops.build(model, true)
      drums.build(model, true)
    } else if (kind === '场馆看台') {
      for (const side of [-1, 1])
        for (let i = 0; i < 15; i++) {
          const x = side * (i + 6),
            y = i * 1.31
          shell.add(x, (y + pad) / 2, i * 1.25, 12 + i, y - pad, 1.25, ivory)
          metal.add(x, y + 0.31, i * 1.25, 11 + i, 0.66, 0.68, 0x326b7a)
          lit.add(x, y - 0.22, i * 1.25 - 0.64, 11 + i, 0.22, 0.08, 0xffe5b1)
        }
      for (const x of [-38, 38]) {
        metal.add(x, 11.7, 12, 0.58, 32.61, 0.74, steel)
        lit.add(x, 28, 12, 6.64, 2.74, 0.51, 0xffefd1)
      }
    } else if (kind === '商务塔楼' || kind === '住宅街区') {
      floors(-14, 2, 22, 23, kind === '商务塔楼' ? 9 : 4)
      floors(13, 9, 25, 24, kind === '商务塔楼' ? 6 : 2)
      floors(34, 0, 15, 18, 1)
    } else {
      const rows = kind === '庭院组团'
      if (rows) {
        floors(-23, 6, 18, 34, 3)
        floors(23, 6, 18, 34, 3)
        floors(0, 21, 28, 10, 2)
      } else {
        floors(0, 6, 64, 28, 0)
        const gallery = kind === '公共展厅'
        // The ribs follow both eaves of each inclined roof panel.
        for (let i = -7; i <= 7; i++) {
          const slope = gallery ? i * 0.065 : 0
          const y = gallery ? 16.3 + 1.9 * Math.sin(i * 0.44) : 15
          const x = i * 4.3
          shell.add(x, y, 6, 4.26, 1.31, 30, ivory, 0, 0, slope)
          dark.add(x, y - 0.71, 6, 4.02, 0.24, 29.7, graphite, 0, 0, slope)
          for (const edge of [-1, 1]) {
            const v = edge * 12.4
            const h = y - 0.67 - Math.sin(slope) * v
            metal.add(x, h / 2, 6 + Math.cos(slope) * v, 0.5, h, 0.78, steel)
            lit.add(x, h - 0.21, 6 + Math.cos(slope) * v + edge * 0.49, 4.13, 0.18, 0.35, 0xffdb99)
          }
          if (i % 2 === 0)
            dark.add(
              x,
              y + Math.cos(slope) * 0.73,
              6 + Math.sin(slope) * 0.73,
              2.23,
              0.21,
              24.8,
              0x486a76,
              0,
              0,
              slope,
            )
        }
        if (gallery) {
          for (const x of [-15, 15]) dark.add(x, 4.68, 6, 18, 9.41, 17, 0x345363)
        } else {
          for (let i = 0; i < 8; i++) {
            const x = -24 + i * 6.9
            dark.add(x, 2.08, 7, 5.2, 4.16, 16, i % 2 ? steel : 0x47767d)
            metal.add(x, 4.22, 7, 5.5, 0.21, 16.1, gold)
          }
        }
      }
    }
    build(model, true)
    types.set(kind, model)
    return model
  }
  let previous: Stop | undefined
  let model: T.Group | undefined
  return (stop: Stop) => {
    if (stop === previous) return
    previous = stop
    const kind = siteKind(stop)
    if (model) model.visible = false
    model = types.get(kind) ?? shell(kind)
    model.visible = true
    model.position.x = Math.sin(stop.s * 0.017) * 1.5
    board.refresh((c) => {
      stripe(c, 0, 0, 1536, 448, '#12242e')
      stripe(c, 0, 0, 1536, 12, '#ffca75')
      for (let i = -1; i < 25; i++) {
        c.fillStyle = '#e6a851'
        c.beginPath()
        c.moveTo(64 * i, 448)
        c.lineTo(64 * i + 32, 448)
        c.lineTo(64 * i + 66, 414)
        c.lineTo(64 * i + 34, 414)
        c.fill()
      }
      type(c, 'R A M A     /     ' + stop.id, 60, 83, 53, 600, '#91b9c2')
      type(c, stop.name, 56, 208, 105, 650, '#eef7f4', 'left', 867)
      type(c, kind + '     ·     暂未开放', 61, 338, 54, 500, '#bfdbdf')
      stripe(c, 969, 78, 3, 269, '#607783')
      type(c, '建设中', 1254, 182, 116, 700, '#ffd18b', 'center')
      type(c, 'UNDER CONSTRUCTION', 1256, 304, 39, 600, '#eebd74', 'center')
    })
  }
}

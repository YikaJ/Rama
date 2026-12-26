import * as T from 'three'
import { Parts, tau } from './parts'
import { random } from './structure'

// A small leaf cluster is shared by branches of varying inclination. Alpha
// test writes true depth, so canopies never sort over the transit gallery.
function foliage() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!,
    rand = random(807)
  for (let j = 0; j < 97; j++) {
    const a = 2.4 * j,
      r = rand() ** 0.65 * 101,
      x = 128 + r * Math.cos(a),
      y = 126 + r * Math.sin(a)
    const v = 0.44 + 0.41 * rand() + 0.36 * (1 - y / 256)
    for (let i = 0; i < 49; i++) {
      const yaw = rand() * tau,
        d = rand() ** 0.5 * 22
      const light = v * (0.5 + 0.88 * rand())
      const tone = Math.round(153 * light)
      c.fillStyle =
        'rgb(' +
        Math.round(0.76 * tone) +
        ',' +
        tone +
        ',' +
        Math.round(0.52 * tone) +
        ')'
      c.beginPath()
      c.ellipse(
        x + d * Math.cos(yaw),
        y + d * Math.sin(yaw),
        3 + rand() * 4,
        1.6 + rand() * 2,
        yaw,
        0,
        tau,
      )
      c.fill()
    }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 2
  return tex
}

export function orchard() {
  const branches = new T.MeshStandardMaterial({ color: 0x4c3826 })
  const pos: number[] = [],
    rgb: number[] = [],
    uv: number[] = [],
    norm: number[] = []
  const rand = random(337)
  function spray(
    x: number,
    y: number,
    h: number,
    r: number,
    angle: number,
    slope: number,
    light: number,
  ) {
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const a = (u - 0.5) * 2 * r,
        b = (v - 0.5) * 1.8 * r
      const t = light * (0.57 + 0.51 * v)
      pos.push(
        x + a * Math.cos(angle) - b * Math.sin(angle) * slope,
        y + a * Math.sin(angle) + b * Math.cos(angle) * slope,
        -h - b * Math.sqrt(1 - slope * slope),
      )
      norm.push(0, 0, -1)
      rgb.push(t * 0.83, t, t * 0.92)
      uv.push(u, v)
    }
  }
  function tree(p: Parts, x: number, y: number, h: number) {
    const light = 0.66 + 0.43 * rand()
    const top = x + rand() - 0.5
    p.strut(branches, [x, y, -0.89], [top, y, -h], 0.142, 7)
    for (let j = 0; j < 8; j++) {
      const a = 2.39 * j + rand() * 0.4,
        d = 1.95 * (1 - j / 11) + rand() * 0.53
      const dx = top + d * Math.sin(a),
        dy = y + d * Math.cos(a)
      const ht = h - 0.94 + j * 0.38 + rand() * 0.37
      const t = 0.32 + 0.07 * j
      p.strut(
        branches,
        [x + (top - x) * t, y, -(0.89 + (h - 0.89) * t)],
        [dx, dy, -ht],
        0.058,
        4,
      )
      for (let i = 0; i < 3; i++)
        spray(
          dx,
          dy,
          ht + 0.47,
          1.3 + rand() * 0.79,
          a + i * 1.97,
          0.35 + rand() * 0.44,
          light * (0.67 + j * 0.084),
        )
    }
    for (let j = -3; j <= 3; j++)
      spray(
        x + j * 1.11,
        y + rand() * 3 - 1.5,
        1.43,
        0.75 + rand() * 0.62,
        rand() * tau,
        0.47,
        0.86,
      )
  }
  function bake() {
    const geo = new T.BufferGeometry()
    for (const [name, array, size] of [
      ['position', pos, 3],
      ['color', rgb, 3],
      ['normal', norm, 3],
      ['uv', uv, 2],
    ] as const)
      geo.setAttribute(name, new T.Float32BufferAttribute(array, size))
    return { geo, map: foliage() }
  }
  return { tree, bake }
}

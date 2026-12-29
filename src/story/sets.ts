import * as T from 'three'
import { Kit, mat as m, vec, glow } from '../opening/fabric'
import { sign } from '../models/sign'
import { random } from '../models/structure'
import { tau, type V } from '../models/parts'
import { sky } from '../sky'
import { Batch, group, mesh, flat, canvas, texture, stone } from '../rama/kit'
import { steps, run, rise, curve, spiral, anchors } from './floor'
import type { Room } from './script'
import { viewingDay } from './observatory'

const sides = [-1, 1]
const cold = glow(0x53bdff, 2.2)
function light(root: T.Group, p: V, c: number, power: number, limit: number) {
  const l = new T.PointLight(c, power, limit, 2)
  l.position.set(...p)
  root.add(l)
  return l
}

function deck(k: Kit, width: number, z0: number, z1: number, y = 0) {
  const strips = new Batch()
  const count = Math.ceil((z1 - z0) / 1.52),
    dz = (z1 - z0) / count
  const cols = Math.ceil(width / 1.6),
    dx = width / cols
  for (let row = 0; row < count; row++) {
    const z = z0 + dz * (row + 0.5)
    for (let i = 0; i < cols; i++) {
      const x = dx * (i + 0.5) - width / 2
      k.box(
        i === 0 || i === cols - 1 ? m.deep : m.steel,
        [x, y - 0.06, z],
        [dx - 0.012, 0.12, dz - 0.012],
      )
      for (const s of sides)
        strips.add(x + s * (dx / 2 - 0.087), y + 0.001, z + dz * 0.42, 0.058, 0.003, 0.025, 0x111c22)
    }
    for (const s of sides) {
      const x = s * (width / 2 - 0.42)
      k.box(m.bronze, [x, y + 0.004, z], [0.037, 0.008, dz - 0.022])
      k.box(m.black, [x - 0.2 * s, y + 0.006, z], [0.14, 0.012, dz * 0.75])
      k.box(row % 3 ? cold : m.heat, [x - 0.2 * s, y + 0.014, z], [0.034, 0.009, dz * 0.46])
    }
  }
  k.box(m.black, [0, y - 0.15, (z0 + z1) / 2], [width, 0.13, z1 - z0])
  return strips
}
function rail(k: Kit, start: V, end: V, n: number) {
  const a = vec(...start),
    b = vec(...end)
  for (const dy of [0.12, 0.48, 1.05]) {
    const shift = vec(0, dy, 0)
    k.strut(
      dy === 1.05 ? m.rail : m.steel,
      a.clone().add(shift).toArray(),
      b.clone().add(shift).toArray(),
      dy === 1.05 ? 0.045 : 0.028,
    )
  }
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n)
    k.box(m.steel, [p.x, p.y + 0.53, p.z], [0.072, 1.06, 0.072])
    k.box(m.metallic, [p.x, p.y + 0.09, p.z], [0.16, 0.18, 0.16])
    k.box(m.charcoal, [p.x, p.y + 1.05, p.z], [0.11, 0.105, 0.11])
  }
}
function screen(root: T.Group, p: V, title: string, detail: string, w: number, color = '#a4efff') {
  const c = canvas(640, 320)
  c.fillStyle = '#07141e'
  c.fillRect(0, 0, 640, 320)
  c.fillStyle = color
  c.fillRect(29, 21, 49, 7)
  c.font = '500 23px monospace'
  c.fillText('ARK    /    ' + title, 28, 71, 574)
  c.font = '600 66px "PingFang SC",sans-serif'
  c.fillText(detail, 25, 166, 578)
  for (let i = 0; i < 65; i++) {
    c.globalAlpha = 0.7
    c.fillRect(
      31 + i * 9,
      274,
      5,
      -6 - (Math.sin(0.11 * i) * 0.5 + 0.5) * 23 - 19 * Math.sin(i * 17) ** 6,
    )
  }
  c.fillRect(31, 286, 576, 1)
  const map = texture(c)
  const plane = mesh(root, new T.PlaneGeometry(w, w / 2), new T.MeshBasicMaterial({ map }), ...p)
  plane.material.userData.ownedMap = true
  return plane
}
function stand(g: T.Group, id: string, top: string, line: string, w = 1.05) {
  const [x, y, z] = anchors[id]
  const k = new Kit()
  k.pill(m.steel, [x, y * 0.44, z - 0.212], [w * 0.74, y * 0.88, 0.278], 0.057)
  k.pill(m.black, [x, y, z - 0.14], [w + 0.096, w / 2 + 0.1, 0.24], 0.041)
  k.box(m.cyan, [x, y - w / 4 - 0.11, z + 0.047], [w * 0.66, 0.022, 0.022])
  k.pill(m.metallic, [x, y - w / 4 - 0.158, z - 0.06], [w, 0.18, 0.28])
  for (let i = 0; i < 9; i++)
    k.box(
      i < 2 ? m.heat : m.rubber,
      [x + w * (i - 4) * 0.096, y - w / 4 - 0.15, z + 0.086],
      [w * 0.07, 0.046, 0.013],
    )
  g.add(k.build(id))
  return screen(g, [x, y, z], top, line, w)
}
function shutters(root: T.Group, z: number, half: number, height: number, title: string) {
  const k = new Kit()
  for (const s of sides) {
    const x = s * (half + 0.14)
    k.pill(m.steel, [x, height / 2, z], [0.31, height + 0.17, 0.66], 0.045)
    k.box(m.rubber, [x, height / 2, z + 0.328], [0.13, height - 0.07, 0.042])
    k.box(m.heat, [x, height * 0.79, z + 0.355], [0.039, height * 0.26, 0.028])
    for (let j = 0; j < 8; j++)
      k.box(m.copper, [x, 0.12 + j * 0.108, z + 0.36], [0.19, 0.052, 0.024], [0, 0, s * 0.48])
  }
  k.pill(m.deep, [0, height + 0.23, z], [half * 2 + 0.62, 0.55, 0.67], 0.045)
  k.box(m.lit, [0, height + 0.066, z + 0.339], [half * 1.81, 0.021, 0.066])
  sign(root, title, 1.67, 0.21, [0, height + 0.29, z + 0.341])
  root.add(k.build('seal'))
  return sides.map((s) => {
    const leaf = new Kit()
    leaf.pill(m.deep, [s * half * 0.5, height / 2, 0], [half, height, 0.19], 0.035)
    for (const y of [0.25, 0.75]) {
      leaf.pill(
        m.ivory,
        [s * half * 0.525, height * y, 0.103],
        [half * 0.861, height * 0.5 - 0.048, 0.09],
        0.023,
      )
      leaf.box(m.steel, [s * half * 0.83, height * y, 0.153], [half * 0.066, height * 0.41, 0.024])
    }
    leaf.box(m.orange, [s * half * 0.5, 0.9, 0.16], [half * 0.96, 0.138, 0.019])
    leaf.box(m.black, [s * 0.04, height * 0.5, 0.142], [0.076, height - 0.012, 0.07])
    leaf.box(m.cyan, [s * 0.04, height * 0.63, 0.183], [0.026, 0.32, 0.019])
    for (let j = 0; j < 6; j++)
      leaf.box(m.rubber, [s * half * 0.45, 0.14 + j * 0.042, 0.152], [half * 0.56, 0.023, 0.02])
    const door = leaf.build('sliding panel')
    door.position.z = z
    root.add(door)
    return door
  })
}
function observatory(root: T.Group, renderer: T.WebGLRenderer) {
  const k = new Kit()
  deck(k, 13.4, -6, 11).build(root)
  const glass = new T.MeshStandardMaterial({
    color: 0x6ca1bc,
    transparent: true,
    opacity: 0.15,
    roughness: 0.15,
    metalness: 0.6,
    depthWrite: false,
  })
  for (let i = 0; i < 6; i++) {
    const z = -5.5 + i * 3.16
    for (const s of sides) {
      const x = s * 6.35
      k.pill(m.deep, [x, 1.1, z], [0.49, 2.28, 0.48], 0.045)
      k.box(m.copper, [x * 0.962, 1.02, z], [0.07, 1.95, 0.37])
      k.box(m.lit, [x * 0.955, 1.47, z], [0.034, 0.7, 0.11])
      if (i < 5) {
        k.box(m.steel, [x, 1, z + 1.58], [0.24, 2, 3.12])
        k.box(m.ivory, [x * 0.984, 1.54, z + 1.58], [0.16, 0.74, 3.03])
        k.box(m.heat, [x * 0.945, 0.25, z + 1.58], [0.12, 0.04, 2.78])
      }
    }
    for (const [r, t, mat] of [
      [6.35, 0.31, m.steel],
      [6.12, 0.057, m.metallic],
      [6.027, 0.017, i % 2 ? m.heat : cold],
    ] as const)
      k.add(new T.TorusGeometry(r, t, 7, 56, Math.PI), mat, [0, 2, z])
  }
  for (let i = 0; i <= 14; i++) {
    const a = (i * Math.PI) / 14
    k.strut(
      m.steel,
      [6.45 * Math.cos(a), 2 + 6.45 * Math.sin(a), -5.5],
      [6.45 * Math.cos(a), 2 + 6.45 * Math.sin(a), 10.3],
      0.135,
    )
  }
  k.box(m.deep, [0, 4, 10.3], [13, 9, 0.36])
  rail(k, [-6, 0, -4.64], [6, 0, -4.64], 10)
  k.box(glass, [0, 0.56, -4.64], [11.9, 0.91, 0.02])
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      k.pill(m.teal, [s * 4.76, 0.45, 0.56 + 0.82 * i], [1.12, 0.18, 0.8], 0.06)
      k.pill(m.lining, [s * 5.22, 0.79, 0.56 + 0.82 * i], [0.22, 0.67, 0.8], 0.06)
    }
    k.box(m.deep, [s * 4.76, 0.21, 2.2], [0.89, 0.41, 4.06])
  }
  k.pill(m.steel, [4.58, 2.03, -4.26], [3.79, 4.09, 1.77], 0.17)
  k.pill(m.black, [4.71, 1.66, -3.34], [2.15, 3.48, 0.16])
  shutters(group(root, 4.75, 0, 0), -3.16, 0.86, 2.68, 'F2   /   35')
  stand(root, 'call', 'F2   TRANSFER', '35  /  中轴', 0.69)
  const updateBooth = viewingDay(root)
  for (let i = 0; i < 5; i++) k.box(m.metallic, [0, 0.016, -4.1 + i * 0.32], [1.08, 0.016, 0.043])
  root.add(k.build('observatory'))
  light(root, [-3, 4, -2], 0x77c4ff, 32, 12)
  light(root, [4.6, 3, -1.9], 0xffb066, 15, 6)
  const stars = new T.BufferGeometry(),
    dots = []
  const rng = random(2187)
  for (let i = 0; i < 12500; i++) {
    const a = rng() * tau,
      t = rng() * 2 - 1,
      f = 480 * Math.sqrt(1 - t * t)
    dots.push(f * Math.cos(a), t * 480, f * Math.sin(a))
  }
  stars.setAttribute('position', new T.Float32BufferAttribute(dots, 3))
  root.add(
    new T.Points(
      stars,
      new T.PointsMaterial({ size: 1.45, transparent: true, opacity: 0.64, color: 0xb6dbff }),
    ),
  )
  const memory = mesh(
    root,
    new T.PlaneGeometry(520, 325),
    new T.MeshBasicMaterial({ map: sky(renderer), transparent: true }),
    0,
    18,
    -203,
  )
  const material = memory.material as T.MeshBasicMaterial
  material.userData.ownedMap = true
  return (s: Stage) => {
    updateBooth(s)
    const leaving = s.shot === 'leaving'
    const f = leaving ? s.u : 0
    memory.visible = ['ration', 'echo', 'child', 'book'].includes(s.shot) || leaving
    material.opacity = 1 - f * f
    memory.position.y = 40 - f * 52
    memory.scale.setScalar(1 - 0.21 * f)
  }
}

export type Stage = {
  near?: number
  id: string
  shot: string
  u: number
  t: number
  elapsed: number
  has: (id: string) => boolean
}
function elevator(root: T.Group) {
  const k = new Kit()
  deck(k, 3.4, -1.7, 1.7).build(root)
  const glass = new T.MeshStandardMaterial({
    color: 0x77a8b9,
    transparent: true,
    opacity: 0.14,
    metalness: 0.7,
    roughness: 0.09,
    depthWrite: false,
  })
  for (const s of sides) {
    for (const t of sides)
      for (const shift of [0, 0.19]) {
        k.strut(
          m.metallic,
          [s * 1.58, 0, t * (1.58 - shift)],
          [s * 1.58, 3.6, t * (1.58 - shift)],
          0.068,
          14,
        )
        for (const y of [0.1, 3.4]) k.box(m.steel, [s * 1.58, y, t * 1.47], [0.24, 0.32, 0.44])
      }
    k.box(glass, [0, 1.75, 1.61 * s], [3.18, 3.5, 0.024])
    k.box(glass, [1.61 * s, 1.75, 0], [0.024, 3.5, 3.18])
    k.box(cold, [1.5 * s, 3.26, 0], [0.073, 0.055, 2.84])
    rail(k, [s * 1.42, 0, -1.37], [s * 1.42, 0, 1.37], 3)
    k.box(m.deep, [s * 1.74, 1.76, 0], [0.26, 3.86, 0.33])
  }
  rail(k, [-1.4, 0, -1.31], [1.4, 0, -1.31], 4)
  k.pill(m.steel, [0, 3.6, 0], [3.5, 0.32, 3.5], 0.09)
  k.box(m.lit, [0, 3.4, 0], [1.36, 0.1, 0.45])
  sign(root, 'F2    /    M0', 0.98, 0.14, [0, 1.33, -1.31])
  k.box(m.deep, [0, 1.33, -1.35], [1.25, 0.245, 0.07])
  root.add(k.build('F2'))
  const guide = new Batch(),
    railLights = new Batch(undefined, cold)
  for (const s of sides) {
    guide.add(s * 2.2, 0, 0, 0.5, 270, 0.62, 0x627889)
    for (let i = -15; i < 16; i++) {
      guide.add(s * 2.6, i * 6, -3.1, 0.43, 0.4, 6.4, 0x46586c)
      guide.add(0, i * 6, -6.1, 5.65, 0.42, 0.37, 0x788b92)
      railLights.add(0, i * 6, -5.94, 3.54, 0.08, 0.13, 0xffffff)
    }
  }
  const moving = group(root)
  guide.build(moving)
  railLights.build(moving)
  const wall = new Batch(),
    lines = new Batch(undefined, flat(0xffffff))
  const rng = random(334)
  for (let j = 0; j < 20; j++)
    for (let i = 0; i < 128; i++) {
      const a = (tau * i) / 128,
        r = 104 + 24 * rng()
      wall.add(r * Math.sin(a), j * 8 - 125, r * Math.cos(a), 5.12, 7.8, 42, 0x30455b, a)
      lines.add(
        (r - 21) * Math.sin(a),
        j * 8 - 121,
        (r - 21) * Math.cos(a),
        3.6,
        0.42,
        0.3,
        rng() > 0.68 ? 0xffbd76 : 0x84c6ef,
        a,
      )
    }
  const ring = group(root)
  wall.build(ring)
  lines.build(ring)
  light(root, [0, 3.12, 0.4], 0x96dcff, 5, 5)
  return (s: Stage) => {
    const lift = s.shot === 'cabin' ? 0 : s.shot === 'rise' ? s.u : 1
    moving.position.y = -lift * 38
    ring.position.y = -lift * 54
    ring.rotation.y = -s.t * 0.034
  }
}

function passage(root: T.Group) {
  const k = new Kit()
  deck(k, 5.55, -5, 9.8).build(root)
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      const z = -4.7 + i * 1.72,
        x = s * 2.67
      k.pill(m.steel, [x, 1.96, z], [0.32, 4.03, 0.24], 0.038)
      k.box(m.ivory, [x * 1.05, 2.16, z + 0.82], [0.27, 2.45, 1.52])
      k.box(m.deep, [x, 0.46, z + 0.82], [0.4, 0.91, 1.52])
      k.box(m.steel, [x * 0.93, 0.22, z + 0.84], [0.05, 0.29, 1.62])
      k.box(m.orange, [x * 0.98, 1.23, z + 0.84], [0.09, 0.18, 1.49])
      k.box(m.cyan, [x * 0.92, 2.75, z], [0.03, 0.61, 0.08])
      k.box(m.metallic, [x * 0.84, 3.25, z], [1.32, 0.33, 0.28], [0, 0, -s * 0.77])
      k.box(m.black, [0, 3.78, z], [4, 0.25, 0.42])
      if (i % 2 === 0) k.box(m.lit, [s * 0.72, 3.62, z], [1.22, 0.05, 0.142])
      for (let j = 0; j < 6; j++)
        k.box(m.black, [x * 0.944, 0.42 + j * 0.063, z + 0.85], [0.02, 0.043, 1.29])
    }
    for (let l = 0; l < 3; l++) {
      const x = s * (1.24 + l * 0.32)
      k.strut(l === 0 ? m.copper : m.steel, [x, 3.99, -5], [x, 3.99, 10], 0.126)
    }
    k.strut(m.copper, [s * 2.36, 1, -4.6], [s * 2.36, 1, 10], 0.048)
    k.box(m.deep, [s * 2.17, 1.94, -5.16], [1.86, 4.2, 0.3])
    k.pill(m.steel, [s * 2.2, 2.1, -4.91], [0.8, 3.54, 0.22])
    for (let j = 0; j < 12; j++) k.box(m.black, [s * 1.95, 2.15 + j * 0.077, -4.78], [0.23, 0.035, 0.08])
  }
  k.box(m.deep, [0, 4.18, 2], [5.8, 0.17, 16])
  k.box(m.steel, [0, 3.6, -5.1], [5.6, 1.4, 0.37])
  k.box(m.deep, [0, 1.95, 9.7], [5.65, 4.16, 0.46])
  // A short lit vestibule remains visible through the faulty leaves.
  k.box(m.steel, [0, -0.15, -6.98], [3, 0.28, 4.4])
  k.box(m.deep, [0, 1.7, -9], [4, 4, 0.31])
  for (let j = 0; j < 6; j++) {
    const z = -5.32 - j * 0.64
    k.box(m.steel, [0, 2.89, z], [3.35, 0.19, 0.63])
    for (const s of sides) k.box(m.steel, [s * 1.44, 1.31, z], [0.19, 3.1, 0.63])
    k.box(m.heat, [0, 2.74, z], [2, 0.074, 0.085])
  }
  sign(root, '07', 1.13, 0.8, [0, 1.52, -8.83])
  const doors = shutters(root, -4.94, 1.21, 2.76, '06    /    07')
  const screenA = stand(root, 'socket', '07 / 06    AIRLOCK', '校验循环', 0.87)
  const screenB = screen(root, anchors.socket, '07 / 06    AIRLOCK', '测试正常', 0.87, '#a4ffd2')
  stand(root, 'archive', 'SERVICE   /   LOG', '历史工单', 0.87)
  k.box(m.deep, [-2.06, 1.11, 0.35], [0.87, 2.24, 0.34])
  root.add(k.build('service'))
  const beacon = light(root, [0.07, 2.81, -3.37], 0xff430e, 24, 6)
  light(root, [-0.3, 3.2, 1.6], 0x93d7ff, 14, 7)
  return (s: Stage) => {
    const restored = s.has('repair')
    const off = s.has('cut') || s.has('trip')
    let amount = 0.47 + 0.43 * Math.sin(4.6 * s.t)
    if (s.id === 'connect') amount = 0.86
    if (off) amount = s.has('cut') ? 0.86 : 0.07
    if (restored) amount *= 1 - T.MathUtils.smoothstep(s.elapsed, 0, 2)
    doors.forEach((door, i) => (door.position.x = sides[i] * 1.21 * amount))
    screenA.visible = !restored
    screenB.visible = restored
    beacon.color.set(restored ? 0x36ffe5 : 0xff430e)
    beacon.intensity = restored ? 7 : off ? 1 : 12 + 12 * Math.sin(s.t * 5)
  }
}

function dwelling(root: T.Group) {
  const k = new Kit(),
    wood = stone(0xa07148),
    birch = stone(0xd0ac78)
  const cream = stone(0xf2e6cf),
    leaf = stone(0x59994b),
    red = stone(0xbe2c29)
  k.box(m.steel, [0, -0.128, 0], [7.2, 0.24, 11])
  for (let j = 0; j < 13; j++) k.box(wood, [j * 0.53 - 3.18, -0.04, 0.6], [0.525, 0.08, 10])
  for (const s of sides) {
    k.box(m.deep, [s * 3.55, 1.55, 0], [0.24, 3.19, 11])
    for (let j = 0; j < 6; j++) {
      k.pill(m.ivory, [s * 3.41, 1.56, -3.43 + j * 1.61], [0.22, 2.93, 1.59], 0.055)
      k.box(wood, [s * 3.26, 1.2, -3.43 + j * 1.61], [0.08, 0.14, 1.61])
      k.box(m.deep, [s * 3.17, 2.84, -3.43 + j * 1.61], [0.34, 0.45, 1.63])
      k.box(m.heat, [s * 3.04, 2.59, -3.43 + j * 1.61], [0.04, 0.038, 1.56])
    }
    k.box(m.steel, [0, 1.53, 0.54 + s * 4.92], [7.04, 3.4, 0.42])
  }
  k.box(m.charcoal, [0, 3.13, 0.5], [7, 0.19, 10])
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.88
    k.pill(m.ivory, [x, 0.85, -4.05], [0.87, 1.7, 0.25])
    k.box(wood, [x, 2.7, -3.89], [0.86, 0.7, 0.53])
    k.box(m.heat, [x, 2.34, -3.8], [0.85, 0.025, 0.116])
    k.box(m.black, [x, 2.5, -3.61], [0.32, 0.042, 0.033])
  }
  // Two berths, the galley and a small table share one pressure compartment.
  k.pill(m.deep, [-2.36, 0.26, -0.78], [1.67, 0.52, 3.32], 0.078)
  k.pill(m.white, [-2.36, 0.57, -0.78], [1.66, 0.21, 3.32], 0.08)
  k.pill(m.teal, [-2.36, 0.71, -1.32], [1.71, 0.17, 2.19], 0.073)
  k.pill(m.worn, [-2.36, 0.81, -2.02], [1.22, 0.26, 0.56], 0.12)
  k.pill(m.lining, [-2.1, 0.915, 0.15], [0.54, 0.59, 0.32], 0.063)
  const straps = stone(0x16a39c)
  for (const s of sides) k.pill(straps, [-2.1 + s * 0.16, 0.935, 0.188], [0.075, 0.608, 0.34], 0.022)
  k.box(wood, [2.76, 0.49, -0.3], [1.16, 0.99, 5.7])
  k.box(m.ivory, [2.76, 1.026, -0.3], [1.24, 0.084, 5.77])
  for (let i = 0; i < 7; i++) {
    k.box(m.ivory, [2.17, 0.52, -2.67 + i * 0.79], [0.054, 0.88, 0.772])
    k.box(m.black, [2.13, 0.77, -2.67 + i * 0.79], [0.03, 0.055, 0.43])
  }
  k.box(m.glass, [2.7, 1.079, -0.28], [0.87, 0.026, 1.1])
  k.pill(birch, [0.43, 0.803, -1.47], [1.79, 0.103, 1.81], 0.048)
  k.box(m.deep, [0.43, 0.39, -1.47], [0.41, 0.79, 0.41])
  for (const x of [-0.94, 1.65]) {
    k.pill(m.teal, [x, 0.425, -1.56], [0.65, 0.159, 0.67], 0.046)
    k.box(m.steel, [x, 0.184, -1.56], [0.372, 0.35, 0.4])
  }
  for (let i = 0; i < 3; i++) {
    const x = [-0.1, 0.95, 0.4][i],
      z = [-1.61, -1.68, -0.994][i]
    k.add(new T.CylinderGeometry(0.188, 0.127, 0.078, 32), cream, [x, 0.89, z])
    for (let j = 0; j < 19; j++) {
      const a = j * 2.4
      k.ball(
        j % 6 ? leaf : red,
        [x + 0.09 * Math.cos(a), 0.94 + j * 0.001, z + 0.09 * Math.sin(a)],
        [0.053, 0.023, 0.036],
        7,
        5,
      )
    }
    for (const s of sides)
      k.strut(
        wood,
        [x + 0.19, 0.868, z + s * 0.013 - 0.14],
        [x + 0.227, 0.878, z + 0.14 + s * 0.013],
        0.006,
      )
  }
  for (let i = 0; i < 2; i++) {
    const x = 0.74 + i * 0.163,
      z = -1.05
    k.add(new T.CylinderGeometry(0.062, 0.07, 0.254, 20), i ? m.white : leaf, [x, 0.984, z])
    k.add(new T.CylinderGeometry(0.035, 0.06, 0.043, 16), i ? m.white : leaf, [x, 1.128, z])
    k.add(new T.CylinderGeometry(0.036, 0.036, 0.031, 16), m.rail, [x, 1.162, z])
    const label = canvas(576, 212)
    label.fillStyle = i ? '#e7e4d5' : '#143f32'
    label.fillRect(0, 0, 576, 212)
    label.textAlign = 'center'
    label.fillStyle = i ? '#334552' : '#e6ce98'
    label.font = '600 46px sans-serif'
    label.fillText(i ? '净 水' : '禾 木 舰', 260, 79)
    label.font = '600 25px monospace'
    label.fillText(i ? 'H₂O   /   01' : 'VITAMIN   +   C', 260, 130)
    label.font = '18px monospace'
    label.fillText('500 mL   ·   ' + (i ? 'W-12' : 'HM-06'), 260, 174)
    for (let j = 0; j < 30; j++) label.fillRect(425 + j * 3, 44, 1 + (j % 2), 112)
    const wrap = new T.MeshStandardMaterial({ map: texture(label), roughness: 0.65 })
    wrap.userData.ownedMap = true
    const bottle = mesh(
      root,
      new T.CylinderGeometry(0.0648, 0.0688, 0.118, 40, 1, true),
      wrap,
      x,
      0.98,
      z,
    )
    bottle.rotation.y = Math.PI - 0.68
    for (const h of [1.11, 0.891]) k.ring(m.metallic, [x, h, z], h > 1 ? 0.062 : 0.069, 0.002)
  }
  k.strut(m.black, [0.43, 2.97, -1.47], [0.43, 2.31, -1.47], 0.018)
  k.add(new T.CylinderGeometry(0.106, 0.36, 0.26, 24), m.copper, [0.43, 2.196, -1.47])
  k.ball(m.heat, [0.43, 2.065, -1.47], [0.285, 0.031, 0.285])
  // The folded route is physically on the table among the sweets.
  k.box(cream, [0.37, 0.862, -1.996], [0.55, 0.006, 0.34])
  const label = canvas(440, 228)
  label.fillStyle = '#fbe4bf'
  label.fillRect(0, 0, 440, 228)
  label.fillStyle = '#ba3838'
  label.fillRect(16, 12, 408, 204)
  label.fillStyle = '#fce7ca'
  label.fillRect(34, 24, 373, 179)
  label.font = 'bold 44px sans-serif'
  label.fillStyle = '#a72526'
  label.fillText('草莓软糖', 179, 104)
  label.font = '20px monospace'
  label.fillText('HEMU   /   01', 182, 140)
  label.fillStyle = '#da393c'
  label.beginPath()
  label.moveTo(101, 177)
  label.bezierCurveTo(-13, 56, 198, 20, 149, 126)
  label.fill()
  for (let i = 0; i < 3; i++) {
    label.fillStyle = '#497447'
    label.beginPath()
    label.ellipse(105, 65, 43, 10, (i - 1) * 0.73, 0, tau)
    label.fill()
    for (let j = 0; j < 4 - i; j++) {
      label.fillStyle = '#ffe8af'
      label.fillRect(73 + 22 * j + i * 9, 95 + i * 23, 5, 8)
    }
  }
  const packaging = new T.MeshStandardMaterial({ map: texture(label), roughness: 0.38, metalness: 0.21 })
  packaging.userData.ownedMap = true
  for (let i = 0; i < 6; i++) {
    const x = 0.031 + i * 0.125,
      yaw = Math.sin(i * 31.73) * 0.47,
      z = -2.229 + 0.018 * Math.sin(i * 32.3)
    k.pill(i % 2 ? red : m.maroon, [x, 0.874, z], [0.112, 0.036, 0.068], 0.012, [0, yaw, 0])
    const tag = mesh(root, new T.PlaneGeometry(0.098, 0.054), packaging, x, 0.893, z)
    tag.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ')
    for (const side of sides)
      k.box(
        m.ivory,
        [x + 0.057 * side * Math.cos(yaw), 0.874, z - 0.057 * side * Math.sin(yaw)],
        [0.013, 0.012, 0.066],
        [0, yaw, 0],
      )
  }
  const ctx = canvas(840, 510)
  ctx.fillStyle = '#f7ebd7'
  ctx.fillRect(0, 0, 840, 510)
  ctx.strokeStyle = ctx.fillStyle = '#1c283b'
  ctx.strokeStyle = '#cfbea4'
  ctx.lineWidth = 1.6
  for (let i = 0; i < 2; i++) ctx.strokeRect(11 + i * 5, 11 + i * 5, 818 - i * 10, 488 - i * 10)
  ctx.strokeStyle = '#263f57'
  ctx.lineWidth = 3
  ctx.font = 'italic bold 58px monospace'
  ctx.fillText('3D 15:15 A017-C01', 143, 91)
  ctx.beginPath()
  ctx.ellipse(408, 299, 361, 140, 0, 0, tau)
  ctx.stroke()
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 2; j++) ctx.strokeRect(147 + 55 * i, 201 + j * 125, 49, 64)
  ctx.beginPath()
  ctx.moveTo(102, 296)
  ctx.lineTo(699, 296)
  ctx.stroke()
  ctx.font = 'italic 20px sans-serif'
  ctx.fillText('驾驶舱', 71, 283)
  ctx.fillText('尾舱', 689, 281)
  ctx.fillStyle = '#a33d31'
  ctx.fillText('×  O₂    8 h', 309, 421)
  ctx.beginPath()
  ctx.moveTo(335, 460)
  ctx.lineTo(557, 450)
  ctx.lineTo(535, 445)
  ctx.stroke()
  const note = mesh(
    root,
    new T.PlaneGeometry(0.548, 0.339),
    new T.MeshBasicMaterial({ map: texture(ctx) }),
    0.37,
    0.866,
    -1.996,
  )
  note.material.userData.ownedMap = true
  note.rotation.x = -Math.PI / 2
  root.add(k.build('galley'))
  light(root, [0.43, 1.958, -1.47], 0xffbb6c, 4.45, 5.6)
  light(root, [2.54, 2.1, 1.42], 0x9ad4ff, 3.51, 6.3)
}

// Cameras and catwalks use a tangent frame near the upper-right arc.
// The inner chamber is a single 1.5 km section of the 12 km column.
function magnet(root: T.Group, inside: boolean) {
  const steel = new Batch(),
    lights = new Batch(undefined, flat(0xffffff))
  const x = inside ? -77 : -93,
    y = inside ? -46 : -56
  const r = inside ? 80 : 100,
    span = inside ? 1500 : 12000
  const tube = group(root, x, y)
  const shell = stone(inside ? 0x617581 : 0xd8d7cc)
  const hull = inside ? 98 : 139
  const lining = stone(0x344554)
  lining.side = T.BackSide
  for (const [radius, mat] of [
    [r, shell],
    [hull, lining],
  ] as const) {
    const core = mesh(
      tube,
      new T.CylinderGeometry(radius, radius, span, 192, 1, true),
      mat,
      0,
      0,
      -span * 0.5 + 60,
    )
    core.rotation.x = -Math.PI / 2
  }
  // Open into the vanishing point, with decreasing tessellation at depth.
  for (const far of [false, true]) {
    const coils = new Batch(
      new T.TorusGeometry(r + 0.84, inside ? 0.84 : 0.43, far ? 4 : 6, far ? 60 : 112),
      new T.MeshStandardMaterial({ metalness: 0.58, roughness: 0.42 }),
    )
    const bands = new Batch(new T.TorusGeometry(hull - 1, 0.98, 5, far ? 48 : 96))
    const arc = new Batch(new T.TorusGeometry(r + 1.7, 0.093, 4, far ? 64 : 128), flat(0xffffff))
    const pitch = inside ? 4 : 12
    for (let j = far ? 24 : -4; j < (far ? 96 : 24); j++) {
      const z = -j * pitch
      coils.add(0, 0, z, 1, 1, 1, inside ? 0xc07c42 : 0x4f6070)
      if (inside && !far && j < 10)
        for (let k = 1; k <= 4; k++)
          coils.add(0, 0, z - k * 0.72, 1, 1, 0.29, k % 2 ? 0x844c31 : 0x96a4b5)
      if (j % 4 === 0) {
        bands.add(0, 0, z, 1, 1, 1, 0x5c6a7c)
        arc.add(0, 0, z, 1, 1, 1, j % 12 === 0 ? 0xffbc5e : 0x74cfef)
      }
    }
    coils.build(tube)
    bands.build(tube)
    arc.build(tube)
  }
  for (let i = 0; i < 72; i++) {
    const a = (i * tau) / 72
    function strip(b: Batch, r: number, z: number, w: number, h: number, d: number, c: number) {
      b.add(r * Math.cos(a), r * Math.sin(a), z, w, h, d, c, 0, a)
    }
    strip(steel, hull - 1.1, -400, 1.42, 1.58, 916, 0x485460)
    if (i % 6 === 0) strip(steel, r + 1.2, -400, 0.82, 2.72, 916, 0x768390)
    for (let j = 0; j < 37; j++) {
      const z = 44 - j * 19
      strip(steel, hull - 2, z, 1.74, 4.2, 7, 0x738493)
      strip(lights, hull - 2.9, z, 0.18, 1.5, 4.5, i % 6 ? 0xa2dfff : 0xffb764)
      if (i % 3 === 0) strip(lights, r + 1.72, z, 0.21, 0.33, 12, 0xffb359)
    }
  }
  steel.build(tube)
  lights.build(tube)
}
function platform(root: T.Group) {
  magnet(root, false)
  const k = new Kit()
  deck(k, 8.58, -4.91, 8).build(root)
  for (const s of sides) {
    rail(k, [s * 4.21, 0, -4.7], [s * 4.21, 0, 8], 10)
    rail(k, [s * 1.59, 0, -4.7], [s * 4.21, 0, -4.7], 3)
    k.strut(m.steel, [s * 4, -2, -4.65], [s * 4, 6, -4.65], 0.16)
    k.strut(m.steel, [s * 4, 6, -4.65], [s * 4, 6, 8], 0.15)
    k.strut(m.rail, [s * 3.9, 5, -4.7], [s * 3.9, 5, 8], 0.051)
    for (let j = 0; j < 8; j++) {
      const z = j * 1.74 - 4.7
      k.box(m.metallic, [s * 4, -0.45, z], [0.46, 0.85, 0.71])
      k.box(m.heat, [s * 4, 0.147, z], [0.16, 0.1, 0.26])
      k.box(m.lit, [s * 4, 5.85, z + 0.48], [0.13, 0.12, 0.89])
    }
    k.box(m.deep, [s * 4, -0.67, 1.6], [0.86, 0.86, 14])
    for (const z of [-4.65, 7.9]) {
      k.strut(m.steel, [s * 4, 5.9, z], [s * 23, 29, z], 0.37)
      k.strut(m.steel, [s * 4, -0.67, z], [s * 12, -29, z], 0.39)
    }
    k.box(m.copper, [s * 3.61, -0.45, 1.6], [0.11, 0.11, 14])
    for (let i = 0; i < 10; i++)
      k.box(m.rail, [s * (1.59 + i * 0.24), 0.013, -4.49], [0.11, 0.017, 0.36], [0, 0.47, 0])
    k.box(m.steel, [s * 4, 2.71, 7.91], [0.66, 7, 0.86])
  }
  k.box(m.steel, [0, 0, 8], [9, 10, 0.74])
  sign(root, 'M0    /    01', 3.28, 0.34, [0, 5.3, -4.54])
  k.pill(m.deep, [0, 5.31, -4.72], [8.1, 0.86, 0.32])
  k.box(m.lit, [0, 4.85, -4.72], [4.7, 0.054, 0.09])
  const nominal = stand(root, 'thermal', '01    THERMAL', '23.6 °C')
  const raised = screen(root, anchors.thermal, '01    /    RECHECK', '26.6 °C', 1.05, '#ff9b59')
  const final = screen(root, anchors.thermal, '01    THERMAL', '26.0 °C', 1.05, '#83ffda')
  stand(root, 'slot', 'M0    /    M6', '异常复检')
  k.box(m.deep, [0, 0.085, -4.79], [3.28, 0.17, 0.26])
  const bridge = group(root, 0, 0, -4.81)
  const deckK = new Kit()
  deck(deckK, 3.1, -13, 0, -0.065).build(bridge)
  for (const s of sides) {
    rail(deckK, [s * 1.49, 0, 0], [s * 1.49, 0, -13], 9)
    deckK.box(m.heat, [s * 1.32, -0.05, -6.5], [0.047, 0.032, 12.8])
  }
  bridge.add(deckK.build('telescoping platform'))
  const door = shutters(root, -17.89, 1.46, 3.2, 'M0    /    01')
  // Inspection airlock seated in the column, carried by the same truss
  // as the moving deck. The open doorway looks into a lit pressure tube.
  k.box(m.deep, [0, 2, -23.35], [5.24, 5, 0.27])
  k.box(m.steel, [0, 4.1, -20.7], [5.24, 0.8, 6.4])
  k.box(m.steel, [0, -0.32, -20.7], [5.24, 0.62, 6.4])
  for (const s of sides) {
    k.box(m.steel, [s * 2.11, 1.94, -20.7], [1.27, 4.9, 6.4])
    k.box(m.lit, [s * 1.41, 2.64, -20.7], [0.14, 0.13, 5.32])
    k.box(m.copper, [s * 2.53, 0.13, -20.9], [0.44, 0.45, 5.78])
    for (const z of [-18.4, -20, -22.6]) {
      k.strut(m.steel, [s * 2.14, 3.6, z], [s * 22, 22, z], 0.56)
      k.strut(m.metallic, [s * 2.16, -0.36, z], [s * 16, -17, z], 0.56)
      k.strut(m.rail, [s * 2.28, 3.23, z], [s * 13, 12.9, z], 0.102)
    }
    k.box(m.steel, [s * 1.46, -0.64, -11.38], [0.39, 0.41, 13.48])
    k.box(m.heat, [s * 1.46, -0.42, -11.38], [0.067, 0.02, 13.48])
  }
  sign(root, 'M0', 1.82, 0.79, [0, 1.8, -23.19])
  for (const s of sides) k.box(m.steel, [s * 2, 1.8, -17.96], [1.16, 4.25, 0.34])
  root.add(k.build('inspection'))
  light(root, [-2, 3, -3.4], 0xffaf66, 16, 9)
  light(root, [2, 3, 2.4], 0x87d6ff, 18, 10)
  return (s: Stage) => {
    const f =
      s.shot === 'extend'
        ? T.MathUtils.smootherstep(s.u, 0, 1)
        : s.has('meeting') || s.shot === 'coil'
          ? 1
          : 0
    raised.visible =
      (s.has('meeting') && s.id !== 'reported') ||
      (s.id === 'override' && ['coil', 'extend'].includes(s.shot))
    final.visible = s.id === 'reported'
    nominal.visible = !raised.visible && !final.visible
    bridge.visible = f > 0.001
    bridge.scale.z = Math.max(0.001, f)
    door.forEach((o, i) => (o.position.x = sides[i] * 1.41 * T.MathUtils.smoothstep(f, 0.68, 1)))
  }
}
function inner(root: T.Group) {
  magnet(root, true)
  const k = new Kit()
  deck(k, 3.6, 4 + run / 2, 9.4).build(root)
  const landing = group(root)
  const end = spiral(-8)
  landing.position.set(end.x, 0, end.z)
  landing.rotation.y = end.yaw
  deck(k, 3.6, -10.4, -8 - run / 2, -4.8).build(landing)
  for (let i = 0; i <= steps; i++) {
    const z = 4 - i * run,
      y = -i * rise
    k.box(m.steel, [0, y - 0.12, z], [3.6, 0.24, run - 0.006])
    k.box(m.metallic, [0, y - 0.018, z - 0.159], [3.58, 0.041, 0.044])
    for (const s of sides)
      k.box(i % 4 ? m.rail : m.heat, [s * 1.36, y + 0.003, z - 0.12], [0.36, 0.01, 0.089])
  }
  for (const s of sides) {
    rail(k, [s * 1.71, 0, 9.4], [s * 1.71, 0, 4], 4)
    for (let j = 0; j < 8; j++) {
      rail(k, [s * 1.71, -0.6 * j, 4 - j * 1.5], [s * 1.71, -0.6 * (j + 1), 2.5 - j * 1.5], 1)
      k.strut(
        m.deep,
        [s * 1.42, -0.36 - j * 0.6, 4 - j * 1.5],
        [s * 1.42, -0.96 - j * 0.6, 2.5 - j * 1.5],
        0.21,
      )
    }
    rail(k, [s * 1.71, -4.8, -8], [s * 1.71, -4.8, -10.3], 2)

    for (let i = 0; i < 5; i++) {
      const z = 4 - i * 3
      k.strut(m.steel, [s * 1.78, -1.2 * i - 0.24, z], [s * 1.78, 17, z], 0.078)
      k.box(m.cyan, [s * 1.78, 2.2 - 1.2 * i, z], [0.08, 0.91, 0.18])
    }
  }
  k.pill(m.ivory, [0, -3.26, -10.49], [3.88, 3.32, 0.42], 0.06)
  k.pill(m.rubber, [0, -3.38, -10.205], [2.42, 2.51, 0.22])
  sign(landing, 'EVA   /   02', 1.66, 0.18, [0, -1.93, -10.266])
  for (const side of sides) {
    k.pill(m.deep, [side * 1.57, -3.35, -9.75], [0.76, 3.1, 1.32], 0.057)
    k.box(m.heat, [side * 1.23, -3.38, -9.5], [0.04, 2, 0.035])
    k.box(m.steel, [side * 0.52, -3.3, -10.036], [0.168, 2.08, 0.138])
  }
  k.box(m.lit, [0, -2.29, -9.65], [2.28, 0.034, 0.093])
  k.box(m.deep, [0, -2.04, -9.69], [2.51, 0.467, 1.19])
  const locker = group(landing, 0, -4.8, -9.15)
  const doors = shutters(locker, 0, 1.09, 2.38, 'BUFFER   /   B')
  const flight = k.build('M0 descent')
  const p = vec(),
    n = vec(),
    up = vec(0, 1, 0)
  flight.children.forEach((part) => {
    const { position, normal } = (part as T.Mesh).geometry.attributes
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      const frame = spiral(p.z)
      curve(p, frame)
      n.fromBufferAttribute(normal, i).applyAxisAngle(up, frame.yaw)
      position.setXYZ(i, p.x, p.y, p.z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  })
  root.add(flight)
  light(landing, [0, -2.22, -7.46], 0x93cfff, 9.42, 7)
  light(root, [-1, 3, 3.8], 0xffb570, 10.5, 7)
  return (s: Stage) => {
    const f =
      s.has('quick') || s.has('late') ? 1 : s.shot === 'take' ? T.MathUtils.smoothstep(s.u, 0.07, 0.8) : 0
    doors.forEach((o, i) => (o.position.x = sides[i] * f * 0.978))
  }
}

export function setPiece(room: Room, renderer: T.WebGLRenderer) {
  const root = new T.Group()
  root.name = room
  let update: ((s: Stage) => void) | undefined
  switch (room) {
    case 'window':
      update = observatory(root, renderer)
      break
    case 'lift':
      update = elevator(root)
      break
    case 'magnet':
      update = platform(root)
      break
    case 'fault':
      update = passage(root)
      break
    case 'coil':
      update = inner(root)
      break
    case 'home':
      dwelling(root)
      break
  }
  return { root, update }
}

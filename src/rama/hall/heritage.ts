import * as T from 'three'
import { canvas } from '../kit'
import { tau, random } from '../plan'
import { clockX, clockZ, bays, tables } from './plan'
import type { HallKit } from './build'
import type { Vec } from '../../lighting/layout'
import continents from './continents.json'
const upright: Vec = [Math.PI / 2, 0, 0]

// Natural Earth public-domain coastlines, stored as tenths of a degree.
// Enamel and etched land on the meridian globe, not a planet in the sky.
export function earth(k: HallKit) {
  const c = canvas(1800, 900)
  c.fillStyle = '#134441'
  c.fillRect(0, 0, 1800, 900)
  c.save()
  c.scale(0.5, 0.5)
  for (const path of continents) {
    c.beginPath()
    for (let i = 0; i < path.length; i += 2) c.lineTo(path[i], path[i + 1])
    c.closePath()
    c.fillStyle = '#ae854b'
    c.strokeStyle = '#fbe1a6'
    c.lineWidth = 3
    c.fill()
    c.stroke()
  }
  c.restore()
  c.fillStyle = '#14221277'
  for (let j = 0; j < 900; j += 3) c.fillRect(0, j, 1800, 0.66)
  for (let i = 0; i < 72; i++) {
    c.fillStyle = i % 3 ? '#e6db9395' : '#ffdf94ee'
    c.fillRect(i * 25, 0, 0.55, 900)
    c.fillRect(0, i * 25, 1800, 0.55)
  }
  c.font = '13px Georgia'
  c.fillStyle = '#fbe1a6'
  for (const [x, y, label] of [
    [1300, 330, 'P A C I F I C'],
    [1165, 606, 'I N D I A N'],
    [588, 476, 'A T L A N T I C'],
  ] as const)
    c.fillText(label, x, y)
  const globe = k.print(
    c,
    new T.SphereGeometry(0.873, 96, 64),
    [clockX, 2.59, clockZ],
    [0, -2.61, 0.115],
    0.55,
    0.055,
  )
  globe.layers.set(0)
}
function seal(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.strokeStyle = '#c8a666'
  for (const f of [0.52, 0.83, 0.96, 1]) {
    c.lineWidth = f === 0.96 ? 3 : 1.1
    c.beginPath()
    c.arc(0, 0, r * f, 0, tau)
    c.stroke()
  }
  for (let i = 0; i < 72; i++) {
    c.rotate(tau / 72)
    c.fillStyle = '#dcb975'
    c.fillRect(-1, r * 0.85, 2, i % 6 ? r * 0.034 : r * 0.081)
  }
  c.beginPath()
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8,
      b = r * (j % 2 ? 0.13 : 0.743)
    c.lineTo(b * Math.sin(a), b * Math.cos(a))
  }
  c.closePath()
  c.fill()
  c.restore()
}
function plate(title: string, sub: string, counter: string) {
  const c = canvas(768, 1272)
  const shade = c.createLinearGradient(0, 0, 768, 1200)
  shade.addColorStop(0, '#405657')
  shade.addColorStop(1, '#132a30')
  c.fillStyle = shade
  c.fillRect(0, 0, 768, 1272)
  c.strokeStyle = '#cfb780'
  c.lineWidth = 3
  c.strokeRect(16, 16, 736, 1240)
  c.lineWidth = 1.2
  c.strokeRect(28, 28, 712, 1216)
  const r = random(94)
  for (let i = 0; i < 690; i++) {
    c.fillStyle = i % 4 ? '#e9cca0' : '#bfe4dd'
    const x = 54 + 660 * r(),
      y = 351 + 715 * r()
    c.fillRect(x, y, 0.8 + 1.63 * r(), 0.9 + 1.61 * r())
  }
  c.save()
  c.translate(384, 682)
  for (let i = 0; i < 6; i++) {
    c.rotate(tau / 12)
    c.strokeStyle = '#ac9168'
    c.beginPath()
    c.ellipse(0, 0, 301, 95, 0, 0, tau)
    c.stroke()
  }
  c.restore()
  seal(c, 384, 682, 167)
  c.textAlign = 'center'
  c.fillStyle = '#f7de9c'
  c.font = '34px Georgia'
  c.fillText('R A M A   /   ' + counter, 384, 114)
  c.font = '500 82px "Songti SC",serif'
  c.fillText(title, 384, 251)
  c.fillRect(129, 312, 510, 3)
  c.fillRect(129, 1062, 510, 3)
  c.font = '31px Georgia'
  c.fillText(sub, 384, 1143, 645)
  c.font = '21px monospace'
  c.fillText('2 8 9 3    ·    3 9 9', 384, 1201)
  return c
}
export function exhibits(k: HallKit) {
  const { box, disk, hoop, print, bead } = k
  const gold = 0xe3bd79
  // On the wall above the return route, read from the reverse angle.
  const c = canvas(2048, 580)
  c.fillStyle = '#132c33'
  c.fillRect(0, 0, 2048, 580)
  c.fillStyle = '#503c21'
  c.fillRect(0, 18, 2048, 5)
  c.fillRect(0, 554, 2048, 6)
  seal(c, 1024, 288, 224)
  c.fillStyle = '#f1d692'
  c.textAlign = 'center'
  c.font = '94px "Songti SC",serif'
  c.fillText('西 比 尔 计 划', 445, 294)
  c.fillText('第 三 次 唤 醒', 1603, 294)
  c.font = '38px Georgia'
  c.fillText('P R O J E C T    S I B Y L', 445, 379)
  c.fillText('A W A K E N I N G   I I I', 1603, 379)
  box('bronze', [0, 6.338, 7.175], [9.826, 2.875, 0.168], gold, 0.037)
  print(c, new T.PlaneGeometry(9.65, 2.732), [0, 6.338, 7.087], [0, Math.PI, 0], 0.29, 0.12)
  for (const s of [-1, 1]) {
    const title = s > 0 ? '航 行 档 案' : '地 球 来 信'
    const a = plate(
      title,
      s > 0 ? 'V O Y A G E    L O G' : 'L E T T E R S    H O M E',
      s > 0 ? '02' : '01',
    )
    box('brass', [s * 7.293, 3.985, 7.123], [2.082, 3.406, 0.134], gold, 0.027)
    print(a, new T.PlaneGeometry(1.958, 3.27), [s * 7.293, 3.985, 7.052], [0, Math.PI, 0], 0.13, 0.16)
    for (let i = 0; i < 8; i++) {
      const x = s * (3.67 + i * 0.288)
      box('bronze', [x, 3.53, 7.107], [0.064, 2.67, 0.071], 0x96693a)
    }
    const px = s < 0 ? -6.96 : 3.996
    box('bronze', [px, 4.616, -9.367], [2.597, 4.301, 0.109], gold, 0.03)
    print(
      plate(
        s < 0 ? '人 类 航 线' : '新 千 年',
        s < 0 ? 'I T H A C A' : 'M I L L E N N I U M',
        s < 0 ? '03' : '04',
      ),
      new T.PlaneGeometry(2.47, 4.17),
      [px, 4.616, -9.308],
      [0, 0, 0],
      0.13,
      0.085,
    )
  }
  for (const [i, z] of bays.entries()) {
    const id = canvas(1024, 118)
    id.fillStyle = '#18282b'
    id.fillRect(0, 0, 1024, 118)
    id.fillStyle = '#fcdaa1'
    id.font = '41px monospace'
    id.fillText(
      '0' +
        (i + 1) +
        '   /   ' +
        ['天体物理', '生物工程', '轨道计算', '航程记录'][i] +
        '　　　 RAMA  ·  ARCHIVE',
      42,
      76,
    )
    print(id, new T.PlaneGeometry(2.874, 0.332), [8.49, 3.301, z], [0, -Math.PI / 2, 0], 0.15, 0.45)
    for (let j = 0; j < 6; j++) {
      const pz = z + (j < 3 ? -0.863 : 0.863) + 0.56 * ((j % 3) - 1)
      for (let f = 0; f < 7; f++) {
        hoop('bronze', [8.747, 1.943 + 0.039 * f, pz], 0.184, 0.007, 0xa68356, [Math.PI / 2, 0, 0])
      }
      disk('steel', [8.747, 2.592, pz], 0.108, 0.124, 0x828e80)
      const pos = 8.55
      box('lacquer', [pos, 2.242, pz], [0.033, 0.118, 0.177], 0x26373b, 0.009)
      for (const s of [-1, 1]) bead('brass', [pos - 0.02, 2.256, pz + s * 0.063], 0.009, gold)
    }
  }
}

// The list can be read straight off the desk. Nothing here modifies the
// script, choice state, rehearsal drafts or the player's save.
function manifest() {
  const c = canvas(848, 1168)
  const grad = c.createLinearGradient(0, 0, 770, 1168)
  grad.addColorStop(0, '#f9f1d8')
  grad.addColorStop(1, '#e6d8b7')
  c.fillStyle = grad
  c.fillRect(0, 0, 848, 1168)
  c.strokeStyle = '#0b272e'
  c.lineWidth = 2
  c.strokeRect(38, 35, 772, 1095)
  c.fillStyle = '#163438'
  c.font = '22px monospace'
  c.fillText('R A M A   /   S I B Y L                                03', 77, 102)
  c.fillRect(75, 139, 700, 3)
  seal(c, 423, 302, 112)
  c.font = '500 56px "Songti SC",serif'
  c.textAlign = 'center'
  c.fillStyle = '#1b3939'
  c.fillText('第 三 次 唤 醒', 424, 539)
  c.font = '22px Georgia'
  c.fillText('R E H E A R S A L    /    1 5 : 0 0', 424, 604)
  c.fillStyle = '#8e3722'
  c.font = 'bold 45px "Songti SC",serif'
  c.fillText('第四航程总负责人　季熔', 424, 784)
  c.fillStyle = '#1d3937'
  c.font = '22px monospace'
  c.fillText('星舰历 399 年      /      地球历 2893 年', 424, 1002)
  return c
}
export function desks(k: HallKit) {
  const { box, rod, hoop, disk, bead, print } = k
  const gold = 0xcda268
  for (const [i, { x, z, w, d }] of tables.entries()) {
    const high = 0.935
    // A shaded reading lamp with a brass joint and braided cable.
    const lx = x + 0.84,
      lz = z + 0.32
    disk('bronze', [lx, high + 0.019, lz], 0.152, 0.038)
    disk('brass', [lx, high + 0.056, lz], 0.092, 0.036)
    rod('brass', [lx, 1.008, lz], [lx + 0.148, 1.43, lz], 0.019)
    bead('brass', [lx + 0.148, 1.43, lz], 0.044)
    rod('brass', [lx + 0.148, 1.43, lz], [lx - 0.355, 1.62, lz - 0.196], 0.017)
    bead('brass', [lx - 0.355, 1.62, lz - 0.196], 0.031)
    disk('lacquer', [lx - 0.355, 1.542, lz - 0.196], 0.195, 0.143, 0x25504c, undefined, 0.059)
    hoop('brass', [lx - 0.355, 1.471, lz - 0.196], 0.194, 0.009, gold, upright)
    disk('lamp', [lx - 0.355, 1.476, lz - 0.196], 0.171, 0.014, 0xffe1b4)
    box('brass', [x, 0.821, z], [w - 0.024, 0.024, d + 0.015], gold)
    box('lacquer', [x, 0.941, z - 0.142], [1.31, 0.012, 0.882], 0x182d2c, 0.004)
    for (const s of [-1, 1]) box('brass', [x, 0.948, z - 0.142 + s * 0.422], [1.273, 0.002, 0.003], gold)
    // Distinct leather bindings; uneven rows prevent tiled silhouettes.
    for (let j = 0; j < 6; j++) {
      const bx = x - w * 0.316 + Math.sin(j * 2.31) * 0.041,
        bz = z + 0.169 + Math.cos(j * 1.47) * 0.064
      const y = 0.936 + 0.049 * j,
        rot: Vec = [0, 0.11 * Math.sin(j * 6.73), 0]
      box('porcelain', [bx, y + 0.025, bz], [0.371, 0.036, 0.26], 0xcbb992, 0.003, rot)
      for (const h of [0.004, 0.046])
        box('timber', [bx, y + h, bz], [0.386, 0.006, 0.27], j % 2 ? 0xaf6532 : 0x734437, 0.002, rot)
      box(
        'lacquer',
        [bx, y + 0.025, bz - 0.139],
        [0.383, 0.047, 0.015],
        j % 2 ? 0x323a37 : 0x6a3b28,
        0.004,
        rot,
      )
      for (const s of [-1, 1])
        box('brass', [bx + s * 0.155, y + 0.023, bz - 0.149], [0.006, 0.039, 0.006], gold)
    }
    for (let j = 0; j < 4; j++) {
      box(
        'porcelain',
        [x - 0.282 + 0.008 * j, 0.95 + j * 0.002, z - 0.173],
        [0.344, 0.002, 0.474],
        0xe7e0c9,
        0.0005,
        [0, Math.PI + 0.065 * j, 0],
      )
    }
    print(
      manifest(),
      new T.PlaneGeometry(0.344, 0.474),
      [x - 0.258, 0.958, z - 0.173],
      [-Math.PI / 2, Math.PI + 0.195, 0],
      0,
      0.19,
    )
    const pen: Vec = [x + 0.005, 0.958, z - 0.151]
    rod('lacquer', pen, [x + 0.094, 0.958, z - 0.393], 0.009)
    rod('brass', pen, [x + 0.021, 0.958, z - 0.208], 0.011)
    // Tea, a spoon and a stack of archival tape reels.
    const mx = x - 0.919,
      mz = z - 0.34
    disk('porcelain', [mx, 0.948, mz], 0.137, 0.016)
    disk('porcelain', [mx, 1.029, mz], 0.063, 0.149, 0xc3cdba, undefined, 0.084)
    disk('shadow', [mx, 1.104, mz], 0.077, 0.003, 0x4b2818)
    hoop('brass', [mx, 1.105, mz], 0.083, 0.003, gold, upright)
    hoop('porcelain', [mx - 0.08, 1.026, mz], 0.044, 0.01)
    rod('steel', [mx + 0.116, 0.96, mz - 0.094], [mx + 0.097, 0.96, mz + 0.133], 0.005)
    for (let j = 0; j < 3; j++) {
      const px = x + w * 0.397,
        pz = z - 0.2
      disk('brass', [px, 0.971 + j * 0.074, pz], 0.111, 0.071)
      disk('steel', [px, 0.979 + j * 0.074, pz], 0.116, 0.034)
      disk('lacquer', [px, 1.013 + j * 0.074, pz], 0.036, 0.006)
    }
  }
}

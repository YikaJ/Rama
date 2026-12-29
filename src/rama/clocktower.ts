import * as T from 'three'
import { Batch, canvas, mesh, texture, flat, group } from './kit'
import { curtainWall, Skin } from './facade'
import { tau } from './plan'

// A clock on the waterside hill, seen from Li's window. Local +Z faces
// the lake. Open arches support the dial above the glazed reading rooms.
export function clockTower(root: T.Group, sky: T.CubeTexture) {
  const tower = group(root, 349, 0, 36)
  tower.rotation.y = -Math.PI / 2
  const brass = 0xc6a372,
    stone = 0xe1decc,
    olivine = 0x405e63
  const lintels = new Batch(),
    uprights = new Batch(new T.CylinderGeometry(0.76, 1, 1, 12))
  const courses = new Batch(new T.CylinderGeometry(1, 1, 1, 64))
  const glass = new Skin()
  const strip = new Batch(undefined, flat(0xffd8a3))
  for (let i = 0; i < 14; i++) {
    const y = i * 3.81 + 1.1,
      r = i < 3 ? 12.64 : 9.17 - 0.076 * i
    glass.strip(72, (t, e) => [r * Math.sin(tau * t), y + e * 3.81, r * Math.cos(tau * t), t * 22, i + e])
    courses.add(0, y, 0, r + 1.36, 0.503, r + 1.32, i % 4 ? stone : brass)
  }
  for (let j = 0; j < 16; j++) {
    const a = (j * tau) / 16
    const r = 10.38
    uprights.add(r * Math.sin(a), 26, Math.cos(a) * r, 0.389, 53, 0.394, stone)
    if (j % 4 === 1) {
      lintels.add(11.07 * Math.sin(a), 29.6, 11.07 * Math.cos(a), 1.39, 59.21, 1.73, stone, a)
      lintels.add(12.02 * Math.sin(a), 31.1, 12.02 * Math.cos(a), 0.54, 62.23, 0.14, brass, a)
    }
  }
  for (const s of [-1, 1]) {
    lintels.add(9.12 * s, 37, 6.54, 1.63, 74, 4.62, stone)
    lintels.add(8.19 * s, 30.21, 8.79, 0.064, 60.42, 0.35, brass)
    strip.add(9.07 * s, 26.8, 8.93, 0.087, 52.1, 0.22, 0xffeede)
  }
  courses.add(0, 52.94, 0, 11.43, 1.1, 11.41, brass)
  courses.add(0, 53.78, 0, 11.53, 0.52, 11.54, stone)
  ledger(71.9)
  function ledger(y: number) {
    courses.add(0, y, 0, 11.43, 0.48, 11.41, brass)
    courses.add(0, y + 0.45, 0, 11.53, 0.52, 11.54, stone)
    for (let j = 0; j < 28; j++) {
      const a = (j * tau) / 28
      uprights.add(Math.sin(a) * 8.67, y + 2.86, Math.cos(a) * 8.67, 0.192, 5.16, 0.192, olivine)
    }
    courses.add(0, y + 5.54, 0, 9.43, 0.47, 9.43, brass)
    courses.add(0, y + 6, 0, 9.16, 0.54, 9.16, stone)
    const roof = mesh(
      tower,
      new T.SphereGeometry(1, 48, 16, 0, tau, 0, Math.PI * 0.5),
      new T.MeshStandardMaterial({ color: 0x2d565d, roughness: 0.31, metalness: 0.49 }),
      0,
      y + 6.23,
    )
    roof.scale.set(8.22, 4.57, 8.22)
    for (let i = 0; i < 3; i++)
      courses.add(0, y + 8.26 + i * 2.3, 0, 4.3 - i * 1.27, 0.47, 4.3 - i * 1.27, brass)
    uprights.add(0, y + 14.7, 0, 0.291, 13, 0.291, brass)
    strip.add(0, y + 21.3, 0, 0.41, 0.94, 0.41, 0xff8e4a)
  }
  const face = canvas(768, 768)
  face.translate(384, 384)
  const stoneFace = face.createRadialGradient(0, 0, 20, 0, 0, 383)
  stoneFace.addColorStop(0, '#344752')
  stoneFace.addColorStop(0.87, '#172c35')
  stoneFace.addColorStop(1, '#08191e')
  face.fillStyle = stoneFace
  face.fillRect(-384, -384, 768, 768)
  for (const [r, w] of [
    [160, 2],
    [278, 4],
    [293, 1],
    [345, 3],
    [366, 9],
  ]) {
    face.beginPath()
    face.arc(0, 0, r, 0, tau)
    face.strokeStyle = '#d0ab64'
    face.lineWidth = w
    face.stroke()
  }
  for (let k = 0; k < 120; k++) {
    const big = k % 10 === 0
    face.fillStyle = big ? '#fff3d4' : '#dec694'
    face.fillRect(big ? -9 : -2, -342, big ? 18 : 4, big ? 73 : k % 2 ? 16 : 29)
    face.rotate(tau / 120)
  }
  face.textAlign = 'center'
  face.font = '31px Georgia'
  face.fillText('R A M A', 0, 106)
  const dial = new T.MeshBasicMaterial({ map: texture(face) })
  const dials: T.Group[] = []
  for (const side of [1, -1]) {
    const hub = group(tower, 0, 63, side * 2.13)
    if (side < 0) hub.rotation.y = Math.PI
    mesh(hub, new T.CircleGeometry(8.84, 96), dial)
    for (const [r, thick] of [
      [9.21, 0.43],
      [8.9, 0.18],
      [7.16, 0.077],
    ]) {
      mesh(
        hub,
        new T.TorusGeometry(r, thick, 7, 84),
        new T.MeshStandardMaterial({ color: brass, metalness: 0.44 }),
        0,
        0,
        0.08,
      )
    }
    for (let i = 0; i < 3; i++) {
      const hand = group(hub, 0, 0, 0.31 + i * 0.216)
      const length = [4.76, 6.8, 8.1][i]
      mesh(
        hand,
        new T.BoxGeometry([0.54, 0.362, 0.175][i], length + 1.56, 0.212),
        flat(i === 2 ? 0xee995a : 0xffe5bf),
        0,
        (length - 1.56) * 0.5,
      )
      dials.push(hand)
    }
    mesh(hub, new T.SphereGeometry(0.651, 16, 10), flat(0xe5bd75), 0, 0, 0.86)
  }
  mesh(
    tower,
    new T.CylinderGeometry(9.34, 9.34, 4.1, 72),
    new T.MeshStandardMaterial({ color: brass }),
    0,
    63,
  ).rotation.x = Math.PI / 2
  mesh(tower, glass.geometry(), curtainWall(sky))
  for (const b of [lintels, courses, strip, uprights]) b.build(tower)
  return (t: number) => {
    const seconds = 7 * 3600 + 42 * 60 + 31 + t
    dials.forEach((hand, i) => {
      hand.rotation.z = (-tau * seconds) / [43200, 3600, 60][i % 3]
    })
  }
}

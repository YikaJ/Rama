import { finishSurface } from './surface'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { quay } from './structure'
import { sign } from './sign'
import type { V } from './parts'

const shell = (color: number, metalness = 0.27, roughness = 0.49) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
const cloth = shell(0x14202c, 0.11, 0.85),
  armor = shell(0x48535b),
  trim = shell(0xb7b9af),
  rubber = shell(0x090e12),
  glass = shell(0x101922, 0.75, 0.13),
  amber = shell(0xde702d)
const led = new T.MeshBasicMaterial({ color: new T.Color(1.12, 2, 2.6) })
function place<TT extends T.Object3D>(parent: T.Object3D, obj: TT, pos: V) {
  obj.position.set(...pos)
  parent.add(obj)
  return obj
}
function ellipsoid(parent: T.Group, mat: T.Material, pos: V, dim: V) {
  const o = place(parent, new T.Mesh(new T.SphereGeometry(1, 32, 20), mat), pos)
  o.scale.set(...dim)
  return o
}
function pad(parent: T.Group, mat: T.Material, pos: V, dim: V, r = 0.009) {
  return place(
    parent,
    new T.Mesh(new RoundedBoxGeometry(...dim, 2, r), mat),
    pos,
  )
}
// Elliptical pattern sections in anatomical coordinates, ordered from low to high.
function suit(
  parent: T.Group,
  mat: T.Material,
  profile: [number, number, number, number?][],
) {
  const vertices: number[] = [],
    indices: number[] = []
  for (let i = 0; i < profile.length; i++) {
    const [y, a, b, z = 0] = profile[i]
    for (let j = 0; j < 32; j++) {
      const theta = (Math.PI * j) / 16
      vertices.push(Math.sin(theta) * a, y, Math.cos(theta) * b + z)
      const p = i * 32 + j,
        q = i * 32 + ((j + 1) % 32)
      if (i) indices.push(p - 32, q - 32, p, p, q - 32, q)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  parent.add(new T.Mesh(geo, mat))
}
export function crew() {
  for (const mat of [armor, cloth, trim]) finishSurface(mat, 1.56, 1.21)
  const root = new T.Group(),
    pelvis = place(root, new T.Group(), [0, 0.944, 0])
  const torso = place(pelvis, new T.Group(), [0, 0.055, 0])
  suit(torso, cloth, [
    [-0.174, 0.098, 0.083],
    [-0.125, 0.18, 0.128],
    [-0.018, 0.164, 0.118],
    [0.095, 0.151, 0.103],
    [0.175, 0.166, 0.109],
    [0.322, 0.209, 0.139],
    [0.389, 0.216, 0.132],
    [0.43, 0.199, 0.101],
    [0.474, 0.089, 0.08],
  ])
  ellipsoid(pelvis, cloth, [0, -0.021, 0], [0.181, 0.132, 0.128])
  suit(torso, armor, [
    [0.119, 0.17, 0.131],
    [0.28, 0.21, 0.15],
    [0.407, 0.231, 0.142],
    [0.465, 0.123, 0.098],
  ])
  suit(torso, rubber, [
    [-0.04, 0.176, 0.133],
    [0.036, 0.174, 0.134],
  ])
  for (let j = 0; j < 6; j++)
    pad(
      torso,
      armor,
      [(j - 2.5) * 0.052, -0.003, 0.129 - Math.abs(j - 2.5) * 0.013],
      [0.045, 0.055, 0.028],
    )
  // Backpack, spine, webbing and identification patch
  pad(torso, rubber, [0, 0.27, 0.145], [0.335, 0.386, 0.112], 0.05)
  pad(torso, armor, [0, 0.261, 0.2], [0.296, 0.317, 0.057], 0.031)
  pad(torso, cloth, [0, 0.28, 0.23], [0.244, 0.195, 0.031])
  pad(torso, led, [0, 0.403, 0.216], [0.183, 0.009, 0.018], 0.003)
  sign(torso, 'A R C   /   0 7', 0.207, 0.05, [0, 0.315, 0.248])
  for (let i = 0; i < 6; i++)
    pad(
      torso,
      rubber,
      [0, 0.162 + i * 0.012, 0.24],
      [0.16, 0.005, 0.014],
      0.001,
    )
  for (let i = 0; i < 4; i++)
    pad(
      torso,
      i === 0 ? amber : armor,
      [(i - 1.5) * 0.032, 0.268, 0.25],
      [0.025, 0.012, 0.008],
      0.001,
    )
  suit(torso, rubber, [
    [0.428, 0.139, 0.125],
    [0.505, 0.142, 0.122],
    [0.52, 0.085, 0.088],
  ])
  suit(torso, trim, [
    [0.463, 0.145, 0.129],
    [0.482, 0.145, 0.129],
  ])
  const head = place(torso, new T.Group(), [0, 0.503, -0.016])
  ellipsoid(head, armor, [0, 0.14, 0], [0.144, 0.158, 0.151])
  ellipsoid(head, glass, [0, 0.127, -0.051], [0.147, 0.125, 0.148])
  ellipsoid(head, rubber, [0, 0.105, 0], [0.146, 0.038, 0.154])
  pad(head, armor, [0, 0.108, 0.152], [0.137, 0.055, 0.022])
  pad(head, led, [0, 0.111, 0.165], [0.087, 0.007, 0.006], 0.002)
  for (const x of [-0.044, 0, 0.044])
    pad(head, cloth, [x, 0.034, 0.107], [0.03, 0.052, 0.032])
  for (const s of [-1, 1]) {
    pad(head, rubber, [s * 0.14, 0.138, -0.015], [0.026, 0.121, 0.079], 0.012)
    pad(head, armor, [s * 0.15, 0.137, -0.015], [0.026, 0.088, 0.063], 0.009)
    pad(head, trim, [s * 0.101, 0.104, 0.115], [0.014, 0.024, 0.021])
    pad(torso, cloth, [s * 0.167, 0.29, 0.102], [0.053, 0.292, 0.115], 0.021)
    pad(torso, rubber, [s * 0.123, 0.24, 0.227], [0.017, 0.24, 0.031])
    for (const y of [0.146, 0.226, 0.34])
      pad(torso, trim, [s * 0.123, y, 0.245], [0.024, 0.014, 0.008], 0.002)
    pad(torso, rubber, [s * 0.175, 0.044, 0.02], [0.069, 0.112, 0.145], 0.012)
    for (let k = 0; k < 5; k++)
      pad(
        torso,
        armor,
        [s * 0.196, 0.05 + k * 0.012, 0.045],
        [0.03, 0.005, 0.09],
        0.001,
      )
  }
  suit(head, rubber, [
    [0.188, 0.142, 0.152],
    [0.199, 0.141, 0.15],
  ])
  suit(head, trim, [
    [0.202, 0.134, 0.144],
    [0.207, 0.133, 0.143],
  ])
  sign(head, '07', 0.063, 0.038, [0, 0.16, 0.155])
  const limbs = [-1, 1].map((s) => {
    const hip = place(pelvis, new T.Group(), [s * 0.099, 0, 0])
    const knee = place(hip, new T.Group(), [0, -0.425, -0.01])
    const ankle = place(knee, new T.Group(), [0, -0.426, 0.01])
    suit(hip, cloth, [
      [-0.452, 0.061, 0.068],
      [-0.38, 0.074, 0.08],
      [-0.29, 0.085, 0.089],
      [-0.188, 0.092, 0.113],
      [-0.052, 0.098, 0.12],
      [0.029, 0.076, 0.092],
    ])
    ellipsoid(knee, rubber, [0, 0, 0], [0.068, 0.08, 0.078])
    pad(hip, armor, [s * 0.075, -0.212, 0], [0.058, 0.195, 0.163], 0.022)
    pad(hip, rubber, [s * 0.097, -0.21, 0], [0.036, 0.15, 0.137])
    suit(hip, rubber, [
      [-0.296, 0.087, 0.097],
      [-0.256, 0.09, 0.102],
    ])
    suit(knee, cloth, [
      [-0.446, 0.05, 0.066],
      [-0.34, 0.052, 0.059],
      [-0.262, 0.068, 0.078, 0.012],
      [-0.152, 0.077, 0.087, 0.021],
      [-0.095, 0.071, 0.071],
      [0.01, 0.066, 0.068],
    ])
    pad(knee, armor, [0, -0.044, -0.068], [0.123, 0.16, 0.068], 0.031)
    suit(knee, armor, [
      [-0.371, 0.065, 0.075],
      [-0.243, 0.073, 0.095, 0.009],
      [-0.194, 0.079, 0.099, 0.015],
    ])
    pad(ankle, rubber, [0, -0.05, -0.047], [0.145, 0.088, 0.29], 0.032)
    pad(ankle, cloth, [0, 0.007, -0.06], [0.139, 0.101, 0.259], 0.042)
    pad(ankle, trim, [0, 0.011, 0.073], [0.1, 0.024, 0.029])
    const arm = place(torso, new T.Group(), [s * 0.234, 0.377, 0])
    ellipsoid(arm, cloth, [0, 0, 0], [0.089, 0.087, 0.102])
    suit(arm, cloth, [
      [-0.335, 0.059, 0.061],
      [-0.25, 0.063, 0.072],
      [-0.192, 0.073, 0.077],
      [-0.07, 0.075, 0.098],
      [0.01, 0.08, 0.086],
    ])
    ellipsoid(arm, trim, [s * 0.013, -0.021, 0], [0.085, 0.076, 0.109])
    suit(arm, s === 1 ? amber : armor, [
      [-0.126, 0.081, 0.099],
      [-0.079, 0.083, 0.104],
    ])
    pad(arm, rubber, [0, -0.178, 0.078], [0.071, 0.058, 0.016])
    for (let j = 0; j < 3; j++)
      suit(arm, rubber, [
        [-0.241 + j * 0.022, 0.074, 0.079],
        [-0.235 + j * 0.022, 0.074, 0.079],
      ])
    for (let j = 0; j < 4; j++)
      suit(hip, cloth, [
        [-0.353 + j * 0.016, 0.081, 0.086],
        [-0.345 + j * 0.016, 0.078, 0.082],
      ])
    const elbow = place(arm, new T.Group(), [0, -0.313, 0])
    ellipsoid(elbow, rubber, [0, 0, 0], [0.063, 0.066, 0.068])
    suit(elbow, armor, [
      [-0.26, 0.045, 0.049],
      [-0.175, 0.053, 0.061],
      [-0.071, 0.071, 0.077],
      [0, 0.056, 0.05],
    ])
    suit(elbow, rubber, [
      [-0.275, 0.048, 0.055],
      [-0.227, 0.051, 0.057],
    ])
    ellipsoid(elbow, rubber, [0, -0.307, -0.009], [0.042, 0.078, 0.055])
    for (let j = 0; j < 4; j++)
      ellipsoid(
        elbow,
        cloth,
        [0, -0.366, -0.039 + j * 0.023],
        [0.017, 0.046, 0.015],
      )
    ellipsoid(elbow, rubber, [-s * 0.029, -0.319, -0.05], [0.02, 0.046, 0.02])
    pad(torso, amber, [s * 0.144, 0.321, 0.184], [0.02, 0.206, 0.039])
    return { hip, knee, ankle, arm, elbow, s }
  })
  root.scale.setScalar(quay.person / 1.8)
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  const spot = document.createElement('canvas')
  spot.width = spot.height = 128
  const ctx = spot.getContext('2d')!,
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#000d')
  grad.addColorStop(1, '#0000')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const shadow = place(
    root,
    new T.Mesh(
      new T.PlaneGeometry(1.25, 1.03),
      new T.MeshBasicMaterial({
        transparent: true,
        map: new T.CanvasTexture(spot),
        depthWrite: false,
      }),
    ),
    [0, 0.009, 0],
  )
  shadow.rotation.x = -Math.PI / 2
  let phase = 0
  function update(dt: number, speed: number, time: number) {
    const walking = Math.min(1, speed / 1.35)
    phase += speed * dt * 4.6
    pelvis.position.y = 0.944 + walking * (0.021 * Math.cos(phase * 2) - 0.026)
    torso.rotation.x = -0.044 * walking + 0.006 * Math.sin(time * 1.9)
    torso.rotation.y = 0.09 * walking * Math.cos(phase)
    head.rotation.y = -torso.rotation.y + 0.065 * Math.sin(time * 0.9)
    for (const { hip, knee, ankle, arm, elbow, s } of limbs) {
      const a = phase + (s < 0 ? Math.PI : 0)
      const stride = Math.cos(a) * walking,
        lift = Math.max(0, -Math.sin(a)) * walking
      hip.rotation.x = 0.395 * stride + 0.37 * lift
      knee.rotation.x = -0.064 - 0.78 * lift
      ankle.rotation.x = -hip.rotation.x - knee.rotation.x
      arm.rotation.z = s * (0.079 + 0.023 * walking)
      arm.rotation.x = -0.31 * stride - 0.1
      elbow.rotation.x = 0.22 + 0.18 * walking - 0.085 * stride
    }
  }
  return { root, update }
}

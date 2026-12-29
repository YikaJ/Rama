import { curtainWall, Skin } from './facade'
import { ceramic } from './council'
import * as T from 'three'
import { Batch, group, mesh, flat, canvas, texture } from './kit'
import { random, tau, fountainZ } from './plan'
import { islandGrade } from './grade'
import { parkMaps, petalShape } from './ground'
import { finish, softContacts } from './landscape'
import { inBreeze, leaflets, roses } from './roses'

const white = 0xf8f6e8,
  copper = 0xbe8b51,
  charcoal = 0x204147
const sides = [-1, 1]
const yAxis = new T.Vector3(0, 1, 0)

function blade() {
  // Each vane rotates on a spoke between the crown and the outer bearing.
  const g = new T.PlaneGeometry(1, 1, 8, 16)
  const { uv, position } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i) * 2 - 1,
      v = uv.getY(i)
    uv.setXY(i, (0.5 + 0.5 * u) * 2.51, v * 9.4)
    const r = 1.58 + v * 10.25
    const z = 0.158 * r * u
    position.setXYZ(i, r, 17.7 - 7.3 * v + Math.sin(v * Math.PI) * (1.47 - 0.21 * u * u) - u * 0.07, z)
  }
  g.translate(-1.58, -17.7, 0)
  g.computeVertexNormals()
  return g
}

function blooms(parent: T.Group) {
  const flower = roses()
  const bough = new Batch(new T.CylinderGeometry(0.004, 0.008, 1, 5))
  const foliage = leaflets(parkMaps().leaf)
  const petals = petalShape()
  const r = random(192),
    colors = [0xfffcf2, 0xffefe7, 0xfffcfb, 0xfff8e7]
  const tip = new T.Vector3(),
    base = new T.Vector3(),
    joint = new T.Vector3()
  const stem = new T.Vector3(),
    orientation = new T.Euler(0, 0, 0, 'ZXY'),
    rotation = new T.Quaternion()
  for (const sign of sides) {
    for (let i = 0; i < 52; i++) {
      const x = 137.6 + (i + 0.3 * r()) * 0.381
      const z = sign * (2.97 + r() * 0.96)
      base.set(x, islandGrade(x - 178, z) - 0.013, z)
      const height = 0.81 + 0.38 * r() + 0.11 * Math.sin(x * 1.54 + sign)
      const branches = 2 + (r() > 0.39 ? 1 : 0)
      for (let k = 0; k < branches; k++) {
        const a = tau * r()
        const size = 0.55 + r() * 0.52
        tip.set(x + Math.cos(a) * 0.268, height + 0.362 * r(), z + Math.sin(a) * 0.32)
        joint.lerpVectors(base, tip, 0.5)
        stem.subVectors(tip, base)
        rotation.setFromUnitVectors(yAxis, stem.clone().normalize())
        orientation.setFromQuaternion(rotation, 'ZXY')
        bough.add(
          joint.x,
          joint.y,
          joint.z,
          1,
          stem.length(),
          1,
          0x54652d,
          orientation.y,
          orientation.z,
          orientation.x,
        )
        flower.add(
          tip.x,
          tip.y - 0.006,
          tip.z,
          size,
          size,
          size,
          colors[i % 4],
          r() * tau,
          r() * 0.97 - 0.51,
          r() - 0.5,
        )
        for (let j = 0; j < 9; j++) {
          joint.lerpVectors(base, tip, 0.94 - j * 0.088 - r() * 0.03)
          const yaw = a + 2.4 * j + r() * 0.54
          const span = 0.127 + r() * 0.086 + 0.005 * j
          const color = [0xa0ca82, 0x97b379, 0x84a871, 0x9fc99e][j % 4]
          for (const branch of [-1, 0, 1]) {
            const len = branch ? 0.74 * span : span
            foliage.add(
              joint.x,
              joint.y,
              joint.z,
              len,
              len,
              len,
              color,
              yaw + 0.68 * branch,
              0.19 + r() * 0.48,
              r() * 0.9 - 0.45,
            )
          }
        }
      }
    }
    for (let i = 0; i < 199; i++) {
      petals.add(
        141 + r() * 23,
        0.0904,
        sign * (0.32 + 1.68 * Math.sqrt(r())),
        0.011 + 0.016 * r(),
        0.009,
        0.018,
        0xffecd9,
        r() * tau,
      )
    }
  }
  const close = group(parent)
  const time = { value: 0 }
  for (const batch of [flower, foliage, bough]) {
    const mesh = batch.build(close, true)
    inBreeze(mesh.material, time)
  }
  petals.build(close, true)
  return (near: boolean, t: number) => {
    close.visible = near
    time.value = t
  }
}

// The ceremony is approached from the west. Local X follows the bridge,
// local Z runs across the island. The sun screen and lobby share one axis.
export function pavilion(parent: T.Group, foliage: T.Material, sky: T.CubeTexture, interior = false) {
  const z = fountainZ,
    root = group(parent, 0, 0, z),
    x = 184
  const pale = finish('limestone'),
    metal = finish('metal'),
    glazing = finish('window')
  const veil = new Batch(new T.CylinderGeometry(1, 1, 1, 96), glazing)
  const slab = new Batch(new T.CylinderGeometry(1, 1, 1, 96), pale)
  const cut = new Batch(undefined, pale),
    trim = new Batch(undefined, metal)
  const rails = new Batch(new T.CylinderGeometry(1, 1, 1, 8), metal)
  const beams = new Batch(new T.CylinderGeometry(0.68, 1, 1, 12), pale)
  const bulbs = new Batch(undefined, flat(0xffe6ad))
  const pathLights = new Batch(new T.CylinderGeometry(0.083, 0.083, 0.152, 16), flat(0xffe5b0))
  const shrubs = new Batch(new T.PlaneGeometry(), foliage)
  function plant(px: number, y: number, pz: number, w: number, h: number, a: number, color: number) {
    for (let i = 0; i < 4; i++) {
      shrubs.add(px, y, pz, w, h, 1, color, a + i * 0.78, i % 2 ? 0.18 : -0.1, i === 3 ? 1.06 : 0.27)
    }
  }
  const contact = softContacts(),
    rng = random(2152)
  const flowers = blooms(root)
  const center = new T.Vector3(),
    pose = new T.Quaternion()
  function tube(batch: Batch, p: T.Vector3, q: T.Vector3, radius: number, color: number) {
    const dir = q.clone().sub(p)
    center.copy(p).lerp(q, 0.5)
    const h = dir.length()
    pose.setFromUnitVectors(yAxis, dir.normalize())
    const e = new T.Euler().setFromQuaternion(pose, 'ZXY')
    batch.add(center.x, center.y, center.z, radius, h, radius, color, e.y, e.z, e.x)
  }
  // The roof collects light and shades a two-storey winter garden.
  const dome = new T.SphereGeometry(1, 72, 24, 0, tau, 0, Math.PI / 2)
  const skylight = mesh(root, dome, finish('window', 0x458a95), x + 2, 10.12, 0)
  skylight.scale.set(10.48, 5.54, 10.48)
  const vaneMaterial = ceramic()
  vaneMaterial.emissive.setHex(0x47443e)
  const glazingSkin = new Skin()
  const lip = new Skin(),
    sill = new Skin(),
    lamps = new Skin()
  function band(cx: number, rx: number, rz: number, y: number, skin: Skin, profile: number[][]) {
    for (let i = 1; i < profile.length; i++)
      skin.strip(112, (u, j) => {
        const [out, height] = profile[i - 1 + j],
          a = u * tau
        return [cx + (rx + out) * Math.cos(a), y + height, (rz + out) * Math.sin(a), u * 51, j]
      })
  }
  vaneMaterial.side = T.DoubleSide
  const count = 20
  const petals = new T.InstancedMesh(blade(), vaneMaterial, count)
  petals.frustumCulled = false
  root.add(petals)
  const pivot = new T.Object3D(),
    hinge = new T.Vector3(10.25, -7.3, 0).normalize()
  for (let j = 0; j < count; j++) {
    const a = (j * tau) / count
    const vector = (r: number, h: number) => new T.Vector3(x + 2 + r * Math.cos(a), h, r * Math.sin(a))
    tube(rails, vector(1.58, 17.7), vector(11.83, 10.4), 0.098, copper)
    const light = vector(11.83, 10.56)
    bulbs.add(light.x, light.y, light.z, 0.24, 0.08, 0.196, 0xffeec3, a)
    rails.add(x + 2 + Math.cos(a) * 11.83, 10.32, Math.sin(a) * 11.83, 0.188, 0.63, 0.188, charcoal)
  }
  slab.add(x + 2, 17.66, 0, 1.92, 0.4, 1.92, white)
  veil.add(x + 2, 17.95, 0, 1.48, 0.31, 1.48, 0x4c7378)
  slab.add(x + 2, 18.15, 0, 1.61, 0.13, 1.61, copper)
  // Recessed curtain walls behind deep sun ledges. Open east/west entrances.
  for (let level = 0; level < 2; level++) {
    const h = level * 4.7,
      xx = x + level * 1.6,
      rx = 13.6 - level * 2.31,
      rz = 17 - level * 2.63
    if (!interior || !level) {
      slab.add(xx, h + (interior ? 0.327 : 0.34), 0, rx + 3.6, 0.48, rz + 3.1, white)
      slab.add(xx, h + 0.173, 0, rx + 3.84, 0.152, rz + 3.36, 0xa7a496)
    }
    const forward = level === 1 ? 0 : 0.186
    band(xx, rx + 3.68, rz + 3.42, h + 5, lip, [
      [-0.38, -0.276],
      [0.068, -0.223],
      [0.092, 0.117],
      [0.064, 0.237],
      [-0.14, 0.272],
    ])
    band(xx, rx + 3.68, rz + 3.42, h + 5, sill, [
      [-0.82, -0.326],
      [-0.13, -0.296],
      [0.012, -0.277],
      [0.093, -0.16],
      [0.103, -0.113],
    ])
    band(xx, rx + 3.68, rz + 3.42, h + 5, lamps, [
      [0.113, -0.145],
      [0.113, -0.079],
    ])
    band(xx, rx, rz, h + 0.6, sill, [
      [0.124, 0],
      [0.189, 0.24],
      [0.088, 0.32],
    ])
    band(xx, rx, rz, h + 3.73, sill, [
      [0.131, 0],
      [0.129, 0.074],
    ])
    if (!interior)
      glazingSkin.strip(96, (u, k) => {
        const a = u * tau
        return [xx + rx * Math.cos(a), h + 0.485 + k * 4.31, rz * Math.sin(a), u * 42, level + k]
      })
    else {
      const glass = new T.MeshStandardMaterial({
        color: 0x729da4,
        metalness: 0.33,
        roughness: 0.21,
        transparent: true,
        opacity: 0.445,
        depthWrite: false,
      })
      const gap = forward
      const screen = mesh(
        root,
        new T.CylinderGeometry(1, 1, 4.31, 96, 1, true, -Math.PI / 2 + gap, tau - 2 * gap),
        glass,
        xx,
        h + 2.64,
        0,
      )
      screen.scale.set(rx, 1, rz)
    }
    if (!interior || level) {
      slab.add(xx, h + 4.73, 0, rx + 3.3, 0.31, rz + 3.05, copper)
      slab.add(xx, h + 5, 0, rx + 3.68, 0.484, rz + 3.42, white)
    } else {
      const belt = mesh(root, new T.CylinderGeometry(1, 1, 0.55, 96, 1, true), pale, xx, 4.99, 0)
      belt.scale.set(rx + 3.66, 1, rz + 3.42)
      const deck = mesh(root, new T.RingGeometry(0.799, 1, 96), pale, xx, 5.25, 0)
      deck.rotation.x = -Math.PI / 2
      deck.scale.set(rx + 3.66, rz + 3.42, 1)
    }
    for (let i = 0; i < 64; i++) {
      const a = (tau * i) / 64
      const cs = Math.cos(a),
        sn = Math.sin(a)
      if (!level && Math.abs(sn) < 0.22) continue
      const post = (out: number, h0: number) =>
        new T.Vector3(xx + (rx + out) * cs, h + h0, (rz + out) * sn)
      tube(rails, post(0.13, 4.36), post(3.51, 4.57), 0.041, copper)
      tube(rails, post(0.32, 4.52), post(3.34, 4.57), 0.08, charcoal)
      trim.add(xx + (rx + 3.71) * cs, h + 5.017, (rz + 3.45) * sn, 0.031, 0.403, 0.042, 0x7b755e, -a)
      if (i % 2 === 0)
        bulbs.add(xx + (rx + 2.793) * cs, h + 4.531, (rz + 2.793) * sn, 0.172, 0.072, 0.64, 0xffd791, -a)
      if (level) {
        for (let k = 0; k < 5; k++) {
          const u = a + (0.081 * k) / 5
          if (i % 11 === 9) continue
          const R = 1.14 + 0.32 * Math.cos(a * 3.14)
          trim.add(
            xx + (rx + R) * Math.cos(u),
            h + 2.54,
            (rz + R) * Math.sin(u),
            0.228,
            3.78,
            0.057,
            i % 3 === 1 ? 0xb5965e : 0x9a896b,
            -u + 0.34 * Math.sin(3 * a),
          )
        }
      }
    }
    for (let j = 0; j < 96; j++) {
      const a = (tau * j) / 96,
        cs = Math.cos(a),
        sn = Math.sin(a)
      if (level) {
        const rr = 11.89
        trim.add(186 + rr * cs, 10.031, rr * sn, 0.38, 0.083, 0.736, 0x806542, -a)
      }
      const px = xx + rx * cs,
        pz = rz * sn
      if (level || Math.abs(sn) > 0.2) {
        trim.add(px, h + 2.65, pz, 0.19, 4.04, 0.076, j % 3 ? 0x926e48 : charcoal, -a)
        if (j % 3 === 1)
          bulbs.add(px + 0.09 * cs, h + 4.13, pz + 0.09 * sn, 0.093, 0.44, 0.043, 0xfada9a, -a)
      }
      if (j % 8 === 4) {
        const base = new T.Vector3(xx + (rx + 1.59) * cs, h + 0.54, (rz + 1.6) * sn)
        for (const side of sides) {
          const b = a + side * 0.124
          tube(
            beams,
            base,
            new T.Vector3(xx + (rx + 2.94) * Math.cos(b), h + 4.64, (rz + 2.56) * Math.sin(b)),
            0.194,
            white,
          )
        }
      }
      if (!level && Math.abs(sn) < 0.21) continue
      const a1 = a + tau / 96
      const balcony = (angle: number, dy: number) =>
        new T.Vector3(xx + (rx + 3.4) * Math.cos(angle), h + dy, (rz + 2.93) * Math.sin(angle))
      for (const height of [0.69, 1.44])
        tube(rails, balcony(a, height), balcony(a1, height), 0.042, copper)
      tube(rails, balcony(a, 0.49), balcony(a, 1.46), 0.036, 0x654d35)
      if (level && j % 12 < 8) {
        const top = balcony(a, 1.01)
        for (let k = 0; k < 3; k++)
          plant(
            top.x + rng() * 0.66 - 0.33,
            top.y + rng() * 0.35,
            top.z + rng() * 0.47 - 0.23,
            1.52,
            0.87,
            a,
            k === 2 ? 0x8c9766 : 0x497258,
          )
      }
    }
  }
  const bright = new T.MeshBasicMaterial({ color: 0xffedbd, side: T.DoubleSide })
  bright.color.multiplyScalar(1.74)
  const bronze = finish('metal', 0xb1986c)
  bronze.side = T.DoubleSide
  mesh(root, lip.geometry(), vaneMaterial)
  mesh(root, sill.geometry(), bronze)
  mesh(root, lamps.geometry(), bright)
  if (!interior) mesh(root, glazingSkin.geometry(), curtainWall(sky))
  // Bronze double doors and arched portico. An open centre frames the
  // insignia, kept clear of the structural ribs.
  for (const side of sides) {
    const front = side === -1
    const plane = x + side * 13.68
    if (!interior || !front) {
      cut.add(plane, 2.55, 0, 1.09, 4.1, 6.3, 0xc2ab7d)
      trim.add(plane + side * 0.59, 2.43, 0, 0.14, 3.84, 5.71, 0x213b40)
      trim.add(plane + side * 0.68, 2.46, 0, 0.06, 3.69, 0.068, copper)
      for (const s of sides) {
        for (let k = 0; k < 18; k++) {
          const offset = s * (0.264 + k * 0.126)
          trim.add(
            plane + side * 0.673,
            2.36,
            offset,
            0.104,
            3.46,
            0.039,
            k % 4 === 0 ? 0x907859 : 0x566263,
          )
        }
        for (const y of [0.94, 3.53])
          trim.add(plane + side * 0.712, y, s * 1.43, 0.036, 0.038, 2.38, copper)
        trim.add(plane + side * 0.76, 2.12, s * 0.17, 0.17, 1.35, 0.061, copper)
        bulbs.add(plane + side * 0.68, 2.58, s * 2.71, 0.056, 3.27, 0.073, 0xffffff)
      }
    }
    for (let k = 0; k < 4; k++)
      cut.add(x + side * (18.61 - 0.53 * k), 0.13 + k * 0.058, 0, 0.67, 0.15 + k * 0.12, 6.82, white)
    if (!front) continue
    for (let n = 0; n < 3; n++) {
      const arch = mesh(
        root,
        new T.TorusGeometry(4.56 - n * 0.13, 0.18 - n * 0.045, 8, 64, Math.PI),
        n === 1 ? metal : pale,
        164.3 + n * 1.33,
        0.079,
        0,
      )
      arch.rotation.y = Math.PI * 0.5
      arch.castShadow = true
    }
    const crest = canvas(1024, 160)
    crest.fillStyle = '#ffdfab'
    crest.textAlign = 'center'
    crest.font = '500 80px "Songti SC",serif'
    crest.fillText('第 三 次 唤 醒', 512, 106)
    const emblem = mesh(
      root,
      new T.PlaneGeometry(4.66, 0.76),
      new T.MeshBasicMaterial({ map: texture(crest), transparent: true, depthWrite: false }),
      167.42,
      3.65,
      0,
    )
    emblem.rotation.y = -Math.PI / 2
    trim.add(167.53, 3.65, 0, 0.184, 0.914, 4.82, 0x13373d)
    for (const s of sides) rails.add(167.53, 4.34, 1.87 * s, 0.029, 0.59, 0.029, copper)
  }
  for (const s of sides) {
    // Paired shallow reflecting beds around the processional path.
    for (const sign of sides) {
      const cx = sign < 0 ? 151 : 214,
        cz = 8.92 * s
      slab.add(cx, 0.132, cz, 11.62, 0.28, 3.58, 0xeadcc3)
      veil.add(cx, 0.292, cz, 10.95, 0.05, 3.05, 0x4c8f8a)
      for (let k = 0; k < 40; k++) {
        const a = (k * tau) / 40
        plant(
          cx + 11.24 * Math.cos(a),
          0.385,
          cz + 3.43 * Math.sin(a),
          1.77,
          0.63 + rng() * 0.41,
          -a,
          rng() > 0.2 ? 0x658c49 : 0x99ac61,
        )
      }
    }
    // Cable landing and metered path strips terminate at the two quays.
    for (let j = 0; j < 2; j++) {
      const xx = j === 0 ? 119 : 237
      for (let i = 0; i < 4; i++) {
        if (i === 2) continue
        const px = xx + (j ? -i : i) * 1.8
        trim.add(px, 1.52, 3.02 * s, 0.22, 3.05, 0.29, copper)
        cut.add(px, 3.02, 1.72 * s, 0.27, 0.27, 2.88, white)
        bulbs.add(px, 2.872, 1.84 * s, 0.13, 0.037, 2.59, 0xffffff)
      }
      cut.add(xx + (j ? -0.92 : 0.92), 0.15, 3.02 * s, 2.57, 0.38, 0.59, white)
      cut.add(xx + (j ? -5.4 : 5.4), 0.15, 3.02 * s, 0.73, 0.38, 0.59, white)
    }
    for (let j = 0; j < 8; j++) {
      const px = 135 + 3.94 * j
      const pz = s * 2.27
      rails.add(px, 0.045, pz, 0.14, 0.09, 0.14, 0x574632)
      rails.add(px, 0.396, pz, 0.054, 0.65, 0.054, 0x624427)
      rails.add(px, 0.696, pz, 0.093, 0.074, 0.093, 0xbd9760)
      pathLights.add(px, 0.806, pz, 1, 1, 1, 0xfff1e3)
      for (const y of [0.771, 0.835]) rails.add(px, y, pz, 0.087, 0.011, 0.087, 0x7a552d)
      rails.add(px, 0.92, pz, 0.096, 0.065, 0.096, 0xcfa975)
      rails.add(px, 0.882, pz, 0.104, 0.017, 0.104, 0x72522b)
      contact.add(px, 0.012, pz, 0.45, 1, 0.41, 0xffffff)
    }
    for (let j = -1; j <= 1; j++) {
      // Rehearsal seating with the central sightline left open.
      for (let i = 0; i < 6; i++) {
        const px = 158.06 + i * 0.92,
          pz = s * (3.05 + (j + 1) * 0.86)
        cut.add(px, 0.435, pz, 0.61, 0.078, 0.57, white)
        cut.add(px, 0.742, pz + s * 0.255, 0.63, 0.55, 0.086, white)
        for (const a of sides) trim.add(px + a * 0.249, 0.219, pz, 0.054, 0.411, 0.36, copper)
      }
    }
  }
  // Structural joints, lamps and terraces around the water line.
  for (let i = 0; i < 160; i++) {
    const a = (i * tau) / 160
    const c = Math.cos(a),
      s = Math.sin(a)
    const yaw = Math.atan2(-s * 61, c * 31.7)
    trim.add(178 + 61 * c, -0.43, 31.72 * s, 0.23, 0.81, 0.335, charcoal, yaw)
    if (i % 4 === 0) bulbs.add(178 + 61.09 * c, -0.3, 31.81 * s, 0.12, 0.092, 1.05, 0xffd79c, yaw)
    if (Math.abs(s) < 0.21) continue
    for (let j = 0; j < 4; j++) {
      const d = 42.1 + rng() * 9.55
      const px = 178 + c * d,
        pz = 0.5 * s * d
      if (Math.hypot((px - (c < 0 ? 151 : 214)) / 11.62, (Math.abs(pz) - 8.92) / 3.58) < 1.075) continue
      plant(
        px,
        0.373 + islandGrade(px - 178, pz),
        pz,
        2.79,
        1.35 + rng() * 1.33,
        a,
        rng() < 0.09 ? 0xe4ad95 : rng() < 0.42 ? 0x447550 : 0x869644,
      )
    }
  }
  for (const r of [45, 52.3, 59.95]) {
    const border = mesh(
      root,
      new T.TorusGeometry(r, 0.112, 5, 134),
      finish('metal', copper),
      178,
      0.044,
      0,
    )
    border.rotation.x = Math.PI / 2
    border.scale.y = 0.514
  }
  contact.add(x, 0.044, 0, 53, 1, 52, 0xffffff)
  contact.build(root)
  slab.build(root, true)
  veil.build(root, true)
  cut.build(root, true)
  trim.build(root, true)
  rails.build(root, true)
  beams.build(root, true)
  bulbs.build(root)
  pathLights.build(root)
  shrubs.build(root, true)

  let was = -1
  return (amount: number, near: boolean, t: number) => {
    flowers(near, t)
    if (Math.abs(amount - was) < 0.0001) return
    was = amount
    for (let i = 0; i < count; i++) {
      const a = (tau * i) / count
      pivot.position.set(x + 2 + 1.58 * Math.cos(a), 17.7, -1.58 * Math.sin(a))
      pivot.quaternion.setFromAxisAngle(yAxis, a)
      pivot.rotateOnAxis(hinge, 0.065 + 0.74 * amount)
      pivot.updateMatrix()
      petals.setMatrixAt(i, pivot.matrix)
    }
    petals.instanceMatrix.needsUpdate = true
  }
}

import * as T from 'three'
import { Kit, mat as m, vec, out, up, origin } from './fabric'
import { random } from '../models/structure'
import { tau, type V } from '../models/parts'
import { clamp, ease, toTimecode } from './sequence'

export const pitch = 0.32,
  railHeight = 0.162
export const grip = (s: number, n: number) => vec(s * 0.308, n * pitch, railHeight)
export const leadAnchor = vec(-0.765, 1.61, 0.107)
export const safetyAnchor = vec(0.765, 0.81, 0.107)
export const cableLimit = 4.35
const socket = 0.192,
  railRad = 0.026

// The handle's pivot is its left fastener. Both broken feet travel with
// the grip, leaving the two dark sockets fixed on the backing plate.
function handle(k: Kit, x: number, y: number, rng: () => number, loose = false) {
  const curve: V[] = []
  for (const s of [-1, 1]) {
    const foot = x + s * socket
    k.pill(m.rail, [foot, y, 0.024], [0.102, 0.115, 0.023], 0.008)
    k.pill(m.steel, [foot, y, 0.012], [0.112, 0.128, 0.012], 0.005)
    k.bolt([foot, y, 0.036], 0.037, 0.016, m.steel)
    k.bolt([foot, y, 0.045], 0.032, 0.006, m.metallic)
    k.bolt([foot, y, 0.018], 0.019, 0.042, m.black)
    for (const h of [-1, 1]) {
      k.bolt([foot, y + h * 0.041, 0.038], 0.009, 0.009, m.deep)
      if (!loose) k.bolt([foot, y + h * 0.041, 0.045], 0.007, 0.009)
    }
    k.strut(m.rail, [foot, y, 0.039], [foot, y, railHeight - 0.041], railRad, 22)
  }
  for (let j = 0; j <= 8; j++) {
    const a = (j * Math.PI) / 16
    curve.push([x - socket + 0.044 - 0.044 * Math.cos(a), y, railHeight - 0.044 + 0.044 * Math.sin(a)])
  }
  curve.push([x - 0.085, y, railHeight], [x + 0.085, y, railHeight])
  for (let j = 0; j <= 8; j++) {
    const a = (j * Math.PI) / 16
    curve.push([x + socket - 0.044 + 0.044 * Math.sin(a), y, railHeight - 0.044 + 0.044 * Math.cos(a)])
  }
  // Sample the two 44 mm elbows at their authored angular stations.
  // The straight span needs only two rings, not dozens of spline segments.
  const tube = new T.BufferGeometry(),
    points = curve.map((p) => vec(...p))
  const P: number[] = [],
    N: number[] = [],
    I: number[] = []
  const sides = 16
  for (let j = 0; j < points.length; j++) {
    const p = points[j],
      tangent = points[Math.min(j + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(0, j - 1)])
        .normalize()
    if (j === 0 || j === points.length - 1) tangent.set(0, 0, j === 0 ? 1 : -1)
    const second = vec().crossVectors(up, tangent)
    for (let k = 0; k < sides; k++) {
      const a = (tau * k) / sides,
        normal = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(second, Math.sin(a))
      P.push(...p.clone().addScaledVector(normal, railRad).toArray())
      N.push(...normal.toArray())
      if (j) {
        const a = j * sides + k,
          b = j * sides + ((k + 1) % sides)
        I.push(a - sides, a, b - sides, b - sides, a, b)
      }
    }
  }
  tube.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  tube.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
  tube.setIndex(I)
  k.add(tube, m.rail, origin)
  for (let j = 0; j < 11; j++) {
    const a = (rng() - 0.5) * 3.6,
      sz = 0.001 + rng() ** 4 * 0.015
    const py = y + Math.sin(a) * (railRad + 0.00024),
      pz = railHeight + Math.cos(a) * (railRad + 0.00024)
    k.box(
      j % 4 === 0 ? m.metallic : m.charcoal,
      [x + (rng() - 0.5) * 0.28, py, pz],
      [sz, 0.00077 + rng() * 0.004, 0.00048],
      [-a, 0, rng() * 0.55],
    )
  }
}

export function serviceRib() {
  const g = new T.Group(),
    k = new Kit(),
    bolts = new Kit(),
    broken = new Kit()
  const rng = random(4952)
  k.box(m.deep, [0, 0, -3.3], [3.34, 27, 6.36])
  for (let row = -9; row <= 10; row++) {
    const y = row * 1.45
    k.pill(m.steel, [0, y, -0.095], [1.25, 1.445, 0.172], 0.019)
    for (const s of [-1, 1]) {
      k.pill(row % 3 ? m.steel : m.metallic, [s * 0.308, y, -0.019], [0.607, 1.443, 0.038], 0.004)
      k.pill(m.ivory, [s * 0.881, y, -0.206], [0.48, 1.443, 0.34], 0.023)
      k.box(m.black, [s * 0.637, y, -0.093], [0.047, 1.444, 0.146])
      k.box(m.black, [s * 1.271, y, -0.633], [0.35, 1.45, 0.84])
      for (let i = 0; i < 9; i++)
        k.box(m.steel, [s * 1.21, y + (i - 4) * 0.137, -0.179], [0.24, 0.093, 0.174])
      for (const a of [-1, 1]) {
        k.bolt([s * 0.56, y + a * 0.69, 0.003], 0.011, 0.007)
        k.bolt([s * 1.064, y + a * 0.675, -0.036], 0.014, 0.014, m.deep)
        k.box(m.rubber, [s * 0.98, y + a * 0.475, -0.036], [0.131, 0.052, 0.012])
        k.box(m.steel, [s * 0.98, y + a * 0.475, -0.028], [0.098, 0.047, 0.009])
      }
      k.box(m.steel, [s * 0.71, y, -0.018], [0.039, 1.449, 0.046])
      k.box(m.ivory, [s * 0.69, y, 0.012], [0.01, 1.441, 0.024])
      if (row % 2 === 0) {
        k.box(m.rubber, [s * 1.35, y, -0.04], [0.19, 0.93, 0.21])
        for (let j = 0; j < 4; j++) {
          k.pill(m.bronze, [s * 1.35, y + (j - 1.5) * 0.211, 0.061], [0.152, 0.177, 0.043])
          k.pill(m.heat, [s * 1.35, y + (j - 1.5) * 0.211, 0.083], [0.084, 0.142, 0.022])
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = s * (1.51 + j * 0.088)
      k.strut(j % 2 ? m.copper : m.metallic, [x, -13, -0.12], [x, 14, -0.12], 0.038, 12)
      for (let n = -8; n <= 9; n++)
        k.strut(m.deep, [x, n * 1.45, -0.12], [x, n * 1.45 + 0.066, -0.12], 0.049, 12)
    }
    k.box(m.deep, [s * 1.81, 0, -2.07], [0.3, 27, 3.55])
    k.box(m.ivory, [s * 2.14, 0, -3.09], [0.58, 27, 5.3])
    k.box(m.deep, [s * 2.1, 0, -0.402], [0.112, 26, 0.085])
    for (let j = 0; j < 24; j++) k.box(m.metallic, [s * 2.093, j - 12, -0.436], [0.592, 0.034, 0.042])
    k.pipe(
      m.rubber,
      [
        [s * 0.8, -9, 0.05],
        [s * 0.8, -1, 0.041],
        [s * 0.878, -0.54, 0.086],
        [s * 0.886, 5, 0.08],
        [s * 0.8, 12, 0.055],
      ],
      0.021,
    )
  }
  // Markings and witness lines along the maintenance spine.
  for (let i = 0; i < 115; i++) {
    const x = (rng() - 0.5) * 1.08,
      y = (rng() - 0.48) * 6.4
    k.box(
      i % 6 ? m.metallic : m.charcoal,
      [x, y, 0.00047],
      [0.0008 + rng() * 0.001, rng() ** 2 * 0.184 + 0.012, 0.00032],
      [0, 0, (rng() - 0.5) * 0.07],
    )
  }
  for (let row = -16; row < 15; row++) {
    for (const s of [-1, 1]) {
      const v = grip(s, row)
      for (const a of [-1, 1]) {
        k.bolt([v.x + a * socket, v.y, 0.002], 0.043, 0.008, m.charcoal)
        k.bolt([v.x + a * socket, v.y, 0.007], 0.027, 0.004, m.black)
      }
      if (s === 1 && row === 5) {
        for (const x of [v.x - socket, v.x + socket]) {
          k.ring(m.metallic, [x, v.y, 0.008], 0.043, 0.006, [0, 0, 0], 24)
          k.ring(m.bronze, [x, v.y, 0.009], 0.031, 0.003, [0, 0, 0], 19)
          k.bolt([x, v.y, 0.011], 0.026, 0.004, m.black)
        }
        continue
      }
      handle(k, v.x, v.y, rng)
    }
  }
  for (const v of [safetyAnchor, leadAnchor]) {
    k.pill(m.deep, [v.x, v.y, -0.005], [0.219, 0.21, 0.094], 0.016)
    k.ring(m.metallic, [v.x, v.y, 0.067], 0.053, 0.013, [0, Math.PI * 0.5, 0])
    k.bolt([v.x, v.y, 0.059], 0.035, 0.061, m.steel)
    k.bolt([v.x, v.y, 0.094], 0.024, 0.043, m.maroon)
    k.ring(m.bronze, [v.x, v.y, 0.104], 0.023, 0.004, [0, 0, 0])
    k.pill(m.rail, [v.x, v.y, 0.045], [0.13, 0.035, 0.018], 0.008)
  }
  const detail = k.build('thermal loop service rib')
  g.add(detail)
  handle(broken, socket, 0, rng, true)
  const loose = broken.build('detached handle')
  const start = grip(1, 5)
  const pivot = start.clone().add(vec(-socket, 0, -railHeight))
  g.add(loose)
  bolts.strut(m.metallic, [0, 0, -0.065], [0, 0, 0], 0.009, 14)
  bolts.bolt([0, 0, 0], 0.018, 0.018, m.steel)
  bolts.ring(m.metallic, [0, 0, -0.011], 0.014, 0.002, [0, 0, 0], 14)
  const pin = bolts.build('released bolt')
  g.add(pin)
  const second = pin.clone()
  g.add(second)
  const chips = new T.InstancedMesh(new T.OctahedronGeometry(1), m.metallic, 18)
  const pieces = Array.from({ length: chips.count }, (_, i) => ({
    origin: pivot.clone().add(vec((i % 2) * 2 * socket, 0, 0.041)),
    v: vec((rng() - 0.54) * 0.321, (rng() - 0.35) * 0.27, 0.046 + rng() * 0.357),
    rotation: vec(rng() * 12, rng() * 6, rng() * 9),
    size: 0.0017 + 0.0034 * rng(),
    release: 54.56 - 0.434 * (i % 2) + 0.135 * rng(),
  }))
  const chip = new T.Object3D()
  chips.frustumCulled = false
  chips.castShadow = false
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  g.add(chips)
  const hold = vec()
  function update(t: number) {
    const lift = ease(t, 20.06, 20.88),
      depart = ease(t, 20.86, 21.8),
      free = Math.max(0, toTimecode(t) - toTimecode(21.72))
    const strain = Math.sin(t * 105) * 0.003 * lift * (1 - depart)
    loose.position
      .copy(pivot)
      .add(
        vec(
          -0.037 * depart + 0.247 * free,
          -0.138 * depart + 0.152 * free,
          0.264 * depart + 0.226 * free + strain,
        ),
      )
    loose.rotation.set(
      0.417 * depart + 0.72 * free,
      -0.23 * lift + 0.372 * depart - 0.89 * free,
      -0.246 * depart + 0.62 * free,
    )
    loose.visible = t < 41
    hold.set(socket, 0, railHeight).applyQuaternion(loose.quaternion).add(loose.position)
    for (const [i, obj] of [pin, second].entries()) {
      const e = Math.max(0, toTimecode(t) - toTimecode(20.23 + i * 0.46))
      const fly = (e * e) / (e + 0.27)
      obj.position
        .copy(pivot)
        .add(
          vec(i ? -0.14 * fly : socket * 2 + 0.13 * fly, 0.092 * fly + 0.064 * e, 0.055 + 0.48 * fly),
        )
      obj.rotation.set(3.42 * fly, 1.94 * fly, 2.5 * fly)
      obj.visible = t < 41
    }
    const s = toTimecode(t)
    chips.visible = s > 54.1 && s < 65.8
    if (chips.visible) {
      for (const [i, part] of pieces.entries()) {
        const age = s - part.release
        const size = age > 0 ? part.size * (1 - ease(age, 6.12, 11.08)) : 0
        chip.position.copy(part.origin).addScaledVector(part.v, age)
        chip.rotation.set(part.rotation.x * age, part.rotation.y * age, part.rotation.z * age)
        chip.scale.set(size, size * 0.551, size * 0.223)
        chip.updateMatrix()
        chips.setMatrixAt(i, chip.matrix)
      }
      chips.instanceMatrix.needsUpdate = true
    }
    return hold
  }
  update(0)
  return { g, update, loose, detail }
}

export function tether(name: string, r: number) {
  const samples = 52,
    sides = 8,
    geo = new T.BufferGeometry()
  const attr = () =>
    new T.BufferAttribute(new Float32Array((samples + 1) * sides * 3), 3).setUsage(T.DynamicDrawUsage)
  const pos = attr(),
    normal = attr(),
    index: number[] = []
  for (let i = 0; i < samples; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides)
      index.push(a, b, a + sides, b, b + sides, a + sides)
    }
  geo.setAttribute('position', pos)
  geo.setAttribute('normal', normal)
  geo.setIndex(index)
  const mesh = new T.Mesh(geo, m.red)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  // At subpixel thickness keep a depth-tested centreline. It uses exactly
  // the same sampled world positions as the mesh, including both ends.
  const trace = new T.BufferGeometry()
  const samplesXYZ = new T.BufferAttribute(new Float32Array(3 * (samples + 1)), 3).setUsage(
    T.DynamicDrawUsage,
  )
  trace.setAttribute('position', samplesXYZ)
  const ink = new T.LineBasicMaterial({
    color: 0xdd4729,
    transparent: true,
    opacity: 0.83,
    depthWrite: false,
  })
  const farLine = new T.Line(trace, ink)
  farLine.frustumCulled = false
  farLine.visible = false
  mesh.add(farLine)
  function resolve(cam: T.PerspectiveCamera, height: number) {
    const distance = cam.position.distanceTo(pts[samples / 2])
    const span = (r * height) / (Math.max(0.01, distance) * Math.tan((cam.fov * Math.PI) / 360))
    farLine.visible = span < 1.58
    if (!farLine.visible) return
    ink.opacity = 0.84 * (1 - ease(span, 0.36, 1.58))
    for (let i = 0; i <= samples; i++) samplesXYZ.setXYZ(i, pts[i].x, pts[i].y, pts[i].z)
    samplesXYZ.needsUpdate = true
  }
  const pts = Array.from({ length: samples + 1 }, () => vec()),
    axis = vec(),
    a = vec(),
    b = vec(),
    cross = vec()
  let length = 0
  // One C1 curve for the entire line. Hands sample the loaded line, never
  // introduce extra corners in it. The spool only pays out available length.
  function update(start: T.Vector3, end: T.Vector3, slack: number, phase: number) {
    const d = start.distanceTo(end)
    const bend = Math.min(slack, 0.36 * Math.sqrt(Math.max(0, (cableLimit - d) * (cableLimit + d))))
    a.subVectors(end, start).normalize()
    b.set(0.84 + 0.12 * Math.cos(phase), 0.27 * Math.sin(0.66 * phase), 0.35)
    b.addScaledVector(a, -a.dot(b)).normalize()
    length = 0
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const p = pts[i]
      p.lerpVectors(start, end, t)
      p.addScaledVector(b, bend * Math.sin(t * Math.PI) * (0.91 + 0.08 * Math.sin(t * tau + phase)))
      if (i) length += p.distanceTo(pts[i - 1])
    }
    for (let i = 0; i <= samples; i++) {
      axis.subVectors(pts[Math.min(samples, i + 1)], pts[Math.max(0, i - 1)]).normalize()
      if (i === 0) a.crossVectors(axis, Math.abs(axis.y) > 0.89 ? out : up).normalize()
      else a.addScaledVector(axis, -axis.dot(a)).normalize()
      b.crossVectors(axis, a).normalize()
      for (let j = 0; j < sides; j++) {
        const theta = (j * tau) / sides + i * 0.19
        cross.copy(a).multiplyScalar(Math.cos(theta)).addScaledVector(b, Math.sin(theta))
        const p = pts[i],
          k = i * sides + j
        normal.setXYZ(k, cross.x, cross.y, cross.z)
        pos.setXYZ(k, p.x + r * cross.x, p.y + r * cross.y, p.z + r * cross.z)
      }
    }
    pos.needsUpdate = normal.needsUpdate = true
    return pts
  }
  function fromBelt(distance: number, out = vec()) {
    const raw = samples * (1 - clamp(distance / Math.max(length, 0.001))),
      j = Math.min(samples - 1, Math.floor(raw))
    return out.lerpVectors(pts[j], pts[j + 1], raw - j)
  }
  return {
    mesh,
    update,
    resolve,
    fromBelt,
    points: pts,
    get length() {
      return length
    },
  }
}

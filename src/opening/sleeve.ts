import * as T from 'three'
import { stock, vec } from './fabric'

// A continuous sleeve from the shoulder socket into the wrist bearing.
// Its elbow is a circular fillet in the bend plane. Interpolating matrices
// of two bones directly would pinch the inner seam when a hand comes close.
const rings = 80,
  radial = 32,
  stride = radial + 1
export const upper = 0.335,
  fore = 0.317
const cloth = [0x28404b, 0xcfc9b8].map((color) => {
  const m = stock(color, 'fabric', 0.034, 0.85, true)
  m.vertexColors = true
  return m
})
const tau = Math.PI * 2
const smooth = T.MathUtils.smoothstep
const gaussian = (v: number) => Math.exp(-v * v)
export function pressureSleeve(white: boolean, side: number) {
  const geo = new T.BufferGeometry(),
    N = (rings + 1) * stride
  const vecs = () => new T.BufferAttribute(new Float32Array(3 * N), 3)
  const pos = vecs().setUsage(T.DynamicDrawUsage),
    normal = vecs().setUsage(T.DynamicDrawUsage)
  const tint = vecs(),
    uv = new T.BufferAttribute(new Float32Array(2 * N), 2)
  const radialX = new Float32Array(N),
    radialZ = new Float32Array(N)
  const stops = new Float32Array(rings + 1),
    slope = new Float32Array(N)
  const indices: number[] = []
  for (let i = 0; i <= rings; i++) {
    const v = i / rings
    // The bearing fits over the last 48 mm. Dark stitching, reinforced
    // elbow panel, twin piping and a folded upper-arm strap use sewn UVs.
    const y = (stops[i] = T.MathUtils.lerp(-upper - 0.045, fore - 0.048, v))
    const hem = smooth(y, 0.176, 0.257)
    const cap = smooth(y, -upper - 0.046, -upper + 0.044)
    const r =
      (0.11 -
        0.012 * smooth(y, -0.173, -0.088) -
        0.014 * smooth(y, 0.058, 0.23) +
        0.008 * gaussian((y - 0.108) / 0.075)) *
      (0.62 + 0.38 * cap) *
      (1 - 0.246 * hem)
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * tau,
        k = i * stride + j
      const seam = Math.abs(Math.sin(a + 0.09 * Math.sin(y * 6)))
      const phase = y * 108 + 2.6 * Math.sin(2 * a + 6.3 * y + side) + 1.23 * Math.sin(a + 31 * y)
      const crease =
        1 -
        0.071 * Math.pow(Math.max(0, Math.sin(phase)), 3) +
        0.023 * Math.cos(phase * 0.5) +
        0.027 * Math.sin(2.3 * phase + Math.sin(a * 3))
      const patch = gaussian(y / 0.102) * smooth(Math.cos(a), -0.22, 0.42)
      const strap = gaussian((y + 0.198) / 0.011) + gaussian((y - 0.182) / 0.009)
      const fold = 1 + (crease - 1) * (0.91 - 0.5 * hem) + 0.013 * Math.sin(5 * a + v * 6)
      const rr = r * fold + 0.004 * gaussian(seam / 0.135) + 0.006 * strap + 0.002 * patch
      const dark = 1 - 0.26 * patch - 0.66 * strap - 0.27 * gaussian(seam / 0.099) - 0.16 * hem
      radialX[k] = Math.cos(a) * rr
      radialZ[k] = Math.sin(a) * rr * 0.974
      tint.setXYZ(k, dark, dark * (1 - 0.032 * patch), dark * (1 - 0.109 * patch))
      uv.setXY(k, (j / radial) * 0.555, v * 0.655)
      if (i && j) indices.push(k - stride - 1, k - 1, k - stride, k - stride, k - 1, k)
    }
  }
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= radial; j++) {
      const k = i * stride + j
      const a = i ? k - stride : k,
        b = i < rings ? k + stride : k
      slope[k] = T.MathUtils.clamp(
        (Math.hypot(radialX[a], radialZ[a]) - Math.hypot(radialX[b], radialZ[b])) /
          (stops[Math.min(i + 1, rings)] - stops[Math.max(i - 1, 0)]),
        -0.56,
        0.56,
      )
    }
  geo.setIndex(indices)
  geo.setAttribute('position', pos)
  geo.setAttribute('normal', normal)
  geo.setAttribute('uv', uv)
  geo.setAttribute('color', tint)
  const mesh = new T.Mesh(geo, cloth[Number(white)])
  mesh.name = 'EVA · ' + (side > 0 ? 'R' : 'L')
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  const surface = vec(),
    radialDir = vec(),
    ab = vec(),
    bc = vec(),
    axis = vec(),
    tangent = vec(),
    bend = vec(),
    origin = vec(),
    dir = vec(),
    across = vec()
  function fit(shoulder: T.Vector3, elbow: T.Vector3, wrist: T.Vector3, pressure = 0) {
    ab.subVectors(elbow, shoulder)
    bc.subVectors(wrist, elbow)
    const l = ab.length(),
      r = bc.length()
    ab.normalize()
    bc.normalize()
    const angle = Math.acos(T.MathUtils.clamp(ab.dot(bc), -1, 1))
    axis.crossVectors(ab, bc)
    if (axis.lengthSq() < 1e-10) axis.set(0, 0, 1).cross(ab)
    axis.normalize()
    // In this basis the outside of the elbow is at polar angle zero.
    bend.crossVectors(axis, ab)
    const h = Math.max(0.00001, Math.tan(angle * 0.5))
    const dist = Math.min(0.128 * h, l * 0.77, r * 0.73)
    const radius = dist / h
    for (let i = 0; i <= rings; i++) {
      const y = stops[i]
      const t = y < 0 ? (y * l) / upper : (y * r) / fore
      if (t <= -dist) {
        origin.copy(elbow).addScaledVector(ab, t)
        tangent.copy(ab)
      } else if (t >= dist) {
        origin.copy(elbow).addScaledVector(bc, t)
        tangent.copy(bc)
      } else {
        const a = (t / dist + 1) * 0.5 * angle
        const sin = Math.sin(a),
          cos = Math.cos(a)
        origin
          .copy(elbow)
          .addScaledVector(ab, radius * sin - dist)
          .addScaledVector(bend, radius * (1 - cos))
        tangent.copy(ab).multiplyScalar(cos).addScaledVector(bend, sin)
      }
      across.crossVectors(tangent, axis)
      const cap = Math.min(1, radius / 0.112)
      const pinch = 1 - (1 - cap) * gaussian(t / Math.max(dist, 0.01))
      for (let j = 0; j <= radial; j++) {
        const k = i * stride + j,
          x = radialX[k],
          z = radialZ[k]
        dir
          .copy(across)
          .multiplyScalar(x < 0 ? x * pinch : x)
          .addScaledVector(axis, z)
        surface.copy(origin).add(dir)
        if (pressure > 0 && i > rings * 0.52) {
          // The cloth yields at the grip. Limit its cross section only
          // inside the contact patch; leave the metal seal untouched.
          radialDir.subVectors(surface, wrist)
          const axial = -radialDir.dot(bc)
          radialDir.addScaledVector(bc, axial)
          const radius = radialDir.length()
          const load = pressure * smooth(axial, 0.086, 0.119) * (1 - smooth(axial, 0.248, 0.296))
          const compression = Math.max(0, radius - 0.09225) * load
          surface.addScaledVector(radialDir, -compression / Math.max(1e-5, radius))
        }
        pos.setXYZ(k, surface.x, surface.y, surface.z)
        dir.normalize().addScaledVector(tangent, slope[k]).normalize()
        normal.setXYZ(k, dir.x, dir.y, dir.z)
      }
    }
    pos.needsUpdate = normal.needsUpdate = true
  }
  return { mesh, fit }
}
